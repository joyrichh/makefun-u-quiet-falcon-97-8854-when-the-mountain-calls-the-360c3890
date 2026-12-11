import { canEnter, currentRegion, DIRECTIONS, distance, note } from './world.js';
import { maximumBreath, spendBreath, spendRest } from './gear.js';

export const INTENTS = {
  windup: { glyph: '*', label: 'WINDS UP', damage: 5, reach: 1 },
  lunge: { glyph: '!', label: 'LUNGES', damage: 3, reach: 2 },
  circle: { glyph: '~', label: 'FLANKS', damage: 0, reach: 1 },
};
export const STANCES = ['hold', 'flurry', 'withdraw'];

export function hostiles(state) {
  return currentRegion(state).enemies.filter(enemy => enemy.hp > 0);
}

export function nearestEnemy(state, radius = 7) {
  return hostiles(state)
    .filter(enemy => distance(state.player, enemy) <= radius)
    .sort((first, second) => distance(state.player, first) - distance(state.player, second))[0] ?? null;
}

function intentInfo(enemy) {
  const base = INTENTS[enemy.intent];
  let damage = base.damage;
  let reach = base.reach;
  let ignoresBlock = false;
  if (enemy.role === 'runner' && enemy.intent === 'lunge') {
    damage += 1;
    reach = 3;
  }
  if (enemy.role === 'brute' && enemy.intent === 'windup') {
    damage += Math.min(4, (enemy.windupCharge ?? 0) * 2);
  }
  if (enemy.role === 'sapper' && enemy.intent === 'windup') {
    ignoresBlock = true;
  }
  damage += enemy.pressure ?? 0;
  return { ...base, damage, reach, ignoresBlock };
}

function openSquare(state, point, enemies, player) {
  const tile = currentRegion(state).tiles[point.y]?.[point.x];
  return ['.', ':', ','].includes(tile)
    && canEnter(state, point.x, point.y)
    && !(point.x === player.x && point.y === player.y)
    && !enemies.some(enemy => enemy.hp > 0 && enemy.x === point.x && enemy.y === point.y);
}

function withdrawRisk(state, point, enemies) {
  return enemies.reduce((total, enemy) => total + attackDamage(state, enemy, point, 'withdraw'), 0);
}

export function retreatSquare(state) {
  const enemies = hostiles(state);
  const choices = [[-1, 0], [0, -1], [0, 1], [1, 0]]
    .map(([deltaX, deltaY]) => ({ x: state.player.x + deltaX, y: state.player.y + deltaY }))
    .filter(point => openSquare(state, point, enemies, state.player));
  return choices.sort((first, second) => {
    const riskDifference = withdrawRisk(state, first, enemies) - withdrawRisk(state, second, enemies);
    if (riskDifference) return riskDifference;
    const firstNearest = Math.min(...enemies.map(enemy => distance(first, enemy)), Infinity);
    const secondNearest = Math.min(...enemies.map(enemy => distance(second, enemy)), Infinity);
    return secondNearest - firstNearest || first.y - second.y || first.x - second.x;
  })[0] ?? null;
}

export function plannedWithdraw(state, action, stance = state.stance) {
  if (action.type !== 'wait' || stance !== 'withdraw') return null;
  if (!hostiles(state).some(enemy => distance(state.player, enemy) <= 2)) return null;
  return retreatSquare(state);
}

function approach(state, enemy, player, enemies) {
  const frontier = [{ x: enemy.x, y: enemy.y, step: null }];
  const seen = new Set([`${enemy.x},${enemy.y}`]);
  const others = enemies.filter(other => other !== enemy);
  for (let cursor = 0; cursor < frontier.length; cursor += 1) {
    const point = frontier[cursor];
    if (distance(point, player) === 1 && point.step) {
      Object.assign(enemy, point.step);
      return;
    }
    for (const [deltaX, deltaY] of DIRECTIONS) {
      const next = { x: point.x + deltaX, y: point.y + deltaY };
      const key = `${next.x},${next.y}`;
      if (seen.has(key) || !openSquare(state, next, others, player)) continue;
      seen.add(key);
      frontier.push({ ...next, step: point.step ?? next });
    }
  }
}

