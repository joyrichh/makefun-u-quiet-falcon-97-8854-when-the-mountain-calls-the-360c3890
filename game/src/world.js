import { randomSource, seedNumber } from './random.js';

export const WIDTH = 45;
export const HEIGHT = 15;
export const REGION_NAMES = [
  'Waycamp', 'Lantern Wood', 'Needle Gap', 'Lowwater', 'Echo Rooms',
  'Shale Gate', 'Iron Stair', 'White Teeth', 'Crown Cairn',
];
export const DIRECTIONS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export const INTENT_ORDER = ['windup', 'lunge', 'circle'];
export const LOADOUT_OPTIONS = [
  { kind: 'rope', key: 'z', quantity: 2, label: 'Spare rope', route: 'low chasm / flood lines' },
  { kind: 'pitons', key: 'v', quantity: 2, label: 'Early pitons', route: 'high climb; breath cap 4' },
];
const QUEST_DESTINATIONS = {
  relic: { regions: [8], name: 'east shrine', row: 7, instruction: 'Recover the bell.' },
  curse: { regions: [6, 7], name: 'cursed cairn', row: 4, instruction: 'Light cairn; 7 oil (6 rite + 1 turn).' },
  beast: { regions: [4, 5], name: 'beast den', row: 9, instruction: 'Drive out the Hollow Hart.' },
};
const ENEMY_ROLES = [
  { id: 'runner', name: 'Needle runner', glyph: 'r', hp: 5, pattern: ['lunge', 'circle', 'lunge'] },
  { id: 'flanker', name: 'Slate flanker', glyph: 'f', hp: 6, pattern: ['circle', 'lunge', 'circle', 'windup'] },
  { id: 'brute', name: 'Shale brute', glyph: 'R', hp: 9, pattern: ['windup', 'lunge', 'windup'] },
  { id: 'sapper', name: 'Ash sapper', glyph: 's', hp: 7, pattern: ['circle', 'windup', 'lunge'] },
];

export function distance(first, second) {
  return Math.abs(first.x - second.x) + Math.abs(first.y - second.y);
}

export function note(state, message) {
  state.messages.unshift(message);
  state.messages.length = Math.min(state.messages.length, 8);
}

function carve(region, left, top, right, bottom) {
  region.gates = region.gates.filter(gate => gate.x < left || gate.x > right || gate.y < top || gate.y > bottom);
  for (let row = top; row <= bottom; row += 1) {
    for (let column = left; column <= right; column += 1) {
      region.tiles[row][column] = '.';
    }
  }
}

function makeBeast(regionIndex, index, random, position = null, role = null) {
  const species = role ?? ENEMY_ROLES[(regionIndex + random.integer(0, ENEMY_ROLES.length - 1)) % ENEMY_ROLES.length];
  const patternIndex = random.integer(0, species.pattern.length - 1);
  return {
    id: `beast-${regionIndex}-${index}`, role: species.id,
    name: species.name, glyph: species.glyph, hp: species.hp, maximum: species.hp,
    pattern: [...species.pattern], patternIndex,
    x: position?.x ?? random.integer(15, 28), y: position?.y ?? 7,
    intent: species.pattern[patternIndex], phase: 0, pressure: 0, boss: false,
  };
}

