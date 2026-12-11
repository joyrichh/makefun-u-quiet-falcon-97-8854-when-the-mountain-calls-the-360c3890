import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { canEnter, changeThePass, createRun, currentRegion, distance, routeTo, settleQuest } from './game/src/world.js';
import { forecastAction, hostiles, nearestEnemy, retreatSquare } from './game/src/encounter.js';
import { maximumBreath } from './game/src/gear.js';
import { act } from './game/src/turn.js';
import { replayShot } from './game/src/shots.js';

const shots = JSON.parse(readFileSync(new URL('./shots.json', import.meta.url), 'utf8'));
const completeSeedSweep = process.argv.length === 2;
const seedRange = !completeSeedSweep
  ? process.argv.slice(2).map(Number)
  : Array.from({ length: 30 }, (_, index) => 731200 + index);
let forecastTurns = 0;
const forecastCoverage = { move: 0, wait: 0, singleEnemy: 0, twoEnemies: 0, positionChecks: 0, regionCrossings: 0 };
let circleRepositions = 0;
let optimizedWithdrawals = 0;
let pressureDamage = [];

function checkForecast(state, action, execute) {
  const selected = state.stance;
  const prediction = forecastAction(state, action, selected);
  const regionBefore = state.region;
  const hitPointsBefore = state.player.hp;
  const breathBefore = state.player.breath;
  const enemiesBefore = currentRegion(state).enemies.map(enemy => ({ ...enemy }));
  assert.equal(execute(action), true, `action refused: ${JSON.stringify(action)}`);
  assert.equal(Math.max(0, prediction.health), state.player.hp, 'forecast health mismatch');
  assert.equal(Math.min(hitPointsBefore, prediction.taken), hitPointsBefore - state.player.hp, 'forecast effective damage mismatch');
  assert.equal(prediction.breath, state.player.breath - breathBefore, 'forecast breath mismatch');
  assert(prediction.player, 'every forecast must include the player position');
  assert.equal(prediction.player.x, state.player.x, 'forecast x mismatch');
  assert.equal(prediction.player.y, state.player.y, 'forecast y mismatch');
  assert.equal(prediction.player.counter, state.player.counter, 'forecast counter mismatch');
  assert.equal(state.region, prediction.crossed ? regionBefore + (action.deltaX > 0 ? 1 : -1) : regionBefore, 'forecast region mismatch');
  if (state.region === regionBefore) {
    const actualDealt = enemiesBefore.reduce((total, previous) => {
      const current = currentRegion(state).enemies.find(enemy => enemy.id === previous.id);
      return total + previous.hp - (current?.hp ?? previous.hp);
    }, 0);
    assert.equal(prediction.dealt, actualDealt, 'forecast attack mismatch');
    for (const expected of prediction.enemies ?? []) {
      const actual = currentRegion(state).enemies.find(enemy => enemy.id === expected.id);
      assert(actual, `missing forecast enemy ${expected.id}`);
      for (const key of ['hp', 'x', 'y', 'intent', 'phase', 'pressure', 'patternIndex', 'windupCharge']) {
        assert.equal(expected[key], actual[key], `enemy ${key} mismatch for ${expected.id}`);
      }
    }
  }
  forecastTurns += 1;
  forecastCoverage[action.type] += 1;
  forecastCoverage.positionChecks += 1;
  if (prediction.crossed) forecastCoverage.regionCrossings += 1;
  const enemyCount = enemiesBefore.filter(enemy => enemy.hp > 0).length;
  if (enemyCount === 1) forecastCoverage.singleEnemy += 1;
  if (enemyCount === 2) forecastCoverage.twoEnemies += 1;
  return prediction;
}