function flank(state, enemy, player, enemies) {
  const candidates = [[-1, 0], [0, -1], [0, 1], [1, 0]]
    .map(([deltaX, deltaY]) => ({ x: enemy.x + deltaX, y: enemy.y + deltaY }))
    .filter(point => openSquare(state, point, enemies.filter(other => other !== enemy), player));
  const oldX = enemy.x - player.x;
  const oldY = enemy.y - player.y;
  candidates.sort((first, second) => {
    const firstDistance = distance(first, player);
    const secondDistance = distance(second, player);
    const firstSide = Math.abs((first.x - player.x) * oldY - (first.y - player.y) * oldX);
    const secondSide = Math.abs((second.x - player.x) * oldY - (second.y - player.y) * oldX);
    return firstDistance - secondDistance || secondSide - firstSide || first.y - second.y || first.x - second.x;
  });
  if (candidates.length) Object.assign(enemy, candidates[0]);
}

function advanceIntent(enemy) {
  const pattern = enemy.pattern?.length ? enemy.pattern : ['windup', 'lunge', 'circle'];
  enemy.patternIndex = ((enemy.patternIndex ?? 0) + 1) % pattern.length;
  enemy.intent = pattern[enemy.patternIndex];
  enemy.phase += 1;
  enemy.windupCharge = enemy.intent === 'windup' ? (enemy.windupCharge ?? 0) + 1 : 0;
}

export function attackPathClear(state, origin, target) {
  const tiles = currentRegion(state).tiles;
  const blocked = (column, row) => !tiles[row]?.[column] || ['#', '%'].includes(tiles[row][column]);
  const horizontal = Math.abs(target.x - origin.x);
  const vertical = Math.abs(target.y - origin.y);
  const stepX = Math.sign(target.x - origin.x);
  const stepY = Math.sign(target.y - origin.y);
  let column = origin.x;
  let row = origin.y;
  let crossedX = 0;
  let crossedY = 0;
  while (crossedX < horizontal || crossedY < vertical) {
    const crossing = (1 + 2 * crossedX) * vertical - (1 + 2 * crossedY) * horizontal;
    if (crossing === 0) {
      if (blocked(column + stepX, row) || blocked(column, row + stepY)) return false;
      column += stepX;
      row += stepY;
      crossedX += 1;
      crossedY += 1;
    } else if (crossing < 0) {
      column += stepX;
      crossedX += 1;
    } else {
      row += stepY;
      crossedY += 1;
    }
    if (blocked(column, row)) return false;
  }
  return true;
}

function attackDamage(state, enemy, player, stance) {
  if (!attackPathClear(state, enemy, player)) return 0;
  const separation = distance(enemy, player);
  const intent = intentInfo(enemy);
  if (stance === 'hold') return separation <= intent.reach
    ? intent.ignoresBlock ? intent.damage : Math.max(0, intent.damage - 4)
    : 0;
  if (stance === 'flurry') return separation <= intent.reach && intent.damage > 0 ? intent.damage + 1 : 0;
  if (enemy.intent === 'lunge' && separation <= 3) return 1;
  return separation <= intent.reach ? intent.damage : 0;
}

