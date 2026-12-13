//+------------------------------------------------------------------+
//|                                                  PipSizeBot.mq5  |
//|   Trend-pullback Expert Advisor with PipSize risk management.    |
//|   Same rules as the Bot page in the PipSize app.                 |
//|                                                                  |
//|   EDUCATIONAL TOOL. No strategy is guaranteed to make money.     |
//|   Backtest in the Strategy Tester and run it on a DEMO account   |
//|   for several weeks before any live or funded account. Check    |
//|   your prop firm's rules on Expert Advisors first.               |
//+------------------------------------------------------------------+
#property copyright "PipSize"
#property version   "1.00"
#property description "Trend pullback EA: EMA trend filter + RSI pullback trigger, ATR stop, fixed reward:risk target."
#property description "Risk % sizing rounded DOWN to the lot step, daily loss guard, max-loss guard, spread and session filters."

#include <Trade/Trade.mqh>

//--- Strategy
input group "Strategy"
input ENUM_TIMEFRAMES InpTF          = PERIOD_H1; // Signal timeframe
input int             InpFastEMA     = 50;        // Fast EMA (trend)
input int             InpSlowEMA     = 200;       // Slow EMA (trend)
input int             InpRSIPeriod   = 14;        // RSI period
input double          InpRSILong     = 40.0;      // Long: RSI crosses UP through
input double          InpRSIShort    = 60.0;      // Short: RSI crosses DOWN through
input int             InpATRPeriod   = 14;        // ATR period
input double          InpATRMult     = 1.5;       // Stop = ATR x this
input double          InpMinStopPips = 8.0;       // Minimum stop (pips)
input double          InpMaxStopPips = 50.0;      // Skip if stop wider than (pips)
input double          InpRR          = 3.0;       // Reward : risk (target = stop x this)
input bool            InpBreakEven   = false;     // Move stop to entry after +1R

//--- Risk
input group "Risk"
input double InpRiskPct        = 1.0;   // Risk per trade (% of balance)
input double InpMaxRiskPct     = 2.0;   // Hard cap on risk per trade (%)
input int    InpMaxTradesDay   = 2;     // Max new trades per day
input double InpDailyLossPct   = 4.0;   // Stop for the day at this loss (% of day-start balance)
input double InpMaxLossPct     = 9.0;   // Stop the bot at this loss (% of starting balance)
input double InpStartBalance   = 0.0;   // Starting balance for max loss (0 = balance when attached)
input double InpMaxSpreadPips  = 2.0;   // Skip entries when spread is wider (pips)

//--- Session (broker SERVER time)
input group "Session (server time)"
input int  InpStartHour     = 7;    // First hour to open trades
input int  InpEndHour       = 20;   // No new trades from this hour
input int  InpFridayCutoff  = 18;   // No new trades on Friday from this hour (-1 = off)

//--- General
input group "General"
input long   InpMagic     = 20261213;     // Magic number (unique per chart)
input string InpComment   = "PipSizeBot"; // Order comment
input bool   InpLongs     = true;         // Allow buys
input bool   InpShorts    = true;         // Allow sells

CTrade   trade;
int      hFast = INVALID_HANDLE, hSlow = INVALID_HANDLE, hRSI = INVALID_HANDLE, hATR = INVALID_HANDLE;
datetime lastBar = 0;
datetime dayStamp = 0;
double   dayStartBalance = 0.0;
double   startBalance = 0.0;
bool     haltedToday = false;
bool     haltedForGood = false;
string   gvStart, gvHalt;

//+------------------------------------------------------------------+
double PipSize()
  {
   int digits = (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS);
   double point = SymbolInfoDouble(_Symbol, SYMBOL_POINT);
   return (digits == 3 || digits == 5) ? point * 10.0 : point;
  }

