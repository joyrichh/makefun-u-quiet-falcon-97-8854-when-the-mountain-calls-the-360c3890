import { currentRegion, distance, HEIGHT, REGION_NAMES, WIDTH } from './world.js';
import { forecast, hostiles, INTENTS, nearestEnemy, STANCES } from './encounter.js';
import { maximumBreath } from './gear.js';

const COLORS = {
  paper: '#eee8d9', ink: '#233c3c', muted: '#61726b', line: '#c9cebd',
  dark: '#152f32', wall: '#6d8b80', floor: '#446365',
  gold: '#f3c577', rust: '#ae432c', red: '#fa9b7e', green: '#bde0b5',
};
const ROUTE_NAMES = ['WAYCAMP', 'LANTERN', 'NEEDLE GAP', 'LOWWATER', 'ECHO ROOMS', 'SHALE GATE', 'IRON STAIR', 'WHITE TEETH', 'CROWN'];
const MAP = { left: 40, top: 142, cellX: 11.9, cellY: 14.2 };

function text(context, value, left, top, size = 13, color = COLORS.ink, font = 'mono', weight = '', width = 1256 - left) {
  size = Math.max(13, size);
  context.fillStyle = color;
  context.font = `${weight} ${size}px ${font === 'serif' ? 'Georgia, serif' : '"DejaVu Sans Mono", "Liberation Mono", monospace'}`.trim();
  let label = String(value);
  const measured = content => context.measureText ? context.measureText(content).width : content.length * size * 0.61;
  if (measured(label) > width) {
    while (label.length && measured(`${label}…`) > width) label = label.slice(0, -1);
    label += '…';
  }
  context.fillText(label, left, top);
}

function rectangle(context, left, top, width, height, color) {
  context.fillStyle = color;
  context.fillRect(left, top, width, height);
}

function rule(context, left, top, width, color = COLORS.line) {
  rectangle(context, left, top, width, 1, color);
}

function wrap(context, value, left, top, width, size = 13, color = COLORS.ink, maximumLines = 2) {
  size = Math.max(13, size);
  let line = '';
  let lineIndex = 0;
  for (const word of value.split(' ')) {
    if ((line + word).length * size * 0.61 > width && line) {
      text(context, line, left, top + lineIndex * (size + 4), size, color);
      lineIndex += 1;
      if (lineIndex >= maximumLines) return;
      line = '';
    }
    line += `${word} `;
  }
  if (line && lineIndex < maximumLines) text(context, line.trim(), left, top + lineIndex * (size + 4), size, color);
}

function header(context, state) {
  text(context, 'A FIELD GUIDE TO THE WAY BACK / ORIGINAL ASCII ROGUELIKE', 24, 18, 10, COLORS.muted);
  text(context, 'WHEN THE MOUNTAIN CALLS', 23, 49, 29, COLORS.ink, 'serif');
  text(context, '1.READ INTENT   2.CHOOSE STANCE   3.SPEND GEAR   4.RETURN', 663, 20, 11, COLORS.muted);
  text(context, state.returning ? 'THE PASS HAS CHANGED' : 'NINE REGIONS. ONE CALL. NO SECOND LIFE.', 663, 47, 20, state.returning ? COLORS.rust : COLORS.ink, 'serif');
  rule(context, 24, 61, 1232);
  for (let index = 0; index < 9; index += 1) {
    const left = 24 + index * 137;
    const active = index === state.region;
    if (active) rectangle(context, left, 68, 130, 23, COLORS.dark);
    const mark = state.visited.includes(index) ? '+' : '.';
    text(context, `${active ? '@' : mark}${index + 1} ${ROUTE_NAMES[index]}`, left + 7, 84, 13, active ? COLORS.paper : COLORS.muted, 'mono', '', 123);
  }
}

function mapGlyph(context, glyph, column, row, color, highlight = false) {
  const left = MAP.left + column * MAP.cellX;
  const top = MAP.top + row * MAP.cellY;
  if (highlight) rectangle(context, left - 1, top - 12, 13, 15, COLORS.gold);
  text(context, glyph, left, top, 15, highlight ? COLORS.dark : color);
}

export function tacticalHeadline(state) {
  const enemy = nearestEnemy(state, 99);
  if (!enemy) return 'NO HOSTILE INTENT / STATIONARY TURNS COST HEALTH';
  const intent = INTENTS[enemy.intent];
  const incoming = forecast(state, state.stance).taken;
  return `${enemy.glyph}${intent.glyph} ${enemy.name} ${enemy.hp}HP ${intent.label} / SPACE ${state.stance.toUpperCase()} TAKE ${incoming}`;
}

