import { currentRegion, distance, finishRun, note } from './world.js';
import { chooseCache, collect, openGate, spendBreath, spendRest, stashPitons, toggleTorch } from './gear.js';
import { forecastAction, hostiles, plannedWithdraw, resolveEncounter, STANCES } from './encounter.js';

export function act(state, action) {
  if (state.outcome) return false;
  if (action.type === 'stance') {
    if (!STANCES.includes(action.stance)) return false;
    state.stance = action.stance;
    return true;
  }
  const actionForecast = action.type === 'move' || action.type === 'wait'
    ? forecastAction(state, action, state.stance)
    : null;
  const before = hostiles(state).map(enemy => ({ id: enemy.id, distance: distance(state.player, enemy) }));
  let moved = false;
  let crossed = false;
  let targetId = null;
  if (action.type === 'move') {
    const column = state.player.x + action.deltaX;
    const row = state.player.y + action.deltaY;
    if ((column > 42 || column < 2) && row === 7) {
      const nextRegion = state.region + (column > 42 ? 1 : -1);
      if (nextRegion < 0) {
        if (state.returning && state.quest.settled) finishRun(state, 'victory');
        else note(state, `Not yet home: ${state.quest.title}. The true clue names the ${state.quest.destination} in region ${state.quest.target + 1}.`);
        return Boolean(state.outcome);
      }
      if (nextRegion > 8) {
        note(state, `No trail beyond the crown. Seek O: the ${state.quest.destination}, region ${state.quest.target + 1}, at ${state.quest.x},${state.quest.y}.`);
        return false;
      }
      state.region = nextRegion;
      state.player.x = column > 42 ? 2 : 42;
      state.player.y = 7;
      state.crossings += 1;
      if (!state.visited.includes(nextRegion)) state.visited.push(nextRegion);
      state.player.counter = 0;
      note(state, `${nextRegion + 1}/9 ${currentRegion(state).name}${state.returning ? ': the pass has changed.' : ': read the ground, then choose your way.'}`);
      moved = true;
      crossed = true;
    } else {
      const tile = currentRegion(state).tiles[row]?.[column];
      if (!tile || tile === '#') {
        note(state, 'Stone #. Find a corridor; only east > and west < join regions.');
        return false;
      }
      if (tile === '%') {
        note(state, 'Rockfall %: the old corridor is gone. Rope cannot help. Climb ^ above it.');
        return false;
      }
      const occupying = hostiles(state).find(enemy => enemy.x === column && enemy.y === row);
      if (occupying) {
        targetId = occupying.id;
      } else {
        if (!openGate(state, column, row)) return false;
        state.player.x = column;
        state.player.y = row;
        moved = true;
      }
    }
  } else if (action.type === 'interact') {
    if (!collect(state)) return false;
  } else if (action.type === 'cache') {
    if (!chooseCache(state, action.choice)) return false;
  } else if (action.type === 'torch') {
    if (!toggleTorch(state)) return false;
  } else if (action.type === 'stash') {
    if (!stashPitons(state)) return false;
  } else if (action.type !== 'wait') return false;
  if (state.outcome) return true;
  state.turns += 1;
  currentRegion(state).travelTurns += 1;
  const retreat = crossed ? null : plannedWithdraw(state, action);
  moved = moved || retreat !== null;
  spendBreath(state, moved);
  if (!moved) spendRest(state);
  if (actionForecast) state.lastForecast = { ...actionForecast, action: action.type };
  if (!crossed) resolveEncounter(state, before, moved, targetId, retreat);
  if (state.player.hp <= 0) {
    state.player.hp = 0;
    finishRun(state, 'death');
  }
  return true;
}