//+------------------------------------------------------------------+
int OnInit()
  {
   if(InpRiskPct <= 0.0 || InpRiskPct > InpMaxRiskPct || InpMaxRiskPct > 10.0)
     { Print("PipSizeBot: risk % must be above 0, at most the cap, and the cap at most 10%."); return(INIT_PARAMETERS_INCORRECT); }
   if(InpRR <= 0.0 || InpATRMult <= 0.0 || InpMinStopPips <= 0.0 || InpMaxStopPips < InpMinStopPips)
     { Print("PipSizeBot: check reward:risk, ATR multiple and stop limits."); return(INIT_PARAMETERS_INCORRECT); }
   if(InpFastEMA >= InpSlowEMA)
     { Print("PipSizeBot: fast EMA must be shorter than slow EMA."); return(INIT_PARAMETERS_INCORRECT); }

   hFast = iMA(_Symbol, InpTF, InpFastEMA, 0, MODE_EMA, PRICE_CLOSE);
   hSlow = iMA(_Symbol, InpTF, InpSlowEMA, 0, MODE_EMA, PRICE_CLOSE);
   hRSI  = iRSI(_Symbol, InpTF, InpRSIPeriod, PRICE_CLOSE);
   hATR  = iATR(_Symbol, InpTF, InpATRPeriod);
   if(hFast == INVALID_HANDLE || hSlow == INVALID_HANDLE || hRSI == INVALID_HANDLE || hATR == INVALID_HANDLE)
     { Print("PipSizeBot: could not create indicators."); return(INIT_FAILED); }

   trade.SetExpertMagicNumber(InpMagic);
   trade.SetDeviationInPoints(20);
   trade.SetTypeFillingBySymbol(_Symbol);

   // Persist the starting balance and the "halted" flag across restarts (not in the tester).
   gvStart = "PSB_start_" + IntegerToString(InpMagic);
   gvHalt  = "PSB_halt_" + IntegerToString(InpMagic);
   bool tester = (bool)MQLInfoInteger(MQL_TESTER);
   if(InpStartBalance > 0.0) startBalance = InpStartBalance;
   else if(!tester && GlobalVariableCheck(gvStart)) startBalance = GlobalVariableGet(gvStart);
   else startBalance = AccountInfoDouble(ACCOUNT_BALANCE);
   if(!tester) GlobalVariableSet(gvStart, startBalance);
   haltedForGood = (!tester && GlobalVariableCheck(gvHalt) && GlobalVariableGet(gvHalt) > 0.5);

   PrintFormat("PipSizeBot ready on %s %s. Risk %.2f%%, R:R 1:%.1f, max loss guard %.1f%% of %.2f.",
               _Symbol, EnumToString(InpTF), InpRiskPct, InpRR, InpMaxLossPct, startBalance);
   if(haltedForGood) Print("PipSizeBot: max-loss guard was hit earlier. Delete global variable ", gvHalt, " (F3) to re-enable.");
   return(INIT_SUCCEEDED);
  }

//+------------------------------------------------------------------+
void OnDeinit(const int reason)
  {
   if(hFast != INVALID_HANDLE) IndicatorRelease(hFast);
   if(hSlow != INVALID_HANDLE) IndicatorRelease(hSlow);
   if(hRSI  != INVALID_HANDLE) IndicatorRelease(hRSI);
   if(hATR  != INVALID_HANDLE) IndicatorRelease(hATR);
   Comment("");
  }

//+------------------------------------------------------------------+
bool Buf(int handle, int shift, int count, double &out[])
  {
   ArraySetAsSeries(out, true);
   return(CopyBuffer(handle, 0, shift, count, out) == count);
  }

//+------------------------------------------------------------------+
int MyPositions()
  {
   int n = 0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      ulong t = PositionGetTicket(i);
      if(t == 0) continue;
      if(PositionGetString(POSITION_SYMBOL) == _Symbol && PositionGetInteger(POSITION_MAGIC) == InpMagic) n++;
     }
   return(n);
  }

//+------------------------------------------------------------------+
void CloseMine(string why)
  {
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      ulong t = PositionGetTicket(i);
      if(t == 0) continue;
      if(PositionGetString(POSITION_SYMBOL) == _Symbol && PositionGetInteger(POSITION_MAGIC) == InpMagic)
        {
         if(!trade.PositionClose(t)) PrintFormat("PipSizeBot: close failed (%d) %s", trade.ResultRetcode(), trade.ResultComment());
        }
     }
   Print("PipSizeBot: ", why);
  }

//+------------------------------------------------------------------+
int TradesOpenedToday()
  {
   MqlDateTime d; TimeToStruct(TimeCurrent(), d);
   d.hour = 0; d.min = 0; d.sec = 0;
   datetime from = StructToTime(d);
   if(!HistorySelect(from, TimeCurrent() + 60)) return(0);
   int n = 0;
   for(int i = HistoryDealsTotal() - 1; i >= 0; i--)
     {
      ulong deal = HistoryDealGetTicket(i);
      if(deal == 0) continue;
      if(HistoryDealGetString(deal, DEAL_SYMBOL) == _Symbol && HistoryDealGetInteger(deal, DEAL_MAGIC) == InpMagic &&
         HistoryDealGetInteger(deal, DEAL_ENTRY) == DEAL_ENTRY_IN) n++;
     }
   return(n);
  }