function simulateEncounter(state, before, stance, moved, targetId, retreat) {
  const enemies = hostiles(state).map(enemy => ({ ...enemy, pattern: [...(enemy.pattern ?? ['windup', 'lunge', 'circle'])] }));
  const initialPositions = new Map(enemies.map(enemy => [enemy.id, { x: enemy.x, y: enemy.y }]));
  const player = { ...state.player };
  if (retreat) Object.assign(player, retreat);
  const target = targetId === null
    ? enemies.filter(enemy => distance(player, enemy) <= 2)
      .sort((first, second) => distance(player, first) - distance(player, second))[0] ?? null
    : enemies.find(enemy => enemy.id === targetId) ?? null;
  let dealt = 0;
  let counter = 0;
  if (target && stance === 'hold' && distance(player, target) <= 1) dealt = 1 + player.counter;
  if (target && stance === 'flurry' && distance(player, target) <= 1) dealt = (player.breath >= 2 ? 4 : 1) + player.counter;
  if (target) dealt = Math.min(target.hp, dealt);
  const targetKilled = Boolean(target && dealt >= target.hp);
  if (target && stance === 'hold') counter = 2;
  if (target && dealt) target.hp -= dealt;
  const recovery = target ? stance === 'withdraw' ? 2 : stance === 'hold' ? 1 : -2 : moved ? 0 : 2;
  const breath = Math.max(0, Math.min(maximumBreath(state), player.breath + recovery));
  const prior = new Map(before.map(record => [record.id, record.distance]));
  const attacks = [];
  let taken = 0;
  let kills = targetKilled ? 1 : 0;
  const alertRadius = state.gear.lit ? 7 : 3;
  for (const enemy of enemies) {
    if (enemy.hp <= 0) continue;
    const wasNear = (prior.get(enemy.id) ?? Infinity) <= 2;
    const separation = distance(player, enemy);
    if (!wasNear && separation > 2) {
      if (separation <= alertRadius || enemy.pursuing) {
        enemy.pursuing = true;
        approach(state, enemy, player, enemies);
      }
      continue;
    }
    const damage = attackDamage(state, enemy, player, stance);
    attacks.push({ id: enemy.id, damage });
    taken += damage;
    if (separation > 1 && !attackPathClear(state, enemy, player)) approach(state, enemy, player, enemies);
    else if (enemy.intent === 'circle') flank(state, enemy, player, enemies);
    else if (enemy.intent === 'lunge' && separation > 1 && separation <= 3) approach(state, enemy, player, enemies);
    if (stance === 'hold' && separation <= 2) enemy.pressure = Math.min(10, (enemy.pressure ?? 0) + 2);
    else if (stance !== 'hold') enemy.pressure = Math.max(0, (enemy.pressure ?? 0) - 2);
    advanceIntent(enemy);
  }
  return {
    dealt, taken, breath: breath - state.player.breath, counter, retreat, targetId: target?.id ?? null,
    player: { x: player.x, y: player.y, hp: player.hp - taken, breath, counter },
    enemies, attacks, kills,
    repositioned: enemies.filter(enemy => {
      const beforePosition = initialPositions.get(enemy.id);
      return beforePosition.x !== enemy.x || beforePosition.y !== enemy.y;
    }).map(enemy => ({ id: enemy.id, name: enemy.name, x: enemy.x, y: enemy.y })),
  };
}

function movementProjection(state, action, stance) {
  const projected = structuredClone(state);
  const region = projected.regions[projected.region];
  let moved = false;
  let crossed = false;
  let valid = true;
  let targetId = null;
  const before = hostiles(state).map(enemy => ({ id: enemy.id, distance: distance(state.player, enemy) }));
  if (action.type === 'move') {
    const column = projected.player.x + action.deltaX;
    const row = projected.player.y + action.deltaY;
    if ((column > 42 || column < 2) && row === 7) {
      const nextRegion = projected.region + (column > 42 ? 1 : -1);
      if (nextRegion < 0 || nextRegion > 8) return { projected, before, moved: false, crossed: false, valid: false };
      projected.region = nextRegion;
      projected.player.x = column > 42 ? 2 : 42;
      projected.player.counter = 0;
      crossed = true;
      moved = true;
    } else {
      const occupant = region.enemies.find(enemy => enemy.hp > 0 && enemy.x === column && enemy.y === row);
      targetId = occupant?.id ?? null;
      const tile = region.tiles[row]?.[column];
      if (!tile || tile === '#' || tile === '%') return { projected, before, moved: false, crossed: false, valid: false };
      const gate = region.gates.find(item => item.x === column && item.y === row && !item.opened);
      if (gate && !occupant) {
        const tool = gate.kind === 'climb' ? 'pitons' : 'rope';
        if (projected.gear[tool] <= 0) return { projected, before, moved: false, crossed: false, valid: false };
        projected.gear[tool] -= 1;
        gate.opened = true;
        region.tiles[row][column] = ':';
      }
      if (!occupant) {
        projected.player.x = column;
        projected.player.y = row;
        moved = true;
      }
    }
  }
  const retreat = crossed ? null : plannedWithdraw(projected, action, stance);
  moved = moved || retreat !== null;
  spendBreath(projected, moved);
  if (!moved) spendRest(projected);
  projected.regions[projected.region].travelTurns += 1;
  return { projected, before, moved, crossed, valid, targetId, retreat };
}