function makeRegion(index, random, roleOffset, lowSpans) {
  const region = {
    index, name: REGION_NAMES[index],
    tiles: Array.from({ length: HEIGHT }, () => Array(WIDTH).fill('#')),
    items: [], gates: [], enemies: [], changed: false,
    camp: [0, 4, 8].includes(index) ? { x: random.integer(4, 9), y: random.choose([4, 10]), used: false } : null,
    clue: index === 1 ? { x: random.integer(8, 14), y: random.choose([6, 7, 8]) } : null,
    cache: index === 2 ? {
      x: 6, y: 7, chosen: null, leftBehind: null,
      options: LOADOUT_OPTIONS.map(option => ({ ...option })),
    } : null,
  };
  const roomTop = random.integer(3, 5);
  const roomBottom = random.integer(9, 11);
  const leftEdge = random.integer(16, 20);
  const rightEdge = random.integer(24, 29);
  carve(region, 2, roomTop, leftEdge, roomBottom);
  carve(region, rightEdge, roomTop, 42, roomBottom);
  carve(region, 2, 7, 42, 7);
  if (region.camp) carve(region, region.camp.x, Math.min(region.camp.y, 7), region.camp.x, Math.max(region.camp.y, 7));
  if (random.next() < 0.5) {
    const bend = random.integer(10, 15);
    const branchRow = random.choose([4, 10]);
    carve(region, bend, Math.min(branchRow, 7), bend + 5, Math.max(branchRow, 7));
  }
  for (let count = 0; count < 22; count += 1) {
    const column = random.integer(3, 41);
    const row = random.choose([3, 10, 11]);
    if (column < 18 || column > 28) region.tiles[row][column] = '#';
  }
  if (region.camp) region.tiles[region.camp.y][region.camp.x] = '.';
  const cache = { x: random.integer(4, 9), y: random.choose([6, 7, 8]) };
  if (region.cache) region.cache.x = cache.x;
  if (index === 0) region.items.push({ kind: 'rope', ...cache, quantity: random.integer(2, 4) });
  if (index === 1) region.items.push({ kind: 'torch', ...cache, quantity: random.integer(84, 128) });
  if (index === 4) region.items.push({ kind: 'pitons', ...cache, quantity: random.integer(4, 6) });
  if (index === 2) {
    const gateX = random.integer(20, 24);
    carve(region, gateX - 4, 4, gateX + 4, 4);
    carve(region, gateX - 4, 4, gateX - 4, 7);
    carve(region, gateX + 4, 4, gateX + 4, 7);
    region.tiles[4][gateX] = '^';
    region.gates.push({ x: gateX, y: 4, kind: 'climb', opened: false });
    for (let column = gateX - Math.floor(lowSpans / 2); column <= gateX + Math.floor(lowSpans / 2); column += 1) {
      region.tiles[7][column] = '=';
      region.gates.push({ x: column, y: 7, kind: 'chasm', opened: false });
      for (let row = 1; row < HEIGHT - 1; row += 1) {
        if (row !== 4 && row !== 7) region.tiles[row][column] = '#';
      }
    }
    region.cache.lowSpans = lowSpans;
  }
  if (index === 6) {
    const gateX = random.integer(20, 24);
    region.tiles[7][gateX] = '^';
    region.gates.push({ x: gateX, y: 7, kind: 'climb', opened: false });
    carve(region, gateX - 3, 4, gateX + 3, 4);
    carve(region, gateX - 3, 4, gateX - 3, 7);
    carve(region, gateX + 3, 4, gateX + 3, 7);
    region.tiles[4][gateX] = '^';
    region.gates.push({ x: gateX, y: 4, kind: 'climb', opened: false });
  }
  region.travelTurns = 0;
  region.kills = 0;
  region.enemies.push(makeBeast(index, 0, random, null, ENEMY_ROLES[(index + roleOffset) % ENEMY_ROLES.length]));
  return region;
}

export function createRun(seed = '731204') {
  const seedText = String(seed).slice(0, 24) || '731204';
  const random = randomSource(seedText);
  const questKinds = ['relic', 'curse', 'beast'];
  const kind = questKinds[seedNumber(seedText) % questKinds.length];
  const roleOffset = random.integer(0, ENEMY_ROLES.length - 1);
  const destinationRoll = random.integer(0, 5);
  const destinationPlan = QUEST_DESTINATIONS[kind];
  const target = destinationPlan.regions[destinationRoll % destinationPlan.regions.length];
  const destinationX = random.integer(33, 39);
  const destinationY = destinationPlan.row;
  const destination = destinationPlan.name;
  const quest = {
    kind, target, destination, x: destinationX, y: destinationY, settled: false,
    title: {
      relic: 'Recover the Ember Bell',
      curse: 'Break the Rime Oath',
      beast: 'Drive out the Hollow Hart',
    }[kind],
    result: {
      relic: 'Ember Bell recovered',
      curse: 'Rime Oath broken',
      beast: 'Hollow Hart driven out',
    }[kind],
    clue: `Region ${target + 1}: ${destination} (${destinationX},${destinationY}). ${destinationPlan.instruction}`,
  };
  const lowSpans = seedNumber(`${seedText}/loadout`) % 2 === 0 ? 1 : 3;
  const regions = REGION_NAMES.map((name, index) => makeRegion(index, random, roleOffset, lowSpans));
  carve(regions[target], destinationX, Math.min(destinationY, 7), destinationX, Math.max(destinationY, 7));
  if (kind === 'beast') {
    regions[target].enemies.push({
      id: 'hollow-hart', role: 'brute', name: 'Hollow Hart', glyph: 'H',
      x: destinationX, y: destinationY, hp: 14, maximum: 14,
      pattern: ['windup', 'lunge', 'windup'], patternIndex: 0,
      intent: 'windup', phase: 0, pressure: 0, boss: true,
    });
  }
  regions[target].questMarker = { x: destinationX, y: destinationY };
  return {
    seed: seedText, regions, quest, region: 0, returning: false,
    player: { x: 2, y: 7, hp: 40, maximum: 40, breath: 6, stride: 0, counter: 0 },
    gear: { rope: 0, torch: 0, pitons: 0, lit: false, found: [] },
    stance: 'hold', turns: 0, visited: [0], crossings: 0,
    clueRead: false, outcome: null, kills: 0, restDebt: 0, cold: 0,
    returnChanges: null, spent: { rope: 0, pitons: 0, oil: 0 },
    messages: ['The mountain called. Find rope at }, then take the east trail >.'],
  };
}

