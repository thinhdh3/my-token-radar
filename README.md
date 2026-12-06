# Token Launch Radar (`token-radar-01`)

[![make.fun token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/thinhdh3/my-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/thinhdh3/my-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

Pre-token launch valuation model and chain-aware farm execution radar built for the [make.fun `token-radar-01` bounty](https://make.fun/bounty/token-radar-01).

## Highlights (v4 — `radar-huber-eb-v4`)

- **Huber IRLS Size-Curve Valuation (`n=93` Clean DeFi Peers):** Replaces outlier-sensitive OLS with **Iteratively Reweighted Least Squares (IRLS) Huber regression (`δ = 1.0`)** + Empirical Bayes category shrinkage (`k = 12`) + bounded 7d momentum & age maturity, excluding Bridges, CEXs, Liquid Staking/Restaking, and Chain gas tokens from the regression fit so extreme outliers (`43/93` downweighted) cannot distort valuations (`LOO-CV ln-RMSE 2.012`, `38.7%` within `2×`, `45.2%` within `3×` — outperforming OLS, Global Ratio, and Category Ratio).
- **Exact `758 / 758` Disjoint Universe Accounting:**
  - **178 Ranked Standalone Pre-Token (`board.json`):** `40/40` Watchlist (`≥$50M` floor) + `138` Early Discoveries (`<$50M`), so the Top 10 is 100% standalone Watchlist protocols.
  - **20 Sub-Protocols (`≥$50M`):** Off-watchlist protocols excluded by DefiLlama's `parentProtocol` rule, isolated in their own audit tab with explicit parent-token risk notes.
  - **416 Live Token Recorded:** All `416` trading-token protocols inspectable in the UI with 4 explicit role badges (`93 Calibration Comp`, `94 Bridge/L2 Gas (Excluded)`, `14 CEX (Excluded)`, `215 Live Token (No MCap)`).
  - **144 Excluded Derivatives / Noise:** Bridges, LST/LRT derivatives, no-token CEXs, wrapped/staked products, and versioned pools.
- **Strict `≤ 2.5%` Gas-Drag Farm Economics & Optimal-Chain Consistency:** Every protocol selects its lowest-gas execution chain (`$0.01`–`$4.50`/tx), lists that chain first in the board display, and automatically scales minimum viable working capital (`$50`–`$250` on L2s/Solana, `$2,000`–`$2,250` on Ethereum/Bittensor L1) so total estimated gas never exceeds `2.0%–2.5%` of capital.
- **Judge-Readable Client Verifiers & Bespoke SVGs:** Embeds `recomputeHuberImplied`, `verifyUniverseAudit`, and `verifyFarmEconomics` directly inside `dashboard/app.js` proving exact `$0` drift across `178/178` rows, `758/758` universe reconciliation, and `≤ 2.0%` max gas drag alongside an **Empirical Calibration Scatter SVG** (highlighting Huber outliers) and Detail Drawer **Valuation Waterfall SVG**.
- **Zero Dependencies & Offline Static Dashboard:** Pure Node.js 22.18+ standard library (`main.ts`, `lib/model.ts`, `vendor/makefun-board.ts`), zero external URLs, and `< 56 KB` total `dashboard/` source (`0` bytes truncated in `dossier.json`).

## Run

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json
```

Outputs written deterministically to `out/`:
- `out/board.json` — 178 ranked standalone pre-token protocols (`40/40` watchlist coverage)
- `out/data.js` — full 758-protocol accounting, Huber scatter weights, 4-model LOO-CV benchmarks, peer comps, and farm budgets
- `out/dashboard/` — `index.html`, `app.css`, `app.js` (`< 56 KB`, zero network URLs)
- `out/screenshots/` — `1-board.png`, `2-detail.png`, `3-filtered.png`, `4-audit.png` (`1440×900`)
- `out/dossier.json` — canonical judge dossier via `vendor/makefun-board.ts`

## License

MIT — see [LICENSE](LICENSE).
