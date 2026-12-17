# dtrader-trend-meter

Realtime dashboard that scores the **XAUUSD** trend as Bullish or Bearish for a Vietnamese scalp trader. The page is in Vietnamese. The words Bullish, Bearish, EMA, MACD, Signal, Zero, and the timeframes M5, M15, and H1 stay in English.

The score uses only the last **closed** candle of each timeframe. A check at 17:03 ICT uses the candle that closed at 17:00. The candle that is still forming is never scored. Times are shown in ICT (`Asia/Ho_Chi_Minh`, UTC+7).

## Run locally

```bash
npm install
cp .env.example .env.local
npm test
npm run dev
```

Open http://localhost:3000. The meter loads on its own. It polls about every 10 seconds for a live price and refetches the score about 3 seconds after each M5 candle closes.

```bash
npm run build
npm start
```

## Environment variables

| Name | Required | Purpose |
| --- | --- | --- |
| `OANDA_API_TOKEN` | No | Score with OANDA `XAU_USD` **bid** candles, the same broker as the TradingView symbol `OANDA:XAUUSD`. |
| `OANDA_API_URL` | No | Defaults to `https://api-fxpractice.oanda.com`. Use `https://api-fxtrade.oanda.com` only with a live-account token. |
| `INGEST_SECRET` | No | Shared secret for `POST /api/readings`. When it is empty, that endpoint stays off. The dashboard does not need it. |

Get an OANDA practice token:

1. Create a free fxTrade Practice account at https://www.oanda.com/demo-account/.
2. In the account hub, open **Manage API Access** / **Personal Access Token**: https://www.oanda.com/account/tpa/personal_token.
3. Generate a token and set `OANDA_API_TOKEN` on the server. Do not put it in client code or commit it.

Without the token the app uses the free OKX gold index and shows a warning on the page. If both OKX and OANDA fail, the page says what is missing and the TradingView chart still loads.

Generate an ingest secret with `openssl rand -hex 24`.

## Data source and limits

**Default, no key: OKX public index `XAU-USD`.**

- Candles: `GET https://www.okx.com/api/v5/market/history-index-candles` for `5m`, `15m`, and `1H`.
- Live price: `GET https://www.okx.com/api/v5/market/index-tickers` (`idxPx`), refreshed on each poll.
- History pulled on a cold load: 400 M5 bars, 300 M15 bars, 400 H1 bars. That is enough for EMA 89 and MACD 12/26/9 to warm up. Confirmed candles only (`confirm = 1`) and any bar whose close time is still in the future are ignored.
- After the first load, closed candles are cached until the next M5 boundary. If the new candle is not confirmed yet, the cache lasts about 5 seconds and the next poll tries again.
- OKX's public market-data limit is about 20 requests per 2 seconds per IP. One dashboard stays under that. There is no SLA, and some cloud regions get HTTP 403. The error tells you to set `OANDA_API_TOKEN`.

This index is a spot-gold index, **not** OANDA's bid. They are different feeds, so the page price and the chart price are not guaranteed to match, and a gap can change which side of an EMA the close is on. On 17 Dec 2026 around 18:40 ICT they were very close: the OKX index on the page was about 3,676.6–3,676.7 while TradingView `OANDA:XAUUSD` was about 3,676.6 in the same minute (a few cents to roughly 15 cents). That is one sample, not a standing spread.

**Optional: OANDA v20, bid candles.**

- `GET /v3/instruments/XAU_USD/candles?price=B` for M5 (1000 bars), M15 (800), and H1 (500).
- Live price from the latest 5-second bid candle when that call works, otherwise the forming M5 close.
- Practice and live hosts serve the same `XAU_USD` quotes; the practice token uses virtual money. TradingView's `OANDA:XAUUSD` is the OANDA bid, so this source should sit within a few cents of the chart, plus the difference between the last **closed** candle (what we score) and the live candle (what the chart is drawing).
- A rejected token falls back to OKX and the banner says why.

