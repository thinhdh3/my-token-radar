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
  gas_drag_pct: number;
  high_gas_scaled: boolean;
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
  implied_tvl_mult: number;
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
  calibrated: boolean;
  live_role: 'Calibration Comp' | 'Bridge/L2 Gas (Excluded)' | 'CEX (Excluded)' | 'Live Token (No MCap)';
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
  w: number; // Huber IRLS weight in (0, 1]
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
    huber_delta: number;
    downweighted_count: number;
    shrink_k: number;
    w_g: number;
    w_a: number;
    loo_ln_rmse: number;
    ols_ln_rmse: number;
    starter_ln_rmse: number;
    naive_ln_rmse: number;
    loo_mdape_pct: number;
    ols_mdape_pct: number;
    starter_mdape_pct: number;
    naive_mdape_pct: number;
    loo_within_2x_pct: number;
    ols_within_2x_pct: number;
    starter_within_2x_pct: number;
    naive_within_2x_pct: number;
    loo_within_3x_pct: number;
    ols_within_3x_pct: number;
    starter_within_3x_pct: number;
    naive_within_3x_pct: number;
    bear_mult: number;
    bull_mult: number;
    calib_points: CalibScatterPoint[];
    categories: CategoryFitRow[];
  };
  rows: RankedRadarRow[];
  subprotocols_sample: SubProtocolSummary[];
  live_sample: LiveCompSummary[];
  excluded_sample: ExcludedSummary[];
}

const MAX_IMPLIED_USD = 100_000_000_000_000;
const HUBER_DELTA = 1.0;
const SHRINK_K = 12;
const W_G = 0.12;
const W_A = 0.04;

const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

const CALIB_EXCLUDED_CATEGORIES = new Set([
  ...EXCLUDED_CATEGORIES,
  'Chain',
]);

const VERSION_SUFFIX_RE = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_STAKED_RE = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIX_RE = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;

const TIER_1A_CHAINS = new Set([
    'Solana', 'Sui', 'Aptos', 'Tron', 'Stellar', 'Algorand', 'TON',
    'Sei', 'Sonic', 'Monad', 'Hyperliquid', 'Hyperliquid L1',
  ]);

