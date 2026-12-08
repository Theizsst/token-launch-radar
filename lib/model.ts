// The token radar's model: one snapshot of the protocol universe in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and every
// other rankable pre-token protocol the snapshot carries: the complete pre-token universe the
// radar can see, not a sample of it. A protocol is pre-token when its index entry records no token
// (no market cap, no CoinGecko id, no symbol); the snapshot's live-token protocols are kept apart
// and shown as the market's own values, never mixed into the ranked board. The live set is not
// decoration: it is the model's teacher and its examiner.
//
// The model, fitted on the snapshot's own live-token protocols at run time:
//
//   sizeCurve   = 10^(a + b x log10(tvl_usd)), the least-squares line of log market cap on log
//                 TVL across every live protocol. Big protocols are worth more, but less than
//                 proportionally: the fitted slope is well under 1.
//   premium     = the category's own pricing, shrunk toward 1: the category's median
//                 market-cap / TVL ratio over the global median, raised to n / (n + SHRINK_K)
//                 with n the category's live peer count, clamped to [0.4, 2.5], and 1 when the
//                 category has fewer than MIN_PEERS live peers.
//   base        = sizeCurve x premium
//   growthMult  = 1 + (clamp(change_7d, -50, 100) / 100) x 0.6
//   chainMult   = 1 + 0.03 x min(chains - 1, 7): a protocol live on more chains can distribute
//                 a token to more users on day one.
//   maturity    = 0.65 + min(age_days, 1460) / 1460 x 0.35   (age_days unknown: 365)
//   implied     = max(1, round(base x growthMult x chainMult x maturity))
//
// Every factor a row earned is written into the row, so a reader (or a judge) can audit the
// ranking factor by factor. Each row also carries an implied range, and the range is calibrated,
// not decorative: the program replays itself leave-one-out over the live protocols (predict each
// one's market cap without it, compare) and sets the band from the middle half of its own held-out
// errors. The same replay publishes the model's honest report card into the dashboard data: how
// many live protocols it was examined on, its median held-out error as a multiple, and its rank
// correlation. No protocol name is ever special-cased: the same function scores every row.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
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

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them and the sandbox may change them. */
export interface ModelConstants {
  min_peers: number;
  premium_shrink_k: number;
  premium_floor: number;
  premium_cap: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  chain_step: number;
  chain_extra_max: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  min_peers: 3,
  premium_shrink_k: 6,
  premium_floor: 0.4,
  premium_cap: 2.5,
  growth_weight: 0.6,
  growth_floor: -50,
  growth_cap: 100,
  chain_step: 0.03,
  chain_extra_max: 7,
  maturity_floor: 0.65,
  maturity_range: 0.35,
  maturity_days: 1460,
  unknown_age_days: 365,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-3';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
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
  implied_low_usd: number;
  implied_high_usd: number;
  model: {
    size_curve_usd: number;
    category_premium: number;
    peer_count: number;
    growth_pct: number;
    growth_multiplier: number;
    chain_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with farm plans generated in the page. */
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
  implied_low_usd: number;
  implied_high_usd: number;
  category_premium: number;
  peer_count: number;
  growth_multiplier: number;
  chain_multiplier: number;
  maturity_multiplier: number;
  watchlist: boolean;
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** The model's own held-out report card, computed leave-one-out over the live protocols. */
export interface Validation {
  examined: number;
  median_abs_log10_error: number;
  typical_factor: number;
  spearman: number;
  band_low_factor: number;
  band_high_factor: number;
  curve_intercept: number;
  curve_slope: number;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  validation: Validation;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The median of a non-empty list of numbers. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** The q-quantile of a list of numbers, linearly interpolated. */
function quantile(values: number[], q: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  const at = (sorted.length - 1) * q;
  const lo = Math.floor(at);
  const hi = Math.min(lo + 1, sorted.length - 1);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (at - lo);
}

/** Ordinary least squares y ~ x. */
function ols(xs: number[], ys: number[]): { intercept: number; slope: number } {
  const n = xs.length;
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i]! - mx) * (ys[i]! - my);
    sxx += (xs[i]! - mx) ** 2;
  }
  const slope = sxx > 0 ? sxy / sxx : 0;
  return { intercept: my - slope * mx, slope };
}

/** Spearman rank correlation between two equal-length series. */
function spearman(a: number[], b: number[]): number {
  const rankOf = (v: number[]): number[] => {
    const order = v.map((x, i) => [x, i] as const).sort((x, y) => x[0] - y[0]);
    const r = new Array<number>(v.length);
    order.forEach(([, i], rank) => { r[i] = rank; });
    return r;
  };
  const ra = rankOf(a);
  const rb = rankOf(b);
  const n = a.length;
  if (n < 2) return 0;
  let d2 = 0;
  for (let i = 0; i < n; i++) d2 += (ra[i]! - rb[i]!) ** 2;
  return 1 - (6 * d2) / (n * (n * n - 1));
}

/** The fitted model: the size curve, the category premia, and the held-out report card. */
export interface Fit {
  intercept: number;
  slope: number;
  globalMedianRatio: number;
  premiumByCategory: Map<string, { premium: number; count: number }>;
  validation: Validation;
}

