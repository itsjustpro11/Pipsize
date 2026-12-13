# PipSize — Trading Journal, P&L Calendar & Position Sizer

An installable iPhone web app (PWA) for EUR/USD and GBP/USD traders. There is no login, no servers and no API keys, and it works offline. All data stays on your device.

## Pages
- **Overview**: balance with an interactive equity curve (1W / 1M / 3M / YTD / All), win rate, profit factor, expectancy, payoff ratio, max drawdown, streaks, best and worst day, daily P&L bars, prop-firm challenge progress, a discipline score, and breakdowns by pair, direction, setup and plan.
- **Calendar**: each day turns green when its trades netted a win and red when they netted a loss, with ▲/▼ marks and +/− amounts. It also has weekly totals and a monthly summary. Tap a day to see or log its trades; swipe to change month.
- **Calculator**: the position-size calculator, which always rounds down so you never risk more than planned. "Log this trade" fills in the journal entry for you.
- **Journal**: every trade, searchable and filterable, grouped by day. Tap a trade to edit or delete it (with undo).
- **Learn**: interactive lessons on expectancy, breakeven win rate, losing streaks, drawdown recovery, pips and lots, and slippage, plus a simulation of your next 50–200 trades.
- **Menu (☰)**: appearance (System, Light, Dark or Graphite theme, with 7 accent colours), account settings, backup and restore, CSV export, sample data, and help.

## Files (all in one folder, with no subfolders, so they upload easily from an iPhone)
`index.html`, `styles.css`, `calc.js` (sizing maths), `stats.js` (journal and learning maths), `core.js`, `charts.js`, `trade.js`, `overview.js`, `calendar.js`, `journal.js`, `calculator.js`, `learn.js`, `menu.js`, `boot.js`, `sw.js` (offline), `manifest.webmanifest`, icons (`*.png`, `icon.svg`) and iPhone launch screens (`splash-*.png`).

Tests (optional, not needed on GitHub): `node tests/calc.test.js` and `node tests/stats.test.js`.

## Key formulas
- Lot size = risk ÷ (stop pips × pip value), rounded **down** to the lot step.
- Win rate = wins ÷ (wins + losses); break-even trades are excluded.
- Profit factor = gross profit ÷ gross loss. Expectancy = net P&L ÷ number of trades.
- R-multiple = result ÷ planned risk. Breakeven win rate = 1 ÷ (1 + payoff ratio).
- Max drawdown = the largest peak-to-trough fall on the closed-trade balance curve.
- Discipline score (0–100) = 50 × share of trades that followed your plan + 30 × share with planned risk within 110% of your risk % + 20 × share of losses no bigger than 110% of planned risk.

## Updating on GitHub Pages
Upload every file in this folder to your repository, replacing the old ones, and commit. The installed app updates the next time you open it online. If it doesn't, close the app fully and open it again.

## Risk notice
Planned risk is not a guaranteed maximum loss. Statistics describe past results and simulations are not forecasts. PipSize never recommends trades or direction.