function drawMap(context, state) {
  const region = currentRegion(state);
  rectangle(context, 24, 101, 573, 260, COLORS.dark);
  text(context, `${String(state.region + 1).padStart(2, '0')} / ${region.name.toUpperCase()}`, 40, 120, 13, COLORS.paper);
  text(context, state.returning ? '< HOME / CHANGED' : 'OUTBOUND / EAST >', 404, 120, 13, state.returning ? COLORS.red : COLORS.green, 'mono', '', 181);
  for (let row = 0; row < HEIGHT; row += 1) {
    for (let column = 0; column < WIDTH; column += 1) {
      const glyph = region.tiles[row][column];
      const color = glyph === '#' ? COLORS.wall : glyph === '%' ? COLORS.red : ['~', ','].includes(glyph) ? '#7dd5da' : ['^', '='].includes(glyph) ? COLORS.gold : COLORS.floor;
      mapGlyph(context, glyph, column, row, color);
    }
  }
  mapGlyph(context, '<', 2, 7, COLORS.paper);
  mapGlyph(context, '>', 42, 7, COLORS.paper);
  if (region.camp) mapGlyph(context, region.camp.used ? 'c' : 'C', region.camp.x, region.camp.y, COLORS.green);
  if (region.clue) mapGlyph(context, '?', region.clue.x, region.clue.y, COLORS.gold);
  for (const item of region.items) mapGlyph(context, { rope: '}', torch: 't', pitons: 'p' }[item.kind], item.x, item.y, COLORS.gold);
  if (region.cache && !region.cache.chosen) mapGlyph(context, '&', region.cache.x, region.cache.y, COLORS.gold);
  if (state.region === state.quest.target) mapGlyph(context, state.quest.settled ? 'o' : 'O', state.quest.x, state.quest.y, COLORS.gold);
  const enemies = hostiles(state);
  for (const enemy of enemies) mapGlyph(context, enemy.glyph, enemy.x, enemy.y, COLORS.red);
  const markers = [];
  for (const enemy of enemies) {
    const candidates = [[1, 0], [-1, 0], [0, -1], [0, 1], [1, -1], [-1, -1], [1, 1], [-1, 1]]
      .map(([deltaX, deltaY]) => ({ x: enemy.x + deltaX, y: enemy.y + deltaY }))
      .filter(point => point.x >= 0 && point.x < WIDTH && point.y >= 0 && point.y < HEIGHT
        && !(point.x === state.player.x && point.y === state.player.y)
        && !enemies.some(other => other.x === point.x && other.y === point.y)
        && !markers.some(other => other.x === point.x && other.y === point.y));
    const marker = candidates.find(point => ['.', ':', ','].includes(region.tiles[point.y][point.x]))
      ?? candidates.find(point => region.tiles[point.y][point.x] === '#');
    if (marker) {
      markers.push(marker);
      mapGlyph(context, INTENTS[enemy.intent].glyph, marker.x, marker.y, COLORS.gold);
    }
  }
  mapGlyph(context, '@', state.player.x, state.player.y, COLORS.gold, true);
  const enemy = nearestEnemy(state, 99);
  text(context, tacticalHeadline(state), 40, 356, 13, enemy ? COLORS.gold : COLORS.green, 'mono', '', 545);
  text(context, '@ YOU ? CLUE & KIT = CHASM ^ CLIMB % FALL ~ DEEP , SHALLOW', 32, 375, 13, COLORS.muted, 'mono', '', 565);
}

