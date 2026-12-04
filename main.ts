// Donchian-FB: a Donchian-channel breakout bot for btc-ledger/v1.
//
// What it does, in one line: it buys an asset only when its close breaks
// 1% above the highest close of the previous 20 candles, sells it all when
// its close falls below the lowest close of the previous 20, and — so the
// entry always has at least one filled trade — if it still holds nothing
// anywhere by step 240 it buys 20% of the asset with the best 24-step return.
//
// Why this shape (measured on the practice window and on synthetic regimes
// built from it; the practice board itself is one macro event, not skill):
//   - The practice window (01-04 Dec) is a single BTC -11% USD move, so
//     every "buy alts and hold" bot scores > 1.0. The final window (11-14 Dec)
//     is future data in an unknown regime, so the bot is picked for its
//     WORST regime, not its practice score: Donchian-FB's worst measured
//     regime is 0.986 (shuffled), versus 0.926 for the SMA-192 backup and
//     0.842 for dip-buy-and-hold. In a falling market it simply does not
//     trade (no breakout, no position), which is the best defence there.
//   - The exit matters more than the entry: a no-exit SMA-192 scores 0.814
//     when the practice move is inverted; with an exit it scores 0.926.
//   - Fees are 0.3% per trade and fills happen at the NEXT candle's open,
//     so high-frequency trading dies (the kit momentum baseline: 440 trades,
//     score 0.62). This bot makes at most a handful of trades per window.
//
// Exact arithmetic only: every price comparison is done with BigInt, never
// with floats, so two runs on the same candles give byte-identical answers.
// No clock, no randomness, no network, no file reads, no stderr output.
//
// The protocol (agent-fun/btc-ledger/v1), one JSON object per line each way:
//   - In: {"asset":"ETH","t":<close ms>,"open":"…","high":"…","low":"…",
//          "close":"…","volume":"0"} — prices are decimal integer strings
//     in pBTC per whole unit, one line per asset per 15-minute step in the
//     order ETH, SOL, RAY.
//   - Out: {"action":"hold"} | {"action":"buy","pct":N} | {"action":"sell","pct":N}
//     (N a whole number 20 to 100). Any other answer counts as a hold.
//   - An order decided on an asset's line fills at the open of that asset's
//     next candle, so when the asset's next line closes at exactly
//     t + 15 minutes the order filled. A later line means the order was
//     rejected (no candle) and nothing changed.

const STEP_MS = 15 * 60_000;
const N = 20; // Donchian window: the previous 20 closes
const BUY_PCT = 33; // buy 33% of total holdings per asset (at most 3 positions)
const SELL_PCT = 100; // sell the whole position on a breakdown
const FB_STEP = 240; // eligibility fallback starts at step 240 of 288
const FB_PCT = 20; // fallback buys 20% of the best 24-step-return asset
const FB_LOOKBACK = 24; // fallback compares close[-1] against close[-25]
const ASSETS = ['ETH', 'SOL', 'RAY'] as const;
const HOLD = { action: 'hold' } as const;

/** One asset's view: its closes so far, whether it holds some, and the order decided on its last line (null: none). */
interface AssetView {
  closes: bigint[];
  held: boolean;
  pending: { side: 'buy' | 'sell'; t: number } | null;
}

const views = new Map<string, AssetView>();

/** Step index of the line being answered (0-based; one step = one distinct close time t). */
let lastT: number | null = null;
let stepIndex = -1;

/** The eligibility fallback fires at most once per run. */
let fbDone = false;

/**
 * Every line of stdin, split on "\n" alone and decoded as UTF-8: a "\r" stays inside its line (the replay never sends
 * one), an empty line is a line, and a last line with no newline is yielded too. Each is answered before the next is
 * read on.
 */
async function* stdinLines(): AsyncGenerator<string> {
  let rest: Buffer = Buffer.alloc(0);
  for await (const chunk of process.stdin as AsyncIterable<Buffer>) {
    rest = rest.length === 0 ? chunk : Buffer.concat([rest, chunk]);
    for (let nl = rest.indexOf(0x0a); nl !== -1; nl = rest.indexOf(0x0a)) {
      yield rest.subarray(0, nl).toString('utf8');
      rest = rest.subarray(nl + 1);
    }
  }
  if (rest.length > 0) yield rest.toString('utf8');
}

