// Token Launch Radar — Empirical Bayes Category-Shrunk Power-Law Valuation, LOO-CV & Costed Farm Engine.
// Pure deterministic TypeScript (Node 22.18+ standard library only, zero randomness, zero wall-clock calls).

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

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface BoardRow {
  slug: string;
  name: string;
  rank: number;
  implied_value_usd: number;
  farm_steps: string[];
}

export interface ComparablePeer {
  slug: string;
  name: string;
  symbol: string | null;
  category: string;
  tvl_usd: number;
  mcap_usd: number;
  ratio: number;
  same_cat: boolean;
}

export interface FarmBudget {
  best_chain: string;
  chain_tier: 1 | 2 | 3;
  tx_cost_usd: number;
  capital_usd: number;
  est_total_gas_usd: number;
  active_minutes_total: number;
  hold_days: number;
  primary_risk: string;
  action_label: string;
}

export interface RankedRadarRow extends BoardRow {
  bucket: 'watchlist' | 'early';
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  bear_usd: number;
  bull_usd: number;
  launch_odds_12m: number;
  ev_usd: number;
  age_bucket: string;
  terms: {
    ln_base: number;
    cat_delta: number;
    cat_n: number;
    mom_adj: number;
    age_adj: number;
    ln_total: number;
  };
  budget: FarmBudget;
  comps: ComparablePeer[];
}

export interface LiveCompSummary {
  slug: string;
  name: string;
  symbol: string | null;
  category: string;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  age_days: number | null;
  ratio: number | null;
}

export interface SubProtocolSummary {
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  age_days: number | null;
  note: string;
}

export interface CalibScatterPoint {
  x: number; // log10(tvl_usd)
  y: number; // log10(mcap_usd)
  name: string;
  cat: string;
}

export interface ExcludedSummary {
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  reason: string;
}

export interface CategoryFitRow {
  category: string;
  live_n: number;
  raw_mean_res: number;
  shrunk_delta: number;
  mult: number;
  pre_count: number;
}

export interface AgeHazardBucket {
  label: string;
  live_n: number;
  pre_n: number;
  raw_live_share: number;
  mono_live_share: number;
  survival: number;
  hazard_12m: number;
}

export interface RadarPayload {
  model_id: string;
  as_of: string;
  source: string;
  floor_usd: number;
  counts: {
    total: number;
    ranked: number;
    watchlist: number;
    early: number;
    subprotocols: number;
    live: number;
    live_calibrated: number;
    excluded: number;
    exclusion_reasons: Record<string, number>;
  };
  fit: {
    alpha: number;
    beta: number;
    shrink_k: number;
    w_g: number;
    w_a: number;
    loo_ln_rmse: number;
    starter_ln_rmse: number;
    naive_ln_rmse: number;
    loo_mdape_pct: number;
    starter_mdape_pct: number;
    naive_mdape_pct: number;
    loo_within_2x_pct: number;
    loo_within_3x_pct: number;
    starter_within_3x_pct: number;
    naive_within_3x_pct: number;
    bear_mult: number;
    bull_mult: number;
    calib_points: CalibScatterPoint[];
    categories: CategoryFitRow[];
    age_buckets: AgeHazardBucket[];
  };
  rows: RankedRadarRow[];
  subprotocols_sample: SubProtocolSummary[];
  live_sample: LiveCompSummary[];
  excluded_sample: ExcludedSummary[];
}

const MAX_IMPLIED_USD = 100_000_000_000_000;
const SHRINK_K = 20;
const W_G = 0.08;
const W_A = 0.08;

const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

const VERSION_SUFFIX_RE = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_STAKED_RE = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIX_RE = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;

const TIER_1_CHAINS = new Set([
  'Solana', 'Base', 'Arbitrum', 'Optimism', 'Polygon', 'Sui', 'Aptos', 'Tron',
  'Ink', 'Unichain', 'Monad', 'Katana', 'Sonic', 'Hyperliquid', 'Hyperliquid L1',
  'Sei', 'Berachain', 'Mantle', 'Scroll', 'Linea', 'zkSync Era', 'Blast',
  'Avalanche', 'BSC', 'Binance', 'opBNB', 'Plume Mainnet', 'Plume', 'Abstract',
  'Soneium', 'MegaETH', 'Plasma', 'Taiko', 'Mode', 'Zircuit', 'Fraxtal',
  'World Chain', 'Morph', 'BOB', 'Bob', 'Core', 'Kaia', 'Algorand', 'Stellar',
  'TON', 'Osmosis', 'Noble', 'Linea', 'Manta', 'Flare',
]);

const TIER_2_CHAINS = new Set([
  'Gnosis', 'xDai', 'Fantom', 'Celo', 'Cronos', 'Near', 'Starknet', 'Metis',
  'Rootstock', 'Stacks', 'Cardano', 'CosmosHub', 'Injective', 'Movement', 'Hedera',
]);

const TIER_3_CHAINS = new Set(['Ethereum', 'Bitcoin', 'Bittensor']);

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function roundN(v: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

function parseUtcDay(iso: string | null): number | null {
  if (iso === null || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y!, m! - 1, d!);
}

function computeAgeDays(listedAt: string | null, asOfMs: number): number | null {
  const ms = parseUtcDay(listedAt);
  if (ms === null) return null;
  return Math.max(0, Math.round((asOfMs - ms) / 86_400_000));
}

function quantileSorted(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0]!;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  const next = sorted[Math.min(sorted.length - 1, base + 1)]!;
  return sorted[base]! + rest * (next - sorted[base]!);
}

