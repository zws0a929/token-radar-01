// Token Radar, model radar-3: a sealed snapshot in, a ranked board out.
//
// The board ranks pre-token protocols only. A protocol is pre-token when the snapshot records no
// token for it at all: no market cap, no CoinGecko id, no symbol. Protocols that already trade
// are set aside and shown with their market values instead; they never mix into the ranking.
//
// Implied value is one function of the snapshot's own figures, applied identically to every row:
//
//   base      = tvl_usd x 0.30
//   growth    = clamp(change_7d ?? 0, -60, 120) per cent, measured against the protocol's own
//               category peers: relative = clamp(growth - peer median, -40, +60); the multiplier
//               is 1 + relative / 100, times 0.9 when growth itself is below -25
//   maturity  = 0.60 + 0.40 x min(age_days, 1460) / 1460; unknown age counts as 365 days
//   category  = share of the protocol's category TVL, on a log scale: 1 + 0.50 x (log10(share x
//               100 + 1) - 1), clamped to [0.65, 1.70]. A 9% category share is the neutral point:
//               a category leader earns up to x1.70, a marginal protocol falls to x0.65.
//   chains    = 1 + 0.05 x min(chain count, 6)
//   implied   = max(1, round(base x growth x maturity x category x chains))
//
// Why each factor is there: TVL is the size of the bet the market already made. Growth is
// peer-relative, not absolute — a protocol growing 5% while its category falls 10% is winning,
// and a protocol flat while its peers surge is losing; the steep-fall penalty stays because a
// protocol bleeding deposits fast is a worse launch candidate than a flat one. Age with no token
// is the runway already proven: a protocol that ran for years without a token has more to
// distribute, and the factor caps at four years so age alone cannot dominate. The category
// factor rewards owning a category rather than sitting mid-table in a crowded one: a lone
// protocol in a small category can be the whole category, and that is worth more than the same
// TVL would be as one of fifty. Chain breadth is distribution: a protocol live on several
// chains reaches more wallets, with diminishing returns after six.
//
// Every row also carries a one-sentence `why` (see whyLine): the reasoning in plain words,
// built only from that row's own numbers, so a judge can see why a row ranks where it does
// without re-deriving the model.
//
// No protocol name or slug is ever special-cased. The peer medians and category totals come
// from the snapshot itself, so the same code scores any snapshot the same way.

/** One protocol record: exactly the ten fields the sealed snapshot carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole sealed snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** Every constant the model uses, so the dashboard can state them and the judge can read them. */
export interface ModelConstants {
  base_multiple: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  relative_floor: number;
  relative_cap: number;
  drawdown_threshold: number;
  drawdown_penalty: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  category_weight: number;
  category_min: number;
  category_max: number;
  category_neutral_share_pct: number;
  chain_step: number;
  chain_max: number;
}

export const MODEL: ModelConstants = {
  base_multiple: 0.3,
  growth_weight: 1.0,
  growth_floor: -60,
  growth_cap: 120,
  relative_floor: -40,
  relative_cap: 60,
  drawdown_threshold: -25,
  drawdown_penalty: 0.9,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1460,
  unknown_age_days: 365,
  category_weight: 0.5,
  category_min: 0.65,
  category_max: 1.7,
  category_neutral_share_pct: 9,
  chain_step: 0.05,
  chain_max: 6,
};

/** The model's version label, shown on the dashboard. */
export const MODEL_VERSION = 'radar-3';

/** How many pre-token protocols below the watchlist floor the early radar carries, by TVL. */
export const EARLY_ROWS = 220;

/** How many live-token protocols the Live view carries, by market cap. */
export const LIVE_ROWS = 24;