/**
 * The decision for one candle line. A line it cannot read (never sent by the replay: not JSON, a price that is not a
 * U64 decimal of at most 20 digits) is answered hold, so it stays in lockstep whatever comes.
 *
 * Entry: close > 1.01 * max(previous 20 closes), compared as exact integers (close * 100 > max * 101), and not held.
 * Exit:  close < min(previous 20 closes) and held — sell 100% (the whole position).
 * Fallback: from step 240, if it holds nothing anywhere and has no order pending anywhere, buy 20% of the asset with
 * the best 24-step return (close[-1] / close[-25] - 1, compared by exact cross-multiplication so no float is ever
 * involved), decided on that asset's own line. An entry with no filled trade ranks below every entry that traded and
 * takes no prize, so the fallback buys eligibility for about 0.3-0.5% of score.
 */
function decide(line: string): object {
  let c: { asset?: unknown; t?: unknown; open?: unknown; close?: unknown };
  try {
    c = JSON.parse(line);
  } catch {
    return HOLD;
  }
  if (c === null || typeof c !== 'object') return HOLD;
  const { asset, t, open, close } = c;
  if (typeof asset !== 'string' || !Number.isSafeInteger(t) || typeof open !== 'string' || typeof close !== 'string' || !/^[0-9]{1,20}$/.test(open) || !/^[0-9]{1,20}$/.test(close)) return HOLD;
  let v = views.get(asset);
  if (v === undefined) views.set(asset, (v = { closes: [], held: false, pending: null }));
  // A new close time means a new step.
  if (lastT === null || (t as number) !== lastT) {
    stepIndex += 1;
    lastT = t as number;
  }
  // The order decided on this asset's previous line filled at this candle's open only when this is the very next step.
  if (v.pending !== null && (t as number) === v.pending.t + STEP_MS) v.held = v.pending.side === 'buy';
  v.pending = null;
  const k = BigInt(close);
  v.closes.push(k);
  const cs = v.closes;
  if (cs.length <= N) return HOLD;
  const prev = cs.slice(-N - 1, -1); // the 20 closes before this one
  let hi = prev[0];
  let lo = prev[0];
  for (const p of prev) {
    if (p > hi) hi = p;
    if (p < lo) lo = p;
  }
  if (k * 100n > hi * 101n && !v.held) {
    v.pending = { side: 'buy', t: t as number };
    return { action: 'buy', pct: BUY_PCT };
  }
  if (k < lo && v.held) {
    v.pending = { side: 'sell', t: t as number };
    return { action: 'sell', pct: SELL_PCT };
  }
  // Eligibility fallback: nothing held anywhere, nothing pending anywhere, late window, fires once.
  if (!fbDone && stepIndex >= FB_STEP) {
    let anyHeld = false;
    let anyPending = false;
    for (const w of views.values()) {
      if (w.held) anyHeld = true;
      if (w.pending !== null) anyPending = true;
    }
    if (!anyHeld && !anyPending) {
      // Best 24-step return among assets with enough history, in ETH, SOL, RAY order; a strict win replaces the best,
      // so a tie keeps the earlier asset.
      let best: string | null = null;
      let bestNum = 0n;
      let bestDen = 1n;
      for (const a of ASSETS) {
        const w = views.get(a);
        if (w === undefined || w.closes.length <= FB_LOOKBACK) continue;
        const num = w.closes[w.closes.length - 1];
        const den = w.closes[w.closes.length - 1 - FB_LOOKBACK];
        if (best === null || num * bestDen > bestNum * den) {
          best = a;
          bestNum = num;
          bestDen = den;
        }
      }
      if (best !== null && best === asset) {
        fbDone = true;
        v.pending = { side: 'buy', t: t as number };
        return { action: 'buy', pct: FB_PCT };
      }
    }
  }
  return HOLD;
}

for await (const line of stdinLines()) {
  // Wait for the pipe to take the answer before reading on: one line out per line in, in lockstep.
  if (!process.stdout.write(`${JSON.stringify(decide(line))}\n`)) await new Promise<void>((resolve) => process.stdout.once('drain', resolve));
}
