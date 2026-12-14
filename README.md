# Token Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/zws0a929/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/zws0a929/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Entered in [make.fun's "Build the best token launch radar" bounty](https://make.fun/bounty/token-radar-01) ($1,325). Referral: https://make.fun/r/81228bnq

Token Radar ranks pre-token DeFi protocols by implied value, from a sealed DefiLlama snapshot
(758 protocols as of 2026-11-14). The board covers all 40 watchlist protocols — at least $50M of
TVL with no token on record — plus early pre-token protocols below that floor, and sets the
protocols that already trade aside in a separate Live view with their market values.

## How it scores

Implied value is one function of the snapshot figures, applied identically to every row
(model `radar-3`):

```
implied = round( tvl x 0.30 x growth x maturity x category x chains )
```

- **Size:** TVL times 0.30 — the bet the market already made.
- **Growth, vs peers:** seven-day TVL change, clamped to −60%..+120%, measured against the
  median change of the protocol's own category peers (relative change clamped to −40%..+60%);
  a fall past −25% takes an extra 10% cut.
- **Maturity:** age with no token, from 0.60 up to 1.00 over four years; unknown age counts as
  365 days.
- **Category share:** share of the category's TVL on a log scale, 0.65..1.70 — a 9% share is
  neutral, a category leader earns up to x1.70 and a marginal protocol falls to x0.65.
- **Chains:** one plus 0.05 per chain, up to six chains.

Every board row also carries a one-sentence `why`, built only from that row's own numbers, so
the reasoning behind each rank is legible at a glance.

Every board row also carries a six-step farm plan derived from its category, chains, TVL and age,
with concrete costs and times. The dashboard explains the model in plain words, is sortable and
filterable, and opens any protocol at `#detail=<slug>`.

## Dashboard tools

- **Filters:** search (`/` focuses it), category, and chain — every chain on the board with its
  row count (`#chain=Ethereum`).
- **Pin & compare:** pin up to four rows (`#pins=<slug>,<slug>`) to line them up side by side —
  rank, implied value, TVL, 7d change, age, category, chains, all four multipliers and the
  `why` line.
- **CSV export:** downloads the currently filtered, currently sorted board as CSV, built in-page.
- **Live model sandbox:** sliders for the base multiple and the growth / maturity / category /
  chain weights recompute every row in-page from its stored multipliers
  (`implied' = tvl x base' x growth^wg x maturity^wm x category^wc x chains^wch`) and re-rank
  the board live, with the shipped rank kept under each sandbox rank and a one-click reset.
  At the shipped settings the board is exactly the published ranking — the sandbox is the proof
  no row is hard-coded. Open it with `#sandbox=1`, or pre-weighted, e.g. `#sandbox=0.45,1.6,0.6,1.2,1`.
- **Detail tabs:** each protocol opens with Overview / Model / Farm plan tabs
  (`#detail=<slug>&view=model`).

## Run it

Node 22, standard library only — no install step.

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts --input <path to snapshot.json or its directory>
```

That writes `out/board.json`, `out/data.js`, `out/dashboard/`, `out/screenshots/` and
`out/dossier.json` (written last, via the vendored make.fun library). Two runs write
byte-identical bytes. In the grader's container the input lives at `/input/snapshot.json` and
the output at `/output`.

## Layout

- `main.ts` — reads the snapshot, builds the board, writes the outputs.
- `lib/model.ts` — the scoring model, the board builder and the farm plans.
- `dashboard/` — the static page: `index.html`, `app.css`, `app.js`.
- `screenshots/` — renders of the dashboard: the board, a detail view, a filtered view.
- `vendor/makefun-board.ts` — make.fun's dossier library, shipped as-is.

## Notes

- Implied value is a model, not a price and not investment advice.
- The snapshot is sealed: every run and the grade read the same bytes.
- The board ranks pre-token protocols only. A protocol counts as pre-token when the snapshot
  records no market cap, no CoinGecko id and no symbol for it.

<sub>Entered on [make.fun](https://make.fun/?ref=81228bnq&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
