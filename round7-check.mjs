import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRun, currentRegion } from './game/src/world.js';
import { forecastAction, hostiles, INTENTS, nearestEnemy, retreatSquare, STANCES } from './game/src/encounter.js';
import { act } from './game/src/turn.js';
import { render, tacticalHeadline } from './game/src/render.js';
import { replayShot } from './game/src/shots.js';

function bumpProbe() {
  const state = createRun('731209');
  state.region = state.quest.target;
  state.stance = 'flurry';
  Object.assign(state.player, { x: 10, y: 7 });
  const [north, hart] = currentRegion(state).enemies;
  Object.assign(north, { x: 10, y: 6 });
  Object.assign(hart, { x: 11, y: 7 });
  for (const enemy of [north, hart]) currentRegion(state).tiles[enemy.y][enemy.x] = '.';
  currentRegion(state).tiles[7][10] = '.';
  const initial = { north: north.hp, hart: hart.hp };
  assert.equal(hart.name, 'Hollow Hart');
  const action = { type: 'move', deltaX: 1, deltaY: 0 };
  const unchanged = structuredClone(state);
  const preview = forecastAction(state, action);
  assert.deepEqual(state, unchanged, 'bump forecasting must not mutate the run');
  assert(act(state, action));
  const result = { seed: state.seed, action: 'bump east into Hollow Hart',
    hartDamage: initial.hart - hart.hp, northernDamage: initial.north - north.hp,
    forecastTarget: preview.targetId, forecastDamage: preview.dealt };
  console.log('BUMP', JSON.stringify(result));
  assert.equal(result.hartDamage, 4);
  assert.equal(result.northernDamage, 0);
  assert.equal(preview.targetId, hart.id);
  assert.equal(state.lastForecast.targetId, hart.id);
  assert.equal(preview.enemies.find(enemy => enemy.id === hart.id).hp, hart.hp);
  assert.equal(preview.enemies.find(enemy => enemy.id === north.id).hp, north.hp);
  let cases = 0;
  for (const [deltaX, deltaY] of [[1, 0], [0, -1], [-1, 0], [0, 1]]) {
    for (const stance of STANCES) for (const reverse of [false, true]) {
      for (const breath of [0, 1, 2, 6]) for (const counter of [0, 2]) for (const hp of [1, 14]) {
        const fixture = createRun('731209');
        fixture.region = fixture.quest.target;
        fixture.stance = stance;
        Object.assign(fixture.player, { x: 10, y: 7, breath, counter });
        const region = currentRegion(fixture);
        const [other, target] = region.enemies;
        Object.assign(other, { x: 10 - deltaY, y: 7 + deltaX });
        Object.assign(target, { x: 10 + deltaX, y: 7 + deltaY, hp });
        for (const point of [fixture.player, other, target]) region.tiles[point.y][point.x] = '.';
        if (reverse) region.enemies.reverse();
        const otherHP = other.hp;
        const committed = { type: 'move', deltaX, deltaY };
        const predicted = forecastAction(fixture, committed);
        const damage = stance === 'withdraw' ? 0
          : Math.min(hp, (stance === 'flurry' && breath >= 2 ? 4 : 1) + counter);
        assert(act(fixture, committed));
        assert.equal(target.hp, hp - damage, 'damage must follow direction, not enemy-array order');
        assert.equal(other.hp, otherHP);
        assert.equal(predicted.targetId, target.id);
        assert.equal(predicted.dealt, damage);
        for (const enemy of predicted.enemies) {
          const actual = region.enemies.find(candidate => candidate.id === enemy.id);
          for (const field of ['hp', 'x', 'y', 'intent', 'pressure']) assert.equal(actual[field], enemy[field]);
        }
        cases += 1;
      }
    }
  }
  console.log('BUMP MATRIX', JSON.stringify({ cases, directions: 4, arrayOrders: 2, wrongTargets: 0 }));
  return { ...result, cases };
}