export function forecastAction(state, action = { type: 'wait' }, stance = state.stance) {
  const { projected, before, moved, crossed, valid, targetId, retreat } = movementProjection(state, action, stance);
  if (!valid || crossed) {
    return {
      dealt: 0,
      taken: state.player.hp - projected.player.hp,
      breath: projected.player.breath - state.player.breath,
      counter: 0,
      retreat: null,
      targetId: null,
      attacks: [],
      health: projected.player.hp,
      player: projected.player,
      enemies: [],
      position: 0,
      crossed,
    };
  }
  const result = simulateEncounter(projected, before, stance, moved, targetId, retreat);
  const health = result.player.hp;
  return {
    dealt: result.dealt,
    taken: state.player.hp - health,
    breath: result.player.breath - state.player.breath,
    counter: result.counter,
    retreat: result.retreat,
    targetId: result.targetId,
    attacks: result.attacks,
    health,
    player: result.player,
    enemies: result.enemies,
    position: hostiles(projected).length
      ? Math.min(...hostiles(projected).map(enemy => distance(result.player, enemy)))
        - Math.min(...hostiles(projected).map(enemy => distance(projected.player, enemy))) : 0,
    crossed: false,
  };
}

export function forecast(state, stance, enemyOrAction = null, action = { type: 'wait' }) {
  const committed = enemyOrAction && ['move', 'wait'].includes(enemyOrAction.type) ? enemyOrAction : action;
  return forecastAction(state, committed, stance);
}

export function resolveEncounter(state, before, moved = false, targetId = null, retreat = null) {
  const result = simulateEncounter(state, before, state.stance, moved, targetId, retreat);
  const originalEnemies = hostiles(state);
  const previousPressure = new Map(originalEnemies.map(enemy => [enemy.id, enemy.pressure ?? 0]));
  Object.assign(state.player, result.player);
  for (const changed of result.enemies) {
    const original = originalEnemies.find(enemy => enemy.id === changed.id);
    if (original) Object.assign(original, changed);
  }
  state.kills += result.kills;
  const fallen = result.enemies.filter(enemy => enemy.hp <= 0);
  for (const enemy of fallen) note(state, `${enemy.name} falls. ${state.stance.toUpperCase()} dealt ${result.dealt}; its announced attack is cancelled.`);
  if (result.retreat) note(state, `Withdraw chose ${result.retreat.x},${result.retreat.y}, the safest square against all nearby threats.`);
  for (const enemy of result.repositioned) {
    note(state, `${enemy.name} repositions to ${enemy.x},${enemy.y}, closing your escape lane.`);
  }
  if (state.stance === 'hold') {
    for (const enemy of result.enemies) {
      if (enemy.pressure > (previousPressure.get(enemy.id) ?? 0)) {
        note(state, `${enemy.name} builds pressure ${enemy.pressure}; another Hold will sharpen its attack.`);
      }
    }
  }
  for (const regionEnemy of currentRegion(state).enemies) {
    if (regionEnemy.hp <= 0 && !regionEnemy.counted) {
      regionEnemy.counted = true;
      currentRegion(state).kills += 1;
    }
  }
  return result;
}
