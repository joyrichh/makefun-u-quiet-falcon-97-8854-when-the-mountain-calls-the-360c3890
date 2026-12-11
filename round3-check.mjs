import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { changeThePass, createRun, currentRegion, distance } from './game/src/world.js';
import { attackPathClear, forecastAction, hostiles, nearestEnemy } from './game/src/encounter.js';
import { act } from './game/src/turn.js';
import { render } from './game/src/render.js';
import { replayShot } from './game/src/shots.js';

function labelsFor(state) {
  const labels = [];
  const context = { fillRect() {}, fillText(value) { labels.push(String(value)); } };
  globalThis.document = { getElementById() { return {}; } };
  try {
    render({ getContext() { return context; } }, state);
  } finally {
    delete globalThis.document;
  }
  return labels;
}

function forecastsFor(state) {
  return ['hold', 'flurry', 'withdraw'].map(stance => {
    const preview = forecastAction(state, { type: 'wait' }, stance);
    const actual = structuredClone(state);
    act(actual, { type: 'stance', stance });
    assert.equal(act(actual, { type: 'wait' }), true);
    assert.equal(actual.player.hp, Math.max(0, preview.health));
    assert.equal(actual.player.breath - state.player.breath, preview.breath);
    assert.equal(actual.player.x, preview.player.x);
    assert.equal(actual.player.y, preview.player.y);
    return { stance, dealt: preview.dealt, taken: preview.taken, breath: preview.breath, counter: preview.counter };
  });
}

function gateProbe() {
  let records = 0;
  let plainFloorRecords = 0;
  for (let seed = 731200; seed < 731500; seed += 1) {
    const state = createRun(String(seed));
    for (const returning of [false, true]) {
      if (returning) changeThePass(state);
      for (const region of state.regions) {
        for (const gate of region.gates) {
          records += 1;
          const glyph = region.tiles[gate.y][gate.x];
          if (glyph === '.') plainFloorRecords += 1;
          assert.equal(glyph, gate.opened ? ':' : { chasm: '=', climb: '^', flood: '~' }[gate.kind],
            `seed ${seed}, R${region.index + 1}: invisible or mislabeled gate at ${gate.x},${gate.y}`);
        }
      }
    }
  }
  assert.equal(plainFloorRecords, 0);
  return { seeds: 300, outboundAndReturn: true, records, plainFloorRecords };
}

function wallProbe() {
  const results = {};
  for (const barrier of ['#', '%', '.']) {
    const state = createRun('wall-probe');
    const region = currentRegion(state);
    for (let row = 5; row <= 9; row += 1) region.tiles[row].fill('.', 4, 11);
    Object.assign(state.player, { x: 6, y: 7 });
    const runner = region.enemies[0];
    Object.assign(runner, { x: 8, y: 7, role: 'runner', intent: 'lunge', pressure: 0 });
    region.tiles[7][7] = barrier;
    state.stance = 'flurry';
    const preview = forecastAction(state, { type: 'wait' });
    assert.equal(act(state, { type: 'wait' }), true);
    const damage = state.player.maximum - state.player.hp;
    assert.equal(damage, barrier === '.' ? 5 : 0);
    assert.equal(preview.taken, damage);
    results[barrier] = damage;
  }
  const corners = createRun('corner-probe');
  const region = currentRegion(corners);
  let paths = 0;
  for (const [deltaX, deltaY] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const origin = { x: 7, y: 7 };
    const target = { x: 7 + deltaX, y: 7 + deltaY };
    region.tiles[target.y][target.x] = '.';
    for (const [horizontalWall, verticalWall] of [[false, false], [true, false], [false, true], [true, true]]) {
      region.tiles[7][target.x] = horizontalWall ? '#' : '.';
      region.tiles[target.y][7] = verticalWall ? '#' : '.';
      assert.equal(attackPathClear(corners, origin, target), !horizontalWall && !verticalWall);
      assert.equal(attackPathClear(corners, target, origin), !horizontalWall && !verticalWall);
      paths += 2;
    }
  }
  return { wallDamage: results['#'], rockfallDamage: results['%'], clearPathDamage: results['.'], cornerPaths: paths };
}