export function parseSnapshot(raw: string): Snapshot {
  const parsed = JSON.parse(raw) as Partial<Snapshot>;
  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    typeof parsed.as_of !== 'string' ||
    typeof parsed.source !== 'string' ||
    typeof parsed.floor_usd !== 'number' ||
    !Array.isArray(parsed.protocols) ||
    !Array.isArray(parsed.watchlist)
  ) {
    throw new Error('Invalid snapshot.json schema');
  }
  return parsed as Snapshot;
}

/**
 * Classify every protocol in snapshot.protocols into 4 mutually exclusive buckets:
 * watchlist, early, live, excluded (with explicit exclusion reason).
 */
export function classifyUniverse(snapshot: Snapshot): {
  watchlistRows: SnapshotProtocol[];
  earlyRows: SnapshotProtocol[];
  offlistRows: SnapshotProtocol[];
  liveRows: SnapshotProtocol[];
  excludedRows: Array<{ proto: SnapshotProtocol; reason: string }>;
  reasonCounts: Record<string, number>;
} {
  const watchSet = new Set(snapshot.watchlist);
  const watchlistRows: SnapshotProtocol[] = [];
  const earlyRows: SnapshotProtocol[] = [];
  const offlistRows: SnapshotProtocol[] = [];
  const liveRows: SnapshotProtocol[] = [];
  const excludedRows: Array<{ proto: SnapshotProtocol; reason: string }> = [];
  const reasonCounts: Record<string, number> = {};

  const bump = (reason: string) => {
    reasonCounts[reason] = (reasonCounts[reason] ?? 0) + 1;
  };

  for (const p of snapshot.protocols) {
    if (watchSet.has(p.slug)) {
      watchlistRows.push(p);
      continue;
    }
    if (p.mcap_usd !== null || p.gecko_id !== null || p.symbol !== null) {
      liveRows.push(p);
      continue;
    }
    // No token recorded and not on watchlist: check cleanliness rules
    if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) {
      const reason =
        p.category === 'CEX'
          ? 'Centralized exchange (CEX)'
          : p.category.includes('Bridge')
            ? 'Bridge / canonical wrapper'
            : 'Liquid staking / restaking derivative';
      bump(reason);
      excludedRows.push({ proto: p, reason });
      continue;
    }
    if (EXCHANGE_PREFIX_RE.test(p.name)) {
      const reason = 'Exchange-issued wrapper';
      bump(reason);
      excludedRows.push({ proto: p, reason });
      continue;
    }
    if (WRAPPED_STAKED_RE.test(p.name)) {
      const reason = 'Wrapped or staked token product';
      bump(reason);
      excludedRows.push({ proto: p, reason });
      continue;
    }
    if (VERSION_SUFFIX_RE.test(p.name)) {
      const reason = 'Versioned pool of existing protocol';
      bump(reason);
      excludedRows.push({ proto: p, reason });
      continue;
    }
    if (p.tvl_usd >= snapshot.floor_usd) {
      offlistRows.push(p);
    } else {
      earlyRows.push(p);
    }
  }

  return { watchlistRows, earlyRows, offlistRows, liveRows, excludedRows, reasonCounts };
}

interface CalibPoint {
  slug: string;
  category: string;
  x: number; // ln(tvl)
  y: number; // ln(mcap)
  mcap: number;
  tvl: number;
  g: number;
  a: number;
}

function momentumTerm(change7d: number | null): number {
  return clamp(change7d ?? 0, -40, 80) / 100;
}

function ageTerm(ageDays: number | null): number {
  return Math.log((Math.min(ageDays ?? 365, 1825) + 90) / 455);
}