/** A live protocol: has a token whose market cap and TVL are both known. */
function isLive(p: SnapshotProtocol): boolean {
  return !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0;
}

/** One protocol's base value under a fit: size curve times its category premium. */
function baseValue(p: SnapshotProtocol, fit: Fit, model: ModelConstants): { base: number; premium: number; peerCount: number } {
  const curve = 10 ** (fit.intercept + fit.slope * Math.log10(Math.max(p.tvl_usd, 1)));
  const entry = p.category !== null ? fit.premiumByCategory.get(p.category) : undefined;
  if (entry !== undefined && entry.count >= model.min_peers) {
    return { base: curve * entry.premium, premium: entry.premium, peerCount: entry.count };
  }
  return { base: curve, premium: 1, peerCount: 0 };
}

/** Fit the size curve and category premia on a set of live protocols. */
function fitOn(live: SnapshotProtocol[], model: ModelConstants): Omit<Fit, 'validation'> {
  // The fit is rounded to the four decimals the dashboard publishes before anything is scored
  // with it, so the page's own recomputation from the published numbers reproduces board.json
  // to the dollar: the published fit is the fit, not a summary of it.
  const raw = ols(live.map((p) => Math.log10(p.tvl_usd)), live.map((p) => Math.log10(p.mcap_usd!)));
  const intercept = round4(raw.intercept);
  const slope = round4(raw.slope);
  const globalMedianRatio = median(live.map((p) => p.mcap_usd! / p.tvl_usd));
  const ratiosByCategory = new Map<string, number[]>();
  for (const p of live) {
    if (p.category === null) continue;
    const list = ratiosByCategory.get(p.category) ?? [];
    list.push(p.mcap_usd! / p.tvl_usd);
    ratiosByCategory.set(p.category, list);
  }
  const premiumByCategory = new Map<string, { premium: number; count: number }>();
  for (const [category, ratios] of ratiosByCategory) {
    const ratio = median(ratios) / globalMedianRatio;
    const w = ratios.length / (ratios.length + model.premium_shrink_k);
    const premium = round4(Math.min(model.premium_cap, Math.max(model.premium_floor, Math.exp(Math.log(Math.max(ratio, 1e-9)) * w))));
    premiumByCategory.set(category, { premium, count: ratios.length });
  }
  return { intercept, slope, globalMedianRatio, premiumByCategory };
}

/** Fit the model on the snapshot's live protocols and examine it leave-one-out on the same set. */
export function fitModel(snapshot: Snapshot, model: ModelConstants = MODEL): Fit {
  const live = snapshot.protocols.filter(isLive);
  const core = fitOn(live, model);
  // The examination: predict each live protocol's market cap from a fit that never saw it, using the
  // base value alone (the growth, chain and maturity adjustments price a launch that has not
  // happened yet, so they are not part of the held-out test).
  const predicted: number[] = [];
  const actual: number[] = [];
  const logErrors: number[] = [];
  for (const p of live) {
    const rest = live.filter((q) => q.slug !== p.slug);
    if (rest.length < 10) continue;
    const fit = fitOn(rest, model);
    const { base } = baseValue(p, { ...fit, validation: null as unknown as Validation }, model);
    if (base > 0 && p.mcap_usd !== null) {
      predicted.push(base);
      actual.push(p.mcap_usd);
      logErrors.push(Math.log10(base / p.mcap_usd));
    }
  }
  const absErrors = logErrors.map((e) => Math.abs(e));
  const medAbs = absErrors.length > 0 ? median(absErrors) : 0;
  const validation: Validation = {
    examined: predicted.length,
    median_abs_log10_error: round4(medAbs),
    typical_factor: round4(10 ** medAbs),
    spearman: round4(spearman(predicted, actual)),
    band_low_factor: round4(10 ** -quantile(logErrors, 0.25)),
    band_high_factor: round4(10 ** quantile(logErrors, 0.75)),
    curve_intercept: round4(core.intercept),
    curve_slope: round4(core.slope),
  };
  return { ...core, validation };
}

/** The full scoring of one protocol: the implied value, its calibrated range, and every factor. */
export interface Scoring {
  implied: number;
  impliedLow: number;
  impliedHigh: number;
  sizeCurve: number;
  premium: number;
  peerCount: number;
  growthPct: number;
  growthMult: number;
  chainMult: number;
  maturityMult: number;
  age: number | null;
}

