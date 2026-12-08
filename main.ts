// Token Launch Radar: the entrypoint.
//
// What this program does, in order:
//   1. Finds the sealed snapshot (default /input/snapshot.json, or --input <file|dir>).
//   2. Scores every rankable pre-token protocol with the model in lib/model.ts.
//   3. Refuses to hand in a board the gate would refuse (boardIssue says why).
//   4. Writes board.json and the dashboard's data.js into the output directory
//      (default /output, or --output <dir>, or $MAKEFUN_OUTPUT_DIR).
//   5. Copies dashboard/ and screenshots/ beside them; the hand-in needs at least
//      three screenshots with plain file names.
//   6. Writes dossier.json last, with the vendored make.fun library, under the
//      scorer's own caps: the dashboard text is capped at 65,536 bytes and each
//      screenshot at 512 KiB, at most four of them.
//
// Node 22, standard library only. Run it locally like this:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const root = fileURLToPath(new URL('.', import.meta.url));

// The scorer's caps, mirrored from the kit so a bad hand-in fails here first.
const DOSSIER_TEXT_MAX = 65_536;
const SHOT_CAPS = { max: 4, max_bytes: 524_288 };
const SHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** One --flag value out of argv: `--flag value` or `--flag=value`, else the fallback. */
function flag(name: string, fallback: string): string {
  const spaced = process.argv.indexOf(`--${name}`);
  if (spaced >= 0 && spaced + 1 < process.argv.length) return process.argv[spaced + 1]!;
  const joined = process.argv.find((a) => a.startsWith(`--${name}=`));
  return joined === undefined ? fallback : joined.slice(name.length + 3);
}

/** Stop the run with a message on stderr and the given exit code. */
function fail(code: number, message: string): never {
  process.stderr.write(`token radar: ${message}\n`);
  process.exit(code);
}

const inputArg = flag('input', '/input');
const snapshotPath = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(snapshotPath)) {
  fail(2, `no snapshot at ${snapshotPath}: pass --input <snapshot.json|directory> or mount the sealed /input`);
}
const outDir = flag('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(snapshotPath, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const problem = boardIssue(board, snapshot);
if (problem !== null) fail(1, `the model wrote a board the gate refuses: ${problem}`);

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(outDir, 'data.js'), dataScript(radar));

/** Copy a folder's regular files (dotfiles skipped) into the output; returns the names copied. */
function copyFolder(name: string): string[] {
  const from = join(root, name);
  if (!existsSync(from)) return [];
  const to = join(outDir, name);
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const entry of readdirSync(from)) {
    if (entry.startsWith('.')) continue;
    const path = join(from, entry);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, entry));
    copied.push(entry);
  }
  return copied;
}

copyFolder('dashboard');
const shots = copyFolder('screenshots');
if (shots.length < 3) {
  fail(1, `screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view`);
}
for (const name of shots) {
  if (!SHOT_NAME.test(name)) fail(1, `screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters`);
}

// The dossier goes last on purpose: the scorer rebuilds it from this very output
// directory and compares the bytes, so nothing may be written after it.
writeFileSync(
  join(outDir, 'dossier.json'),
  buildDossier(outDir, {
    text_max_bytes: DOSSIER_TEXT_MAX,
    screenshots: SHOT_CAPS,
    dashboard: { max_files: 400, max_bytes: 4_194_304 },
  }),
);

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ` +
    `${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)\n` +
    `token radar: wrote board.json, data.js, dashboard and ${shots.length} screenshots plus dossier.json into ${outDir}\n`,
);