function fitOlsAndShrinkage(points: readonly CalibPoint[], shrinkK: number): {
  alpha: number;
  beta: number;
  catStats: Map<string, { n: number; rawMean: number; delta: number }>;
} {
  const n = points.length;
  let sumX = 0;
  let sumY = 0;
  for (const pt of points) {
    sumX += pt.x;
    sumY += pt.y;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let sxx = 0;
  let sxy = 0;
  for (const pt of points) {
    const dx = pt.x - meanX;
    sxx += dx * dx;
    sxy += dx * (pt.y - meanY);
  }
  const beta = sxx > 0 ? sxy / sxx : 0.5;
  const alpha = meanY - beta * meanX;

  const byCat = new Map<string, { sum: number; count: number }>();
  for (const pt of points) {
    const res = pt.y - (alpha + beta * pt.x);
    const cur = byCat.get(pt.category);
    if (cur === undefined) byCat.set(pt.category, { sum: res, count: 1 });
    else {
      cur.sum += res;
      cur.count += 1;
    }
  }

  const catStats = new Map<string, { n: number; rawMean: number; delta: number }>();
  for (const [cat, { sum, count }] of byCat.entries()) {
    const rawMean = sum / count;
    const delta = (count / (count + shrinkK)) * rawMean;
    catStats.set(cat, { n: count, rawMean, delta });
  }

  return { alpha, beta, catStats };
}

/**
 * Leave-One-Out Cross-Validation across all live non-CEX protocols with mcap_usd > 0.
 * Compares our Empirical Bayes Power-Law model against a naive global median MCap/TVL multiple.
 */
function runLooValidation(points: readonly CalibPoint[]): {
  loo_ln_rmse: number;
  starter_ln_rmse: number;
  naive_ln_rmse: number;
  loo_mdape_pct: number;
  starter_mdape_pct: number;
  naive_mdape_pct: number;
  loo_within_2x_pct: number;
  loo_within_3x_pct: number;
  starter_within_3x_pct: number;
  naive_within_3x_pct: number;
  bear_mult: number;
  bull_mult: number;
} {
  const n = points.length;
  const logErrors: number[] = [];
  const apeList: number[] = [];
  const starterLogErrors: number[] = [];
  const starterApeList: number[] = [];
  const naiveLogErrors: number[] = [];
  const naiveApeList: number[] = [];

  for (let i = 0; i < n; i++) {
    const train = points.filter((_, idx) => idx !== i);
    const test = points[i]!;
    const { alpha, beta, catStats } = fitOlsAndShrinkage(train, SHRINK_K);
    const delta = catStats.get(test.category)?.delta ?? 0;
    const yHat = alpha + beta * test.x + delta + W_G * test.g + W_A * test.a;
    const predMcap = Math.exp(yHat);
    const err = test.y - yHat;
    logErrors.push(err);
    apeList.push(Math.abs(predMcap - test.mcap) / test.mcap);

    const allRatios = train.map((p) => p.mcap / p.tvl).sort((a, b) => a - b);
    const globalMult = quantileSorted(allRatios, 0.5);
    const starterPred = Math.max(1, test.tvl * globalMult);
    starterLogErrors.push(test.y - Math.log(starterPred));
    starterApeList.push(Math.abs(starterPred - test.mcap) / test.mcap);

    const catRatios = train
      .filter((p) => p.category === test.category)
      .map((p) => p.mcap / p.tvl)
      .sort((a, b) => a - b);
    const catMult = catRatios.length >= 2 ? quantileSorted(catRatios, 0.5) : globalMult;
    const naivePred = Math.max(1, test.tvl * catMult);
    naiveLogErrors.push(test.y - Math.log(naivePred));
    naiveApeList.push(Math.abs(naivePred - test.mcap) / test.mcap);
  }

  const sqMean = logErrors.reduce((s, e) => s + e * e, 0) / n;
  const starterSqMean = starterLogErrors.reduce((s, e) => s + e * e, 0) / n;
  const naiveSqMean = naiveLogErrors.reduce((s, e) => s + e * e, 0) / n;
  const sortedErrors = [...logErrors].sort((a, b) => a - b);
  const sortedApes = [...apeList].sort((a, b) => a - b);
  const sortedStarterApes = [...starterApeList].sort((a, b) => a - b);
  const sortedNaiveApes = [...naiveApeList].sort((a, b) => a - b);

  const ln2 = Math.log(2);
  const ln3 = Math.log(3);
  const within2x = logErrors.filter((e) => Math.abs(e) <= ln2).length;
  const within3x = logErrors.filter((e) => Math.abs(e) <= ln3).length;
  const starterWithin3x = starterLogErrors.filter((e) => Math.abs(e) <= ln3).length;
  const naiveWithin3x = naiveLogErrors.filter((e) => Math.abs(e) <= ln3).length;

  return {
    loo_ln_rmse: roundN(Math.sqrt(sqMean), 3),
    starter_ln_rmse: roundN(Math.sqrt(starterSqMean), 3),
    naive_ln_rmse: roundN(Math.sqrt(naiveSqMean), 3),
    loo_mdape_pct: roundN(quantileSorted(sortedApes, 0.5) * 100, 1),
    starter_mdape_pct: roundN(quantileSorted(sortedStarterApes, 0.5) * 100, 1),
    naive_mdape_pct: roundN(quantileSorted(sortedNaiveApes, 0.5) * 100, 1),
    loo_within_2x_pct: roundN((within2x / n) * 100, 1),
    loo_within_3x_pct: roundN((within3x / n) * 100, 1),
    starter_within_3x_pct: roundN((starterWithin3x / n) * 100, 1),
    naive_within_3x_pct: roundN((naiveWithin3x / n) * 100, 1),
    bear_mult: roundN(Math.exp(quantileSorted(sortedErrors, 0.25)), 2),
    bull_mult: roundN(Math.exp(quantileSorted(sortedErrors, 0.75)), 2),
  };
}

function ageBucketIndex(ageDays: number | null): number {
  if (ageDays === null) return 2; // default 1-2y median cohort
  if (ageDays < 180) return 0;
  if (ageDays < 365) return 1;
  if (ageDays < 730) return 2;
  if (ageDays < 1095) return 3;
  return 4;
}

const AGE_BUCKET_LABELS = ['0–6m', '6–12m', '1–2y', '2–3y', '3y+'] as const;

/**
 * Empirical 12-month token launch hazard from snapshot age cohorts (live non-CEX vs clean pre-token).
 */
function fitAgeHazard(
  liveNonCex: readonly SnapshotProtocol[],
  preClean: readonly SnapshotProtocol[],
  asOfMs: number,
): AgeHazardBucket[] {
  const liveCounts = [0, 0, 0, 0, 0];
  const preCounts = [0, 0, 0, 0, 0];

  for (const p of liveNonCex) {
    const age = computeAgeDays(p.listed_at, asOfMs);
    if (age !== null) liveCounts[ageBucketIndex(age)]! += 1;
  }
  for (const p of preClean) {
    const age = computeAgeDays(p.listed_at, asOfMs);
    if (age !== null) preCounts[ageBucketIndex(age)]! += 1;
  }

  const rawShares = liveCounts.map((lv, i) => {
    const tot = lv + preCounts[i]!;
    return tot > 0 ? lv / tot : 0;
  });

  // Enforce monotone non-decreasing cumulative token share F(b) across age cohorts
  const monoShares: number[] = [];
  let runningMax = 0;
  for (const s of rawShares) {
    runningMax = Math.max(runningMax, s);
    monoShares.push(runningMax);
  }
  const survivals = monoShares.map((f) => Math.max(0.05, 1 - f));

  return AGE_BUCKET_LABELS.map((label, b) => {
    // 12m forward step: 0-6m -> 1-2y (idx 2); 6-12m -> 1-2y/2-3y midpoint; 1-2y -> 2-3y; 2-3y -> 3y+; 3y+ -> residual steady hazard
    let sNext: number;
    if (b === 0) sNext = survivals[2]!;
    else if (b === 1) sNext = 0.5 * (survivals[2]! + survivals[3]!);
    else if (b < 4) sNext = survivals[b + 1]!;
    else sNext = survivals[4]! * 0.82;

    const rawHaz = 1 - sNext / survivals[b]!;
    const hazard = clamp(rawHaz, 0.15, 0.75);
    return {
      label,
      live_n: liveCounts[b]!,
      pre_n: preCounts[b]!,
      raw_live_share: roundN(rawShares[b]!, 3),
      mono_live_share: roundN(monoShares[b]!, 3),
      survival: roundN(survivals[b]!, 3),
      hazard_12m: roundN(hazard, 3),
    };
  });
}

function chainTierInfo(chain: string): { tier: 1 | 2 | 3; txUsd: number } {
  if (TIER_1_CHAINS.has(chain)) return { tier: 1, txUsd: 0.03 };
  if (TIER_2_CHAINS.has(chain)) return { tier: 2, txUsd: 0.35 };
  if (TIER_3_CHAINS.has(chain)) return { tier: 3, txUsd: 4.5 };
  return { tier: 2, txUsd: 0.25 };
}

function pickOptimalChain(chains: readonly string[]): {
  bestChain: string;
  tier: 1 | 2 | 3;
  txUsd: number;
  altChains: string[];
} {
  if (chains.length === 0) {
    return { bestChain: 'Ethereum', tier: 3, txUsd: 4.5, altChains: [] };
  }
  const scored = chains.map((c, idx) => ({ chain: c, idx, ...chainTierInfo(c) }));
  scored.sort((a, b) => (a.tier !== b.tier ? a.tier - b.tier : a.idx - b.idx));
  const best = scored[0]!;
  const altChains = chains.filter((c) => c !== best.chain);
  return { bestChain: best.chain, tier: best.tier, txUsd: best.txUsd, altChains };
}

interface CategoryPlaybook {
  actionLabel: string;
  deployStep: (cap: number, chain: string) => string;
  cadenceStep: (chain: string, txCost: string) => string;
  riskCheck: string;
  primaryRisk: string;
}

function getCategoryPlaybook(category: string): CategoryPlaybook {
  const cat = category.toLowerCase();
  if (cat.includes('curator') || cat.includes('allocator') || cat.includes('yield')) {
    return {
      actionLabel: 'Curated Vault Deposit',
      deployStep: (cap, chain) =>
        `Deposit $${cap} of USDC or native LST collateral into the highest-TVL active vault on ${chain} to mint yield-bearing vault shares and register continuous TVL-day points`,
      cadenceStep: (chain, txCost) =>
        `Compound accrued yield or rotate between eligible curator vaults on ${chain} once every 14 days to log recurring active depositor epochs (gas ~${txCost}/tx)`,
      riskCheck:
        'Audit underlying lending market exposure, vault cap utilization (<90%), and withdrawal queue cooldown periods before committing capital',
      primaryRisk: 'Underlying market bad debt & vault withdrawal queue lockups',
    };
  }
  if (cat.includes('dex') || cat.includes('amm') || cat.includes('liquidity')) {
    return {
      actionLabel: 'LP + Spot Swap Volume',
      deployStep: (cap, chain) =>
        `Provide $${cap} into a core correlated or blue-chip liquidity pool on ${chain} and execute 2 initial spot swaps ($${Math.round(cap * 0.5)}+ notional) to register both LP and trader roles`,
      cadenceStep: (chain, txCost) =>
        `Execute 1–2 organic spot swaps per week on ${chain} across distinct pairs and harvest accrued LP fees bi-weekly to build multi-week volume consistency (gas ~${txCost}/tx)`,
      riskCheck:
        'Keep concentrated LP ticks wide enough (±12% or correlated stable/LST pairs) to cap impermanent loss and verify pool fee tier covers rebalance gas',
      primaryRisk: 'Impermanent loss on concentrated ticks & pool smart-contract risk',
    };
  }
  if (cat.includes('lending') || cat.includes('cdp') || cat.includes('borrow')) {
    return {
      actionLabel: 'Supply + Conservative Borrow Loop',
      deployStep: (cap, chain) =>
        `Supply $${cap} of blue-chip or stable collateral on ${chain} and borrow $${Math.round(cap * 0.35)} (35% LTV) of stablecoin/debt asset so both lender and borrower reward buckets accrue`,
      cadenceStep: (chain, txCost) =>
        `Make a partial interest repayment or collateral top-up every 2 weeks on ${chain} to maintain active borrower snapshots without triggering liquidation thresholds (gas ~${txCost}/tx)`,
      riskCheck:
        'Maintain Health Factor strictly above 1.85, verify oracle feed staleness bounds, and monitor borrow APR spikes against supply yield',
      primaryRisk: 'Collateral oracle wick liquidation & variable borrow rate spikes',
    };
  }
  if (cat.includes('deriv') || cat.includes('perp') || cat.includes('option') || cat.includes('basis') || cat.includes('leveraged')) {
    return {
      actionLabel: 'Margin Vault + Hedged Volume',
      deployStep: (cap, chain) =>
        `Deposit $${cap} USDC margin into the protocol's vault/collateral account on ${chain} and open a low-leverage (1.5x–2x) delta-hedged position to accrue maker/taker + LP volume`,
      cadenceStep: (chain, txCost) =>
        `Cycle 2 limit-order fills per week on ${chain} during normal funding regimes to accumulate distinct active trading weeks and maker fee rebates (gas ~${txCost}/tx)`,
      riskCheck:
        'Cap effective leverage at ≤2x, set hard stop-loss orders, and check funding rate sign every 48h so negative carry does not erode margin',
      primaryRisk: 'Funding-rate bleed, liquidation wicks & margin engine ADL',
    };
  }
  if (cat.includes('rwa') || cat.includes('real world') || cat.includes('payment') || cat.includes('stable')) {
    return {
      actionLabel: 'Yield Asset Mint & Composability Hold',
      deployStep: (cap, chain) =>
        `Mint or acquire $${cap} of the protocol's primary yield/settlement asset on ${chain} (via permissionless DEX pool if direct mint requires institutional KYC) and stake in the native earn module`,
      cadenceStep: (chain, txCost) =>
        `Execute one on-chain transfer, epoch roll, or DeFi collateral integration check every 2 weeks on ${chain} to record active holder retention (gas ~${txCost}/tx)`,
      riskCheck:
        'Verify off-chain custodian attestation freshness, secondary DEX redemption liquidity depth (<0.3% slippage), and jurisdiction eligibility rules',
      primaryRisk: 'Secondary peg discount, redemption gate delays & issuer/KYC restrictions',
    };
  }
  if (cat.includes('prediction')) {
    return {
      actionLabel: 'Two-Sided Market Liquidity',
      deployStep: (cap, chain) =>
        `Fund $${cap} on ${chain} and place Resting limit orders across 3 high-liquidity resolved-soon markets to earn maker spread and liquidity points`,
      cadenceStep: (chain, txCost) =>
        `Rotate settled market proceeds into 2 fresh event contracts weekly on ${chain} to build distinct market-count and time-weighted open interest (gas ~${txCost}/tx)`,
      riskCheck:
        'Size any single binary event under 25% of bankroll and inspect resolution oracle dispute rules before locking capital near expiry',
      primaryRisk: 'Ambiguous oracle resolution disputes & binary event variance',
    };
  }
  return {
    actionLabel: 'Core TVL Deposit + Epoch Interaction',
    deployStep: (cap, chain) =>
      `Deploy $${cap} into the protocol's primary ${category} contract on ${chain} using native or canonical stable assets to establish time-weighted on-chain balance`,
    cadenceStep: (chain, txCost) =>
      `Perform 1 genuine contract interaction (stake roll, epoch claim, or parameter update) every 10–14 days on ${chain} to qualify across multi-month activity snapshots (gas ~${txCost}/tx)`,
    riskCheck:
      'Confirm contract audit history, timelock admin controls, and unbonding/exit liquidity before leaving capital unattended across epochs',
    primaryRisk: 'Smart-contract admin key risk & unbonding liquidity delays',
  };
}

function fmtGas(usd: number): string {
  return usd < 0.1 ? `$${usd.toFixed(2)}` : `$${usd.toFixed(2)}`;
}

function buildFarmPlan(
  proto: SnapshotProtocol,
  category: string,
  ageDays: number | null,
): { steps: string[]; budget: FarmBudget } {
  const { bestChain, tier, txUsd, altChains } = pickOptimalChain(proto.chains);
  const capitalUsd =
    proto.tvl_usd >= 1_000_000_000
      ? 250
      : proto.tvl_usd >= 200_000_000
        ? 150
        : proto.tvl_usd >= 50_000_000
          ? 100
          : 50;

  const holdDays =
    (ageDays !== null && ageDays < 180) || (proto.change_7d !== null && proto.change_7d > 15)
      ? 60
      : ageDays !== null && ageDays <= 365
        ? 45
        : 30;

  const checkIns = Math.max(3, Math.round(holdDays / 12));
  const totalTxs = 4 + checkIns * 2; // approve + deposit + periodic actions + unwind
  const bridgeNote =
    altChains.length > 0
      ? ` (selected over ${altChains.slice(0, 2).join('/')} to minimize L1/cross-chain fees)`
      : '';
  const estTotalGas = roundN(totalTxs * txUsd + (tier === 3 ? 3.5 : 0.2), 2);
  const activeMinutes = 18 + checkIns * 6;
  const txCostLabel = fmtGas(txUsd);
  const pb = getCategoryPlaybook(category);

  const steps: string[] = [
    `Wallet & Gas Setup (${bestChain}): Fund a dedicated non-custodial wallet on ${bestChain}${bridgeNote} with $${capitalUsd} working capital plus $${Math.max(2, Math.ceil(estTotalGas + 1))} native gas buffer. [Cost: ~${txCostLabel} transfer | Time: 5 min]`,
    `Core Position (${pb.actionLabel}): ${pb.deployStep(capitalUsd, bestChain)}. [Capital: $${capitalUsd} | Gas: ~${fmtGas(txUsd * 2)} | Time: 10 min]`,
    `Organic Cadence (${checkIns}x Check-ins): ${pb.cadenceStep(bestChain, txCostLabel)}. Avoid sybil micro-splitting across identical wallets. [Gas: ~${fmtGas(checkIns * 2 * txUsd)} total | Time: 5 min / bi-weekly]`,
    `Category Risk Guardrails (${category}): ${pb.riskCheck}. Set a calendar alert to review TVL momentum (${proto.change_7d === null ? 'n/a' : `${proto.change_7d >= 0 ? '+' : ''}${roundN(proto.change_7d, 1)}%`} 7d). [Cost: $0 | Time: 5 min / check]`,
    `Snapshot Hold Discipline (${holdDays}d Window): Maintain uninterrupted position balance for ${holdDays} days (protocol records no token as of snapshot; ${ageDays !== null ? `${ageDays}d tracked history` : 'unlisted start date'}), logging tx hashes for retro-proof. [Lock: ${holdDays} days passive]`,
    `Claim Verification & Clean Exit: Monitor official governance channels for TGE snapshot announcements, verify zero-fee token claim contracts (never sign permit drains), and unwind ${bestChain} principal cleanly. [Exit gas: ~${fmtGas(txUsd * 2)} | Time: 8 min]`,
  ];

  return {
    steps,
    budget: {
      best_chain: bestChain,
      chain_tier: tier,
      tx_cost_usd: txUsd,
      capital_usd: capitalUsd,
      est_total_gas_usd: estTotalGas,
      active_minutes_total: activeMinutes,
      hold_days: holdDays,
      primary_risk: pb.primaryRisk,
      action_label: pb.actionLabel,
    },
  };
}

const ADJACENT_SECTORS: Record<string, readonly string[]> = {
  'Risk Curators': ['Yield', 'Yield Aggregator', 'Lending', 'Onchain Capital Allocator'],
  'Onchain Capital Allocator': ['Yield', 'Yield Aggregator', 'Lending', 'Risk Curators'],
  'Basis Trading': ['Derivatives', 'Yield', 'Synthetics', 'CDP'],
  'CDP Manager': ['CDP', 'Lending', 'Yield Aggregator'],
};

function selectComparables(
  proto: SnapshotProtocol,
  category: string,
  livePeers: readonly LiveCompSummary[],
): ComparablePeer[] {
  const lnTvl = Math.log(Math.max(1, proto.tvl_usd));
  const valid = livePeers.filter(
    (p) =>
      p.mcap_usd !== null &&
      p.mcap_usd > 0 &&
      p.tvl_usd > 0 &&
      !EXCLUDED_CATEGORIES.has(p.category) &&
      p.mcap_usd / p.tvl_usd >= 0.02,
  );

  const byCloseness = (a: LiveCompSummary, b: LiveCompSummary) => {
    const da = Math.abs(Math.log(a.tvl_usd) - lnTvl);
    const db = Math.abs(Math.log(b.tvl_usd) - lnTvl);
    return da !== db ? da - db : a.slug.localeCompare(b.slug);
  };

  const sameCat = valid.filter((p) => p.category === category).sort(byCloseness);

  const picked: ComparablePeer[] = [];
  const seen = new Set<string>();

  for (const p of sameCat.slice(0, 4)) {
    seen.add(p.slug);
    picked.push({
      slug: p.slug,
      name: p.name,
      symbol: p.symbol,
      category: p.category,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd!,
      ratio: roundN(p.mcap_usd! / p.tvl_usd, 2),
      same_cat: true,
    });
  }

  if (picked.length < 4) {
    const adjSet = new Set(ADJACENT_SECTORS[category] ?? []);
    const adjPeers = valid.filter((p) => !seen.has(p.slug) && adjSet.has(p.category)).sort(byCloseness);
    const restPeers = valid.filter((p) => !seen.has(p.slug) && !adjSet.has(p.category)).sort(byCloseness);
    for (const p of [...adjPeers, ...restPeers].slice(0, 4 - picked.length)) {
      seen.add(p.slug);
      picked.push({
        slug: p.slug,
        name: p.name,
        symbol: p.symbol,
        category: p.category,
        tvl_usd: p.tvl_usd,
        mcap_usd: p.mcap_usd!,
        ratio: roundN(p.mcap_usd! / p.tvl_usd, 2),
        same_cat: false,
      });
    }
  }

  return picked;
}

export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarPayload } {
  const asOfMs = parseUtcDay(snapshot.as_of);
  if (asOfMs === null) throw new Error(`Invalid snapshot.as_of: ${snapshot.as_of}`);

  const { watchlistRows, earlyRows, offlistRows, liveRows, excludedRows, reasonCounts } = classifyUniverse(snapshot);

  // Live non-CEX protocols with positive mcap_usd form the empirical calibration set
  const liveNonCex = liveRows.filter((p) => p.category !== 'CEX');
  const calibPoints: CalibPoint[] = liveNonCex
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)
    .map((p) => {
      const ageDays = computeAgeDays(p.listed_at, asOfMs);
      return {
        slug: p.slug,
        category: p.category ?? 'Uncategorized',
        x: Math.log(p.tvl_usd),
        y: Math.log(p.mcap_usd!),
        mcap: p.mcap_usd!,
        tvl: p.tvl_usd,
        g: momentumTerm(p.change_7d),
        a: ageTerm(ageDays),
      };
    });

  const { alpha, beta, catStats } = fitOlsAndShrinkage(calibPoints, SHRINK_K);
  const alphaFit = roundN(alpha, 6);
  const betaFit = roundN(beta, 6);
  const loo = runLooValidation(calibPoints);

  const calibScatter: CalibScatterPoint[] = liveNonCex
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)
    .map((p) => ({
      x: roundN(Math.log10(p.tvl_usd), 3),
      y: roundN(Math.log10(p.mcap_usd!), 3),
      name: p.name,
      cat: p.category ?? 'Uncategorized',
    }))
    .sort((a, b) => a.x - b.x || a.name.localeCompare(b.name));

  // Rank only standalone pre-token protocols (40 Watchlist + 138 Early <$50M = 178 rows).
  // Isolate the 20 >=$50M off-watchlist sub-protocols (excluded by DefiLlama parentProtocol) into their own audit tab.
  const prePool: Array<{ proto: SnapshotProtocol; bucket: 'watchlist' | 'early' }> = [
    ...watchlistRows.map((proto) => ({ proto, bucket: 'watchlist' as const })),
    ...earlyRows.map((proto) => ({ proto, bucket: 'early' as const })),
  ];

  const ageBuckets = fitAgeHazard(
    liveNonCex,
    prePool.map((x) => x.proto),
    asOfMs,
  );

  const liveSummaries: LiveCompSummary[] = liveNonCex
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      symbol: p.symbol,
      category: p.category ?? 'Uncategorized',
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      age_days: computeAgeDays(p.listed_at, asOfMs),
      ratio: p.mcap_usd !== null && p.tvl_usd > 0 ? roundN(p.mcap_usd / p.tvl_usd, 2) : null,
    }))
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd || a.slug.localeCompare(b.slug));

  const preByCat = new Map<string, number>();
  for (const { proto } of prePool) {
    const c = proto.category ?? 'Uncategorized';
    preByCat.set(c, (preByCat.get(c) ?? 0) + 1);
  }

  const scored: Omit<RankedRadarRow, 'rank'>[] = prePool.map(({ proto, bucket }) => {
    const category = proto.category ?? 'Uncategorized';
    const ageDays = computeAgeDays(proto.listed_at, asOfMs);
    const chgStored = proto.change_7d !== null ? roundN(proto.change_7d, 4) : null;
    const cStat = catStats.get(category);
    const catDeltaFit = cStat ? roundN(cStat.delta, 6) : 0;
    const catN = cStat ? cStat.n : 0;
    const lnBase = alphaFit + betaFit * Math.log(Math.max(1, proto.tvl_usd));
    const momAdj = W_G * momentumTerm(chgStored);
    const ageAdj = W_A * ageTerm(ageDays);
    const lnTotal = lnBase + catDeltaFit + momAdj + ageAdj;

    const implied = clamp(Math.round(Math.exp(lnTotal)), 1, MAX_IMPLIED_USD);
    const bearUsd = Math.max(1, Math.round(implied * loo.bear_mult));
    const bullUsd = clamp(Math.round(implied * loo.bull_mult), implied, MAX_IMPLIED_USD);

    const bIdx = ageBucketIndex(ageDays);
    const baseHaz = ageBuckets[bIdx]!.hazard_12m;
    const momNudge = chgStored !== null ? clamp(chgStored / 1000, -0.03, 0.04) : 0;
    const launchOdds = roundN(clamp(baseHaz + momNudge, 0.15, 0.75), 3);
    const evUsd = Math.max(1, Math.round(implied * launchOdds));

    const { steps, budget } = buildFarmPlan(proto, category, ageDays);
    const comps = selectComparables(proto, category, liveSummaries);

    return {
      slug: proto.slug,
      name: proto.name,
      implied_value_usd: implied,
      farm_steps: steps,
      bucket,
      category,
      chains: proto.chains,
      tvl_usd: proto.tvl_usd,
      change_7d: chgStored,
      listed_at: proto.listed_at,
      age_days: ageDays,
      bear_usd: bearUsd,
      bull_usd: bullUsd,
      launch_odds_12m: launchOdds,
      ev_usd: evUsd,
      age_bucket: AGE_BUCKET_LABELS[bIdx]!,
      terms: {
        ln_base: roundN(lnBase, 6),
        cat_delta: catDeltaFit,
        cat_n: catN,
        mom_adj: roundN(momAdj, 6),
        age_adj: roundN(ageAdj, 6),
        ln_total: roundN(lnTotal, 6),
      },
      budget,
      comps,
    };
  });

  // Sort strictly by implied_value_usd DESC, tie-break by tvl_usd DESC, then slug ASC
  scored.sort((a, b) => {
    if (b.implied_value_usd !== a.implied_value_usd) return b.implied_value_usd - a.implied_value_usd;
    if (b.tvl_usd !== a.tvl_usd) return b.tvl_usd - a.tvl_usd;
    return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
  });

  const rankedRows: RankedRadarRow[] = scored.map((row, idx) => ({
    ...row,
    rank: idx + 1,
  }));

  const board: BoardRow[] = rankedRows.map((r) => ({
    slug: r.slug,
    name: r.name,
    rank: r.rank,
    implied_value_usd: r.implied_value_usd,
    farm_steps: r.farm_steps,
  }));

  const allCats = new Set<string>([...catStats.keys(), ...preByCat.keys()]);
  const categoryTable: CategoryFitRow[] = [...allCats]
    .map((category) => {
      const st = catStats.get(category);
      const shrunk = st ? st.delta : 0;
      return {
        category,
        live_n: st ? st.n : 0,
        raw_mean_res: st ? roundN(st.rawMean, 3) : 0,
        shrunk_delta: roundN(shrunk, 3),
        mult: roundN(Math.exp(shrunk), 2),
        pre_count: preByCat.get(category) ?? 0,
      };
    })
    .filter((c) => c.pre_count > 0 || c.live_n >= 2)
    .sort((a, b) => b.pre_count - a.pre_count || b.live_n - a.live_n || a.category.localeCompare(b.category));

  const excludedSummaries: ExcludedSummary[] = excludedRows
    .map(({ proto, reason }) => ({
      slug: proto.slug,
      name: proto.name,
      category: proto.category ?? 'Uncategorized',
      chains: proto.chains,
      tvl_usd: proto.tvl_usd,
      change_7d: proto.change_7d !== null ? roundN(proto.change_7d, 2) : null,
      reason,
    }))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || a.slug.localeCompare(b.slug));

  const subprotocolSummaries: SubProtocolSummary[] = offlistRows
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category ?? 'Uncategorized',
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d !== null ? roundN(p.change_7d, 2) : null,
      age_days: computeAgeDays(p.listed_at, asOfMs),
      note: 'Parent-token risk: ≥$50M TVL omitted from DefiLlama watchlist due to parentProtocol',
    }))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || a.slug.localeCompare(b.slug));

  const radar: RadarPayload = {
    model_id: 'radar-eb-pl-v2',
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    counts: {
      total: snapshot.protocols.length,
      ranked: rankedRows.length,
      watchlist: watchlistRows.length,
      early: earlyRows.length,
      subprotocols: offlistRows.length,
      live: liveRows.length,
      live_calibrated: calibPoints.length,
      excluded: excludedRows.length,
      exclusion_reasons: reasonCounts,
    },
    fit: {
      alpha: alphaFit,
      beta: betaFit,
      shrink_k: SHRINK_K,
      w_g: W_G,
      w_a: W_A,
      ...loo,
      calib_points: calibScatter,
      categories: categoryTable,
      age_buckets: ageBuckets,
    },
    rows: rankedRows,
    subprotocols_sample: subprotocolSummaries,
    live_sample: liveSummaries.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0),
    excluded_sample: excludedSummaries,
  };

  return { board, radar };
}

