import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { changeThePass, createRun, currentRegion, DIRECTIONS, distance, HEIGHT, WIDTH } from './game/src/world.js';
import { forecastAction, hostiles, STANCES } from './game/src/encounter.js';
import { act } from './game/src/turn.js';
import { render } from './game/src/render.js';
import { replayShot } from './game/src/shots.js';
import { simulate } from './round1-check.mjs';

const walkable = tile => ['.', ':', ','].includes(tile);

function floorDistances(region, start) {
  const frontier = [{ ...start, steps: 0 }];
  const distances = new Map([[`${start.x},${start.y}`, 0]]);
  for (let cursor = 0; cursor < frontier.length; cursor += 1) {
    const point = frontier[cursor];
    for (const [deltaX, deltaY] of DIRECTIONS) {
      const next = { x: point.x + deltaX, y: point.y + deltaY };
      const key = `${next.x},${next.y}`;
      if (distances.has(key) || !walkable(region.tiles[next.y]?.[next.x])) continue;
      distances.set(key, point.steps + 1);
      frontier.push({ ...next, steps: point.steps + 1 });
    }
  }
  return distances;
}

function floorPath(region, start, target) {
  return floorDistances(region, start).get(`${target.x},${target.y}`) ?? Infinity;
}

function greedyStalls(region, start, target, budget) {
  const point = { x: start.x, y: start.y };
  for (let turn = 0; turn < budget; turn += 1) {
    if (distance(point, target) <= 1) return false;
    const choices = [[Math.sign(target.x - point.x), 0], [0, Math.sign(target.y - point.y)]];
    const next = choices.map(([deltaX, deltaY]) => ({ x: point.x + deltaX, y: point.y + deltaY }))
      .find(candidate => distance(candidate, point) === 1 && walkable(region.tiles[candidate.y]?.[candidate.x]));
    if (!next) return true;
    Object.assign(point, next);
  }
  return distance(point, target) > 1;
}

function pursue(state, regionIndex, target) {
  state.region = regionIndex;
  Object.assign(state.player, { ...target, hp: 10000, maximum: 10000 });
  Object.assign(state.gear, { lit: true, torch: 1000 });
  state.stance = 'hold';
  const enemy = currentRegion(state).enemies[0];
  const initial = { x: enemy.x, y: enemy.y };
  const initialPath = floorPath(currentRegion(state), enemy, target);
  assert(Number.isFinite(initialPath));
  let turns = 0;
  for (; turns < initialPath * 3 + 12; turns += 1) {
    if (floorPath(currentRegion(state), enemy, target) <= 1) break;
    const preview = forecastAction(state, { type: 'wait' });
    assert.equal(act(state, { type: 'wait' }), true);
    assert.equal(state.player.x, preview.player.x);
    assert.equal(state.player.y, preview.player.y);
    const predictedEnemy = preview.enemies.find(item => item.id === enemy.id);
    assert.deepEqual([enemy.x, enemy.y], [predictedEnemy.x, predictedEnemy.y]);
  }
  assert(floorPath(currentRegion(state), enemy, target) <= 1,
    `${state.seed} R${regionIndex + 1}: reachable enemy stalled at ${enemy.x},${enemy.y}`);
  return { initial, final: { x: enemy.x, y: enemy.y }, initialPath, turns };
}

function pursuitProbe() {
  const hermes = pursue(createRun('731205'), 2, { x: 20, y: 4 });
  const oldFailures = new Set();
  let fixtures = 0;
  let detours = 0;
  let nonReachable = 0;
  const checkedSeeds = new Set();
  for (let seed = 731200; seed < 731500; seed += 1) {
    const original = createRun(String(seed));
    for (const region of original.regions) {
      const enemy = region.enemies[0];
      const distances = floorDistances(region, enemy);
      let chosen = null;
      for (let row = 1; row < HEIGHT - 1; row += 1) for (let column = 2; column <= 42; column += 1) {
        const target = { x: column, y: row };
        const separation = distance(enemy, target);
        if (separation < 3 || separation > 7 || !walkable(region.tiles[row][column])) continue;
        const steps = distances.get(`${column},${row}`) ?? Infinity;
        if (!Number.isFinite(steps)) continue;
        const stalls = greedyStalls(region, enemy, target, steps + 4);
        if (!chosen || Number(stalls) > Number(chosen.stalls)
          || (stalls === chosen.stalls && steps > chosen.steps)) chosen = { target, steps, stalls };
      }
      if (!chosen) {
        nonReachable += 1;
        continue;
      }
      if (chosen.stalls) {
        oldFailures.add(seed);
        detours += 1;
      }
      const controlled = structuredClone(original);
      controlled.regions[region.index].enemies = [controlled.regions[region.index].enemies[0]];
      pursue(controlled, region.index, chosen.target);
      checkedSeeds.add(seed);
      fixtures += 1;
    }
  }
  assert.equal(checkedSeeds.size, 300);
  return { hermes, seeds: checkedSeeds.size, fixtures, nonReachable, detours, greedySeedsStalled: oldFailures.size,
    beforeSeedsApproaching: 300 - oldFailures.size, afterSeedsApproaching: 300, stalledSeeds: 0, stalledFixtures: 0 };
}