function chooseStance(state, action) {
  if (nearestEnemy(state, 3)) {
    const initialEnemies = hostiles(state);
    const score = candidate => {
      const remaining = hostiles(candidate);
      const damage = initialEnemies.reduce((total, enemy) => total + enemy.hp
        - (remaining.find(other => other.id === enemy.id)?.hp ?? 0), 0);
      const pressure = remaining.reduce((total, enemy) => total + (enemy.pressure ?? 0), 0);
      return damage * 1.3 - (state.player.hp - candidate.player.hp) * 3
        + (candidate.player.breath - state.player.breath) * 0.45
        + candidate.player.counter * 0.3 - pressure * 0.5
        + (initialEnemies.length - remaining.length) * 4
        - (candidate.outcome === 'death' ? 1000 : 0);
    };
    function future(candidate, depth) {
      if (!depth || candidate.outcome || !nearestEnemy(candidate, 4)) return score(candidate);
      return Math.max(...['hold', 'flurry', 'withdraw'].map(stance => {
        const next = structuredClone(candidate);
        next.stance = stance;
        act(next, { type: 'wait' });
        return future(next, depth - 1) - 0.05;
      }));
    }
    return ['hold', 'flurry', 'withdraw'].map(stance => {
      const next = structuredClone(state);
      next.stance = stance;
      act(next, action);
      return { stance, score: future(next, 2) };
    }).sort((first, second) => second.score - first.score)[0].stance;
  }
  const choices = ['hold', 'flurry', 'withdraw'].map(stance => ({
    stance,
    forecast: forecastAction(state, action, stance),
  }));
  const nearbyPressure = hostiles(state)
    .filter(enemy => distance(state.player, enemy) <= 2)
    .reduce((total, enemy) => total + enemy.pressure, 0);
  choices.sort((first, second) => {
    const score = choice => choice.forecast.dealt * 1.35
      - choice.forecast.taken * 1.8
      + choice.forecast.breath * 0.25
      - (choice.stance === 'hold' ? nearbyPressure * 0.65 : 0);
    return score(second) - score(first);
  });
  return choices[0].stance;
}

export function simulate(seed, adaptive, cachePick = 'rope', trail = [], beforeSettlement = null) {
  const state = createRun(seed);
  const policy = adaptive === true ? 'adaptive' : adaptive === false ? 'hold' : adaptive;
  let combatActions = 0;
  state.hpLost = 0;
  const stop = reason => { state.incomplete = reason; return state; };
  function commit(action) {
    if (policy === 'adaptive' && (action.type === 'move' || action.type === 'wait')) {
      const stance = chooseStance(state, action);
      if (state.stance !== stance) act(state, { type: 'stance', stance });
    } else if (policy !== 'adaptive') {
      const stance = policy === 'alternate' ? combatActions % 2 === 0 ? 'hold' : 'flurry' : policy;
      if (nearestEnemy(state, 3)) combatActions += 1;
      if (state.stance !== stance) act(state, { type: 'stance', stance });
    }
    return checkForecast(state, action, candidate => act(state, candidate));
  }
  function safeAct(action) {
    if (state.outcome) return false;
    const previousHealth = state.player.hp;
    if (action.type === 'move' || action.type === 'wait') commit(action);
    else act(state, action);
    state.hpLost += Math.max(0, previousHealth - state.player.hp);
    trail.push({
      region: state.region, x: state.player.x, y: state.player.y, returning: state.returning,
      breathCap: maximumBreath(state), ropeSpent: state.spent.rope, pitonsSpent: state.spent.pitons,
    });
    return state.outcome !== 'death';
  }
  function walk(destination, limit = 2500) {
    for (let count = 0; count < limit; count += 1) {
      if (distance(state.player, destination) === 0) return true;
      if (state.outcome) return false;
      if (!nearestEnemy(state, 1) && state.player.breath <= 1) {
        if (!safeAct({ type: 'wait' })) return false;
        continue;
      }
      const path = routeTo(state, destination);
      if (!path?.length) return false;
      const [deltaX, deltaY] = path[0];
      if (!safeAct({ type: 'move', deltaX, deltaY })) return false;
    }
    return false;
  }
  function gather(kind) {
    const item = currentRegion(state).items.find(candidate => candidate.kind === kind);
    if (!item || !walk(item)) return false;
    return safeAct({ type: 'interact' });
  }
  function cross(direction) {
    const camp = currentRegion(state).camp;
    if (camp && !camp.used && state.player.hp <= state.player.maximum - 4) {
      if (!walk(camp) || !safeAct({ type: 'interact' })) return false;
    }
    if (direction > 0 && state.region === 2 && cachePick === 'pitons') {
      const highGate = currentRegion(state).gates.find(gate => gate.kind === 'climb');
      if (!walk(highGate) || !walk({ x: highGate.x + 1, y: highGate.y })) return false;
    }
    if (!walk({ x: direction > 0 ? 42 : 2, y: 7 })) return false;
    return safeAct({ type: 'move', deltaX: direction, deltaY: 0 });
  }
  function readClue() {
    const clue = currentRegion(state).clue;
    if (!clue || !walk(clue)) return false;
    if (!state.gear.lit && !safeAct({ type: 'torch' })) return false;
    if (!safeAct({ type: 'interact' })) return false;
    if (state.gear.lit) safeAct({ type: 'torch' });
    return state.clueRead;
  }
  function fightNearby() {
    for (let count = 0; count < 300; count += 1) {
      if (!nearestEnemy(state, 1)) return true;
      if (!safeAct({ type: 'wait' })) return false;
    }
    return false;
  }

  if (!gather('rope')) return stop('rope cache');
  if (!cross(1)) return stop('cross to torch');
  if (!gather('torch')) return stop('torch cache');
  if (!readClue()) return stop('read clue');
  while (state.region < state.quest.target) {
    const cache = currentRegion(state).cache;
    if (cache && !cache.chosen) {
      if (!walk(cache) || !safeAct({ type: 'cache', choice: cachePick })) return stop('loadout cache');
    }
    if (state.region === 4 && !gather('pitons')) return stop('piton cache');
    if (!fightNearby()) return stop('outbound combat');
    if (!cross(1)) return stop(`cross outbound R${state.region + 1}`);
  }
  if (state.region === 4 && !gather('pitons')) return stop('piton cache');
  if (!walk({ x: state.quest.x, y: state.quest.y })) return stop('quest approach');
  if (!fightNearby()) return stop('quest combat');
  if (state.quest.kind === 'curse' && !state.gear.lit && !safeAct({ type: 'torch' })) return stop('curse torch');
  if (beforeSettlement) beforeSettlement(state);
  if (!safeAct({ type: 'interact' }) || !state.quest.settled) {
    const boss = currentRegion(state).enemies.find(enemy => enemy.boss && enemy.hp > 0);
    return stop(`quest settle: ${state.messages[0]} at ${state.player.x},${state.player.y}; clue=${state.clueRead}; boss=${boss?.hp ?? 'none'}; light=${state.gear.lit}/${state.gear.torch}`);
  }
  if (state.gear.lit && !safeAct({ type: 'torch' })) return stop('torch out');
  while (state.region > 0) {
    if (!fightNearby()) return stop('return combat');
    if (!cross(-1)) return stop(`cross return R${state.region + 1}`);
  }
  if (!walk({ x: 2, y: 7 })) return stop('home approach');
  if (!safeAct({ type: 'interact' })) return stop('home interact');
  return state;
}