//+------------------------------------------------------------------+
//| Lots for a stop distance: risk money / loss per lot, rounded DOWN |
//| to the broker's step, then verified so risk is never exceeded.    |
//+------------------------------------------------------------------+
double LotsForRisk(ENUM_ORDER_TYPE type, double entry, double sl, double riskMoney)
  {
   double lossPerLot = 0.0;
   if(!OrderCalcProfit(type, _Symbol, 1.0, entry, sl, lossPerLot)) return(0.0);
   lossPerLot = MathAbs(lossPerLot);
   if(lossPerLot <= 0.0) return(0.0);

   double step = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   double vmin = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double vmax = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MAX);
   double vlim = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_LIMIT);
   if(vlim > 0.0 && vlim < vmax) vmax = vlim;
   if(step <= 0.0) step = 0.01;

   double raw   = riskMoney / lossPerLot;
   double steps = MathFloor(raw / step + 1e-9);
   double lots  = steps * step;
   while(lots > 0.0 && lots * lossPerLot > riskMoney + 1e-9) { steps -= 1.0; lots = steps * step; }
   if(lots > vmax) lots = MathFloor(vmax / step + 1e-9) * step;
   if(lots < vmin - 1e-12) return(0.0);   // even the minimum lot would risk too much: skip the trade

   int dp = (int)MathMax(0, MathCeil(-MathLog10(step) - 1e-9));
   lots = NormalizeDouble(lots, dp);

   // Margin check
   double margin = 0.0;
   if(OrderCalcMargin(type, _Symbol, lots, entry, margin) && margin > AccountInfoDouble(ACCOUNT_MARGIN_FREE))
     { Print("PipSizeBot: not enough free margin, trade skipped."); return(0.0); }
   return(lots);
  }

//+------------------------------------------------------------------+
void ManageBreakEven()
  {
   if(!InpBreakEven) return;
   double pip = PipSize();
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      ulong t = PositionGetTicket(i);
      if(t == 0) continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol || PositionGetInteger(POSITION_MAGIC) != InpMagic) continue;
      double open = PositionGetDouble(POSITION_PRICE_OPEN);
      double sl   = PositionGetDouble(POSITION_SL);
      double tp   = PositionGetDouble(POSITION_TP);
      if(tp <= 0.0) continue;
      double oneR = MathAbs(tp - open) / InpRR;   // initial stop distance, recovered from the target
      long type = PositionGetInteger(POSITION_TYPE);
      if(type == POSITION_TYPE_BUY)
        {
         double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
         if(sl < open - pip * 0.1 && bid >= open + oneR)
            trade.PositionModify(t, NormalizeDouble(open, _Digits), tp);
        }
      else
        {
         double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
         if((sl == 0.0 || sl > open + pip * 0.1) && ask <= open - oneR)
            trade.PositionModify(t, NormalizeDouble(open, _Digits), tp);
        }
     }
  }

//+------------------------------------------------------------------+
void Status(string s)
  {
   if(MQLInfoInteger(MQL_TESTER) && !MQLInfoInteger(MQL_VISUAL_MODE)) return;
   Comment("PipSizeBot  |  ", s,
           "\nRisk ", DoubleToString(InpRiskPct, 2), "%  |  R:R 1:", DoubleToString(InpRR, 1),
           "  |  Day start ", DoubleToString(dayStartBalance, 2),
           "  |  Max-loss floor ", DoubleToString(startBalance * (1.0 - InpMaxLossPct / 100.0), 2));
  }