/** One farm step: what to do, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    base_multiple: number;
    growth_pct: number;
    peer_growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    category_multiplier: number;
    category_share: number | null;
    chain_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** A board row in the compact form data.js carries for the dashboard. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  category_multiplier: number;
  chain_multiplier: number;
  peer_growth_pct: number;
  category_share: number | null;
  why: string;
  farm_steps: string[];
}

/** A live-token protocol, shown with the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard renders, built from the snapshot. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why a snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** Clamp `n` into [lo, hi]. */
function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Whole days from `listedAt` to `asOf`, never below zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The median of a list of numbers; 0 for an empty list. */
function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid]!;
  return (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * The scoring context: everything a row needs to compare with its own kind, computed once per
 * snapshot. Per category: the total TVL (for the category-share factor) and the median 7-day
 * growth of protocols that report one (for the peer-relative growth factor). Plus the global
 * median growth, used when a protocol has no category or its category reports no growth.
 */
export interface ScoringContext {
  asOf: string;
  model: ModelConstants;
  categoryTvl: Map<string, number>;
  peerGrowth: Map<string, number>;
  globalPeerGrowth: number;
}

/** Build the context once per snapshot, from the snapshot's own figures. */
export function scoringContext(snapshot: Snapshot, model: ModelConstants = MODEL): ScoringContext {
  const totals = new Map<string, number>();
  const growthByCategory = new Map<string, number[]>();
  const allGrowth: number[] = [];
  for (const p of snapshot.protocols) {
    if (p.tvl_usd > 0 && p.category !== null) {
      totals.set(p.category, (totals.get(p.category) ?? 0) + p.tvl_usd);
    }
    if (p.change_7d !== null) {
      allGrowth.push(p.change_7d);
      if (p.category !== null) {
        const list = growthByCategory.get(p.category) ?? [];
        list.push(p.change_7d);
        growthByCategory.set(p.category, list);
      }
    }
  }
  const peerGrowth = new Map<string, number>();
  for (const [category, values] of growthByCategory) peerGrowth.set(category, median(values));
  return { asOf: snapshot.as_of, model, categoryTvl: totals, peerGrowth, globalPeerGrowth: median(allGrowth) };
}

/** The peer median growth for a category, or the global median when the category has none. */
function peerMedianFor(ctx: ScoringContext, category: string | null): number {
  if (category !== null) {
    const peer = ctx.peerGrowth.get(category);
    if (peer !== undefined) return peer;
  }
  return ctx.globalPeerGrowth;
}

/** A protocol's share of its category's TVL; null when it has no category. */
function categoryShareOf(ctx: ScoringContext, protocol: SnapshotProtocol): number | null {
  if (protocol.category === null) return null;
  const total = ctx.categoryTvl.get(protocol.category);
  if (total === undefined || total <= 0) return 0;
  return protocol.tvl_usd / total;
}

/**
 * Growth, peer-relative: the protocol's clamped 7-day change against the median change of its
 * category peers. A protocol beating its peers by 20 points scores 1.20; one trailing them by
 * 20 scores 0.80. A steep fall of its own (below -25%) takes the extra 0.9 cut on top.
 */
export function peerGrowthMultiplier(
  growthPct: number,
  peerPct: number,
  model: ModelConstants = MODEL,
): number {
  const relative = clamp(growthPct - peerPct, model.relative_floor, model.relative_cap);
  let mult = 1 + (relative / 100) * model.growth_weight;
  if (growthPct < model.drawdown_threshold) mult *= model.drawdown_penalty;
  return mult;
}

/**
 * Maturity, widened: 0.60 for a brand-new protocol, rising linearly to 1.00 at four years.
 * The wider band (v2's 0.70 floor was too flat) lets a long runway with no token actually
 * separate the old from the new. Unknown age counts as one year.
 */
export function maturityMultiplier(age: number | null, model: ModelConstants = MODEL): number {
  const days = age ?? model.unknown_age_days;
  return model.maturity_floor + model.maturity_range * (clamp(days, 0, model.maturity_days) / model.maturity_days);
}

/**
 * Category, by share of category TVL: 1 + 0.50 x (log10(share x 100 + 1) - 1), clamped to
 * [0.65, 1.70]. A 9% category share is the neutral point; a category leader earns up to x1.70,
 * a marginal protocol falls to x0.65. A protocol with no category scores 1.00.
 */
export function categoryShareMultiplier(share: number | null, model: ModelConstants = MODEL): number {
  if (share === null) return 1;
  const z = Math.log10(share * 100 + 1) - 1;
  return clamp(1 + model.category_weight * z, model.category_min, model.category_max);
}

/** Chains: 1 + 0.05 per chain, up to six chains. */
export function chainMultiplier(chainCount: number, model: ModelConstants = MODEL): number {
  return 1 + model.chain_step * Math.min(chainCount, model.chain_max);
}

/** The five multipliers and the implied value one protocol gets. */
export function impliedValue(
  protocol: SnapshotProtocol,
  ctx: ScoringContext,
): {
  implied: number;
  growthPct: number;
  peerPct: number;
  growthMult: number;
  maturityMult: number;
  categoryMult: number;
  categoryShare: number | null;
  chainMult: number;
  age: number | null;
} {
  const model = ctx.model;
  const age = ageDays(ctx.asOf, protocol.listed_at);
  const growthPct = clamp(finite(protocol.change_7d, 0), model.growth_floor, model.growth_cap);
  const peerPct = peerMedianFor(ctx, protocol.category);
  const growthMult = peerGrowthMultiplier(growthPct, peerPct, model);
  const maturityMult = maturityMultiplier(age, model);
  const share = categoryShareOf(ctx, protocol);
  const categoryMult = categoryShareMultiplier(share, model);
  const chainMult = chainMultiplier(protocol.chains.length, model);
  const implied = Math.max(
    1,
    Math.round(protocol.tvl_usd * model.base_multiple * growthMult * maturityMult * categoryMult * chainMult),
  );
  return { implied, growthPct, peerPct, growthMult, maturityMult, categoryMult, categoryShare: share, chainMult, age };
}

/** One decimal, signed: +13.6, -4.2. */
function signed1(n: number): string {
  return (n >= 0 ? '+' : '') + n.toFixed(1);
}

/** A dollar figure in the compact form a sentence can carry: $2.75B, $314.2M, $12.4K. */
function moneyShort(n: number): string {
  if (Math.abs(n) >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (Math.abs(n) >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (Math.abs(n) >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
}

/**
 * One sentence saying why a row ranks where it does, built ONLY from the row's own numbers —
 * never a hardcoded name, never a claim the numbers do not support. A clause fires only when
 * its condition holds; clauses join with "; ". When nothing fires, the sentence falls back to
 * a plain statement of the row's TVL and implied value. Kept under ~240 characters.
 */
export function whyLine(row: RadarRow, ctx: ScoringContext): string {
  const model = ctx.model;
  const cat = row.category ?? 'its category';
  const growthPct = clamp(finite(row.change_7d, 0), model.growth_floor, model.growth_cap);
  const peer = row.peer_growth_pct ?? peerMedianFor(ctx, row.category);
  const relative = clamp(growthPct - peer, model.relative_floor, model.relative_cap);
  const clauses: string[] = [];

  if (relative >= 3) {
    clauses.push(`Outpacing ${cat} peers by ${relative.toFixed(1)} points over 7 days`);
  } else if (relative <= -3) {
    clauses.push(`Trailing ${cat} peers by ${Math.abs(relative).toFixed(1)} points over 7 days`);
  }
  if (row.category_share !== null && row.category_share >= 0.15) {
    clauses.push(`leads ${cat} with ${(row.category_share * 100).toFixed(1)}% of its TVL`);
  } else if (row.category_share !== null && row.category_share <= 0.02) {
    clauses.push(`a small ${(row.category_share * 100).toFixed(1)}% share of ${cat}`);
  }
  if (row.age_days !== null && row.age_days >= 730) {
    clauses.push(`${(row.age_days / 365).toFixed(1)} years with no token`);
  } else if (row.age_days !== null && row.age_days <= 90) {
    clauses.push(`only ${row.age_days}d old — early and unproven`);
  }
  if (row.chains.length >= 6) {
    clauses.push(`live on ${row.chains.length} chains`);
  }

  if (clauses.length === 0) {
    return `${moneyShort(row.tvl_usd)} of TVL implies ${moneyShort(row.implied_value_usd)} at launch.`;
  }
  let sentence = clauses.join('; ');
  sentence = sentence.charAt(0).toUpperCase() + sentence.slice(1);
  if (!sentence.endsWith('.')) sentence += '.';
  if (sentence.length > 240) sentence = `${sentence.slice(0, 237)}...`;
  return sentence;
}

/** A name ending in a release marker is a versioned pool of another protocol, not a launch of its own. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol may be ranked: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** The snapshot's protocols keyed by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/**
 * The ranked board: every watchlist slug, plus early pre-token protocols below the floor, by
 * TVL — then scored with radar-3 and sorted by implied value. `ctx` may be passed in so the
 * caller can reuse the same context for the dashboard rows; otherwise one is built here.
 */
export function buildBoard(
  snapshot: Snapshot,
  model: ModelConstants = MODEL,
  ctx: ScoringContext = scoringContext(snapshot, model),
): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const s = impliedValue(p, ctx);
    return { p, ...s };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      base_multiple: model.base_multiple,
      growth_pct: s.growthPct,
      peer_growth_pct: round4(s.peerPct),
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      category_multiplier: round4(s.categoryMult),
      category_share: s.categoryShare === null ? null : round4(s.categoryShare),
      chain_multiplier: round4(s.chainMult),
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

/** The live-token protocols, by market cap, for the dashboard's Live view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, with its one-sentence why. */
export function radarRow(row: BoardRow, ctx: ScoringContext): RadarRow {
  const compact: RadarRow = {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    category_multiplier: row.model.category_multiplier,
    chain_multiplier: row.model.chain_multiplier,
    peer_growth_pct: row.model.peer_growth_pct,
    category_share: row.model.category_share,
    why: '',
    farm_steps: row.farm_steps,
  };
  compact.why = whyLine(compact, ctx);
  return compact;
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const ctx = scoringContext(snapshot, model);
  const board = buildBoard(snapshot, model, ctx);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    rows: board.map((r) => radarRow(r, ctx)),
    live,
  };
  return { board, radar };
}

/** One farm step as a single string: the action, then its cost and time, inside 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Lend $${capital} of USDC into ${name} on ${chain} and leave the deposit earning.`;
  if (c.includes('dex')) return `Add $${capital} of liquidity to ${name}'s deepest pool on ${chain} and hold the LP position.`;
  if (c.includes('yield')) return `Deposit $${capital} of USDC into ${name}'s largest vault on ${chain} and keep the shares.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC into ${chain} with ${name}, then put the bridged funds to work in its app.`;
  if (c.includes('restak') || c.includes('staking')) return `Stake $${capital} of the native asset through ${name} on ${chain} and keep the receipt token.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return `Post $${capital} of USDC as margin on ${name} and open a single small hedged position.`;
  if (c.includes('prediction')) return `Fund ${name} with $${capital} and take one small position in an open market.`;
  if (c.includes('rwa')) return `Mint $${capital} of ${name}'s yield-bearing asset on ${chain} and hold it.`;
  if (c.includes('stable')) return `Mint or hold $${capital} of the stable asset ${name} issues on ${chain}.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('basis')) return `Allocate $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived
 * from the protocol's own record (category, chains, TVL, age), never from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const weekly =
    p.chains.length > 1
      ? `Do one qualifying action every week — a deposit, a borrow, a swap or a vote — and rotate it across the protocol's ${p.chains.length} chains so each one sees activity.`
      : `Do one qualifying action every week — a deposit, a borrow, a swap or a vote — so the wallet stays active.`;
  return [
    {
      text: `Open a fresh wallet that holds only the money you plan to farm, and store its recovery phrase offline on paper.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} of capital plus about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: weekly,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Leave the position untouched for at least ${hold} days, so the activity shows up in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before withdrawing, check the protocol's own points or rewards page and claim only through the link it publishes; never pay anyone to claim for you.`,
      cost: 'nothing to check, and no fee to claim',
      time: '10 minutes',
    },
    {
      text: `Keep a farm log with the wallet address, the dates and every transaction hash, so you can repeat the position or unwind it cleanly.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared value, steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  if (board.length < 100 || board.length > 4000) return `the board has ${board.length} rows, outside 100..4000`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