export function currentRegion(state) {
  return state.regions[state.region];
}

export function gateAt(state, column, row) {
  return currentRegion(state).gates.find(gate => gate.x === column && gate.y === row);
}

export function canEnter(state, column, row) {
  const tile = currentRegion(state).tiles[row]?.[column];
  if (!tile || tile === '#' || tile === '%') return false;
  const gate = gateAt(state, column, row);
  if (!gate || gate.opened) return true;
  if (gate.kind === 'chasm' || gate.kind === 'flood') return state.gear.rope > 0;
  return state.gear.pitons > 0;
}

export function routeTo(state, destination) {
  const start = state.player;
  const frontier = [{ x: start.x, y: start.y, path: [] }];
  const seen = new Set([`${start.x},${start.y}`]);
  for (let cursor = 0; cursor < frontier.length; cursor += 1) {
    const point = frontier[cursor];
    if (point.x === destination.x && point.y === destination.y) return point.path;
    for (const [deltaX, deltaY] of DIRECTIONS) {
      const next = { x: point.x + deltaX, y: point.y + deltaY };
      const key = `${next.x},${next.y}`;
      if (seen.has(key) || !canEnter(state, next.x, next.y)) continue;
      seen.add(key);
      frontier.push({ ...next, path: [...point.path, [deltaX, deltaY]] });
    }
  }
  return null;
}

