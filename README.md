# PipSize — Forex Position Sizer (EUR/USD, GBP/USD)

An installable, offline web app (PWA) for iPhone. There is no backend, login or API key, and your settings stay on your phone.

## Files
| File | Purpose |
|---|---|
| `index.html` | App screen, settings sheet, help sheet |
| `styles.css` | Dark trading-terminal design |
| `calc.js` | All maths (pure functions, unit-tested) |
| `app.js` | UI, validation, saving settings on the device |
| `sw.js` | Offline cache |
| `manifest.webmanifest`, `*.png`, `icon.svg` | Home Screen install |
| `tests/calc.test.js` | Audit suite (optional, not needed on GitHub) |

## Formulas
- Risk amount = balance × risk% ÷ 100
- Pip value per 1.00 lot = contract size × 0.0001 × (USD→account-currency rate). That is $10.00 on a USD account.
- Lot size = risk ÷ (stop pips × pip value [+ commission + spread × pip value, if "fit costs inside my risk budget" is on])
- The result is rounded **down** to the lot step and capped at the max lot. If it falls below the min lot, it shows **0.00**: it is never rounded up.
- TP pips = stop × R. Potential profit = lots × TP pips × pip value. The "net" column subtracts estimated costs.

## Free hosting (GitHub Pages, about 5 minutes)
1. Create a free account at github.com, then click **New repository** (for example `pipsize`), make it **Public**, and click **Create**.
2. Click **uploading an existing file**, drag in everything in this folder (keep the `icons` folder), and click **Commit changes**.
3. Go to **Settings → Pages**. Under *Build and deployment*, choose **Deploy from a branch**, then branch `main` and folder `/ (root)`. Click **Save**.
4. After about a minute your app is live at `https://<your-username>.github.io/pipsize/`.

Alternatives: Netlify Drop (app.netlify.com/drop: drag the folder in) or Cloudflare Pages. Any static host with HTTPS works. HTTPS is required for offline mode.

To publish an update, upload the changed files and bump `VERSION` in `sw.js`. The installed app picks up the new version on its next launch.

## Install on iPhone
1. Open your app's URL in **Safari**. Other browsers on iOS may not offer a proper install.
2. Tap **Share** (the square with an up arrow), then **Add to Home Screen**, then **Add**.
3. Launch it once from the Home Screen while online. After that it works with no connection.

## Before every trade (30 seconds)
1. Pick the broker account (FundedNext or FXTM). Each one has its own balance, currency, lot limits and costs.
2. Check the balance and the risk % (default 1%).
3. Pick EUR/USD or GBP/USD.
4. Measure your stop on TradingView in **pips** and type it in. (MT5 shows points: 10 points = 1 pip.)
5. Enter the big lot number as the MT5 volume. Tap the number to copy it.
6. If it shows **0.00**, your stop is too wide for your risk at the minimum lot. Don't round up.

## One-time setup per broker (⚙)
In MT5, open Market Watch, right-click EURUSD, and choose **Specification**. Copy across:
- Contract size, minimum volume, maximum volume and volume step
- Your account's commission per lot (enter the **round-turn** figure, i.e. open + close) and the typical spread for each pair

The defaults (100,000 contract, 0.01 / 50 / 0.01, zero costs) are placeholders, **not** verified FundedNext or FXTM specifications. Each broker's specs vary by account type.

For a non-USD account, enter today's USD→account-currency rate. You can also override the pip value directly.

## Risk notes
Planned risk is not a guaranteed maximum loss. Spread widening, commission, swap, slippage and price gaps can make the real loss larger. The app never suggests trades, direction or entries, and a 1:3–1:5 target does not guarantee profit.
