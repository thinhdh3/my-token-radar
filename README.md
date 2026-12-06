# Token Launch Radar (`token-radar-01`)

[![make.fun token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/thinhdh3/my-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/thinhdh3/my-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

Pre-token launch valuation model and chain-aware farm execution radar built for the [make.fun `token-radar-01` bounty](https://make.fun/bounty/token-radar-01).

## Highlights (v3 — `radar-eb-pl-v3`)

- **Exact 758 / 758 Disjoint Universe Accounting:**
  - **178 Ranked Standalone Pre-Token (`board.json`):** `40/40` Watchlist (`≥$50M` floor) + `138` Early Discoveries (`<$50M`), so the Top 10 is 100% standalone Watchlist protocols.
  - **20 Sub-Protocols (`≥$50M`):** Off-watchlist protocols omitted by DefiLlama's `parentProtocol` rule, isolated in their own audit tab with explicit parent-token risk notes.
  - **416 Live Token Recorded:** All `416` trading-token protocols inspectable in the UI, explicitly tagging the `119` non-CEX calibration peers vs `14` CEX and `283` no-MCap live records.
  - **144 Excluded Derivatives / Noise:** Bridges, liquid staking/restaking derivatives, no-token CEXs, wrapped/staked products, and versioned pools.
- **Rule-Compliant Snapshot Valuation (`radar-eb-pl-v3`):** Calibrates a sub-linear power-law slope (`β = 0.472`), Empirical Bayes category shrinkage (`k = 20`), bounded 7-day TVL momentum, and tracked-age maturity strictly from snapshot data (`ln-RMSE 2.092`, `46.2%` within `3×` in LOO-CV across `n=119` peers) — without predicting whether or when a token is issued.
- **Client-Side Verification & Bespoke SVGs:** Embeds `recomputeImplied(row, fit)` inside `dashboard/app.js` verifying `178/178` rows with exact `$0` drift vs `board.json`, alongside a Detail Drawer **Valuation Waterfall SVG** and a dedicated **Model & 758 Audit** view featuring an **Empirical Calibration Scatter SVG** and LOO-CV benchmark table.
- **Concrete Costed 6-Step Farm Plans:** Tailors every protocol's playbook to its category, optimal lowest-gas execution chain (`$0.01`–`$4.50`/tx), TVL dilution tier, 7-day inflow/outflow pacing, and tracked age, with explicit `$` capital, `$` gas, active minutes, hold window, and approval revocation steps.
- **Zero Dependencies & Offline Static Dashboard:** Pure Node.js 22.18+ standard library (`main.ts`, `lib/model.ts`, `vendor/makefun-board.ts`), zero external URLs, and `< 56 KB` total `dashboard/` source (`0` bytes truncated in `dossier.json`).

## Run

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json
```

Outputs written deterministically to `out/`:
- `out/board.json` — 178 ranked standalone pre-token protocols (`40/40` watchlist coverage)
- `out/data.js` — full 758-protocol accounting, calibration scatter coordinates, LOO-CV metrics, peer comps, and farm budgets
- `out/dashboard/` — `index.html`, `app.css`, `app.js` (`< 56 KB`, zero network URLs)
- `out/screenshots/` — `1-board.png`, `2-detail.png`, `3-filtered.png`, `4-audit.png` (`1440×900`)
- `out/dossier.json` — canonical judge dossier via `vendor/makefun-board.ts`

## License

MIT — see [LICENSE](LICENSE).