EMA is the standard SMA-seeded EMA (`k = 2 / (period + 1)`), the same definition as TradingView `ta.ema`. MACD is EMA(12) − EMA(26), and Signal is an EMA(9) of that line. The first bars differ while the seed warms up. The fetched history is long enough that the latest closed candle is past that warmup.

## Scoring

Each timeframe scores six criteria on its last closed candle. Bullish adds, bearish subtracts the same amount. The base is ±100. Weights: M5 ×1.5 (±150), M15 ×1.2 (±120), H1 ×0.8 (±80). Total ±350. Percent = total / 350 × 100, rounded to an integer.

| Percent | Verdict |
| --- | --- |
| ≥ +60 | STRONG BULLISH |
| +30 to +59 | BULLISH |
| −29 to +29 | SIDEWAY |
| −30 to −59 | BEARISH |
| ≤ −60 | STRONG BEARISH |

Worked example: M5 `[+30,+10,+10,+10,+20,0] = +80 → +120`, M15 `[+10,+10,−10,+10,+30,+10] = +60 → +72`, H1 `[0,−10,−10,−10,−30,0] = −60 → −48`. Total `+144 / 350 = +41%` BULLISH.

Points are scaled by 10 so more criteria can be added later. Append an entry to `CRITERIA` in `src/engine/criteria.ts`. The base maximum and the percent denominator are computed from that list and from `WEIGHTS` in `src/engine/score.ts`.

The open rules panel on the page ("Quy tắc chấm điểm") is the full Vietnamese table.

## Realtime behavior

- The browser refetches `/api/dashboard` about every 10 seconds. That updates the live price.
- It also refetches with `?fresh=1` about 3 seconds after each 5-minute boundary, and again when the tab becomes visible.
- History is the last 24 M5 closes, recomputed from the candles each time, together with the M15 and H1 candles that were already closed at that moment. The line under the verdict compares the current percent with the previous one.

## Push readings from a bot

The meter does not read these. They are stored for a later bot (last 24, same candle close replaces the older row). On a long-running Node server they are written to `data/pushed-readings.json`. On Vercel the disk is ephemeral, so the file lives only as long as that instance does.

```bash
curl -X POST https://your-host/api/readings \
  -H "Authorization: Bearer $INGEST_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"candleClose":"2026-12-17T10:00:00.000Z","percent":41,"price":3672.2}'
```

`x-ingest-secret` is accepted as well. `GET /api/readings` with the same secret returns the stored rows.

## Chart

The embedded chart is TradingView's free Advanced Chart widget (`tv.js`), symbol `OANDA:XAUUSD`, dark theme, timezone `Asia/Ho_Chi_Minh`. It opens on 5 minutes. The M5 / M15 / H1 buttons reload it on 15 minutes or 1 hour. The widget is started with EMA 21, EMA 34, EMA 89 and MACD 12, 26, 9. Volume is hidden so the MACD pane is visible. On a narrow phone the widget's own OHLC legend is one long line and TradingView ellipsizes it; the EMA and MACD lines still render.

## Tests

```bash
npm test
```

The pure scoring module is covered for every criterion, including price crosses and MACD crosses, the worked example above, verdict boundaries, the 17:03 ICT closed-candle rule, and OKX/OANDA candle parsing.

## Deploy on Vercel

1. Push this repo to GitHub and import https://github.com/phidangnguyen/dtrader-trend-meter in the Vercel dashboard. Framework preset: Next.js. Root directory: the repo root.
2. Add `OANDA_API_TOKEN` and `INGEST_SECRET` only if you want them. Leave them empty to run on OKX.
3. Deploy. `src/app/api/dashboard/route.ts` sets `maxDuration = 60`. The Hobby plan caps a function at 10 seconds; a cold OKX load is a handful of small requests and normally finishes inside that. If the first request times out, open the page again (the instance is warm) or move the project to Pro.

The TradingView widget is loaded in the browser from `s3.tradingview.com`. It does not need a server key. Do not hide the TradingView attribution under the chart.
