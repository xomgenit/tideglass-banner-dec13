// Tideglass Banner — a turn-based tactics game entry for make.fun
// (Node 22, standard library only).
//
// The game itself is the static site in game/: game/index.html plus its ES
// modules, playable offline in a desktop browser with no network request
// and no build step. This program hands the entry in. It copies game/ and
// screenshots/ from beside this file into the output directory (/output in
// the grader; MAKEFUN_OUTPUT_DIR stands in for it locally) and writes
// dossier.json there with buildDossier from the vendored make.fun library,
// so the judge reads the same summary the scorer rebuilds.
//
// Run it locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Serve the game itself with any static server rooted at game/, e.g.:
//   npx serve game        (or open game/index.html in Chrome)

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps: text_max_bytes shapes the dossier text; the rest refuse
// an entry the scorer would refuse (more than 4 screenshots, one over
// 256 KiB, an oversized game tree), so a local run fails here first with
// the reason named.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const shots = readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.'));
  console.log(
    `tideglass-banner: game/ + ${shots.length} screenshots (${shots.sort().join(', ')}) copied to ${out}, ` +
    `dossier.json written (${dossier.length} bytes)`,
  );
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`tideglass-banner: buildDossier refused this entry: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
