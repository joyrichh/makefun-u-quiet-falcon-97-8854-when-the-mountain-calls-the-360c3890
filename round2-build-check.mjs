import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';
import { ENTRY_FEATURES, ENTRY_TITLE } from './game/src/outline.js';

const outputs = process.argv.slice(2).map(path => resolve(path));
assert.equal(ENTRY_FEATURES.length, 6, 'the source outline must enumerate six features');
assert.equal(outputs.length, 2, 'Usage: node round2-build-check.mjs <first main.ts output> <second main.ts output>');
assert.notEqual(outputs[0], outputs[1], 'build outputs must use separate directories');
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function manifest(directory, prefix = '') {
  const entries = [];
  for (const name of readdirSync(directory).sort()) {
    const absolute = join(directory, name);
    const relative = prefix ? `${prefix}/${name}` : name;
    const info = lstatSync(absolute);
    assert(info.isDirectory() || info.isFile(), `non-plain output entry: ${relative}`);
    if (info.isDirectory()) {
      entries.push({ path: `${relative}/`, bytes: 0 });
      entries.push(...manifest(absolute, relative));
    } else {
      const bytes = readFileSync(absolute);
      entries.push({ path: relative, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
    }
  }
  return entries;
}

for (const output of outputs) {
  const written = readFileSync(join(output, 'dossier.json'));
  assert.deepEqual(written, Buffer.from(buildDossier(output, caps)), 'main.ts must write exactly the unchanged library bytes');
  const text = JSON.parse(written.toString('utf8')).text;
  assert(text.includes(ENTRY_TITLE), 'the canonical source text must contain the full numbered outline');
  for (const feature of ENTRY_FEATURES) assert(text.includes(feature), `missing outline feature: ${feature}`);
  assert(written.length <= 1572864, 'dossier exceeds 1.5 MiB');
}
const firstManifest = manifest(outputs[0]);
assert.deepEqual(manifest(outputs[1]), firstManifest, 'both main.ts runs must emit identical paths and file bytes');
assert(firstManifest.length <= 1000, 'whole output exceeds 1000 entries');
assert(firstManifest.reduce((sum, entry) => sum + entry.bytes, 0) <= 67108864, 'whole output exceeds 64 MiB');
const game = manifest(join(outputs[0], 'game'));
const screenshots = manifest(join(outputs[0], 'screenshots'));
assert(screenshots.length >= 3 && screenshots.length <= 4, 'three or four real screenshots are required');
for (const image of screenshots) {
  assert(/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}\.(jpg|jpeg|png)$/.test(image.path), `invalid screenshot name: ${image.path}`);
  assert(image.bytes <= caps.screenshots.max_bytes, `${image.path} exceeds 256 KiB`);
}
const dossier = readFileSync(join(outputs[0], 'dossier.json'));
console.log(JSON.stringify({
  comparedBuilds: 2,
  byteIdenticalBuilds: true,
  byteIdenticalLibraryRebuilds: 2,
  dossierBytes: dossier.length,
  dossierSha256: createHash('sha256').update(dossier).digest('hex'),
  gameEntries: game.length,
  gameBytes: game.reduce((sum, entry) => sum + entry.bytes, 0),
  indexBytes: readFileSync(join(outputs[0], 'game', 'index.html')).length,
  screenshots: screenshots.map(image => ({ name: image.path, bytes: image.bytes })),
  outlineFeatures: ENTRY_FEATURES.length,
  screenshotsStatus: 'Round-seven captures TAKEN/viewed by lead at f63283d (report e8bb59f), see ROUND7.md',
}, null, 2));