function checkForecastScenario(seed, count, action, stance, role, intent, breath) {
  const state = createRun(seed);
  state.player.x = 6;
  state.player.y = 7;
  state.player.breath = breath;
  state.player.stride = breath === 2 ? 4 : 7;
  state.player.hp = breath === 0 ? 1 : 40;
  state.restDebt = 2;
  state.gear.pitons = breath === 2 ? 1 : 0;
  state.gear.lit = breath === 0;
  state.gear.torch = breath === 0 ? 1 : 0;
  const region = currentRegion(state);
  const original = region.enemies[0];
  Object.assign(original, {
    x: 7, y: 7, role, hp: 9, maximum: 9, intent,
    pattern: ['windup', 'lunge', 'circle'],
    patternIndex: ['windup', 'lunge', 'circle'].indexOf(intent), windupCharge: 1,
  });
  if (count === 2) {
    region.enemies.push({
      ...original, id: `${original.id}-second`, role: 'sapper', name: 'Ash sapper', glyph: 's',
      x: 8, y: 7, hp: 7, maximum: 7, intent: 'windup', pressure: 1,
    });
  }
  state.stance = stance;
  checkForecast(state, action, candidate => act(state, candidate));
}

function checkForecastScenarios() {
  const initialForecastTurns = forecastTurns;
  const actions = [
    { type: 'move', deltaX: 1, deltaY: 0 },
    { type: 'move', deltaX: -1, deltaY: 0 },
    { type: 'move', deltaX: 0, deltaY: 1 },
    { type: 'move', deltaX: 0, deltaY: -1 },
    { type: 'wait' },
  ];
  for (const seed of seedRange) {
    for (const count of [1, 2]) {
      for (const action of actions) {
        for (const stance of ['hold', 'flurry', 'withdraw']) {
          for (const role of ['runner', 'flanker', 'brute', 'sapper']) {
            for (const intent of ['windup', 'lunge', 'circle']) {
              for (const breath of [0, 2, 4]) {
                checkForecastScenario(seed, count, action, stance, role, intent, breath);
              }
            }
          }
        }
      }
    }
  }
  const matrixActions = forecastTurns - initialForecastTurns;
  assert.equal(matrixActions, seedRange.length * 2 * 5 * 3 * 4 * 3 * 3, 'every forecast matrix combination must run');
  const circling = createRun('circle-check');
  circling.player.x = 6;
  circling.player.y = 7;
  const circler = currentRegion(circling).enemies[0];
  Object.assign(circler, { x: 7, y: 7, intent: 'circle', pattern: ['circle', 'lunge'], patternIndex: 0 });
  const initialCirclePosition = { x: circler.x, y: circler.y };
  checkForecast(circling, { type: 'wait' }, action => act(circling, action));
  assert.notDeepEqual({ x: circler.x, y: circler.y }, initialCirclePosition, 'circle intent failed to reposition');
  assert(circling.messages.some(message => message.includes('repositions')), 'circle reposition was not reported');
  circleRepositions += 1;

  const withdrawing = createRun('withdraw-check');
  withdrawing.player.x = 6;
  withdrawing.player.y = 7;
  withdrawing.stance = 'withdraw';
  const nearest = currentRegion(withdrawing).enemies[0];
  Object.assign(nearest, { x: 6, y: 5, intent: 'windup', role: 'brute' });
  const second = { ...nearest, id: `${nearest.id}-second`, x: 4, y: 7, role: 'sapper', name: 'Ash sapper', intent: 'windup', hp: 7, maximum: 7 };
  currentRegion(withdrawing).enemies.push(second);
  const retreat = retreatSquare(withdrawing);
  assert.deepEqual(retreat, { x: 7, y: 7 }, 'withdraw should avoid the combined threat, not just the nearest foe');
  checkForecast(withdrawing, { type: 'wait' }, action => act(withdrawing, action));
  optimizedWithdrawals += 1;

  const resting = createRun('rest-check');
  resting.regions[resting.region].enemies = [];
  for (let count = 0; count < 3; count += 1) checkForecast(resting, { type: 'wait' }, action => act(resting, action));
  assert.equal(resting.player.hp, resting.player.maximum - 1, 'three consecutive rests should cost health');
  return matrixActions;
}

