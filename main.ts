import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';
import { ENTRY_FEATURES, ENTRY_TITLE } from './game/src/outline.js';

export { ENTRY_TITLE };

const source = fileURLToPath(new URL('.', import.meta.url));
const output = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(output, { recursive: true });
for (const directory of ['game', 'screenshots']) {
  cpSync(join(source, directory), join(output, directory), { recursive: true });
}
const dossier = buildDossier(output, caps);
const dossierText = JSON.parse(Buffer.from(dossier).toString('utf8')).text;
if (ENTRY_FEATURES.length !== 6 || !dossierText.includes(ENTRY_TITLE)) {
  throw new Error('The canonical dossier must contain the six-item source outline.');
}
writeFileSync(join(output, 'dossier.json'), dossier);
console.log(`Canonical offline dossier built with source outline: ${ENTRY_TITLE}`);