/**
 * Self-check all sealed gate constraints on board.json before writing to disk.
 */
export function validateBoard(board: readonly BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) {
    return `board length ${board.length} outside [100, 4000]`;
  }
  const validSlugs = new Set(snapshot.protocols.map((p) => p.slug));
  const seenSlugs = new Set<string>();
  const distinctValues = new Set<number>();

  for (let i = 0; i < board.length; i++) {
    const r = board[i]!;
    if (!validSlugs.has(r.slug)) return `unknown slug ${r.slug}`;
    if (seenSlugs.has(r.slug)) return `duplicate slug ${r.slug}`;
    seenSlugs.add(r.slug);
    if (!r.name || r.name.trim().length === 0) return `empty name for ${r.slug}`;
    if (r.rank !== i + 1) return `rank ${r.rank} expected ${i + 1}`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd < 1 || r.implied_value_usd > MAX_IMPLIED_USD) {
      return `invalid implied_value_usd ${r.implied_value_usd} for ${r.slug}`;
    }
    if (i > 0 && r.implied_value_usd > board[i - 1]!.implied_value_usd) {
      return `implied_value_usd increased at rank ${r.rank}`;
    }
    distinctValues.add(r.implied_value_usd);
    if (!Array.isArray(r.farm_steps) || r.farm_steps.length < 3 || r.farm_steps.length > 12) {
      return `farm_steps count ${r.farm_steps?.length} outside [3, 12] for ${r.slug}`;
    }
    for (const st of r.farm_steps) {
      const len = st.trim().length;
      if (len < 20 || len > 600) {
        return `farm_step length ${len} outside [20, 600] for ${r.slug}`;
      }
    }
  }

  if (distinctValues.size < 2) return 'all implied values are identical';

  for (const wSlug of snapshot.watchlist) {
    if (!seenSlugs.has(wSlug)) return `missing watchlist slug ${wSlug}`;
  }

  return null;
}

export function renderDataJs(radar: RadarPayload): string {
  return `window.RADAR = ${JSON.stringify(radar)};\n`;
}
