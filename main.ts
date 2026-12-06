// Token Launch Radar entrypoint (token-radar-01).
// Runs directly on Node.js 22.18+ standard library with zero external packages and zero network calls.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRadar, parseSnapshot, renderDataJs, validateBoard } from './lib/model.ts';
import { PLAIN_NAME, buildDossier } from './vendor/makefun-board.ts';

const ROOT_DIR = fileURLToPath(new URL('.', import.meta.url));

const DOSSIER_CAPS = {
  text_max_bytes: 65_536,
  screenshots: { max: 4, max_bytes: 524_288 },
  dashboard: { max_files: 400, max_bytes: 4_194_304 },
} as const;

function readCliFlag(flag: string, fallback: string): string {
  const exact = `--${flag}`;
  const idx = process.argv.indexOf(exact);
  if (idx >= 0 && idx + 1 < process.argv.length) return process.argv[idx + 1]!;
  const eqPrefix = `--${flag}=`;
  const inline = process.argv.find((item) => item.startsWith(eqPrefix));
  return inline !== undefined ? inline.slice(eqPrefix.length) : fallback;
}

function copyCleanDir(srcDir: string, dstDir: string): string[] {
  if (!existsSync(srcDir)) return [];
  mkdirSync(dstDir, { recursive: true });
  const names = readdirSync(srcDir)
    .filter((name) => !name.startsWith('.'))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  const copied: string[] = [];
  for (const name of names) {
    const srcPath = join(srcDir, name);
    if (!statSync(srcPath).isFile()) continue;
    if (!PLAIN_NAME.test(name)) {
      throw new Error(`Invalid output filename "${name}" in ${srcDir}`);
    }
    copyFileSync(srcPath, join(dstDir, name));
    copied.push(name);
  }
  return copied;
}

function main(): void {
  const inputArg = readCliFlag('input', '/input');
  const snapshotPath = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
  if (!existsSync(snapshotPath)) {
    process.stderr.write(`token-radar: snapshot not found at ${snapshotPath}\n`);
    process.exit(2);
  }

  const outputDir = readCliFlag('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

  const snapshot = parseSnapshot(readFileSync(snapshotPath, 'utf8'));
  const { board, radar } = buildRadar(snapshot);

  const accounted = radar.counts.ranked + radar.counts.subprotocols + radar.counts.live + radar.counts.excluded;
  if (accounted !== radar.counts.total) {
    process.stderr.write(`token-radar: accounting mismatch (${accounted} !== ${radar.counts.total})\n`);
    process.exit(1);
  }

  const gateErr = validateBoard(board, snapshot);
  if (gateErr !== null) {
    process.stderr.write(`token-radar: board validation failed: ${gateErr}\n`);
    process.exit(1);
  }

  mkdirSync(outputDir, { recursive: true });
  writeFileSync(join(outputDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
  writeFileSync(join(outputDir, 'data.js'), renderDataJs(radar));

  const dashFiles = copyCleanDir(join(ROOT_DIR, 'dashboard'), join(outputDir, 'dashboard'));
  if (!dashFiles.includes('index.html')) {
    process.stderr.write('token-radar: dashboard/index.html is missing\n');
    process.exit(1);
  }

  const shotFiles = copyCleanDir(join(ROOT_DIR, 'screenshots'), join(outputDir, 'screenshots'));
  if (shotFiles.length < 3 || shotFiles.length > 4) {
    process.stderr.write(`token-radar: expected 3-4 screenshots in screenshots/, found ${shotFiles.length}\n`);
    process.exit(1);
  }

  const maxDrag = Math.max(...radar.rows.map((r) => r.budget.gas_drag_pct));
  if (maxDrag > 2.5) {
    process.stderr.write(`token-radar: max gas drag ${maxDrag}% exceeds 2.5%\n`);
    process.exit(1);
  }

  const dossierBytes = buildDossier(outputDir, DOSSIER_CAPS);
  writeFileSync(join(outputDir, 'dossier.json'), dossierBytes);

  process.stdout.write(
    `token-radar: ${radar.counts.ranked} standalone ranked (${radar.counts.watchlist}/40 watchlist + ${radar.counts.early} early <$50M) + ${radar.counts.subprotocols} sub-protocols + ${radar.counts.live} live (${radar.counts.live_calibrated} Huber calibrated, ${radar.fit.downweighted_count} downweighted) + ${radar.counts.excluded} excluded = ${accounted}/${radar.counts.total}\n` +
    `token-radar: LOO-CV ln-RMSE ${radar.fit.loo_ln_rmse} (OLS ${radar.fit.ols_ln_rmse}, global ${radar.fit.starter_ln_rmse}, cat ${radar.fit.naive_ln_rmse}), within-2x ${radar.fit.loo_within_2x_pct}%, within-3x ${radar.fit.loo_within_3x_pct}%, max gas drag ${maxDrag}%\n` +
    `token-radar: wrote board.json, data.js, dashboard/ (${dashFiles.length} files), screenshots/ (${shotFiles.length} images), dossier.json (${dossierBytes.length} bytes)\n`,
  );
}

main();