function curseProbe() {
  let boundaries = 0;
  let cases = 0;
  let minimumOil = Infinity;
  for (let seed = 731200; seed < 731500; seed += 1) {
    const initial = createRun(String(seed));
    if (initial.quest.kind !== 'curse') continue;
    for (let oil = 0; oil <= 8; oil += 1) {
      const state = structuredClone(initial);
      state.region = state.quest.target;
      currentRegion(state).enemies = [];
      Object.assign(state.player, { x: state.quest.x, y: state.quest.y });
      Object.assign(state.gear, { torch: oil, lit: true });
      state.clueRead = true;
      const accepted = act(state, { type: 'interact' });
      assert.equal(accepted, oil >= 7);
      assert.equal(state.quest.settled, oil >= 7);
      assert.equal(state.gear.torch, oil >= 7 ? oil - 7 : oil);
      assert.equal(state.spent.oil, oil >= 7 ? 7 : 0);
      assert.equal(state.turns, oil >= 7 ? 1 : 0);
      assert(state.gear.torch >= 0);
      assert(state.quest.clue.includes('7 oil (6 rite + 1 turn)'));
      minimumOil = Math.min(minimumOil, state.gear.torch);
      if (oil === 6) {
        boundaries += 1;
        assert(state.messages[0].includes('7 oil'));
      }
      cases += 1;
    }
  }
  return { exactlySixOilBoundaries: boundaries, cases, minimumOil, sixOilRefusedWithoutCharge: true, sevenOilCompletesAtZero: true };
}

function restProbe() {
  const state = createRun('rest-bypass-probe');
  currentRegion(state).enemies = [];
  currentRegion(state).tiles[7].fill('.', 5, 9);
  Object.assign(state.player, { x: 6, y: 7, breath: 0 });
  let forecastMatches = 0;
  for (let turn = 0; turn < 40; turn += 1) {
    const action = turn % 2 === 0 ? { type: 'wait' }
      : { type: 'move', deltaX: state.player.x === 6 ? 1 : -1, deltaY: 0 };
    const preview = forecastAction(state, action);
    assert.equal(act(state, action), true);
    assert.equal(state.player.hp, preview.health);
    assert.equal(state.player.breath, preview.player.breath);
    assert.equal(state.player.x, preview.player.x);
    assert.equal(state.player.y, preview.player.y);
    forecastMatches += 1;
    if (state.player.breath === 6) assert(state.player.hp < state.player.maximum, 'full breath must not be free');
  }
  assert.equal(state.player.hp, 34, 'twenty waits must cost six health even when interleaved with movement');
  return { turns: 40, waits: 20, moves: 20, initialBreath: 0, finalBreath: state.player.breath,
    initialHealth: 40, finalHealth: state.player.hp, restDebt: state.restDebt, forecastMatches };
}

function changeProbe() {
  const distribution = { rockfall: {}, flood: {}, pairs: {} };
  let differentRegions = 0;
  for (let seed = 731200; seed < 731230; seed += 1) {
    const state = createRun(String(seed));
    changeThePass(state);
    const { rockfall, flood, den } = state.returnChanges;
    assert.notEqual(flood, rockfall);
    assert(flood < state.quest.target && flood > 0);
    differentRegions += 1;
    for (const [kind, key] of [['rockfall', rockfall + 1], ['flood', flood + 1], ['pairs', `${rockfall + 1}/${flood + 1}`]]) {
      distribution[kind][key] = (distribution[kind][key] ?? 0) + 1;
    }
    const concrete = new Set([rockfall, flood, den]);
    assert.equal(state.regions.filter(region => region.changed).length, concrete.size);
    for (const region of state.regions) assert.equal(region.changed, concrete.has(region.index));
    state.gear.lit = true;
    state.gear.torch = 40;
    state.clueRead = true;
    for (let region = 0; region < state.regions.length; region += 1) {
      state.region = region;
      assert(!labelsFor(state).includes("'"), 'decorative trail marks must not be rendered even with the clue read and torch lit');
    }
    assert(state.quest.clue.includes(`Region ${state.quest.target + 1}`));
    assert(state.quest.clue.includes(`(${state.quest.x},${state.quest.y})`));
  }
  return { seeds: 30, floodDifferentFromRockfall: differentRegions, distribution,
    trailRemovalChecks: 270, decorativeTrailMarks: 0, concreteChangedFlagChecks: 30 };
}

