import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { forecastAction, hostiles, nearestEnemy } from '../game/src/encounter.js';
import { tacticalHeadline } from '../game/src/render.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const verifyOnly = process.argv.includes('--verify-only');
const candidates = [
  process.env.CHROME_BIN,
  '/home/hatch/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/opt/meta-chromium/chrome',
].filter(Boolean);
const executable = candidates.find(candidate => existsSync(candidate));
if (!executable) throw new Error('Chrome unavailable: all four round-seven frames are STALE. The lead must rerun outside the sandbox.');
const profile = mkdtempSync(join(root, 'shots', '.chrome-'));
const browser = spawn(executable, [
  '--headless', '--no-sandbox', '--disable-dev-shm-usage',
  '--disable-background-networking', '--disable-component-update', '--disable-sync',
  '--disable-default-apps', '--disable-domain-reliability', '--metrics-recording-only',
  '--no-first-run', '--no-default-browser-check', '--allow-file-access-from-files',
  '--disable-features=MediaRouter,OptimizationHints,AutofillServerCommunication',
  '--remote-debugging-pipe', `--user-data-dir=${profile}`, 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });

let nextId = 0;
let buffered = '';
let browserErrors = '';
let exited = false;
const pending = new Map();
const errors = [];
const externalRequests = [];
browser.stderr.on('data', chunk => { browserErrors = (browserErrors + chunk).slice(-6000); });
browser.on('error', error => {
  for (const request of pending.values()) request.reject(error);
  pending.clear();
});
browser.on('exit', (code, signal) => {
  exited = true;
  for (const request of pending.values()) request.reject(new Error(`Chrome exited (${code ?? signal}). ${browserErrors}`));
  pending.clear();
});
browser.stdio[3].on('error', () => {});
browser.stdio[4].on('data', chunk => {
  buffered += chunk.toString();
  for (;;) {
    const boundary = buffered.indexOf('\0');
    if (boundary === -1) break;
    const message = JSON.parse(buffered.slice(0, boundary));
    buffered = buffered.slice(boundary + 1);
    if (message.id) {
      const request = pending.get(message.id);
      if (!request) continue;
      pending.delete(message.id);
      clearTimeout(request.timer);
      if (message.error) request.reject(new Error(JSON.stringify(message.error)));
      else request.resolve(message.result);
    } else if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails);
    else if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') errors.push(message.params.args);
    else if (message.method === 'Network.requestWillBeSent' && !/^(file:|data:)/.test(message.params.request.url)) {
      externalRequests.push(message.params.request.url);
    } else if (message.method === 'Fetch.requestPaused') {
      const request = message.params;
      const allowed = /^(file:|data:)/.test(request.request.url);
      command(allowed ? 'Fetch.continueRequest' : 'Fetch.failRequest', allowed ? { requestId: request.requestId } : { requestId: request.requestId, errorReason: 'BlockedByClient' }, message.sessionId).catch(() => {});
    }
  }
});

function command(method, params = {}, sessionId) {
  if (exited) return Promise.reject(new Error(`Chrome is not running. ${browserErrors}`));
  const id = ++nextId;
  return new Promise((resolveResult, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`Chrome timed out: ${method}. ${browserErrors}`));
    }, 12000);
    pending.set(id, { resolve: resolveResult, reject, timer });
    browser.stdio[3].write(`${JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })}\0`);
  });
}

let session;
async function evaluate(expression) {
  const result = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, session);
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
}

async function open(query = '') {
  await command('Page.navigate', { url: `${pathToFileURL(join(root, 'game/index.html')).href}${query}` }, session);
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (errors.length) throw new Error(`Browser error: ${JSON.stringify(errors)}`);
    if (await evaluate('Boolean(window.mountain && document.getElementById("game").dataset.ready)')) {
      await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
      return;
    }
    await new Promise(resolveWait => setTimeout(resolveWait, 50));
  }
  throw new Error('The game did not boot within five seconds.');
}

async function keypress(key, code = key) {
  await command('Input.dispatchKeyEvent', { type: 'keyDown', key, code }, session);
  await command('Input.dispatchKeyEvent', { type: 'keyUp', key, code }, session);
}

async function snapshot() {
  return evaluate('JSON.parse(JSON.stringify(window.mountain.state))');
}