function rockfallProbe() {
  let living = 0;
  let onRockfall = 0;
  for (let seed = 731200; seed < 732200; seed += 1) {
    const state = createRun(String(seed));
    const originalIDs = state.regions.flatMap(region => region.enemies.map(enemy => enemy.id));
    changeThePass(state);
    for (const region of state.regions) for (const enemy of region.enemies) {
      if (enemy.hp <= 0) continue;
      living += 1;
      if (region.tiles[enemy.y][enemy.x] === '%') onRockfall += 1;
      assert(walkable(region.tiles[enemy.y][enemy.x]), `${seed}: living enemy must stand on traversable terrain`);
    }
    for (const id of originalIDs) assert(state.regions.some(region => region.enemies.some(enemy => enemy.id === id && enemy.hp > 0)));
  }
  assert.equal(onRockfall, 0);
  return { seeds: 1000, initialEnemiesPreserved: true, living, onRockfall };
}

function geometryProbe() {
  const layouts = new Set();
  let regions = 0;
  let horizontalSpans = 0;
  for (let seed = 731200; seed < 731500; seed += 1) {
    for (const region of createRun(String(seed)).regions) {
      regions += 1;
      layouts.add(region.tiles.map(row => row.join('')).join('/'));
      if (region.tiles[7].slice(2, 43).every(tile => !['#', '%'].includes(tile))) horizontalSpans += 1;
    }
  }
  assert.equal(horizontalSpans, regions);
  assert(layouts.size > 1);
  return { seeds: 300, regions, horizontalSpans, distinctLayouts: layouts.size,
    newArchetypes: 0, stretch: 'Deferred: a second grammar would change the proven fork and rockfall separating bands.' };
}

function completedHistoryProbe() {
  const pairs = [];
  const incompletePairs = [];
  let attemptedPairs = 0;
  for (let seed = 731200; seed < 731230; seed += 1) {
    attemptedPairs += 1;
    const outbound = [];
    const completed = [0, 9].map(kills => simulate(String(seed), true, 'rope', [], state => {
      for (const region of state.regions) region.kills = kills;
      outbound.push(structuredClone(state));
    }));
    if (!completed.every(state => state.outcome === 'victory')) {
      const pair = { seed, runs: completed.map(state => ({ outcome: state.outcome,
        hp: state.player.hp, incomplete: state.incomplete ?? null, den: state.returnChanges?.den ?? null })) };
      incompletePairs.push(pair);
      console.log('Incomplete history pair', JSON.stringify(pair));
      continue;
    }
    assert.equal(outbound.length, 2);
    assert(outbound.every(state => !state.returning));
    const normalized = structuredClone(outbound[1]);
    for (const region of normalized.regions) region.kills = 0;
    assert.deepEqual(outbound[0], normalized, 'completed journey pair differs only in recorded kill history');
    const [control, changed] = completed;
    assert.deepEqual({ ...control.returnChanges, den: null }, { ...changed.returnChanges, den: null });
    const pair = { seed, zeroKills: control.returnChanges.den + 1, nineKills: changed.returnChanges.den + 1,
      outcomes: completed.map(state => state.outcome), hp: completed.map(state => state.player.hp) };
    pairs.push(pair);
    console.log('Completed history pair', JSON.stringify(pair));
  }
  const differ = pairs.filter(pair => pair.zeroKills !== pair.nineKills).length;
  assert(pairs.length >= 9, 'must use at least nine actually completed journeys');
  assert(differ > pairs.length / 2, 'completed den selection must react in a majority of paired journeys');
  assert.equal(pairs.length + incompletePairs.length, attemptedPairs);
  return { attemptedPairs, completedJourneys: pairs.length * 2, differ, total: pairs.length,
    differingPercent: (differ * 100 / pairs.length).toFixed(2), incompletePairs, pairs };
}

function frame(state) {
  const labels = [];
  const rectangles = [];
  const context = {
    fillRect(left, top, width, height) { rectangles.push({ left, top, width, height }); },
    measureText(value) {
      const size = Number(this.font.match(/(\d+)px/)[1]);
      return { width: String(value).length * size * 0.61 };
    },
    fillText(value, left, top) {
      const size = Number(this.font.match(/(\d+)px/)[1]);
      const width = this.measureText(value).width;
      assert(left + width <= 1256.01, `right-edge overflow: ${value}`);
      assert(size >= 13, `label too small: ${value}`);
      labels.push({ value: String(value), left, top, size, width });
    },
  };
  globalThis.document = { getElementById() { return {}; } };
  try {
    render({ getContext() { return context; } }, state);
  } finally {
    delete globalThis.document;
  }
  return { labels, rectangles };
}

