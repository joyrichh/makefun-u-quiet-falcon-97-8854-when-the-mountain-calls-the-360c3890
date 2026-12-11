import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { changeThePass, createRun, currentRegion, DIRECTIONS, distance, routeTo } from './game/src/world.js';
import { forecastAction, hostiles, INTENTS, nearestEnemy, STANCES } from './game/src/encounter.js';
import { act } from './game/src/turn.js';
import { render } from './game/src/render.js';
import { replayShot } from './game/src/shots.js';

function rendered(state) {
  const calls = [];
  const pixels = new Map();
  const context = {
    fillRect() {},
    fillText(value, left, top) {
      calls.push({ value: String(value), left, top });
      pixels.set(`${left},${top}`, String(value));
    },
  };
  const previousDocument = globalThis.document;
  globalThis.document = { getElementById() { return {}; } };
  try {
    render({ getContext() { return context; } }, state);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
  return { calls, pixels, labels: calls.map(call => call.value) };
}

function restProbes() {
  return ['wait/move', 'stash/gather', 'torch toggle', 'lit clue interact'].map(mode => {
    const state = createRun('731204');
    state.region = mode === 'lit clue interact' ? 1 : 0;
    const region = currentRegion(state);
    region.enemies = [];
    region.items = [];
    Object.assign(state.player, { x: 6, y: 7, breath: 0 });
    Object.assign(state.gear, { torch: 200, lit: mode === 'lit clue interact', pitons: mode === 'stash/gather' ? 1 : 0 });
    if (mode === 'lit clue interact') Object.assign(state.player, region.clue);
    let forecasts = 0;
    for (let turn = 0; turn < 40; turn += 1) {
      const action = mode === 'wait/move'
        ? turn % 2 === 0 ? { type: 'wait' } : { type: 'move', deltaX: state.player.x === 6 ? 1 : -1, deltaY: 0 }
        : mode === 'stash/gather' ? { type: turn % 2 === 0 ? 'stash' : 'interact' }
          : { type: mode === 'torch toggle' ? 'torch' : 'interact' };
      const preview = ['wait', 'move'].includes(action.type) ? forecastAction(state, action) : null;
      assert.equal(act(state, action), true, `${mode}: turn ${turn} must be accepted`);
      if (preview) {
        assert.equal(state.player.hp, preview.health);
        assert.equal(state.player.breath, preview.player.breath);
        assert.equal(state.player.x, preview.player.x);
        assert.equal(state.player.y, preview.player.y);
        forecasts += 1;
      }
      if (state.player.breath >= 4) assert((40 - state.player.hp) * 3 + state.restDebt >= 2, `${mode}: recovery must accrue its cold cost`);
      if (state.player.breath === 6) assert(state.player.hp < 40, `${mode}: full recovery must not be free`);
    }
    assert.equal(state.turns, 40);
    assert.equal(state.player.hp, mode === 'wait/move' ? 34 : 27);
    assert.equal(state.restDebt, mode === 'wait/move' ? 2 : 1);
    return { mode, turns: state.turns, initialBreath: 0, breath: state.player.breath,
      hp: state.player.hp, restDebt: state.restDebt, forecastMatches: forecasts };
  });
}

function minimumToolRoute(region, kind, available) {
  const frontier = [{ x: 2, y: 7, spent: 0, path: [] }];
  const costs = new Map([['2,7', 0]]);
  while (frontier.length) {
    frontier.sort((first, second) => first.spent - second.spent);
    const point = frontier.shift();
    if (point.x === 42 && point.y === 7) return point;
    for (const [deltaX, deltaY] of DIRECTIONS) {
      const next = { x: point.x + deltaX, y: point.y + deltaY };
      const tile = region.tiles[next.y]?.[next.x];
      if (!tile || ['#', '%'].includes(tile)) continue;
      const gate = region.gates.find(item => item.x === next.x && item.y === next.y && !item.opened);
      if (gate && (gate.kind === 'climb' ? 'pitons' : 'rope') !== kind) continue;
      const spent = point.spent + (gate ? 1 : 0);
      const key = `${next.x},${next.y}`;
      if (spent > available || (costs.get(key) ?? Infinity) <= spent) continue;
      costs.set(key, spent);
      frontier.push({ ...next, spent, path: [...point.path, [deltaX, deltaY]] });
    }
  }
  return null;
}

function terrainAndAccessProbes() {
  const result = { seeds: 300, erasedAnnouncedFloods: 0, gearlessRockfallRoutes: 0,
    lowSpanDistribution: {}, cacheRopeRequiredForLowRoute: 0, cachePitonsRequiredForHighRoute: 0,
    cacheRequiredForAnyForkAccess: 0, ropePickAccessWins: 0, pitonPickAccessWins: 0, gearlessOutboundForks: 0 };
  for (let seed = 731200; seed < 731500; seed += 1) {
    const state = createRun(String(seed));
    const initialRope = state.regions[0].items.find(item => item.kind === 'rope').quantity;
    const fork = state.regions[2];
    const low = minimumToolRoute(fork, 'rope', initialRope + 2);
    const high = minimumToolRoute(fork, 'pitons', 2);
    assert(low && high, `seed ${seed}: both picks must open an eastbound route`);
    assert(low.spent >= 1 && high.spent >= 1);
    result.lowSpanDistribution[low.spent] = (result.lowSpanDistribution[low.spent] ?? 0) + 1;
    if (low.spent > initialRope) {
      result.cacheRopeRequiredForLowRoute += 1;
      result.cacheRequiredForAnyForkAccess += 1;
      assert.equal(minimumToolRoute(fork, 'rope', initialRope), null);
    }
    assert.equal(minimumToolRoute(fork, 'pitons', 0), null);
    result.cachePitonsRequiredForHighRoute += 1;
    for (const [kind, route] of [['rope', low], ['pitons', high]]) {
      const picked = structuredClone(state);
      picked.region = 2;
      currentRegion(picked).enemies = [];
      Object.assign(picked.player, { x: fork.cache.x - 1, y: 7 });
      Object.assign(picked.gear, { rope: initialRope });
      assert.equal(act(picked, { type: 'cache', choice: kind }), true);
      Object.assign(picked.player, { x: 2, y: 7 });
      for (const [deltaX, deltaY] of route.path) assert.equal(act(picked, { type: 'move', deltaX, deltaY }), true);
      assert.equal(picked.player.x, 42);
      assert.equal(picked.spent[kind], route.spent);
      assert.equal(picked.outcome, null);
      result[kind === 'rope' ? 'ropePickAccessWins' : 'pitonPickAccessWins'] += 1;
    }
    state.region = 2;
    Object.assign(state.player, { x: 2, y: 7 });
    if (routeTo(state, { x: 42, y: 7 })) result.gearlessOutboundForks += 1;
    assert.equal(routeTo(state, { x: 42, y: 7 }), null);
    for (const region of state.regions) for (const gate of region.gates) {
      gate.opened = true;
      region.tiles[gate.y][gate.x] = ':';
    }
    changeThePass(state);
    const changes = state.returnChanges;
    const flooded = state.regions[changes.flood];
    const announced = flooded.returnMark.match(/~ at (\d+),(\d+)/);
    assert(announced, `seed ${seed}: flood coordinates must actually be announced`);
    const [announcedX, announcedY] = announced.slice(1).map(Number);
    assert.deepEqual([announcedX, announcedY], [changes.floodX, 7]);
    if (flooded.tiles[announcedY][announcedX] === '.') result.erasedAnnouncedFloods += 1;
    assert.equal(flooded.tiles[announcedY][announcedX], '~', `seed ${seed}: announced flood must survive the den carve`);
    assert(flooded.gates.some(gate => gate.x === changes.floodX && gate.y === 7 && gate.kind === 'flood'));
    state.region = changes.rockfall;
    Object.assign(state.player, { x: 42, y: 7 });
    Object.assign(state.gear, { rope: 0, pitons: 0 });
    if (routeTo(state, { x: 2, y: 7 })) result.gearlessRockfallRoutes += 1;
    assert.equal(routeTo(state, { x: 2, y: 7 }), null, `seed ${seed}: rockfall must require the high climb`);
    const withRope = structuredClone(state);
    withRope.gear.rope = 20;
    assert.equal(routeTo(withRope, { x: 2, y: 7 }), null, 'rope must not bypass rockfall');
    state.gear.pitons = 20;
    state.gear.rope = 20;
    assert(routeTo(state, { x: 2, y: 7 }), 'the geared return route must remain viable');
  }
  assert(result.cacheRopeRequiredForLowRoute > 0);
  assert(result.cachePitonsRequiredForHighRoute > 0);
  return result;
}

function intentProbes() {
  let checks = 0;
  let killCancellations = 0;
  let wallBlocks = 0;
  let stationaryColdCases = 0;
  const seenDamage = new Set();
  const base = createRun('731204');
  for (const role of ['runner', 'flanker', 'brute', 'sapper']) {
    for (const intent of Object.keys(INTENTS)) for (const stance of STANCES) {
      for (const pressure of [0, 4]) for (const windupCharge of [0, 2]) {
        for (const hp of [2, 20]) for (const separation of [1, 2, 3]) for (const wall of [false, true]) {
          const state = structuredClone(base);
          const region = currentRegion(state);
          Object.assign(state.player, { x: 6, y: 7, breath: 2 });
          Object.assign(region.enemies[0], { role, intent, hp, maximum: 20, pressure, windupCharge,
            x: 6 + separation, y: 7 });
          state.restDebt = pressure === 4 ? 2 : 0;
          if (wall && separation > 1) region.tiles[7][7] = '#';
          state.stance = stance;
          const enemy = region.enemies[0];
          const preview = forecastAction(state, { type: 'wait' }, stance);
          const expected = preview.taken;
          const enemyDamage = preview.attacks.find(attack => attack.id === enemy.id)?.damage ?? 0;
          const line = rendered(state).calls.find(call => call.left === 40 && call.top === 356).value;
          const stated = line.match(/SPACE (HOLD|FLURRY|WITHDRAW) TAKE (\d+)/);
          assert(stated, `intent must explicitly name its stance and damage: ${line}`);
          assert(!line.includes('…'), `intent must remain complete: ${line}`);
          assert.equal(stated[1].toLowerCase(), stance);
          assert.equal(Number(stated[2]), expected, `${role}/${intent}/${stance}: headline contradicts forecast`);
          seenDamage.add(expected);
          if (state.restDebt === 2) {
            const cold = preview.retreat ? 0 : 1;
            assert.equal(expected, enemyDamage + cold, 'only a stationary turn must include cold');
            stationaryColdCases += cold;
          }
          if (stance === 'flurry' && separation === 1 && hp === 2) killCancellations += 1;
          if (wall && separation > 1) {
            assert.equal(enemyDamage, 0);
            wallBlocks += 1;
          }
          checks += 1;
        }
      }
    }
  }
  let multiEnemyChecks = 0;
  for (const stance of STANCES) for (const restDebt of [0, 2]) for (const counter of [0, 2]) {
    const state = structuredClone(base);
    Object.assign(state.player, { x: 6, y: 7, counter });
    Object.assign(currentRegion(state).enemies[0], { x: 7, y: 7, hp: 2, intent: 'lunge', role: 'runner' });
    currentRegion(state).enemies.push({ ...currentRegion(state).enemies[0], id: 'second-intent', x: 6, y: 8,
      hp: 20, role: 'sapper', intent: 'windup' });
    state.stance = stance;
    state.restDebt = restDebt;
    const preview = forecastAction(state, { type: 'wait' }, stance);
    const line = rendered(state).calls.find(call => call.left === 40 && call.top === 356).value;
    assert.equal(Number(line.match(/SPACE (HOLD|FLURRY|WITHDRAW) TAKE (\d+)/)[2]), preview.taken);
    multiEnemyChecks += 1;
  }
  const left = structuredClone(base);
  Object.assign(left.player, { x: 6, y: 7 });
  Object.assign(currentRegion(left).enemies[0], { x: 5, y: 7, intent: 'lunge' });
  const frame = rendered(left);
  const marker = frame.calls.find(call => call.value === '!' && call.top >= 142 && call.top <= 341 && call.left < 597);
  assert(marker, 'the enemy immediately left of @ must have a map intent glyph');
  assert.notEqual(`${marker.left},${marker.top}`, `${40 + 6 * 11.9},${142 + 7 * 14.2}`);
  assert.equal(frame.pixels.get(`${marker.left},${marker.top}`), '!', 'later draws must not cover the intent');
  assert.equal(frame.pixels.get(`${40 + 6 * 11.9},${142 + 7 * 14.2}`), '@');
  assert(frame.labels.some(label => label.includes('? CLUE')));
  return { checks, multiEnemyChecks, mismatches: 0, killCancellations, wallBlocks, stationaryColdCases, statedDamage: [...seenDamage].sort((first, second) => first - second),
    enemyImmediatelyLeft: { intentVisible: true, playerVisible: true, marker: { left: marker.left, top: marker.top } }, clueLegend: true };
}

function shotProbes() {
  const definitions = JSON.parse(readFileSync(new URL('./shots.json', import.meta.url), 'utf8'));
  const frames = [];
  const replays = {};
  for (const shot of definitions) {
    const parameters = new URLSearchParams(shot.query.slice(1));
    const name = parameters.get('shot');
    const seed = parameters.get('seed');
    const replay = replayShot(seed, name);
    assert.deepEqual(replay, replayShot(seed, name));
    const { state } = replay;
    assert.equal(state.region + 1, shot.region);
    assert.equal(state.quest.kind, shot.quest);
    const forecasts = state.outcome ? [] : STANCES.map(stance => {
      const preview = forecastAction(state, { type: 'wait' }, stance);
      return { stance, dealt: preview.dealt, taken: preview.taken, breath: preview.breath };
    });
    if (['cover', 'return', 'encounter'].includes(name)) {
      assert.equal(new Set(forecasts.map(preview => `${preview.dealt}/${preview.taken}/${preview.breath}`)).size, 3);
    }
    if (name === 'return') {
      assert(nearestEnemy(state, 1), 'return frame must contain an ordinary encounter at striking range');
      const region = currentRegion(state);
      const floodX = state.returnChanges.floodX;
      const frame = rendered(state);
      const floodGates = region.gates.filter(gate => gate.kind === 'flood' && gate.x === floodX);
      assert.equal(floodGates.length, 5, 'the basin must retain all five deep-water gate records');
      for (const gate of floodGates) assert.equal(region.tiles[gate.y][gate.x], gate.opened ? ':' : '~');
      assert(floodGates.some(gate => frame.pixels.get(`${40 + gate.x * 11.9},${142 + gate.y * 14.2}`) === '~'),
        'the flood must be visible, not merely a surviving tile or an already-opened fixed line');
      assert(frame.labels.includes('THE PASS HAS CHANGED'));
      assert(hostiles(state).length > 0);
    }
    frames.push({ name, seed, quest: state.quest.kind, region: state.region + 1, turns: state.turns, hp: state.player.hp,
      forecasts, outcome: state.outcome });
    replays[name] = replay;
  }
  assert(new Set(frames.map(frame => frame.quest)).size >= 2);
  assert.equal(replays.cover.state.region, replays.return.state.region);
  assert.deepEqual(replays.return.actions.slice(0, replays.cover.actions.length), replays.cover.actions);
  const before = currentRegion(replays.cover.state).tiles;
  const after = currentRegion(replays.return.state).tiles;
  const changedCells = after.reduce((total, row, rowIndex) => total + row.filter((tile, column) => tile !== before[rowIndex][column]).length, 0);
  assert(changedCells > 0);
  return { distinctQuestKinds: [...new Set(frames.map(frame => frame.quest))], deterministicReplays: 4,
    sameRegionBeforeAfter: true, visibleChangedCells: changedCells, frames,
    screenshots: 'Round-seven captures TAKEN/viewed by lead at f63283d (report e8bb59f), see ROUND7.md' };
}

console.log(JSON.stringify({ recovery: restProbes(), terrainAndAccess: terrainAndAccessProbes(),
  intents: intentProbes(), shots: shotProbes() }, null, 2));