try {
  const target = await command('Target.createTarget', { url: 'about:blank' });
  session = (await command('Target.attachToTarget', { targetId: target.targetId, flatten: true })).sessionId;
  await command('Page.enable', {}, session);
  await command('Runtime.enable', {}, session);
  await command('Network.enable', {}, session);
  await command('Fetch.enable', { patterns: [{ urlPattern: 'http*' }] }, session);
  await command('Emulation.setDeviceMetricsOverride', { width: 1280, height: 480, deviceScaleFactor: 1, mobile: false }, session);
  await open('?seed=731204');
  let state = await snapshot();
  assert.equal(state.turns, 0);
  assert.equal(state.player.x, 2);
  await keypress('ArrowRight');
  await keypress('ArrowDown');
  state = await snapshot();
  assert.equal(state.player.x, 3);
  assert.equal(state.player.y, 8);
  assert.equal(state.turns, 2);
  await keypress('2', 'Digit2');
  state = await snapshot();
  assert.equal(state.stance, 'flurry');
  assert.equal(state.turns, 2);
  await keypress(' ', 'Space');
  assert.equal((await snapshot()).turns, 3);
  await keypress('r', 'KeyR');
  assert.equal((await snapshot()).turns, 0);
  console.log('PASS: headless boot, arrow-key movement, free stance selection, Space turn, R restart.');

  const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));
  const report = [];
  const snapshots = new Map();
  for (const shot of shots) {
    await open(shot.query);
    state = await snapshot();
    assert.equal(state.clueRead, true);
    assert.equal(state.region + 1, shot.region);
    assert.equal(state.quest.kind, shot.quest);
    const layout = await evaluate(`(async () => {
      const canvas = document.getElementById('game');
      const context = canvas.getContext('2d');
      const original = context.fillText;
      const labels = [];
      context.fillText = function(value, left, top) {
        labels.push({ value: String(value), left, top, size: Number(this.font.match(/(\\d+)px/)[1]), right: left + this.measureText(value).width });
        return original.call(this, value, left, top);
      };
      try {
        const renderer = await import('./src/render.js');
        renderer.render(canvas, window.mountain.state);
      } finally {
        context.fillText = original;
      }
      const headline = labels.find(label => label.left === 40 && label.top === 356);
      return { minimumFont: Math.min(...labels.map(label => label.size)),
        intentFont: headline.size,
        intentHeadline: headline.value,
        intentWidth: headline.right - headline.left,
        forecastFonts: labels.filter(label => label.top === 425).map(label => label.size),
        maximumRight: Math.max(...labels.map(label => label.right)),
        overflows: labels.filter(label => label.right > 1256.01),
        retainedMap: labels.some(label => label.value === '@' && label.left < 597),
        gearSpent: labels.find(label => label.value.startsWith('GEAR SPENT'))?.value ?? null,
        deaths: labels.find(label => label.value.startsWith('DEATHS'))?.value ?? null };
    })()`);
    assert(layout.minimumFont >= 13);
    assert.equal(layout.intentFont, 13);
    assert(!layout.intentHeadline.includes('…'), `${shot.name}: tactical headline must not be truncated`);
    assert.equal(layout.intentHeadline, tacticalHeadline(state), `${shot.name}: fitted tactical text must be complete`);
    assert(layout.intentWidth <= 545, `${shot.name}: complete tactical headline must fit its existing panel`);
    assert(layout.forecastFonts.every(size => size === 14));
    assert.deepEqual(layout.overflows, [], `${shot.name}: right-edge overflow`);
    assert(layout.retainedMap, `${shot.name}: map must remain visible`);
    if (shot.name.includes('cover')) assert.equal(state.region, 2);
    if (shot.name.includes('cover')) {
      assert.equal(state.gear.lit, true);
      assert.equal(state.region, 2);
      const cache = state.regions[state.region].cache;
      assert.equal(cache.chosen, null);
      assert.equal(cache.leftBehind, null);
      assert(Math.abs(cache.x - state.player.x) + Math.abs(cache.y - state.player.y) <= 1);
      assert.deepEqual(cache.options.map(option => option.kind), ['rope', 'pitons']);
      assert.deepEqual(cache.options.map(option => option.key), ['z', 'v']);
      assert(nearestEnemy(state, 1), 'cover needs a nearby ordinary threat');
      const forecasts = ['hold', 'flurry', 'withdraw'].map(stance => {
        const preview = forecastAction(state, { type: 'wait' }, stance);
        return `${preview.dealt}/${preview.taken}/${preview.breath}`;
      });
      assert.equal(new Set(forecasts).size, 3, 'cover stance cards must differ');
    }
    if (shot.name.includes('encounter')) {
      assert.notEqual(state.seed, snapshots.get('1-cover.jpg').seed);
      assert(state.gear.pitons > 0);
      assert.equal(state.region, 4);
      assert(state.regions[state.region].enemies.some(enemy => enemy.hp > 0 && !enemy.boss && Math.abs(enemy.x - state.player.x) + Math.abs(enemy.y - state.player.y) <= 1));
      assert.equal(state.outcome, null);
      assert.equal(nearestEnemy(state, 1).intent, 'windup');
      const previews = ['hold', 'flurry', 'withdraw'].map(stance => {
        const preview = forecastAction(state, { type: 'wait' }, stance);
        return [preview.dealt, preview.taken, preview.breath];
      });
      const dominates = (first, second) => first[0] >= second[0] && first[1] <= second[1]
        && first[2] >= second[2] && first.some((value, index) => value !== second[index]);
      for (const first of previews) for (const second of previews) assert(!dominates(first, second));
      assert.equal(previews[1][0], nearestEnemy(state, 1).hp, 'Flurry must cancel the blow with a kill');
      assert(previews[2][2] > previews[0][2], 'Withdraw must offer more breath than Hold');
    }
    if (shot.name.includes('return')) {
      assert.equal(state.returning, true);
      const cover = snapshots.get('1-cover.jpg');
      assert.equal(state.seed, cover.seed);
      assert.equal(state.region, cover.region);
      assert.equal(state.region, state.returnChanges.den);
      assert.equal(state.region, state.returnChanges.flood);
      assert(state.regions[state.region].tiles.flat().includes('~'));
      assert(hostiles(state).length > 0, 'return needs a living den enemy');
      assert.notDeepEqual(state.regions[state.region].tiles, cover.regions[cover.region].tiles);
      assert(nearestEnemy(state, 1), 'return needs a beast at striking range');
      const previews = ['hold', 'flurry', 'withdraw'].map(stance => {
        const preview = forecastAction(state, { type: 'wait' }, stance);
        return `${preview.dealt}/${preview.taken}/${preview.breath}`;
      });
      assert.equal(new Set(previews).size, 3, 'return stance cards must differ');
      const outboundCells = cover.regions[cover.region].tiles.flat();
      const differingCells = state.regions[state.region].tiles.flat()
        .filter((tile, index) => tile !== outboundCells[index]).length;
      assert(differingCells / (45 * 15) >= 0.03, 'return terrain must differ by at least three percent');
    }
    if (shot.name.includes('cover') || shot.name.includes('return')) {
      const positions = ['hold', 'flurry', 'withdraw'].map(stance => forecastAction(state, { type: 'wait' }, stance).position);
      assert(positions[2] > positions[0] && positions[2] > positions[1], 'Withdraw must win the displayed POS metric');
    }
    if (shot.name.includes('end')) {
      assert.equal(state.outcome, 'victory');
      assert(state.visited.length >= state.quest.target + 1);
      assert(layout.gearSpent.includes(`${state.spent.oil} oil`));
      assert.equal(layout.deaths, 'DEATHS 0 — flawless; death ends a run.');
    }
    if (!verifyOnly) {
      const captured = await command('Page.captureScreenshot', {
        format: 'jpeg', quality: 87, fromSurface: true,
        clip: { x: 0, y: 0, width: 1280, height: 480, scale: 1 },
      }, session);
      const bytes = Buffer.from(captured.data, 'base64');
      assert(bytes.length <= 262144, `${shot.name} exceeds the screenshot cap`);
      const destination = join(root, 'screenshots', shot.name);
      const changed = !existsSync(destination) || !readFileSync(destination).equals(bytes);
      if (changed) {
        mkdirSync(join(root, 'screenshots'), { recursive: true });
        writeFileSync(destination, bytes);
      }
      console.log(`${changed ? 'RECAPTURED' : 'UNCHANGED'} ${shot.name}: seed ${state.seed}, R${state.region + 1}, ${state.quest.kind}; 1280x480, ${bytes.length} bytes; real Chrome framebuffer comparison.`);
    }
    snapshots.set(shot.name, state);
    report.push({ name: shot.name, seed: state.seed, quest: state.quest.kind, region: state.region + 1,
      turns: state.turns, outcome: state.outcome, layout });
  }
  assert(new Set(report.map(shot => shot.quest)).size >= 3, 'the four frames must show all three quest kinds');
  assert.deepEqual(errors, []);
  assert.deepEqual(externalRequests, []);
  console.log('PASS: four deterministic replays, zero browser errors, zero HTTP(S) / external requests.');
  if (!verifyOnly) writeFileSync(join(root, 'shots/report.json'), `${JSON.stringify({ browser: executable, viewed: false, width: 1280, height: 480, errors, externalRequests, shots: report }, null, 2)}\n`);
} catch (error) {
  console.error(`Screenshots STALE / browser verification incomplete: ${error.stack}`);
  process.exitCode = 1;
} finally {
  for (const request of pending.values()) clearTimeout(request.timer);
  pending.clear();
  if (!exited) {
    browser.kill('SIGTERM');
    await new Promise(resolveExit => {
      browser.once('exit', resolveExit);
      setTimeout(() => { browser.kill('SIGKILL'); resolveExit(); }, 2000).unref();
    });
  }
  rmSync(profile, { recursive: true, force: true });
}