//+------------------------------------------------------------------+
void OnTick()
  {
   // --- new day: reset the daily guard
   MqlDateTime now; TimeToStruct(TimeCurrent(), now);
   MqlDateTime dd = now; dd.hour = 0; dd.min = 0; dd.sec = 0;
   datetime today = StructToTime(dd);
   if(today != dayStamp)
     {
      dayStamp = today;
      dayStartBalance = AccountInfoDouble(ACCOUNT_BALANCE);
      haltedToday = false;
     }

   double equity = AccountInfoDouble(ACCOUNT_EQUITY);

   // --- max-loss guard (static, from the starting balance)
   if(!haltedForGood && equity <= startBalance * (1.0 - InpMaxLossPct / 100.0))
     {
      haltedForGood = true;
      if(!MQLInfoInteger(MQL_TESTER)) GlobalVariableSet(gvHalt, 1.0);
      CloseMine("max-loss guard hit. Bot stopped.");
     }
   if(haltedForGood) { Status("STOPPED: max-loss guard"); return; }

   // --- daily loss guard
   if(!haltedToday && equity <= dayStartBalance * (1.0 - InpDailyLossPct / 100.0))
     {
      haltedToday = true;
      CloseMine("daily loss guard hit. No more trades today.");
     }
   if(haltedToday) { Status("Paused until tomorrow: daily loss guard"); return; }

   ManageBreakEven();

   // --- act once per closed bar
   datetime bar = iTime(_Symbol, InpTF, 0);
   if(bar == 0 || bar == lastBar) return;

   double f[], s[], r[], a[];
   if(!Buf(hFast, 1, 1, f) || !Buf(hSlow, 1, 1, s) || !Buf(hRSI, 1, 2, r) || !Buf(hATR, 1, 1, a)) return; // data not ready: try next tick
   lastBar = bar;
   double close1 = iClose(_Symbol, InpTF, 1);
   // r[0] = RSI of the last closed bar, r[1] = the bar before it
   bool longSig  = InpLongs  && f[0] > s[0] && close1 > s[0] && r[0] > InpRSILong  && r[1] <= InpRSILong;
   bool shortSig = InpShorts && f[0] < s[0] && close1 < s[0] && r[0] < InpRSIShort && r[1] >= InpRSIShort;
   Status(MyPositions() > 0 ? "In a trade" : "Waiting for a setup");
   if(!longSig && !shortSig) return;
   if(MyPositions() > 0) return;

   // --- filters
   int hr = now.hour;
   if(hr < InpStartHour || hr >= InpEndHour) { Print("PipSizeBot: signal outside session, skipped."); return; }
   if(InpFridayCutoff >= 0 && now.day_of_week == 5 && hr >= InpFridayCutoff) { Print("PipSizeBot: Friday cut-off, skipped."); return; }
   if(TradesOpenedToday() >= InpMaxTradesDay) { Print("PipSizeBot: max trades for today reached."); return; }

   double pip = PipSize();
   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double spreadPips = (ask - bid) / pip;
   if(spreadPips > InpMaxSpreadPips) { PrintFormat("PipSizeBot: spread %.1f pips too wide, skipped.", spreadPips); return; }

   double stopPips = MathMax(InpMinStopPips, a[0] * InpATRMult / pip);
   stopPips = MathRound(stopPips * 10.0) / 10.0;
   if(stopPips > InpMaxStopPips) { PrintFormat("PipSizeBot: stop %.1f pips wider than max, skipped.", stopPips); return; }

   double stopsLevel = (double)SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) * _Point;
   if(stopPips * pip <= stopsLevel) { Print("PipSizeBot: stop inside broker stop level, skipped."); return; }

   double riskPct   = MathMin(InpRiskPct, InpMaxRiskPct);
   double riskMoney = AccountInfoDouble(ACCOUNT_BALANCE) * riskPct / 100.0;
   ENUM_ORDER_TYPE type = longSig ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
   double entry = longSig ? ask : bid;
   double dist  = stopPips * pip;
   double sl = NormalizeDouble(longSig ? entry - dist : entry + dist, _Digits);
   double tp = NormalizeDouble(longSig ? entry + dist * InpRR : entry - dist * InpRR, _Digits);

   double lots = LotsForRisk(type, entry, sl, riskMoney);
   if(lots <= 0.0) { Print("PipSizeBot: lot size below broker minimum for this risk, skipped."); return; }

   bool ok = longSig ? trade.Buy(lots, _Symbol, 0.0, sl, tp, InpComment)
                     : trade.Sell(lots, _Symbol, 0.0, sl, tp, InpComment);
   if(ok && (trade.ResultRetcode() == TRADE_RETCODE_DONE || trade.ResultRetcode() == TRADE_RETCODE_PLACED))
      PrintFormat("PipSizeBot: %s %.2f lots, stop %.1f pips, target %.1f pips, planned risk %.2f %s.",
                  longSig ? "BUY" : "SELL", lots, stopPips, stopPips * InpRR, riskMoney, AccountInfoString(ACCOUNT_CURRENCY));
   else
      PrintFormat("PipSizeBot: order failed (%d) %s", trade.ResultRetcode(), trade.ResultComment());
  }
//+------------------------------------------------------------------+
