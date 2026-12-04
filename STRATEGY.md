# STRATEGY.md — Donchian-FB

## The bot in one paragraph

Donchian-FB trades ETH, SOL and RAY against BTC on 15-minute candles. It
buys an asset only when its close breaks 1% above the highest close of the
previous 20 candles (33% of total holdings per asset, at most three
positions), sells the whole position when its close falls below the lowest
close of the previous 20 candles, and — so the entry always has at least one
filled trade — if it still holds nothing anywhere by step 240 of 288, it
buys 20% of the asset with the best 24-step return. That is the whole
strategy: one entry rule, one exit rule, one eligibility fallback.

## Why this shape

The practice window (1–4 Dec) is a single macro event: BTC fell 11.4% in
USD while ETH/SOL/RAY fell only 3–5%, so alts gained 7–9.6% in BTC terms
and 170 of 189 practice entries scored above 1.0. The practice board
therefore measures which bot happened to be long during one rally, not
skill — and the final window (11–14 Dec) is future data in an unknown
regime. So this bot is picked for its worst regime, not its practice score:

| Regime (built from the same practice data) | Donchian-FB |
|---|---|
| Practice window (FULL) | 1.0449 (final 1.0656, DD 1.95%, 3 trades) |
| Time-reversed (rally comes early) | 0.9970 (1 trade) |
| Returns inverted (alts fall vs BTC) | 0.9953 (2 trades) |
| Shuffled returns, mean of 3 seeds | 0.9862 |
| Worst 12-hour window | 0.9910 |

Worst measured regime: 0.986 — no tested regime loses more than ~1.4%.
The backup design (SMA-192 with a 2% hysteresis exit) scores higher on
practice (1.0641) but falls to 0.9259 when the move is inverted; dip-buy
and hold scores 1.0751 on practice but 0.8418 inverted. In a falling
market Donchian-FB simply does not trade, because there is no breakout —
and not trading is the best defence there.

Two findings drove the design:

1. **The exit matters more than the entry.** A no-exit SMA-192 scores
   0.8141 when the practice move is inverted; adding a 2% exit lifts it
   to 0.9259. A breakout that never exits is a bet the trend never
   reverses within 72 hours.
2. **Fees punish frequency.** Every trade pays 0.3% and fills at the next
   candle's open. The kit momentum baseline makes 440 trades and scores
   0.6209. This bot makes at most a handful of trades per window.

## The rules, exactly

- **Entry:** `close > 1.01 × max(close of previous 20 candles)` and not
  already holding that asset → `buy 33`. Compared as exact integers
  (`close × 100 > max × 101`), never floats.
- **Exit:** `close < min(close of previous 20 candles)` and holding that
  asset → `sell 100` (the whole position).
- **Fallback (eligibility):** from step 240, if no position is held
  anywhere and no order is pending anywhere, buy 20% of the asset with
  the best 24-step return (`close[-1] / close[-25] − 1`, compared by exact
  cross-multiplication), decided on that asset's own line, once per run.
  An entry with no filled trade ranks below every entry that traded and
  takes no prize, so the fallback buys eligibility for about 0.3–0.5% of
  score.
- **Fills:** an order decided on an asset's line fills at the open of
  that asset's next candle. The bot marks a position held only when the
  asset's next line closes at exactly `t + 15 minutes`; a later line
  means the order was rejected (no candle) and nothing changed.
- **Determinism:** no clock, no randomness, no network, no file reads,
  no stderr output. All price comparisons use BigInt. Two runs on the
  same candles give byte-identical answers.

## What it does not do

- No dip-buying: buying dips in a falling market, then exiting and
  re-buying the dip, scores 0.66 when the practice move is inverted.
- No leverage, no shorting, no high-frequency trading, no fitting to
  the practice window's single rally. The parameters (20 candles, 1%,
  33%, step 240, 20%) are the design's own round numbers, not values
  tuned to maximise the practice score.
