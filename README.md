# Token Launch Radar (`token-radar-01`)

[![make.fun token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/thinhdh3/my-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/thinhdh3/my-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

Pre-token launch valuation model and chain-aware farm execution radar built for the [make.fun `token-radar-01` bounty](https://make.fun/bounty/token-radar-01).

## Highlights (v2 — `radar-eb-pl-v2`)

- **Standalone Universe Accounting (`758 / 758` protocols):** Ranks **178** clean standalone pre-token protocols (**40/40 Watchlist `≥$50M`** + **138 Early `<$50M`**) so the Top 10 is 100% standalone Watchlist protocols, while isolating **20 Sub-Protocols `≥$50M`** (parent-token risk audit tab), **416 Live Token** records (`119` non-CEX comparables with positive market cap used for calibration), and **144 Excluded** bridges, liquid staking/restaking derivatives, CEXs, and versioned pools.
- **Empirical Bayes Category-Shrunk Power-Law Valuation (`radar-eb-pl-v2`):** Fits a sub-linear TVL scaling slope (`β = 0.472`) on live DeFi tokens via log-space OLS, applies Empirical Bayes category shrinkage (`k = 20`), bounded 7-day TVL momentum, and tracked-age maturity adjustments, validated out-of-sample with **Leave-One-Out Cross-Validation (LOO-CV)** (`46.2%` within `3×` actual market cap, `ln-RMSE = 2.092` vs `2.270` global linear ratio and `2.446` category ratio).
- **Client-Side Verification & Bespoke Inline SVGs:** Embeds `recomputeImplied(row, fit)` inside `dashboard/app.js` verifying `178/178` rows with exact `$0` drift vs `board.json`, plus a pure-JS **Empirical Calibration Scatter Plot SVG** (all 119 live DeFi peers + regression line + P25–P75 band) and a **Detail Drawer Valuation Waterfall SVG**.
- **Chain-Aware Costed 6-Step Farm Plans:** Selects the lowest-gas execution chain for every protocol across Tier 1 (`<$0.05/tx`), Tier 2 (`~$0.35/tx`), and Tier 3 (`~$4.50/tx`) networks, sizing working capital, total gas budget, active effort minutes, hold window, and category-specific risk guardrails.
- **Zero Dependencies & Offline Static Dashboard:** Pure Node.js 22.18+ standard library (`main.ts`, `lib/model.ts`, `vendor/makefun-board.ts`) and self-contained offline `dashboard/` (`< 60 KB` total source, zero truncation in `dossier.json`, zero external URLs).

## Run

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json
```

Outputs written deterministically to `out/`:
- `out/board.json` — 178 ranked standalone pre-token protocols (`40/40` watchlist coverage)
- `out/data.js` — calibrated model diagnostics, 119 scatter coordinates, LOO-CV bands, peer comparables, and farm budgets
- `out/dashboard/` — `index.html`, `app.css`, `app.js`
- `out/screenshots/` — `1-board.png`, `2-detail.png`, `3-filtered.png` (`1440×900`)
- `out/dossier.json` — canonical judge dossier via `vendor/makefun-board.ts`

## License

MIT — see [LICENSE](LICENSE).