function withdrawProbe() {
  const initial = createRun('731200');
  Object.assign(initial.player, { x: 18, y: 7 });
  initial.stance = 'withdraw';
  initial.restDebt = 2;
  const retreat = retreatSquare(initial);
  assert.deepEqual(retreat, { x: 17, y: 7 });
  const automatic = structuredClone(initial);
  const manual = structuredClone(initial);
  const unchanged = structuredClone(initial);
  const preview = forecastAction(initial, { type: 'wait' });
  assert.deepEqual(initial, unchanged, 'retreat forecasting must not mutate the run');
  assert(act(automatic, { type: 'wait' }));
  assert(act(manual, { type: 'move', deltaX: -1, deltaY: 0 }));
  const result = { seed: initial.seed, position: [automatic.player.x, automatic.player.y],
    automaticHP: automatic.player.hp, manualHP: manual.player.hp,
    forecastHP: preview.health, automaticDebt: automatic.restDebt, manualDebt: manual.restDebt,
    automaticStride: automatic.player.stride, manualStride: manual.player.stride };
  console.log('WITHDRAW', JSON.stringify(result));
  assert.equal(automatic.player.hp, 39);
  assert.deepEqual(automatic.player, manual.player);
  assert.equal(automatic.restDebt, manual.restDebt);
  assert.deepEqual(hostiles(automatic), hostiles(manual));
  assert.equal(preview.health, automatic.player.hp);
  let cases = 0;
  for (const lit of [false, true]) for (const pitons of [0, 1]) {
    for (const stride of [0, 4, 7]) for (const breath of [0, 1, 4]) {
      for (const debt of [0, 1, 2]) for (const intent of Object.keys(INTENTS)) {
        const fixture = structuredClone(initial);
        Object.assign(fixture.player, { stride, breath });
        Object.assign(fixture.gear, { lit, pitons, torch: 1 });
        fixture.restDebt = debt;
        currentRegion(fixture).enemies[0].intent = intent;
        const destination = retreatSquare(fixture);
        assert(destination);
        const stepped = structuredClone(fixture);
        const predicted = forecastAction(fixture, { type: 'wait' });
        assert(act(stepped, { type: 'move', deltaX: destination.x - fixture.player.x,
          deltaY: destination.y - fixture.player.y }));
        assert(act(fixture, { type: 'wait' }));
        assert.deepEqual(fixture.player, stepped.player);
        assert.equal(fixture.restDebt, debt, 'a real retreat must preserve existing debt');
        assert.deepEqual(fixture.gear, stepped.gear);
        assert.deepEqual(fixture.spent, stepped.spent);
        assert.deepEqual(hostiles(fixture), hostiles(stepped));
        assert.equal(predicted.health, fixture.player.hp);
        assert.equal(predicted.player.breath, fixture.player.breath);
        cases += 1;
      }
    }
  }
  const blocked = structuredClone(initial);
  for (const [column, row] of [[17, 7], [18, 6], [18, 8]]) currentRegion(blocked).tiles[row][column] = '#';
  assert.equal(retreatSquare(blocked), null);
  const blockedPreview = forecastAction(blocked, { type: 'wait' });
  assert(act(blocked, { type: 'wait' }));
  assert.equal(blocked.player.hp, 38);
  assert.equal(blocked.restDebt, 0);
  assert.equal(blocked.player.stride, 0);
  assert.equal(blockedPreview.health, blocked.player.hp);
  console.log('WITHDRAW MATRIX', JSON.stringify({ cases, hpMismatches: 0, debtMismatches: 0,
    blockedRetreatHP: blocked.player.hp, blockedRetreatDebt: blocked.restDebt }));
  return { ...result, cases };
}

function commands(state) {
  const labels = [];
  const context = {
    fillRect() {},
    measureText(value) {
      const size = Number(this.font.match(/(\d+)px/)[1]);
      return { width: String(value).length * size * 0.61 };
    },
    fillText(value, left, top) {
      labels.push({ value: String(value), left, top, width: this.measureText(value).width });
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
  return labels;
}

function headlineProbe() {
  const shots = JSON.parse(readFileSync(new URL('./shots.json', import.meta.url), 'utf8'));
  let maximumWidth = 0;
  let stanceChecks = 0;
  const frames = shots.map(shot => {
    const query = new URLSearchParams(shot.query);
    const { state } = replayShot(query.get('seed'), query.get('shot'));
    const line = commands(state).find(label => label.left === 40 && label.top === 356);
    console.log('HEADLINE', JSON.stringify({ frame: shot.name, seed: state.seed, region: state.region + 1,
      quest: state.quest.kind, turns: state.turns, hp: state.player.hp, ...line }));
    assert.equal(state.region + 1, shot.region);
    assert.equal(state.quest.kind, shot.quest);
    assert(!line.value.includes('…'), `${shot.name}: tactical headline is truncated`);
    assert.equal(line.value, tacticalHeadline(state), 'the fitter must retain the entire tactical headline');
    assert(line.width <= 545);
    for (const stance of STANCES) {
      state.stance = stance;
      const rendered = commands(state).find(label => label.left === 40 && label.top === 356);
      assert.equal(rendered.value, tacticalHeadline(state));
      assert(!rendered.value.includes('…'));
      assert(rendered.width <= 545);
      maximumWidth = Math.max(maximumWidth, rendered.width);
      stanceChecks += 1;
      const enemy = nearestEnemy(state, 99);
      if (enemy) for (const field of [enemy.name, `${enemy.hp}HP`, INTENTS[enemy.intent].label,
        `SPACE ${stance.toUpperCase()} TAKE ${forecastAction(state, { type: 'wait' }).taken}`]) {
        assert(rendered.value.includes(field), `missing tactical field: ${field}`);
      }
    }
    return { frame: shot.name, ...line };
  });
  console.log('HEADLINE MATRIX', JSON.stringify({ frames: frames.length, stanceChecks,
    truncated: 0, maximumWidth, panelWidth: 545 }));
  return frames;
}

const probes = { bump: bumpProbe, withdraw: withdrawProbe, headline: headlineProbe };
const requested = process.argv.slice(2);
for (const name of requested.length ? requested : Object.keys(probes)) {
  assert(Object.hasOwn(probes, name), `Unknown probe: ${name}`);
  probes[name]();
  console.log(`PASS ${name}`);
}
