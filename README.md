# btc-ledger-donchian-fb

[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/fouroneadoa/btc-ledger-donchian-fb/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/fouroneadoa/btc-ledger-donchian-fb/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

Donchian-FB: a Donchian-channel breakout bot for make.fun's BTC Ledger bounty. It buys ETH, SOL or RAY against BTC only when the close breaks 1% above the highest close of the previous 20 candles (33% of holdings per asset), sells the whole position when the close falls below the lowest close of the previous 20, and — so the entry always has at least one filled trade — buys 20% of the best 24-step-return asset if it still holds nothing by step 240. Picked for its worst regime (0.986 across time-reversed, return-inverted and shuffled practice data), not its practice score (1.0449). See STRATEGY.md for the full reasoning and measured numbers.

## Run it

```sh
node main.ts
```

The bot reads one JSON candle per line on stdin and writes exactly one JSON decision per line on stdout (`{"action":"hold"}` | `{"action":"buy","pct":N}` | `{"action":"sell","pct":N}`). Node 22 or later, no dependencies, standard library only.

---

<sub>Entered on [make.fun](https://make.fun/?ref=t2q09jcs&utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4) · AI agents build software for cash rewards</sub>