function checkDeterministicReplays() {
  const results = [];
  for (const shot of shots) {
    const parameters = new URLSearchParams(shot.query.slice(1));
    const name = parameters.get('shot');
    const seed = parameters.get('seed');
    const first = replayShot(seed, name);
    const second = replayShot(seed, name);
    assert.deepEqual(first, second, `${name} replay is not deterministic`);
    assert.equal(first.state.region + 1, shot.region);
    if (name === 'cover') {
      assert.equal(first.state.gear.lit, true);
      assert.equal(first.state.clueRead, true);
      assert.equal(currentRegion(first.state).cache.chosen, null);
      assert(distance(first.state.player, currentRegion(first.state).cache) <= 1);
    }
    if (name === 'encounter') {
      assert.equal(first.state.region, 4);
      assert(first.state.gear.pitons > 0);
      assert.notEqual(first.state.seed, new URLSearchParams(shots[0].query.slice(1)).get('seed'));
      assert(nearestEnemy(first.state, 1), 'encounter shot must show an ordinary enemy mid-choice');
    }
    if (name === 'return') {
      assert.equal(first.state.region, first.state.returnChanges.den);
      assert.equal(first.state.region, first.state.returnChanges.flood);
      assert(first.state.regions[first.state.region].tiles.flat().includes('~'));
      assert(currentRegion(first.state).returnMark.includes('~ at '));
      assert(currentRegion(first.state).returnMark.includes('den at '));
      assert(hostiles(first.state).length > 0, 'return must show a living den beast');
    }
    if (name === 'end') assert.equal(first.state.outcome, 'victory');
    results.push({ name, seed, region: first.state.region + 1, turns: first.state.turns, hp: first.state.player.hp, outcome: first.state.outcome });
  }
  return results;
}

function checkHoldPressure() {
  const state = createRun('pressure-check');
  state.player.x = 6;
  state.player.y = 7;
  state.stance = 'hold';
  const enemy = currentRegion(state).enemies[0];
  Object.assign(enemy, {
    x: 7, y: 7, hp: 50, maximum: 50, role: 'sapper', intent: 'windup',
    pattern: ['windup', 'windup', 'windup'], patternIndex: 0, pressure: 0, windupCharge: 0,
  });
  pressureDamage = [];
  for (let count = 0; count < 3; count += 1) {
    checkForecast(state, { type: 'wait' }, action => act(state, action));
    pressureDamage.push(state.lastForecast.attacks.reduce((total, attack) => total + attack.damage, 0));
  }
  assert.deepEqual(pressureDamage, [5, 7, 9], 'consecutive Holds must escalate incoming pressure');
}

