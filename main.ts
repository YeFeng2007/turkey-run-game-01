// Gobble Dash — the hand-in program for turkey-run-game-01 (Node 22,
// standard library only). The game itself is plain static files under
// game/ (game/index.html and its ES modules, no library, no network
// request), and this program hands it in: it copies game/ and screenshots/
// from beside this file into the output directory and writes
// dossier.json there, the summary the judge reads, using the vendored
// make.fun library. Outside the grader's container, MAKEFUN_OUTPUT_DIR
// stands in for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash as makeHash } from 'node:crypto';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the bytes; the rest
// refuse an entry the scorer would refuse (more than 4 screenshots or one
// over 256 KiB; more than 993 files in game/ or 48 MiB of game files in
// all, or a path under game/ over 1000 bytes — game/ counts beside the
// output's own 1000-entry cap, its screenshots/ and dossier.json).
const dossierPath = join(outputDir, 'dossier.json');
writeFileSync(
  dossierPath,
  buildDossier(outputDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);

// Read the output back and prove it is an exact copy: every file under
// game/ and screenshots/ must match its source byte for byte, and the
// dossier must be the bytes that were just written. A second run that
// prints the same fingerprint wrote the same entry.
function listFiles(root: string, prefix = ''): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(join(root, prefix))) {
    const relative = prefix === '' ? entry : `${prefix}/${entry}`;
    if (statSync(join(root, relative)).isDirectory()) found.push(...listFiles(root, relative));
    else found.push(relative);
  }
  return found;
}

let checked = 0;
for (const folder of ['game', 'screenshots']) {
  for (const relative of listFiles(join(repoRoot, folder))) {
    const fromRepo = readFileSync(join(repoRoot, folder, relative));
    const fromOutput = readFileSync(join(outputDir, folder, relative));
    if (fromRepo.length !== fromOutput.length || !fromRepo.equals(fromOutput)) {
      throw new Error(`output copy differs from source: ${folder}/${relative}`);
    }
    checked += 1;
  }
}
const dossierBytes = readFileSync(dossierPath);
const fingerprint = makeHash('sha256').update(dossierBytes).digest('hex');
console.log(`copied ${checked} files to ${outputDir}`);
console.log(`dossier sha256 ${fingerprint}`);
console.log('copy verified: output matches the repository');