const TIER_1B_CHAINS = new Set([
  'Base', 'Arbitrum', 'Optimism', 'Polygon', 'Ink', 'Unichain', 'Katana',
  'Berachain', 'Mantle', 'Scroll', 'Linea', 'zkSync Era', 'Blast',
  'Avalanche', 'BSC', 'Binance', 'opBNB', 'Plume Mainnet', 'Plume',
  'Abstract', 'Soneium', 'MegaETH', 'Plasma', 'Taiko', 'Mode', 'Zircuit',
  'Fraxtal', 'World Chain', 'Morph', 'BOB', 'Bob', 'Core', 'Kaia',
  'Osmosis', 'Noble', 'Manta', 'Flare',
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

function fitOlsBase(points: readonly CalibPoint[]): { alpha: number; beta: number } {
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
  return { alpha, beta };
}

/**
 * Robust Iteratively Reweighted Least Squares (Huber) power-law fit + Empirical Bayes category shrinkage.
 */
function fitHuberAndShrinkage(
  points: readonly CalibPoint[],
  huberDelta: number,
  shrinkK: number,
): {
  alpha: number;
  beta: number;
  weights: number[];
  catStats: Map<string, { n: number; rawMean: number; delta: number }>;
} {
  let { alpha, beta } = fitOlsBase(points);
  const weights = new Array<number>(points.length).fill(1);

  for (let iter = 0; iter < 25; iter++) {
    let sw = 0;
    let swx = 0;
    let swy = 0;
    for (let i = 0; i < points.length; i++) {
      const w = weights[i]!;
      sw += w;
      swx += w * points[i]!.x;
      swy += w * points[i]!.y;
    }
    const mx = swx / sw;
    const my = swy / sw;
    let sxx = 0;
    let sxy = 0;
    for (let i = 0; i < points.length; i++) {
      const w = weights[i]!;
      const dx = points[i]!.x - mx;
      sxx += w * dx * dx;
      sxy += w * dx * (points[i]!.y - my);
    }
    beta = sxx > 0 ? sxy / sxx : beta;
    alpha = my - beta * mx;

    for (let i = 0; i < points.length; i++) {
      const r = Math.abs(points[i]!.y - (alpha + beta * points[i]!.x));
      weights[i] = r <= huberDelta ? 1 : huberDelta / r;
    }
  }

  const byCat = new Map<string, { sw: number; swr: number; count: number }>();
  for (let i = 0; i < points.length; i++) {
    const pt = points[i]!;
    const w = weights[i]!;
    const res = pt.y - (alpha + beta * pt.x);
    const cur = byCat.get(pt.category);
    if (cur === undefined) byCat.set(pt.category, { sw: w, swr: w * res, count: 1 });
    else {
      cur.sw += w;
      cur.swr += w * res;
      cur.count += 1;
    }
  }

  const catStats = new Map<string, { n: number; rawMean: number; delta: number }>();
  for (const [cat, { sw, swr, count }] of byCat.entries()) {
    const rawMean = sw > 0 ? swr / sw : 0;
    const delta = sw > 0 ? (sw / (sw + shrinkK)) * rawMean : 0;
    catStats.set(cat, { n: count, rawMean, delta });
  }

  return { alpha, beta, weights, catStats };
}

/**
 * Strict Leave-One-Out Cross-Validation across all clean non-bridge/non-CEX/non-chain DeFi peers.
 * Benchmarks Huber EB Size-Curve against Plain OLS Power-Law, Global Ratio, and Category Ratio.
 */
function runLooValidation(points: readonly CalibPoint[]): {
  loo_ln_rmse: number;
  ols_ln_rmse: number;
  starter_ln_rmse: number;
  naive_ln_rmse: number;
  loo_mdape_pct: number;
  ols_mdape_pct: number;
  starter_mdape_pct: number;
  naive_mdape_pct: number;
  loo_within_2x_pct: number;
  ols_within_2x_pct: number;
  starter_within_2x_pct: number;
  naive_within_2x_pct: number;
  loo_within_3x_pct: number;
  ols_within_3x_pct: number;
  starter_within_3x_pct: number;
  naive_within_3x_pct: number;
  bear_mult: number;
  bull_mult: number;
} {
  const n = points.length;
  const logErrors: number[] = [];
  const apeList: number[] = [];
  const olsLogErrors: number[] = [];
  const olsApeList: number[] = [];
  const starterLogErrors: number[] = [];
  const starterApeList: number[] = [];
  const naiveLogErrors: number[] = [];
  const naiveApeList: number[] = [];

  for (let i = 0; i < n; i++) {
    const train = points.filter((_, idx) => idx !== i);
    const test = points[i]!;

    const { alpha, beta, catStats } = fitHuberAndShrinkage(train, HUBER_DELTA, SHRINK_K);
    const delta = catStats.get(test.category)?.delta ?? 0;
    const yHat = alpha + beta * test.x + delta + W_G * test.g + W_A * test.a;
    logErrors.push(test.y - yHat);
    apeList.push(Math.abs(Math.exp(yHat) - test.mcap) / test.mcap);

    const ols = fitOlsBase(train);
    const yOls = ols.alpha + ols.beta * test.x;
    olsLogErrors.push(test.y - yOls);
    olsApeList.push(Math.abs(Math.exp(yOls) - test.mcap) / test.mcap);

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

  const ln2 = Math.log(2);
  const ln3 = Math.log(3);
  const summarize = (errs: number[], apes: number[]) => ({
    rmse: roundN(Math.sqrt(errs.reduce((s, e) => s + e * e, 0) / n), 3),
    mdape: roundN(quantileSorted([...apes].sort((a, b) => a - b), 0.5) * 100, 1),
    w2: roundN((errs.filter((e) => Math.abs(e) <= ln2).length / n) * 100, 1),
    w3: roundN((errs.filter((e) => Math.abs(e) <= ln3).length / n) * 100, 1),
  });

  const h = summarize(logErrors, apeList);
  const o = summarize(olsLogErrors, olsApeList);
  const g = summarize(starterLogErrors, starterApeList);
  const c = summarize(naiveLogErrors, naiveApeList);
  const sortedErrors = [...logErrors].sort((a, b) => a - b);

  return {
    loo_ln_rmse: h.rmse,
    ols_ln_rmse: o.rmse,
    starter_ln_rmse: g.rmse,
    naive_ln_rmse: c.rmse,
    loo_mdape_pct: h.mdape,
    ols_mdape_pct: o.mdape,
    starter_mdape_pct: g.mdape,
    naive_mdape_pct: c.mdape,
    loo_within_2x_pct: h.w2,
    ols_within_2x_pct: o.w2,
    starter_within_2x_pct: g.w2,
    naive_within_2x_pct: c.w2,
    loo_within_3x_pct: h.w3,
    ols_within_3x_pct: o.w3,
    starter_within_3x_pct: g.w3,
    naive_within_3x_pct: c.w3,
    bear_mult: roundN(Math.exp(quantileSorted(sortedErrors, 0.25)), 2),
    bull_mult: roundN(Math.exp(quantileSorted(sortedErrors, 0.75)), 2),
  };
}

function chainTierInfo(chain: string): { tier: 1 | 2 | 3; txUsd: number } {
  if (TIER_1A_CHAINS.has(chain)) return { tier: 1, txUsd: 0.01 };
  if (TIER_1B_CHAINS.has(chain)) return { tier: 1, txUsd: 0.05 };
  if (TIER_2_CHAINS.has(chain)) return { tier: 2, txUsd: 0.35 };
  if (chain === 'Ethereum') return { tier: 3, txUsd: 4.5 };
  if (TIER_3_CHAINS.has(chain)) return { tier: 3, txUsd: 3.5 };
  return { tier: 2, txUsd: 0.3 };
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
  scored.sort((a, b) => (a.tier !== b.tier ? a.tier - b.tier : a.txUsd !== b.txUsd ? a.txUsd - b.txUsd : a.idx - b.idx));
  const best = scored[0]!;
  const altChains = chains.filter((c) => c !== best.chain);
  return { bestChain: best.chain, tier: best.tier, txUsd: best.txUsd, altChains };
}

interface CategoryPlaybook {
  actionLabel: string;
  deployStep: (cap: number, chain: string, paceNote: string) => string;
  cadenceStep: (chain: string, txCost: string, checkIns: number) => string;
  riskCheck: (cap: number) => string;
  exitAction: string;
  primaryRisk: string;
}

function getCategoryPlaybook(category: string): CategoryPlaybook {
  const cat = category.toLowerCase();
    if (cat.includes('curator') || cat.includes('allocator')) {
      return {
        actionLabel: 'Curated Vault Deposit',
        deployStep: (cap, chain, pace) =>
          `Deposit $${cap} of USDC or wrapped ETH/SOL into the highest-liquidity curated lending vault on ${chain}${pace} to mint receipt shares and accrue continuous TVL-days`,
        cadenceStep: (chain, txCost, n) =>
          `Claim or compound vault yield across ${n} bi-weekly epochs on ${chain} and rotate 20% between two active curator vaults once to log multi-vault usage (gas ~${txCost}/tx)`,
        riskCheck: () =>
          'Verify underlying Morpho/Euler/Aave market utilization (<90%), bad-debt buffer, and timelocked withdrawal queue latency before committing',
        exitAction: 'Redeem curated vault shares to base USDC/LST, revoke vault spender allowance, and export deposit/withdraw tx hashes',
        primaryRisk: 'Underlying lending market bad debt & queued withdrawal delays',
      };
    }
      if (cat.includes('dex') || cat.includes('amm') || cat.includes('liquidity manager') || cat.includes('index')) {
        return {
          actionLabel: 'LP + Spot Swap Volume',
          deployStep: (cap, chain, pace) =>
            `Seed $${Math.round(cap * 0.75)} into a correlated stable/LST LP pool on ${chain}${pace} and execute two $${Math.round(cap * 0.25)} spot swaps across distinct pairs to log both LP and trader roles`,
          cadenceStep: (chain, txCost, n) =>
            `Run ${n} weekly organic swaps ($25+ notional) and collect accrued pool fees every 14 days on ${chain} to build multi-week volume streaks (gas ~${txCost}/tx)`,
          riskCheck: () =>
            'Keep concentrated LP range at ±10% or use correlated pairs so impermanent loss stays below earned swap fees and gas drag',
          exitAction: 'Withdraw 100% LP liquidity, swap residual dust back to USDC/native gas token, revoke router approvals, and save swap/LP tx hashes',
          primaryRisk: 'Concentrated-tick impermanent loss & DEX pool smart-contract risk',
        };
      }
        if (cat.includes('cdp') || cat.includes('dual-token')) {
          return {
            actionLabel: 'CDP Mint + Stability Pool',
            deployStep: (cap, chain, pace) =>
              `Lock $${cap} of blue-chip collateral in a CDP trove on ${chain}${pace} and mint $${Math.round(cap * 0.4)} of native stablecoin (250% CR) into the protocol stability/earn pool`,
            cadenceStep: (chain, txCost, n) =>
              `Execute ${n} bi-weekly stability-pool reward claims or 5% debt repayments on ${chain} to sustain continuous CDP borrower + staker snapshots (gas ~${txCost}/tx)`,
            riskCheck: () =>
              'Hold collateralization ratio strictly above 225% (buffer >=35% over liquidation price) and confirm secondary-market stablecoin peg depth',
            exitAction: 'Withdraw stablecoin from stability pool, repay 100% minted debt, close CDP trove, revoke token allowances, and save trove tx hashes',
            primaryRisk: 'Collateral price wick liquidation & stablecoin de-peg redemption risk',
          };
        }
          if (cat.includes('lending') || cat.includes('collateral market')) {
            return {
              actionLabel: 'Supply + Conservative Borrow',
              deployStep: (cap, chain, pace) =>
                `Supply $${cap} of USDC or major LST collateral on ${chain}${pace} and borrow $${Math.round(cap * 0.35)} (35% LTV) in correlated stablecoin to earn both supply and borrow weight`,
              cadenceStep: (chain, txCost, n) =>
                `Execute ${n} partial debt repayments or collateral rebalances every 14 days on ${chain} to log recurring active borrower checkpoints (gas ~${txCost}/tx)`,
              riskCheck: () =>
                'Keep Health Factor above 1.90, check oracle heartbeat bounds, and confirm borrow APR remains below expected net yield',
              exitAction: 'Repay borrowed principal plus accrued interest, withdraw supplied collateral, revoke lending-pool approvals, and archive position tx hashes',
              primaryRisk: 'Oracle wick liquidation & variable borrow-rate spikes',
            };
          }
            if (cat.includes('deriv') || cat.includes('perp') || cat.includes('basis') || cat.includes('leveraged')) {
              return {
                actionLabel: 'Margin Vault + Hedged Trades',
                deployStep: (cap, chain, pace) =>
                  `Deposit $${cap} USDC into the protocol margin/vault contract on ${chain}${pace} and place a 1.5x hedged limit position or delta-neutral basis deposit to register maker + LP activity`,
                cadenceStep: (chain, txCost, n) =>
                  `Rotate ${n} bi-weekly limit orders or funding settlements on ${chain} during balanced funding regimes to log multi-epoch volume without fee bleed (gas ~${txCost}/tx)`,
                riskCheck: () =>
                  'Cap effective leverage at <=2x, attach hard reduce-only stop orders, and review 8h funding direction every 48h to avoid negative carry',
                exitAction: 'Close all open perp/basis legs with reduce-only orders, withdraw free USDC margin, revoke margin-account allowance, and save fill tx hashes',
                primaryRisk: 'Negative funding-rate carry, liquidation wicks & ADL events',
              };
            }
            if (cat.includes('rwa') || cat.includes('payment') || cat.includes('card') || cat.includes('stablecoin wrapper')) {
              return {
                actionLabel: 'Yield RWA Mint & Earn Stake',
                deployStep: (cap, chain, pace) =>
                  `Acquire $${cap} of the protocol yield-bearing RWA/settlement token on ${chain}${pace} (via permissionless pool if direct mint gates KYC) and stake it inside the native earn vault`,
                cadenceStep: (chain, txCost, n) =>
                  `Execute ${n} bi-weekly yield-claim rolls or collateral-module transfers on ${chain} to establish continuous multi-epoch holder duration (gas ~${txCost}/tx)`,
                riskCheck: (cap) =>
                  `Inspect custodian reserve attestation date, secondary DEX slippage (<0.3% for $${cap} exit), and redemption cooldown terms before scaling`,
                exitAction: 'Unstake from the earn module, redeem or swap the RWA token back to USDC within <0.3% slippage, revoke approvals, and archive tx hashes',
                primaryRisk: 'Secondary DEX peg discount, redemption gate delays & KYC limits',
              };
            }
            if (cat.includes('prediction')) {
              return {
                actionLabel: 'Two-Sided Limit Market Making',
                deployStep: (cap, chain, pace) =>
                  `Fund $${cap} USDC on ${chain}${pace} and post resting two-sided limit bids across 3 near-expiry high-volume markets to earn maker spread and open-interest weight`,
                cadenceStep: (chain, txCost, n) =>
                  `Reallocate settled proceeds into ${n} fresh event contracts every 14 days on ${chain} to build distinct market count and time-weighted liquidity (gas ~${txCost}/tx)`,
                riskCheck: () =>
                  'Cap single-event exposure below 25% of capital and inspect UMA/oracle dispute rules before holding positions into final resolution',
                exitAction: 'Cancel unfilled limit orders, claim resolved market payouts to USDC, revoke exchange spender approval, and archive market tx hashes',
                primaryRisk: 'Oracle resolution disputes & binary outcome concentration',
              };
            }
            if (cat.includes('yield') || cat.includes('farm') || cat.includes('restaking') || cat.includes('staking') || cat.includes('btc') || cat.includes('chain') || cat.includes('cedefi')) {
              return {
                actionLabel: 'Native Vault / Staking Lock',
                deployStep: (cap, chain, pace) =>
                  `Stake or deposit $${cap} of native LST/BTC/stable asset into the core ${category} pool on ${chain}${pace} to begin accruing time-weighted epoch balance`,
                cadenceStep: (chain, txCost, n) =>
                  `Claim rewards or roll epoch deposits ${n} times (every 14 days) on ${chain} across distinct snapshot windows without splitting into dust wallets (gas ~${txCost}/tx)`,
                riskCheck: () =>
                  'Confirm unbonding period length, validator/operator slashing history, and secondary liquidity exit discount before locking capital',
                exitAction: 'Initiate full unbond/withdrawal upon hold completion, settle receipt tokens back to base asset, revoke allowances, and export tx CSV',
                primaryRisk: 'Unbonding lockup duration & LST/wrapper secondary exit discount',
              };
            }
            return {
              actionLabel: 'Core Contract Deposit & Roll',
              deployStep: (cap, chain, pace) =>
                `Deposit $${cap} of USDC or canonical native collateral into the flagship ${category} pool on ${chain}${pace} to establish verified time-weighted TVL`,
              cadenceStep: (chain, txCost, n) =>
                `Execute ${n} bi-weekly epoch claims, stake rolls, or position adjustments on ${chain} to qualify across multi-month activity snapshots (gas ~${txCost}/tx)`,
              riskCheck: () =>
                'Review contract audit coverage, multisig timelock delay, and instant-exit pool depth before leaving principal parked across epochs',
              exitAction: 'Withdraw 100% principal plus accrued rewards to your farming wallet, revoke contract token approvals, and archive all tx hashes',
              primaryRisk: 'Contract upgrade/admin key risk & pool exit liquidity depth',
            };
          }

          function fmtGas(usd: number): string {
            return `$${usd.toFixed(2)}`;
          }

          function ceilToNice(usd: number): number {
            if (usd <= 50) return 50;
            if (usd <= 250) return Math.ceil(usd / 50) * 50;
            if (usd <= 1000) return Math.ceil(usd / 100) * 100;
            return Math.ceil(usd / 250) * 250;
          }

          function buildFarmPlan(
            proto: SnapshotProtocol,
            category: string,
            ageDays: number | null,
          ): { steps: string[]; budget: FarmBudget } {
            const { bestChain, tier, txUsd, altChains } = pickOptimalChain(proto.chains);
            const baseCap =
              proto.tvl_usd >= 1_000_000_000
                ? 250
                : proto.tvl_usd >= 200_000_000
                  ? 150
                  : proto.tvl_usd >= 50_000_000
                    ? 100
                    : 50;

            const chg = proto.change_7d;
            const holdDays =
              (ageDays !== null && ageDays < 180) || (chg !== null && chg > 15)
                ? 60
                : ageDays !== null && ageDays <= 365
                  ? 45
                  : 30;

            const checkIns = Math.max(2, Math.round(holdDays / 14));
            const totalTxs = 4 + checkIns * 2;
            const estTotalGas = roundN(totalTxs * txUsd + (tier === 3 ? 3.0 : 0.15), 2);

            // Enforce strict <= 2.5% max gas-drag invariant (target <= 2.0%)
            const minViableCap = ceilToNice(estTotalGas / 0.02);
            const capitalUsd = Math.max(baseCap, minViableCap);
            const highGasScaled = capitalUsd > baseCap;
            const gasDragPct = roundN((estTotalGas / capitalUsd) * 100, 2);
            if (gasDragPct > 2.5) {
              throw new Error(`Gas drag ${gasDragPct}% exceeds 2.5% cap for ${proto.slug}`);
            }

            const tvlTierNote = highGasScaled
              ? `High-gas L1 · ${gasDragPct.toFixed(1)}% drag`
              : proto.tvl_usd >= 1_000_000_000
                ? 'high-TVL >=$1B pool (anti-dust floor)'
                : proto.tvl_usd >= 200_000_000
                  ? 'large $200M-$1B pool'
                  : proto.tvl_usd >= 50_000_000
                    ? 'mid $50M-$200M pool'
                    : 'low-dilution <$50M early pool';

            const paceNote =
              chg !== null && chg <= -10
                ? ` in two $${Math.round(capitalUsd / 2)} tranches 7d apart (pauses during ${roundN(chg, 1)}% 7d outflow)`
                : chg !== null && chg >= 15
                  ? ` immediately in one tranche to lock share during +${roundN(chg, 1)}% 7d inflow`
                  : '';

            const bridgeNote =
              altChains.length > 0
                  ? ` (chosen over ${altChains.slice(0, 2).join('/')} to cut gas)`
                  : '';
            const activeMinutes = 18 + checkIns * 5;
            const txCostLabel = fmtGas(txUsd);
            const pb = getCategoryPlaybook(category);
            const ageLabel = ageDays !== null ? `${ageDays}d tracked` : 'unlisted start date';
            const chgLabel = chg === null ? 'n/a 7d' : `${chg >= 0 ? '+' : ''}${roundN(chg, 1)}% 7d`;

            const steps: string[] = [
              `Wallet & Gas Funding (${bestChain}): Provision a clean wallet on ${bestChain}${bridgeNote} with $${capitalUsd} (${tvlTierNote}) plus $${Math.max(2, Math.ceil(estTotalGas + 1))} gas reserve. [Cost: ~${txCostLabel} bridge/transfer | Time: 5 min]`,
              `Core Deployment (${pb.actionLabel}): ${pb.deployStep(capitalUsd, bestChain, paceNote)}. [Capital: $${capitalUsd} | Gas: ~${fmtGas(txUsd * 2)} | Time: 10 min]`,
              `Epoch Activity Cadence (${checkIns}x): ${pb.cadenceStep(bestChain, txCostLabel, checkIns)}. Keep single-wallet size consolidated above dust floors. [Gas: ~${fmtGas(checkIns * 2 * txUsd)} | Time: ${checkIns * 5} min total]`,
              `Risk & Momentum Audit (${chgLabel}): ${pb.riskCheck(capitalUsd)}; re-verify TVL stability weekly (${chgLabel}). [Cost: $0 | Time: 5 min/wk]`,
              `Hold Window Discipline (${holdDays}d): Maintain uninterrupted position across ${holdDays} days (${ageLabel}; snapshot records no token) to capture multi-snapshot weighting. [Cost: $0 | Duration: ${holdDays} days]`,
              `Clean Exit & Approval Revoke: ${pb.exitAction} on ${bestChain} once the ${holdDays}d window closes. [Exit gas: ~${fmtGas(txUsd * 2)} | Time: 8 min]`,
            ];

            return {
              steps,
              budget: {
                best_chain: bestChain,
                chain_tier: tier,
                tx_cost_usd: txUsd,
                capital_usd: capitalUsd,
                est_total_gas_usd: estTotalGas,
                gas_drag_pct: gasDragPct,
                high_gas_scaled: highGasScaled,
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
                p.calibrated &&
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

            // Clean DeFi calibration cohort: exclude CEX, Bridges, Liquid Staking/Restaking, Restaked BTC, and L2/L1 Chain gas tokens
            const calibRaw = liveRows.filter(
              (p) =>
                !CALIB_EXCLUDED_CATEGORIES.has(p.category ?? '') &&
                p.mcap_usd !== null &&
                p.mcap_usd > 0 &&
                p.tvl_usd > 0,
            );
            const calibPoints: CalibPoint[] = calibRaw.map((p) => {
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

            const { alpha, beta, weights, catStats } = fitHuberAndShrinkage(calibPoints, HUBER_DELTA, SHRINK_K);
            const alphaFit = roundN(alpha, 6);
            const betaFit = roundN(beta, 6);
            const loo = runLooValidation(calibPoints);

            const calibScatter: CalibScatterPoint[] = calibRaw
              .map((p, idx) => ({
                x: roundN(Math.log10(p.tvl_usd), 3),
                y: roundN(Math.log10(p.mcap_usd!), 3),
                w: roundN(weights[idx]!, 2),
                name: p.name,
                cat: p.category ?? 'Uncategorized',
              }))
              .sort((a, b) => a.x - b.x || a.name.localeCompare(b.name));
            const downweightedCount = calibScatter.filter((pt) => pt.w < 0.75).length;

            // Rank only standalone pre-token protocols (40 Watchlist + 138 Early <$50M = 178 rows).
            // Isolate the 20 >=$50M off-watchlist sub-protocols (excluded by DefiLlama parentProtocol) into their own audit tab.
            const prePool: Array<{ proto: SnapshotProtocol; bucket: 'watchlist' | 'early' }> = [
              ...watchlistRows.map((proto) => ({ proto, bucket: 'watchlist' as const })),
              ...earlyRows.map((proto) => ({ proto, bucket: 'early' as const })),
            ];

            // Export ALL 416 live-token protocols with clean 4-way role taxonomy.
            const liveSummaries: LiveCompSummary[] = liveRows
              .map((p) => {
                const cat = p.category ?? 'Uncategorized';
                let isCalib = false;
                let liveRole: LiveCompSummary['live_role'];
                if (cat === 'CEX') {
                  liveRole = 'CEX (Excluded)';
                } else if (CALIB_EXCLUDED_CATEGORIES.has(cat)) {
                  liveRole = 'Bridge/L2 Gas (Excluded)';
                } else if (p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0) {
                  isCalib = true;
                  liveRole = 'Calibration Comp';
                } else {
                  liveRole = 'Live Token (No MCap)';
                }
                return {
                  slug: p.slug,
                  name: p.name,
                  symbol: p.symbol,
                  category: cat,
                  chains: p.chains,
                  tvl_usd: p.tvl_usd,
                  mcap_usd: p.mcap_usd,
                  change_7d: p.change_7d !== null ? roundN(p.change_7d, 2) : null,
                  age_days: computeAgeDays(p.listed_at, asOfMs),
                  ratio: p.mcap_usd !== null && p.tvl_usd > 0 ? roundN(p.mcap_usd / p.tvl_usd, 2) : null,
                  calibrated: isCalib,
                  live_role: liveRole,
                };
              })
              .sort(
                (a, b) =>
                  Number(b.calibrated) - Number(a.calibrated) ||
                  (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) ||
                  b.tvl_usd - a.tvl_usd ||
                  a.slug.localeCompare(b.slug),
              );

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

              const { steps, budget } = buildFarmPlan(proto, category, ageDays);
              const comps = selectComparables(proto, category, liveSummaries);
              // Optimal-chain consistency: place selected optimal farm chain first in display chain list
              const orderedChains = proto.chains.includes(budget.best_chain)
                ? [budget.best_chain, ...proto.chains.filter((c) => c !== budget.best_chain)]
                : proto.chains;

              return {
                slug: proto.slug,
                name: proto.name,
                implied_value_usd: implied,
                farm_steps: steps,
                bucket,
                category,
                chains: orderedChains,
                tvl_usd: proto.tvl_usd,
                change_7d: chgStored,
                listed_at: proto.listed_at,
                age_days: ageDays,
                bear_usd: bearUsd,
                bull_usd: bullUsd,
                implied_tvl_mult: roundN(implied / Math.max(1, proto.tvl_usd), 3),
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

            if (
              rankedRows.length + subprotocolSummaries.length + liveSummaries.length + excludedSummaries.length !==
              snapshot.protocols.length
            ) {
              throw new Error('Universe accounting mismatch');
            }

            const radar: RadarPayload = {
              model_id: 'radar-huber-eb-v4',
              as_of: snapshot.as_of,
              source: snapshot.source,
              floor_usd: snapshot.floor_usd,
              counts: {
                total: snapshot.protocols.length,
                ranked: rankedRows.length,
                watchlist: watchlistRows.length,
                early: earlyRows.length,
                subprotocols: offlistRows.length,
                live: liveSummaries.length,
                live_calibrated: calibPoints.length,
                excluded: excludedRows.length,
                exclusion_reasons: reasonCounts,
              },
              fit: {
                alpha: alphaFit,
                beta: betaFit,
                huber_delta: HUBER_DELTA,
                downweighted_count: downweightedCount,
                shrink_k: SHRINK_K,
                w_g: W_G,
                w_a: W_A,
                ...loo,
                calib_points: calibScatter,
                categories: categoryTable,
              },
              rows: rankedRows,
              subprotocols_sample: subprotocolSummaries,
              live_sample: liveSummaries,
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