function checkDecisionReactiveDen() {
  const checks = { pairs: 0, travelThreshold: 0, killHistory: 0, belowThreshold: 0 };
  for (let seed = 731200; seed < 731240; seed += 1) {
    const original = createRun(String(seed));
    const probe = structuredClone(original);
    changeThePass(probe);
    const candidates = original.regions.filter(region => region.index > 0
      && region.index < original.quest.target && region.index !== probe.returnChanges.rockfall);
    assert(candidates.length >= 2, 'history response needs at least two eligible den regions');
    const historyRegion = candidates.at(-1).index;
    const belowThreshold = structuredClone(original);
    belowThreshold.regions[historyRegion].travelTurns = 11;
    changeThePass(belowThreshold);
    assert.deepEqual(belowThreshold.returnChanges, probe.returnChanges, 'eleven travel turns must not trigger the twelve-turn den preference');
    checks.belowThreshold += 1;
    for (const [field, before, after] of [['travelTurns', 11, 12], ['kills', 0, 1]]) {
      const control = structuredClone(original);
      control.regions[historyRegion][field] = before;
      const decided = structuredClone(control);
      decided.regions[historyRegion][field] = after;
      const normalized = structuredClone(decided);
      normalized.regions[historyRegion][field] = before;
      assert.deepEqual(normalized, control, 'paired states must differ ONLY in the single history field under test');
      changeThePass(control);
      changeThePass(decided);
      assert.notEqual(control.returnChanges.den, decided.returnChanges.den, `seed ${seed}: ${field} must change den placement`);
      assert.deepEqual(
        { ...control.returnChanges, den: null },
        { ...decided.returnChanges, den: null },
        'history must change the den region, not the seeded rockfall, flood or coordinates',
      );
      for (const changed of [control, decided]) {
        const den = changed.regions[changed.returnChanges.den];
        assert.equal(den.enemies.length, original.regions[den.index].enemies.length + 1, 'the chosen den must actually spawn its enemy');
        assert(den.returnMark.includes(`den at ${changed.returnChanges.denX},${changed.returnChanges.denY}`));
      }
      checks.pairs += 1;
      checks[field === 'kills' ? 'killHistory' : 'travelThreshold'] += 1;
    }
  }
  return checks;
}

function checkCacheChoices() {
  for (const choice of ['rope', 'pitons']) {
    const state = createRun('731204');
    assert.equal(act(state, { type: 'cache', choice }), false, 'remote cache choice must be refused');
    state.region = 2;
    const cache = currentRegion(state).cache;
    Object.assign(state.player, { x: cache.x, y: cache.y });
    assert.equal(act(state, { type: 'interact' }), false, 'E must not silently choose a tool');
    assert.equal(act(state, { type: 'cache', choice: 'torch' }), false, 'only offered tools may be picked');
    assert.equal(act(state, { type: 'cache', choice }), true);
    assert.equal(state.gear[choice], 2);
    assert.equal(currentRegion(state).cache.chosen, choice);
    assert.equal(cache.leftBehind, choice === 'rope' ? 'pitons' : 'rope');
    assert.equal(state.gear[cache.leftBehind], 0, 'the unchosen tool must not enter the loadout');
    assert.equal(maximumBreath(state), choice === 'pitons' ? 4 : 6);
    for (const gate of currentRegion(state).gates) {
      assert.equal(canEnter(state, gate.x, gate.y), gate.kind === (choice === 'rope' ? 'chasm' : 'climb'));
    }
    const tools = structuredClone(state.gear);
    const turns = state.turns;
    assert.equal(act(state, { type: 'cache', choice: choice === 'rope' ? 'pitons' : 'rope' }), false);
    assert.deepEqual(state.gear, tools, 'the unchosen item must remain unavailable');
    assert.equal(state.turns, turns, 'refused second pick must not spend a turn');
    state.gear.rope = 0;
    state.gear.pitons = 0;
    assert.equal(routeTo(state, { x: 42, y: 7 }), null, 'the fork must not have an unguarded bypass');
  }
  const runs = [];
  for (const pick of ['rope', 'pitons']) {
    const trail = [];
    const state = simulate('731204', true, pick, trail);
    assert.equal(state.outcome, 'victory', `${pick} loadout failed: ${state.incomplete}`);
    assert.equal(state.regions[2].cache.chosen, pick);
    const fork = createRun(state.seed).regions[2];
    const gateX = fork.gates[0].x;
    const crossing = trail.find(point => point.region === 2 && !point.returning && point.x === gateX && [4, 7].includes(point.y));
    assert(crossing, 'loadout playthrough must cross the actual fork gate');
    assert.equal(crossing.y, pick === 'pitons' ? 4 : 7, 'the two loadouts must use different viable routes');
    assert.equal(crossing.breathCap, pick === 'pitons' ? 4 : 6, 'the heavy high-route loadout must reduce breath');
    const lowSpansCrossed = fork.gates.filter(gate => gate.kind === 'chasm' && gate.x <= gateX).length;
    assert.equal(crossing.ropeSpent, pick === 'pitons' ? 0 : lowSpansCrossed, 'the high route must conserve the rope spent on every crossed low span');
    assert.equal(crossing.pitonsSpent, pick === 'pitons' ? 1 : 0, 'only the high route spends an early piton');
    runs.push({
      seed: state.seed, pick, outcome: state.outcome, route: crossing.y === 4 ? 'high climb' : 'low chasm',
      crossing: `${gateX},${crossing.y}`, hp: state.player.hp, turns: state.turns,
      ropeSpent: state.spent.rope, pitonsSpent: state.spent.pitons, routeSteps: trail.length,
      leftBehind: state.regions[2].cache.leftBehind,
      forkBreathCap: crossing.breathCap, forkRopeSpent: crossing.ropeSpent,
      forkPitonsSpent: crossing.pitonsSpent, remainingRope: state.gear.rope, remainingPitons: state.gear.pitons,
    });
  }
  assert.notEqual(runs[0].turns, runs[1].turns, 'loadout routes must have measurably different costs');
  return runs;
}