function shotProbe() {
  const shots = JSON.parse(readFileSync(new URL('./shots.json', import.meta.url), 'utf8'));
  const results = [];
  const states = {};
  for (const shot of shots) {
    const params = new URLSearchParams(shot.query.slice(1));
    const name = params.get('shot');
    const replay = replayShot(params.get('seed'), name);
    assert.deepEqual(replayShot(params.get('seed'), name), replay);
    const state = replay.state;
    states[name] = state;
    assert.equal(state.quest.kind, shot.quest);
    assert.equal(state.region + 1, shot.region);
    const rendered = frame(state);
    const supportingFont = Math.min(...rendered.labels.map(label => label.size));
    const intentFont = rendered.labels.find(label => label.left === 40 && label.top === 356).size;
    const forecastFonts = rendered.labels.filter(label => label.top === 425).map(label => label.size);
    assert.equal(intentFont, 13);
    assert.deepEqual(forecastFonts, [14, 14, 14]);
    const forecasts = STANCES.map(stance => {
      const preview = forecastAction(state, { type: 'wait' }, stance);
      return { stance, dealt: preview.dealt, taken: preview.taken, breath: preview.breath, position: preview.position };
    });
    if (name === 'cover' || name === 'return') {
      assert(forecasts[2].position > forecasts[0].position && forecasts[2].position > forecasts[1].position);
      assert(rendered.labels.some(label => label.value.includes(`POS ${forecasts[2].position}`)));
    }
    results.push({ name, quest: state.quest.kind, region: state.region + 1, turns: state.turns, hp: state.player.hp,
      supportingFont, intentFont, forecastFonts, forecasts });
  }
  assert.equal(new Set(results.map(result => result.quest)).size, 3);
  const before = currentRegion(states.cover).tiles;
  const after = currentRegion(states.return).tiles;
  const differingCells = after.reduce((total, row, rowIndex) => total + row.filter((tile, column) => tile !== before[rowIndex][column]).length, 0);
  const percent = differingCells * 100 / (WIDTH * HEIGHT);
  assert(percent >= 3);
  const end = states.end;
  const endFrame = frame(end);
  const gearSpent = endFrame.labels.find(label => label.value.startsWith('GEAR SPENT')).value;
  const oilFound = end.regions.flatMap(region => region.items).filter(item => item.kind === 'torch').reduce((total, item) => total + item.quantity, 0);
  const initialOil = createRun(end.seed).regions.flatMap(region => region.items).filter(item => item.kind === 'torch').reduce((total, item) => total + item.quantity, 0);
  const consumed = initialOil - oilFound - end.gear.torch;
  assert.equal(consumed, end.spent.oil);
  assert(gearSpent.includes(`${consumed} oil`));
  assert(endFrame.labels.some(label => label.value === '@' && label.left < 597));
  const panel = endFrame.rectangles.find(box => box.left === 621 && box.top === 101 && box.height === 278);
  assert(panel && panel.width === 635, 'outcome panel must stay beside the retained map');
  const deaths = endFrame.labels.find(label => label.value.startsWith('DEATHS')).value;
  const death = createRun('death-panel');
  death.player.hp = 1;
  death.restDebt = 2;
  currentRegion(death).enemies = [];
  act(death, { type: 'wait' });
  assert.equal(death.outcome, 'death');
  assert.equal(act(death, { type: 'wait' }), false);
  assert(frame(death).labels.some(label => label.value.startsWith('DEATHS 1')));
  return { frames: results, differingCells, totalCells: WIDTH * HEIGHT, differingPercent: percent.toFixed(2),
    gearSpent, actualOilConsumed: consumed, deaths, panel, rightEdgeOverflows: 0,
    layoutMeasurement: 'Canvas-command bounds only in this run; round-five Chrome and half-width views were verified by the lead',
    screenshots: 'Round-seven captures TAKEN/viewed by lead at f63283d (report e8bb59f), see ROUND7.md' };
}

const probes = { pursuit: pursuitProbe, rockfall: rockfallProbe, history: completedHistoryProbe,
  shots: shotProbe, geometry: geometryProbe };
const requested = process.argv.slice(2);
const selected = requested.length ? requested : Object.keys(probes);
for (const name of selected) assert(Object.hasOwn(probes, name), `unknown probe: ${name}`);
const results = {};
for (const name of selected) {
  results[name] = probes[name]();
  console.log('Completed probe', name);
}
console.log(JSON.stringify(results, null, 2));