function drawJournal(context, state) {
  const enemy = nearestEnemy(state, 2);
  text(context, 'SEED', 621, 114, 11, COLORS.muted);
  text(context, state.seed, 666, 114, 14, COLORS.ink, 'mono', 'bold');
  text(context, `REGION ${state.region + 1}/9 / ${currentRegion(state).name}`, 891, 114, 13, COLORS.ink);
  rule(context, 621, 123, 635);
  text(context, 'ONE QUEST', 621, 140, 10, COLORS.muted);
  text(context, state.quest.title, 621, 163, 23, COLORS.ink, 'serif');
  text(context, state.quest.settled ? '[SETTLED / HOME <]' : '[UNSETTLED / EAST >]', 1090, 141, 13, state.quest.settled ? COLORS.rust : COLORS.muted);
  text(context, state.clueRead ? `TRUE CLUE / ${state.gear.lit ? 'TORCH LIT / BEAST ALERT 7' : 'TORCH DARK / BEAST ALERT 3'}` : 'CLUE / UNREAD TORCH SLATE ?', 621, 183, 10, state.clueRead ? COLORS.rust : COLORS.muted);
  const clue = `R${state.quest.target + 1}: ${state.quest.destination} (${state.quest.x},${state.quest.y}). ${state.quest.kind === 'curse' ? 'Rite: 7 oil, torch lit.' : state.quest.kind === 'beast' ? 'Drive out the Hollow Hart.' : 'Recover the bell.'}`;
  text(context, state.clueRead ? clue : 'Find t, light [T], then read ? [E]. It never lies.', 621, 201, 13, COLORS.ink);
  text(context, `HEALTH ${state.player.hp}/${state.player.maximum}`, 621, 225, 13, COLORS.ink, 'mono', 'bold');
  rectangle(context, 758, 216, 151, 9, COLORS.line);
  rectangle(context, 758, 216, 151 * state.player.hp / state.player.maximum, 9, COLORS.rust);
  text(context, `BREATH ${state.player.breath}/${maximumBreath(state)}`, 934, 225, 13, COLORS.ink);
  text(context, `COUNTER +${state.player.counter}`, 1115, 225, 12, COLORS.muted);
  const gear = [
    { title: `} ROPE ${state.gear.rope} COILS`, lines: ['= chasm / ~ deep water', 'Cannot cross % falls'] },
    { title: `t TORCH ${state.gear.torch} ${state.gear.lit ? 'LIT' : 'DARK'}`, lines: ['Read ?; oil -1/turn', 'Alert: 3 dark / 7 lit'] },
    { title: `p PITONS ${state.gear.pitons || '--'}`, lines: [state.gear.pitons ? 'Spend at ^ high route' : 'Find p in Echo Rooms', 'Weight: breath 6 > 4'] },
  ];
  for (let index = 0; index < gear.length; index += 1) {
    const left = 621 + index * 215;
    rectangle(context, left, 238, 205, 64, '#e2e3d4');
    text(context, gear[index].title, left + 8, 255, 13, COLORS.ink, 'mono', 'bold');
    text(context, gear[index].lines[0], left + 8, 274, 13, COLORS.ink, 'mono', '', 189);
    text(context, gear[index].lines[1], left + 8, 291, 13, COLORS.muted, 'mono', '', 189);
  }
  const loadout = state.regions[2].cache.chosen?.toUpperCase() ?? 'UNPICKED';
  text(context, `TURN ${String(state.turns).padStart(4, '0')} / ${state.returning ? 'RETURN LEG' : 'ASCENT'} / ${state.visited.length} OF 9 / REST ${state.restDebt}/3 / KIT ${loadout}`, 621, 320, 11, COLORS.muted);
  const cache = currentRegion(state).cache;
  if (enemy?.intent === 'windup') {
    text(context, 'Beast winds up — Hold, Flurry, or Withdraw?', 621, 339, 15, COLORS.rust);
    text(context, 'Hold: counter; Flurry: damage; Withdraw: space.', 621, 357, 13, COLORS.ink);
  } else if (cache && !cache.chosen) {
    text(context, 'CACHE & / PICK ONE; LEAVE THE OTHER / BESIDE &:', 621, 339, 12, COLORS.rust);
    const offers = cache.options.map(option => `[${option.key.toUpperCase()}] ${option.kind.toUpperCase()} x${option.quantity}`);
    text(context, `${offers[0]}: ${cache.lowSpans} low spans   ${offers[1]}: high climb, breath 4`, 621, 357, 12, COLORS.ink);
  } else if (cache?.chosen && distance(state.player, cache) <= 1) {
    text(context, `CACHE CLOSED / TOOK ${cache.chosen.toUpperCase()}; LEFT ${cache.leftBehind.toUpperCase()}`, 621, 339, 12, COLORS.rust);
    text(context, 'Permanent choice. Low = spends rope; high ^ spends pitons.', 621, 357, 13, COLORS.ink);
  } else if (state.returning && currentRegion(state).returnMark) {
    text(context, state.returnChanges ? `PASS CHANGES / ${currentRegion(state).returnMark ?? 'Changed elsewhere'}` : 'THE PASS HAS CHANGED', 621, 340, 12, COLORS.rust);
    text(context, state.messages[0], 621, 357, 12, COLORS.ink);
  } else {
    wrap(context, state.messages[0], 621, 339, 627, 12, COLORS.ink);
  }
  if (state.lastForecast) {
    const kind = state.lastForecast.crossed ? 'MOVE / CROSS' : state.lastForecast.action === 'move' ? 'MOVE' : 'SPACE';
    text(context, `LAST ${kind} FORECAST = DEAL ${state.lastForecast.dealt} / TAKE ${state.lastForecast.taken} / BREATH ${state.lastForecast.breath > 0 ? '+' : ''}${state.lastForecast.breath}`, 621, 376, 11, COLORS.rust);
  } else text(context, 'Cards forecast [SPACE]; arrow moves use their committed direction.', 621, 376, 11, COLORS.muted);
}