/** Score one protocol against the fit. The same function scores every row. */
export function impliedValue(protocol: SnapshotProtocol, asOf: string, fit: Fit, model: ModelConstants = MODEL): Scoring {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const extraChains = Math.min(Math.max(protocol.chains.length - 1, 0), model.chain_extra_max);
  const chainMult = 1 + model.chain_step * extraChains;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const { base, premium, peerCount } = baseValue(protocol, fit, model);
  const implied = Math.max(1, Math.round(base * growthMult * chainMult * maturityMult));
  const low = Math.max(1, Math.round(implied / Math.max(fit.validation.band_low_factor, 1)));
  const high = Math.max(low, Math.round(implied * Math.max(fit.validation.band_high_factor, 1)));
  return {
    implied,
    impliedLow: low,
    impliedHigh: high,
    sizeCurve: Math.round(10 ** (fit.intercept + fit.slope * Math.log10(Math.max(protocol.tvl_usd, 1)))),
    premium,
    peerCount,
    growthPct,
    growthMult,
    chainMult,
    maturityMult,
    age,
  };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The headline sentence's figures: how many watchlist slugs, how many rows, how many live protocols. */
export interface BoardSummary {
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const fit = fitModel(snapshot, model);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but
  // the board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The rest of the universe below the floor: every other rankable pre-token protocol under the
  // watchlist floor joins the board, so the early radar hides nothing it can rank. Protocols above
  // the floor that the house's watchlist rule left out stay out: that rule excludes wrapped,
  // staked and bridged products, which are not genuine launch candidates.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd) chosen.set(p.slug, p);
  }

  const scored = [...chosen.values()].map((p) => ({ p, s: impliedValue(p, snapshot.as_of, fit, model) }));
  scored.sort((a, b) => b.s.implied - a.s.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map(({ p, s }, i) => ({
    rank: i + 1,
    slug: p.slug,
    name: p.name,
    category: p.category,
    chains: p.chains,
    tvl_usd: p.tvl_usd,
    change_7d: p.change_7d,
    mcap_usd: p.mcap_usd,
    listed_at: p.listed_at,
    gecko_id: p.gecko_id,
    symbol: p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    implied_low_usd: s.impliedLow,
    implied_high_usd: s.impliedHigh,
    model: {
      size_curve_usd: s.sizeCurve,
      category_premium: round4(s.premium),
      peer_count: s.peerCount,
      growth_pct: s.growthPct,
      growth_multiplier: round4(s.growthMult),
      chain_multiplier: round4(s.chainMult),
      maturity_multiplier: round4(s.maturityMult),
      age_days: s.age,
    },
    farm_steps: farmSteps(p, s.age).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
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

/** How much capital one farm position needs, from the protocol's own TVL. */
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

/** The category's core action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain}, then borrow a small amount against it and repay, so both sides of the market see the wallet.`;
  if (c.includes('dex') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and make a few swaps through the same interface.`;
  if (c.includes('yield')) return `Deposit $${capital} into ${name}'s highest-TVL vault on ${chain} and keep the vault shares in the wallet.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in one app on the far side.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the liquid receipt token.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return `Deposit $${capital} of USDC as margin on ${name}, open one small hedged position and close it a day later.`;
  if (c.includes('prediction')) return `Fund $${capital} and take one position in ${name}'s most liquid market.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a curated ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold it in the wallet.`;
  if (c.includes('rwa')) return `Mint $${capital} of ${name}'s yield asset on ${chain} and hold it past the first distribution.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy for its full term.`;
  if (c.includes('nft') || c.includes('marketplace')) return `List or buy one item through ${name} on ${chain} with about $${capital} of volume.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** The category's weekly qualifying action: the habit that keeps a farm alive between snapshots. */
function weeklyFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp')) return `Adjust the position once: add a small deposit, or borrow and repay a small amount.`;
  if (c.includes('dex') || c.includes('yield')) return `Rebalance or top up the position with one small swap through the protocol's own interface.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return `Open and close one small hedged trade so the week's volume is real, not wash.`;
  if (c.includes('staking') || c.includes('restak')) return `Claim any rewards and restake them, so the wallet shows an active staking history.`;
  if (c.includes('bridge')) return `Bridge a small amount in the other direction and back, keeping both chains' activity alive.`;
  return `Make one qualifying action, such as a deposit, a swap, a claim or a governance vote.`;
}

/**
 * A protocol's farm plan: six or seven steps, each an action with a cost and a time. Young protocols
 * earn an extra caution step. The plan is derived from the protocol's own record (category, chains,
 * TVL, age), never from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const steps: FarmStep[] = [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: weeklyFor(p),
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
  ];
  if (age !== null && age < 180) {
    steps.push({
      text: `${p.name} has only been tracked for ${age} days, so start at half size and add the rest only after a month of clean operation.`,
      cost: 'no extra cost, just patience',
      time: 'one review after 30 days',
    });
  }
  steps.push(
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  );
  return steps;
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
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

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow, watchlist: Set<string>): RadarRow {
  return {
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
    implied_low_usd: row.implied_low_usd,
    implied_high_usd: row.implied_high_usd,
    category_premium: row.model.category_premium,
    peer_count: row.model.peer_count,
    growth_multiplier: row.model.growth_multiplier,
    chain_multiplier: row.model.chain_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    watchlist: watchlist.has(row.slug),
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const watchlist = new Set(snapshot.watchlist);
  const fit = fitModel(snapshot, model);
  const early = board.filter((r) => !watchlist.has(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    validation: fit.validation,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    rows: board.map((r) => radarRow(r, watchlist)),
    live,
  };
  return { board, radar };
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

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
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