function shotProbe() {
  const definitions = JSON.parse(readFileSync(new URL('./shots.json', import.meta.url), 'utf8'));
  const replays = {};
  const frames = [];
  for (const shot of definitions) {
    const parameters = new URLSearchParams(shot.query.slice(1));
    const name = parameters.get('shot');
    const seed = parameters.get('seed');
    const replay = replayShot(seed, name);
    assert.deepEqual(replay, replayShot(seed, name));
    const { state } = replay;
    assert.equal(state.region + 1, shot.region);
    assert.equal(state.returning, shot.leg === 'return');
    const forecasts = state.outcome ? [] : forecastsFor(state);
    if (name === 'cover') {
      assert.equal(new Set(forecasts.map(preview => `${preview.dealt}/${preview.taken}/${preview.breath}`)).size, 3);
      assert(nearestEnemy(state, 1));
      assert(state.gear.lit && state.clueRead);
      assert.equal(currentRegion(state).cache.chosen, null);
      assert(distance(state.player, currentRegion(state).cache) <= 1);
      assert(labelsFor(state).includes('CACHE & / PICK ONE; LEAVE THE OTHER / BESIDE &:'));
    }
    if (name === 'encounter') {
      assert.equal(nearestEnemy(state, 1).intent, 'windup');
      assert(labelsFor(state).includes('Beast winds up — Hold, Flurry, or Withdraw?'));
      const dominates = (first, second) => first.dealt >= second.dealt && first.taken <= second.taken
        && first.breath >= second.breath
        && (first.dealt > second.dealt || first.taken < second.taken || first.breath > second.breath);
      for (const first of forecasts) for (const second of forecasts) assert(!dominates(first, second));
      assert.equal(forecasts[1].dealt, nearestEnemy(state, 1).hp, 'Flurry must cancel the heavy blow with a kill');
      assert(forecasts[0].counter > forecasts[1].counter, 'Hold must offer counter as well as breath');
      assert(forecasts[2].breath > forecasts[0].breath, 'Withdraw must offer real breath recovery');
    }
    if (name === 'end') {
      assert.equal(state.outcome, 'victory');
      const prose = labelsFor(state).join(' ');
      assert(prose.includes(`REGIONS CROSSED ${state.visited.length}/9`));
      assert(prose.includes(`${state.regions.filter(region => region.changed).length} changed places`));
      assert(!prose.includes(`${state.visited.length} changed regions`));
    }
    replays[name] = replay;
    frames.push({ name, seed, region: state.region + 1, turns: state.turns, hp: state.player.hp,
      forecasts, livingEnemies: hostiles(state).length, outcome: state.outcome });
  }
  const cover = replays.cover;
  const returned = replays.return;
  assert.equal(cover.state.region, returned.state.region);
  assert.equal(cover.state.seed, returned.state.seed);
  assert.deepEqual(returned.actions.slice(0, cover.actions.length), cover.actions, 'before and after must share the same actual journey');
  assert.equal(new Set(definitions.map(shot => shot.quest)).size, 3, 'end frame adds the third quest kind');
  assert.equal(returned.state.region, returned.state.returnChanges.den);
  assert.equal(returned.state.region, returned.state.returnChanges.flood);
  assert(hostiles(returned.state).length > 0);
  assert(currentRegion(returned.state).tiles.flat().includes('~'));
  assert(currentRegion(returned.state).returnMark.includes('den at '));
  const before = currentRegion(cover.state).tiles.flat();
  const after = currentRegion(returned.state).tiles.flat();
  const changedCells = after.reduce((total, glyph, index) => total + (glyph !== before[index] ? 1 : 0), 0);
  assert(changedCells > 0);
  return { deterministicFrames: frames.length, sameRegion: cover.state.region + 1, changedCells,
    commonJourneyPrefixActions: cover.actions.length, frames };
}

console.log(JSON.stringify({ gates: gateProbe(), walls: wallProbe(), curse: curseProbe(), rest: restProbe(),
  changes: changeProbe(), shots: shotProbe(), screenshots: 'Round-seven captures TAKEN/viewed by lead at f63283d (report e8bb59f), see ROUND7.md' }, null, 2));