function drawStances(context, state) {
  const enemy = nearestEnemy(state, 2);
  const descriptions = ['Block 4; counter; cold: -1 HP/3 rests', 'Fast strikes; breath -2; take +1', 'Gain space; lunge clips for 1'];
  for (let index = 0; index < STANCES.length; index += 1) {
    const stance = STANCES[index];
    const selected = state.stance === stance;
    const left = 24 + index * 416;
    const preview = forecast(state, stance, enemy);
    rectangle(context, left, 387, 400, 65, selected ? COLORS.dark : '#e1e2d2');
    if (selected) rectangle(context, left, 387, 4, 65, COLORS.rust);
    text(context, `[${index + 1}/${['H', 'F', 'X'][index]}] ${stance.toUpperCase()}${selected ? ' / SELECTED' : ''}`, left + 12, 405, 14, selected ? COLORS.gold : COLORS.ink, 'mono', 'bold');
    const result = `DEAL ${preview.dealt} TAKE ${preview.taken} BREATH ${preview.breath >= 0 ? '+' : ''}${preview.breath} POS ${preview.position}`;
    text(context, result, left + 12, 425, 14, selected ? COLORS.paper : COLORS.ink, 'mono', '', 376);
    text(context, descriptions[index], left + 12, 443, 13, selected ? '#aac5b9' : COLORS.muted, 'mono', '', 376);
  }
}

function endScreen(context, state) {
  rectangle(context, 621, 101, 635, 278, COLORS.dark);
  const victory = state.outcome === 'victory';
  text(context, victory ? 'EXPEDITION COMPLETE / VICTORY' : 'EXPEDITION ENDED / DEATH', 637, 124, 16, COLORS.gold);
  text(context, victory ? 'You brought the answer home.' : 'The mountain keeps your last turn.', 637, 153, 24, COLORS.paper, 'serif');
  text(context, state.quest.settled ? `SETTLED: ${state.quest.result.toUpperCase()}` : `UNFINISHED: ${state.quest.title.toUpperCase()}`, 637, 178, 16, COLORS.gold);
  text(context, `SEED ${state.seed} / HEALTH ${state.player.hp}/${state.player.maximum}`, 637, 202, 14, COLORS.paper);
  text(context, `REGIONS CROSSED ${state.visited.length}/9 / ${state.crossings} crossings`, 637, 224, 14, COLORS.paper);
  text(context, `TURNS TAKEN ${state.turns} / BEASTS OUTWITTED ${state.kills}`, 637, 246, 14, COLORS.paper);
  text(context, `GEAR SPENT ${state.spent.rope} rope / ${state.spent.pitons} pitons / ${state.spent.oil} oil`, 637, 268, 14, COLORS.paper);
  text(context, victory ? 'DEATHS 0 — flawless; death ends a run.' : 'DEATHS 1 — no reload; this run ends here.', 637, 290, 14, COLORS.gold);
  text(context, state.returning ? `RETURN: % rockfall / ~ flood / den; ${state.regions.filter(region => region.changed).length} changed places` : 'RETURN: not reached. One life, one answer.', 637, 312, 13, COLORS.paper);
  text(context, 'CREDITS / JOYRICHH / ORIGINAL CODE + ASCII / MIT 2026', 637, 342, 13, COLORS.gold);
  text(context, '[R] REPLAY SEED   [N] NEXT SEED', 637, 365, 13, COLORS.paper);
}

export function render(canvas, state) {
  const context = canvas.getContext('2d');
  rectangle(context, 0, 0, 1280, 480, COLORS.paper);
  header(context, state);
  drawMap(context, state);
  if (state.outcome) endScreen(context, state);
  else drawJournal(context, state);
  drawStances(context, state);
  text(context, 'ARROWS MOVE  1/2/3 STANCE  SPACE ACT  E GATHER  T TORCH  P STASH  Z/V KIT  R/N NEW', 24, 472, 13, COLORS.muted);
  text(context, 'POS = gap gained before foes move', 996, 472, 13, COLORS.muted);
  document.getElementById('status').value = `Seed ${state.seed}. Region ${state.region + 1} of 9, ${REGION_NAMES[state.region]}. ${state.quest.title}. Health ${state.player.hp}. Turn ${state.turns}. ${state.messages[0]}`;
}
