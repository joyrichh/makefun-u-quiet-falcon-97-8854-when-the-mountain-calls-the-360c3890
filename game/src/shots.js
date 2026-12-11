import { createRun, currentRegion, distance, routeTo } from './world.js';
import { forecastAction, hostiles, nearestEnemy } from './encounter.js';
import { act } from './turn.js';

export const SHOT_NAMES = ['cover', 'encounter', 'return', 'end'];

export function replayShot(seed, name, cachePick = 'rope') {
  if (!SHOT_NAMES.includes(name)) throw new Error(`Unknown replay: ${name}`);
  const state = createRun(seed);
  const actions = [];
  function perform(action) {
    actions.push(action);
    const accepted = act(state, action);
    if (state.outcome === 'death') throw new Error(`Replay died on turn ${state.turns}, R${state.region + 1} ${JSON.stringify(state.player)}: ${state.messages[0]} / ${JSON.stringify(currentRegion(state).enemies)}`);
    return accepted;
  }
  function stance(value) {
    if (state.stance !== value) perform({ type: 'stance', stance: value });
  }
  function fight() {
    if (!nearestEnemy(state, 1)) return false;
    const options = ['hold', 'flurry', 'withdraw'].map(value => ({
      stance: value,
      forecast: forecastAction(state, { type: 'wait' }, value),
    }));
    options.sort((first, second) => {
      const value = item => item.forecast.dealt * 1.5 - item.forecast.taken * 1.8 + item.forecast.breath * 0.35;
      return value(second) - value(first);
    });
    stance(options[0].stance);
    perform({ type: 'wait' });
    return true;
  }
  function walk(destination, stopAtEnemy = false) {
    for (let attempts = 0; attempts < 3000; attempts += 1) {
      if (stopAtEnemy && nearestEnemy(state, 1)) return;
      if (distance(state.player, destination) === 0) return;
      if (!stopAtEnemy && fight()) continue;
      if (!nearestEnemy(state, 3) && state.player.breath <= 1) {
        stance('withdraw');
        perform({ type: 'wait' });
        continue;
      }
      const path = routeTo(state, destination);
      if (!path?.length) throw new Error(`No route in ${currentRegion(state).name} to ${JSON.stringify(destination)}`);
      const [deltaX, deltaY] = path[0];
      stance(stopAtEnemy ? 'withdraw' : 'hold');
      if (!perform({ type: 'move', deltaX, deltaY })) throw new Error('Replay move was refused');
    }
    throw new Error('Replay walk exceeded its turn budget');
  }
  function cross(direction) {
    const camp = currentRegion(state).camp;
    if (camp && !camp.used && state.player.hp <= state.player.maximum - 4) {
      walk(camp);
      if (!perform({ type: 'interact' })) throw new Error(`Camp refused in region ${state.region + 1}`);
    }
    if (direction === 1 && state.region === 2 && currentRegion(state).cache.chosen === 'pitons') {
      const highGate = currentRegion(state).gates.find(gate => gate.kind === 'climb');
      walk(highGate);
      walk({ x: highGate.x + 1, y: highGate.y });
    }
    walk({ x: direction === 1 ? 42 : 2, y: 7 });
    perform({ type: 'move', deltaX: direction, deltaY: 0 });
  }
  function gather(kind) {
    const cache = currentRegion(state).items.find(item => item.kind === kind);
    if (!cache) throw new Error(`No ${kind} cache in region ${state.region + 1}`);
    walk({ x: cache.x, y: cache.y });
    if (!perform({ type: 'interact' })) throw new Error(`Could not gather ${kind} in region ${state.region + 1}`);
  }
  function readClue() {
    const clue = currentRegion(state).clue;
    if (!clue) throw new Error('The seeded clue is missing.');
    walk(clue);
    if (!state.gear.lit) perform({ type: 'torch' });
    if (!perform({ type: 'interact' })) throw new Error('The true clue could not be read.');
  }

  gather('rope');
  cross(1);
  gather('torch');
  readClue();
  cross(1);
  const loadoutCache = currentRegion(state).cache;
  walk({ x: loadoutCache.x - 1, y: loadoutCache.y });
  if (name === 'cover' || name === 'return') {
    const enemy = hostiles(state)[0];
    walk({ x: Math.max(loadoutCache.x + 2, enemy.x - 4), y: 7 }, true);
    stance('withdraw');
    let drawnToCache = false;
    for (let attempts = 0; attempts < 100; attempts += 1) {
      if (distance(state.player, loadoutCache) <= 1 && nearestEnemy(state, 1)) {
        stance('hold');
        drawnToCache = true;
        break;
      }
      const path = routeTo(state, { x: loadoutCache.x - 1, y: loadoutCache.y });
      if (path?.length) {
        const [deltaX, deltaY] = path[0];
        perform({ type: 'move', deltaX, deltaY });
      } else {
        stance('hold');
        perform({ type: 'wait' });
      }
    }
    if (!drawnToCache) throw new Error('Cover replay could not draw a beast to the loadout choice');
    if (name === 'cover') return { state, actions };
  }
  if (!perform({ type: 'cache', choice: cachePick })) throw new Error(`Replay did not choose its ${cachePick} loadout`);
  if (state.gear.lit) perform({ type: 'torch' });

  if (name === 'encounter') {
    while (state.region < 4) cross(1);
    gather('pitons');
    const enemy = hostiles(state)[0];
    walk({ x: Math.max(3, enemy.x - 1), y: enemy.y }, true);
    for (const action of [
      { type: 'wait', stance: 'hold' },
      { type: 'move', deltaX: -1, deltaY: 0, stance: 'withdraw' },
      { type: 'wait', stance: 'hold' },
      { type: 'move', deltaX: 1, deltaY: 0, stance: 'flurry' },
    ]) {
      stance(action.stance);
      perform(action);
    }
    stance('hold');
    return { state, actions };
  }

  while (state.region < 4) cross(1);
  gather('pitons');
  while (state.region < state.quest.target) cross(1);
  walk({ x: state.quest.x, y: state.quest.y });
  while (fight()) {
    if (state.turns > 3000) throw new Error('Replay combat exceeded its turn budget');
  }
  if (state.quest.kind === 'curse' && !state.gear.lit) perform({ type: 'torch' });
  if (!perform({ type: 'interact' })) throw new Error('Replay did not settle its one quest');
  if (!state.quest.settled) throw new Error('Replay did not settle its one quest');
  if (state.gear.lit) perform({ type: 'torch' });

  if (name === 'return') {
    while (state.region > 2) cross(-1);
    const enemy = hostiles(state)[0];
    if (enemy) walk({ x: Math.max(enemy.x + 2, state.returnChanges.floodX + 1), y: 7 }, true);
    if (!state.gear.lit) perform({ type: 'torch' });
    const highGate = currentRegion(state).gates.find(gate => gate.kind === 'climb');
    if (highGate) walk(highGate, true);
    if (enemy) walk(enemy, true);
    for (let attempts = 0; attempts < 60; attempts += 1) {
      const previews = ['hold', 'flurry', 'withdraw'].map(value => forecastAction(state, { type: 'wait' }, value));
      if (nearestEnemy(state, 2) && new Set(previews.map(preview => `${preview.dealt}/${preview.taken}/${preview.breath}`)).size === 3) {
        stance('hold');
        return { state, actions };
      }
      stance(state.player.breath >= 3 ? 'flurry' : 'hold');
      perform({ type: 'wait' });
    }
    throw new Error('Return replay did not reach a visible three-way choice');
  }
  while (state.region > 0) cross(-1);
  walk({ x: 2, y: 7 });
  if (!perform({ type: 'interact' })) throw new Error('Replay did not finish at home');
  if (state.outcome !== 'victory') throw new Error('Replay did not reach home');
  return { state, actions };
}