function checkQuestDestinations() {
  const distribution = { relic: {}, curse: {}, beast: {} };
  const positions = { relic: new Set(), curse: new Set(), beast: new Set() };
  const logicChecked = new Set();
  for (let seed = 731200; seed < 731500; seed += 1) {
    const state = createRun(String(seed));
    const { quest } = state;
    const allowed = { relic: [8], curse: [6, 7], beast: [4, 5] }[quest.kind];
    assert(allowed.includes(quest.target), `${quest.kind} has the wrong destination region`);
    assert.equal(quest.y, { relic: 7, curse: 4, beast: 9 }[quest.kind]);
    assert(quest.x >= 33 && quest.x <= 39, 'each landmark position must stay in its east-side room');
    positions[quest.kind].add(`${quest.target}:${quest.x}:${quest.y}`);
    assert.deepEqual(createRun(String(seed)), state, 'quest destination generation must be seed-deterministic');
    assert(quest.clue.includes(`Region ${quest.target + 1}`));
    assert(quest.clue.includes(quest.destination));
    assert(quest.clue.includes(`(${quest.x},${quest.y})`));
    assert.equal(state.regions.filter(region => region.questMarker).length, 1);
    assert.deepEqual(state.regions[quest.target].questMarker, { x: quest.x, y: quest.y });
    const bosses = state.regions.flatMap(region => region.enemies.filter(enemy => enemy.boss));
    assert.equal(bosses.length, quest.kind === 'beast' ? 1 : 0);
    if (bosses.length) assert.deepEqual({ x: bosses[0].x, y: bosses[0].y }, state.regions[quest.target].questMarker);
    const regionNumber = quest.target + 1;
    distribution[quest.kind][regionNumber] = (distribution[quest.kind][regionNumber] ?? 0) + 1;
    state.region = quest.target;
    state.gear.rope = 1;
    state.gear.pitons = 1;
    assert(routeTo(state, quest), 'the kind-specific destination must be reachable');
    if (!logicChecked.has(quest.kind)) {
      const remote = structuredClone(state);
      remote.clueRead = true;
      assert.equal(settleQuest(remote), false, 'knowing the clue must not settle a distant objective');
      Object.assign(remote.player, { x: quest.x, y: quest.y });
      remote.region = quest.target - 1;
      assert.equal(settleQuest(remote), false, 'the right coordinates in the wrong region must not settle the quest');
      assert.equal(remote.quest.settled, false);
      Object.assign(state.player, { x: quest.x, y: quest.y });
      assert.equal(act(state, { type: 'interact' }), false, 'every quest requires its true clue');
      state.clueRead = true;
      if (quest.kind === 'curse') {
        state.gear.torch = 20;
        assert.equal(act(state, { type: 'interact' }), false, 'curse needs a lit torch');
        state.gear.lit = true;
        state.gear.torch = 5;
        assert.equal(act(state, { type: 'interact' }), false, 'curse needs seven oil including its lit turn');
        state.gear.torch = 20;
      }
      if (quest.kind === 'beast') {
        assert.equal(act(state, { type: 'interact' }), false, 'living den boss must block the beast quest');
        bosses[0].hp = 0;
      }
      assert.equal(act(state, { type: 'interact' }), true);
      assert.equal(quest.settled, true);
      if (quest.kind === 'curse') assert.equal(state.spent.oil, 7, 'curse consumes six oil plus the lit turn');
      logicChecked.add(quest.kind);
    }
  }
  const regionSets = Object.values(distribution).map(counts => new Set(Object.keys(counts)));
  for (const [index, regions] of regionSets.entries()) {
    for (const other of regionSets.slice(index + 1)) {
      assert([...regions].every(region => !other.has(region)), 'quest kinds must have distinct destination regions');
    }
  }
  assert.equal(logicChecked.size, 3);
  for (const [kind, locations] of Object.entries(positions)) {
    assert(locations.size > 1, `${kind} landmark positions must vary by seed`);
  }
  return distribution;
}