export function changeThePass(state) {
  const random = randomSource(`${state.seed}/thaw`);
  state.returning = true;
  const rockfall = 2 + random.integer(0, Math.min(4, state.quest.target - 3));
  const flood = random.choose([1, 2, 3, 4, 5, 6, 7].filter(index => index < state.quest.target && index !== rockfall));
  const candidates = [1, 2, 3, 4, 5, 6, 7].filter(index => index < state.quest.target && index !== rockfall);
  const meanTravel = candidates.reduce((total, index) => total + state.regions[index].travelTurns, 0) / candidates.length;
  const denScore = index => state.regions[index].kills * (20 + seedNumber(`${state.seed}/den/${index}`) % 100)
    + (state.regions[index].travelTurns >= 12 ? 1 + Math.max(0, state.regions[index].travelTurns - meanTravel) : 0);
  const denCandidates = [...candidates].sort((first, second) => {
    return denScore(second) - denScore(first) || first - second;
  });
  const den = denCandidates[random.integer(0, Math.min(denCandidates.length - 1, 2))];
  for (const region of state.regions) {
    region.changed = false;
    region.returnMark = '';
  }
  const fallRegion = state.regions[rockfall];
  const fallRoll = random.integer(20, 24);
  const fallX = Array.from({ length: 5 }, (_, offset) => 20 + (fallRoll - 20 + offset) % 5)
    .find(column => !fallRegion.enemies.some(enemy => enemy.hp > 0 && enemy.x === column && enemy.y === 7));
  if (fallX === undefined) throw new Error('The rockfall needs an unoccupied middle-band cell.');
  fallRegion.tiles[7][fallX] = '%';
  fallRegion.gates = fallRegion.gates.filter(gate => gate.y !== 7 || gate.x !== fallX);
  carve(fallRegion, fallX - 4, 4, fallX + 4, 4);
  carve(fallRegion, fallX - 4, 4, fallX - 4, 7);
  carve(fallRegion, fallX + 4, 4, fallX + 4, 7);
  fallRegion.tiles[4][fallX] = '^';
  fallRegion.gates.push({ x: fallX, y: 4, kind: 'climb', opened: false });
  for (let row = 1; row < HEIGHT - 1; row += 1) {
    if (row !== 4 && row !== 7) fallRegion.tiles[row][fallX] = '#';
  }
  const floodRegion = state.regions[flood];
  let floodX = random.integer(20, 24);
  if (floodX === fallX) floodX = floodX === 24 ? 20 : floodX + 1;
  const denRegion = state.regions[den];
  const denX = random.integer(15, 28);
  const denY = random.choose([5, 9]);
  carve(denRegion, denX, Math.min(denY, 7), denX, Math.max(denY, 7));
  denRegion.enemies.push(makeBeast(den, 1, random, { x: denX, y: denY }));
  denRegion.tiles[denY][denX] = '.';
  carve(floodRegion, floodX - 4, 5, floodX + 4, 9);
  for (let row = 5; row <= 9; row += 1) {
    for (let column = floodX - 4; column <= floodX + 4; column += 1) {
      floodRegion.tiles[row][column] = column === floodX ? '~' : ',';
    }
    floodRegion.gates.push({ x: floodX, y: row, kind: 'flood', opened: false });
  }
  for (const region of state.regions) for (const enemy of region.enemies.filter(item => item.hp > 0)) {
    if (['.', ':', ','].includes(region.tiles[enemy.y]?.[enemy.x])) continue;
    const squares = [];
    for (let row = 1; row < HEIGHT - 1; row += 1) for (let column = 2; column <= 42; column += 1) {
      if (!['.', ':', ','].includes(region.tiles[row][column])) continue;
      if (region.enemies.some(other => other !== enemy && other.hp > 0 && other.x === column && other.y === row)) continue;
      squares.push({ x: column, y: row });
    }
    squares.sort((first, second) => distance(first, enemy) - distance(second, enemy) || first.y - second.y || first.x - second.x);
    if (squares.length) Object.assign(enemy, squares[0]);
  }
  state.returnChanges = { rockfall, rockfallX: fallX, flood, floodX, den, denX, denY };
  for (const [region, marker] of [
    [fallRegion, `% at ${fallX},7; high route ^`],
    [floodRegion, `~ at ${floodX},7; , thaw basin`],
    [denRegion, `new ${denRegion.enemies.at(-1).glyph} den at ${denX},${denY}`],
  ]) {
    region.changed = true;
    region.returnMark = [region.returnMark, marker].filter(Boolean).join(' / ');
  }
  note(state, `The pass has changed: R${rockfall + 1} rockfall, R${flood + 1} thaw flood, R${den + 1} new den.`);
  note(state, 'Thaw opens a broad shallow basin (,); deep water (~) needs rope. Beasts flee blocked ground.');
}

export function settleQuest(state) {
  if (state.quest.settled) return false;
  if (state.region !== state.quest.target || distance(state.player, state.quest) > 1) {
    note(state, `Settle this call at the ${state.quest.destination} in region ${state.quest.target + 1}.`);
    return false;
  }
  if (!state.clueRead) {
    note(state, `The ${state.quest.destination} is sealed. Read the true clue at ? in Lantern Wood.`);
    return false;
  }
  if (state.quest.kind === 'curse' && (!state.gear.lit || state.gear.torch < 7)) {
    note(state, 'Breaking this curse needs 7 oil: 6 for the rite + 1 for the lit turn. Light [T].');
    return false;
  }
  if (state.quest.kind === 'beast' && currentRegion(state).enemies.some(enemy => enemy.boss && enemy.hp > 0)) {
    note(state, 'The Hollow Hart still holds its lair. Read its intent first.');
    return false;
  }
  if (state.quest.kind === 'curse') {
    state.gear.torch -= 6;
    state.spent.oil += 6;
  }
  state.quest.settled = true;
  changeThePass(state);
  return true;
}

export function finishRun(state, outcome) {
  if (state.outcome) return;
  state.outcome = outcome;
  note(state, outcome === 'victory' ? 'You brought the answer home. The mountain keeps the scars.' : 'The mountain keeps your last turn. Death ends this run.');
}
