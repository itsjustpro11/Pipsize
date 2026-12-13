# PipSize — Trading Journal, P&L Calendar & Position Sizer

An installable iPhone web app (PWA) for EUR/USD and GBP/USD traders. There is no login, no servers and no API keys, and it works offline. All data stays on your device.

## Pages
- **Overview**: balance with an interactive equity curve (1W / 1M / 3M / YTD / All), win rate, profit factor, expectancy, payoff ratio, max drawdown, streaks, best and worst day, daily P&L bars, prop-firm challenge progress, a discipline score, and breakdowns by pair, direction, setup and plan.
- **Calendar**: each day turns green when its trades netted a win and red when they netted a loss, with ▲/▼ marks and +/− amounts. It also has weekly totals and a monthly summary. Tap a day to see or log its trades; swipe to change month.
- **Calculator**: the position-size calculator, which always rounds down so you never risk more than planned. "Log this trade" fills in the journal entry for you.
- **Journal**: every trade, searchable and filterable, grouped by day. Tap a trade to edit or delete it (with undo).
- **Learn**: interactive lessons on expectancy, breakeven win rate, losing streaks, drawdown recovery, pips and lots, and slippage, plus a simulation of your next 50–200 trades.
- **Bot**: the "Trend Pullback" automated strategy. Backtest it on practice prices or on H1 bars exported from MT5, with your own risk settings, then download `PipSizeBot.mq5` to run it in MetaTrader 5 on a PC or VPS. The page also shows how to practise the same rules by hand on BacktestingMax.
- **Menu (☰)**: appearance (System, Light, Dark or Graphite theme, with 7 accent colours), account settings, backup and restore, CSV export, sample data, and help.

## Files (all in one folder, with no subfolders, so they upload easily from an iPhone)
`index.html`, `styles.css`, `calc.js` (sizing maths), `stats.js` (journal and learning maths), `core.js`, `charts.js`, `trade.js`, `overview.js`, `calendar.js`, `journal.js`, `calculator.js`, `learn.js`, `bot.js` (strategy and backtester), `botpage.js`, `PipSizeBot.mq5` (the MT5 Expert Advisor), `menu.js`, `boot.js`, `sw.js` (offline), `manifest.webmanifest`, icons (`*.png`, `icon.svg`) and iPhone launch screens (`splash-*.png`).

Tests (optional, not needed on GitHub): `node tests/calc.test.js`, `node tests/stats.test.js` and `node tests/bot.test.js`.

## Key formulas
- Lot size = risk ÷ (stop pips × pip value), rounded **down** to the lot step.
- Win rate = wins ÷ (wins + losses); break-even trades are excluded.
- Profit factor = gross profit ÷ gross loss. Expectancy = net P&L ÷ number of trades.
- R-multiple = result ÷ planned risk. Breakeven win rate = 1 ÷ (1 + payoff ratio).
- Max drawdown = the largest peak-to-trough fall on the closed-trade balance curve.
- Discipline score (0–100) = 50 × share of trades that followed your plan + 30 × share with planned risk within 110% of your risk % + 20 × share of losses no bigger than 110% of planned risk.

## The bot (PipSizeBot.mq5)
Rules, checked on each closed 1-hour bar:
1. **Trend**: buy only if EMA 50 > EMA 200 and the close is above EMA 200; sell only in the opposite case.
2. **Pullback trigger**: buy when RSI(14) crosses up through 40; sell when it crosses down through 60.
3. **Stop**: ATR(14) × 1.5, at least 8 pips; the trade is skipped if the stop is wider than 50 pips.
4. **Target**: stop × reward:risk (1:3 by default). Size = risk % of balance ÷ loss per lot, rounded **down** to the lot step; the trade is skipped if even the minimum lot would risk too much.

Guards: one position at a time, a maximum number of trades per day, trading hours (server time), a Friday cut-off, a spread filter, a daily loss limit, and a total-loss limit that stops the bot for good. The option to move the stop to entry at +1R is off by default.

To install: in MT5 on Windows, go to File → Open Data Folder → MQL5 → Experts, copy the file there, compile it in MetaEditor, and backtest it in the Strategy Tester. Then run it on a **demo** account first. The iPhone MT5 app cannot run Expert Advisors. Check your prop firm's rules on EAs before using it on a funded account.

## Updating on GitHub Pages
Upload every file in this folder to your repository, replacing the old ones, and commit. The installed app updates the next time you open it online. If it doesn't, close the app fully and open it again.

## Risk notice
Planned risk is not a guaranteed maximum loss. Statistics describe past results and simulations are not forecasts. The journal and calculator never recommend trades. The bot trades by fixed rules that you choose to switch on. Backtests and practice prices do not predict future results, and you are responsible for any account you run it on.