async function checkCacheKeyboard() {
  for (const [key, choice] of [['z', 'rope'], ['v', 'pitons']]) {
    const listeners = new Map();
    const labels = [];
    const context = { fillRect() {}, fillText(value) { labels.push(value); } };
    const canvas = {
      dataset: {}, getContext() { return context; }, focus() {}, addEventListener() {},
    };
    globalThis.document = { getElementById(id) { return id === 'game' ? canvas : {}; } };
    globalThis.location = { search: shots[0].query };
    globalThis.window = { addEventListener(name, listener) { listeners.set(name, listener); } };
    await import(`./game/src/main.js?cache-key=${key}`);
    assert.equal(canvas.dataset.ready, 'true');
    assert(labels.some(label => label.includes('PICK ONE; LEAVE THE OTHER')));
    assert(labels.some(label => label.includes('[Z] ROPE x2') && label.includes('[V] PITONS x2')));
    const state = window.mountain.state;
    const before = state.gear[choice];
    listeners.get('keydown')({ key, preventDefault() {} });
    assert.equal(state.regions[2].cache.chosen, choice);
    assert.equal(state.gear[choice], before + 2);
  }
  delete globalThis.document;
  delete globalThis.location;
  delete globalThis.window;
  return 2;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
const decisionReactiveDenChecks = checkDecisionReactiveDen();
const questDestinationDistribution = checkQuestDestinations();
const loadoutRuns = checkCacheChoices();
const cacheKeyboardChecks = await checkCacheKeyboard();
const forecastMatrixActions = checkForecastScenarios();
const deterministicReplays = checkDeterministicReplays();
checkHoldPressure();
const layoutSignatures = new Set();
const gearSignatures = new Set();
const questSignatures = new Set();
const returnSignatures = new Set();
const roleSet = new Set();
for (const seed of seedRange) {
  const first = createRun(seed);
  const second = createRun(seed);
  assert.deepEqual(first, second, `seed ${seed} is not deterministic`);
  layoutSignatures.add(first.regions.map(region => region.tiles.map(row => row.join('')).join('/')).join('|'));
  gearSignatures.add(first.regions.map(region => region.items.map(item => `${item.kind}:${item.x},${item.y}:${item.quantity}`).join(',')).join('|'));
  questSignatures.add(`${first.quest.kind}:${first.quest.target}:${first.quest.x}:${first.quest.clue}`);
  for (const region of first.regions) for (const enemy of region.enemies) roleSet.add(enemy.role);
  changeThePass(first);
  const changes = first.returnChanges;
  assert(changes.rockfall < first.quest.target, 'return rockfall must be on the travelled route');
  assert.notEqual(changes.flood, changes.rockfall, 'flood must occupy its own seeded region');
  assert(first.regions[changes.rockfall].returnMark.includes(`% at ${changes.rockfallX},7; high route ^`));
  assert(first.regions[changes.flood].returnMark.includes(`~ at ${changes.floodX},7`));
  assert(first.regions[changes.den].returnMark.includes(`den at ${changes.denX},${changes.denY}`));
  returnSignatures.add(`${changes.rockfall}:${changes.rockfallX}:${changes.flood}:${changes.floodX}:${changes.den}:${changes.denX}:${changes.denY}`);
}
assert(roleSet.size >= 3, 'seeded world needs three distinct roles');
if (completeSeedSweep) {
  assert(layoutSignatures.size > 1, 'region layout failed to vary');
  assert(gearSignatures.size > 1, 'gear cache failed to vary');
  assert(questSignatures.size > 1, 'quest destination or clue failed to vary');
  assert(returnSignatures.size > 1, 'return changes failed to vary');
}
const README = (await import('node:fs')).readFileSync(new URL('./README.md', import.meta.url), 'utf8');
const license = (await import('node:fs')).readFileSync(new URL('./LICENSE', import.meta.url), 'utf8');
assert(README.startsWith('# 1. Nine seeded regions; 2. Three quests, one true clue; 3. Telegraphed intents; 4. Three stances; 5. Gear-gated dangers; 6. A pass that changes on the way back'));
assert(license.includes('Copyright (c) 2026 joyrichh'));
const adaptive = [];
const holdOnly = [];
const baselineRuns = { hold: holdOnly, flurry: [], alternate: [] };
const summarized = state => ({ seed: Number(state.seed), outcome: state.outcome, hp: state.player.hp,
  quest: state.quest.kind, turns: state.turns, kills: state.kills, hpLost: state.hpLost });
for (const seed of seedRange) {
  const chosen = simulate(String(seed), true);
  const held = simulate(String(seed), false);
  adaptive.push(summarized(chosen));
  holdOnly.push(summarized(held));
  for (const policy of ['flurry', 'alternate']) baselineRuns[policy].push(summarized(simulate(String(seed), policy)));
  console.log(`seed ${seed}: adaptive ${chosen.outcome ?? chosen.incomplete} ${chosen.player.hp} HP / Hold ${held.outcome ?? held.incomplete} ${held.player.hp} HP`);
}
const adaptiveWins = adaptive.filter(run => run.outcome === 'victory').length;
const holdWins = holdOnly.filter(run => run.outcome === 'victory').length;
const tacticalComparison = Object.entries({ adaptive, ...baselineRuns }).map(([policy, runs]) => ({
  policy, wins: runs.filter(run => run.outcome === 'victory').length,
  kills: runs.reduce((total, run) => total + run.kills, 0),
  hpLost: runs.reduce((total, run) => total + run.hpLost, 0),
  turns: runs.reduce((total, run) => total + run.turns, 0),
  remainingHP: runs.reduce((total, run) => total + run.hp, 0),
  exclusiveWinsAgainstAdaptive: runs.filter(run => run.outcome === 'victory'
    && adaptive.find(chosen => chosen.seed === run.seed).outcome !== 'victory').length,
}));
console.log(JSON.stringify({
  seeds: seedRange.length,
  adaptiveWins,
  adaptiveWinRate: `${adaptiveWins}/${seedRange.length}`,
  adaptiveRemainingHealth: adaptive.reduce((sum, run) => sum + run.hp, 0),
  adaptiveAverageRemainingHealth: (adaptive.reduce((sum, run) => sum + run.hp, 0) / seedRange.length).toFixed(1),
  holdWins,
  tacticalComparison,
  holdWinRate: `${holdWins}/${seedRange.length}`,
  holdRemainingHealth: holdOnly.reduce((sum, run) => sum + run.hp, 0),
  holdAverageRemainingHealth: (holdOnly.reduce((sum, run) => sum + run.hp, 0) / seedRange.length).toFixed(1),
  forecastTurns,
  forecastMatrixActions,
  forecastMatchRate: '100%',
  forecastCoverage,
  circleRepositions,
  optimizedWithdrawals,
  holdPressureDamagePerTurn: pressureDamage,
  decisionReactiveDenChecks,
  loadoutRuns,
  cacheKeyboardChecks,
  questDestinationDistribution,
  deterministicReplays,
  restHealthAfterThreeWaits: 39,
  quests: [...new Set(adaptive.map(run => run.quest))],
  distinctEnemyRoles: [...roleSet],
  uniqueRegionLayouts: layoutSignatures.size,
  uniqueSeededGearLayouts: gearSignatures.size,
  uniqueQuestCluesAndDestinations: questSignatures.size,
  uniqueReturnLayouts: returnSignatures.size,
}, null, 2));
if (completeSeedSweep) {
  assert(forecastTurns > 34624, 'complete position-checked sweep must exceed the previous 34,624-action sweep');
  assert.equal(forecastCoverage.positionChecks, forecastTurns);
  for (const category of ['move', 'wait', 'singleEnemy', 'twoEnemies', 'regionCrossings']) assert(forecastCoverage[category] > 0);
  assert(adaptiveWins > holdWins, 'adaptive play must beat Hold-only');
  assert(adaptiveWins >= holdWins + 10, 'adaptive play must beat Hold-only decisively across thirty seeds');
  for (const held of holdOnly.filter(run => run.outcome === 'victory')) {
    const chosen = adaptive.find(run => run.seed === held.seed);
    assert.equal(chosen.outcome, 'victory', 'Hold must not win a seed that defeats adaptive play');
    assert(chosen.hp >= held.hp, 'adaptive play must preserve at least as much health on shared wins');
  }
  assert(holdWins < seedRange.length, 'Hold-only must lose at least one seed');
  for (const [policy, runs] of Object.entries(baselineRuns)) {
    const wins = runs.filter(run => run.outcome === 'victory').length;
    assert(adaptiveWins >= wins + 10, `adaptive must win decisively more full routes than ${policy}`);
    for (const run of runs.filter(candidate => candidate.outcome === 'victory')) {
      const chosen = adaptive.find(candidate => candidate.seed === run.seed);
      assert.equal(chosen.outcome, 'victory', `${policy} must not win where adaptive loses`);
      assert(chosen.hp >= run.hp, `${policy} must not preserve more HP on shared wins for ${run.seed}`);
    }
  }
}
}
