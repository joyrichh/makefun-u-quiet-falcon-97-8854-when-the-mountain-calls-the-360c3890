import { ENTRY_TITLE } from './outline.js';
import { createRun, LOADOUT_OPTIONS } from './world.js';
import { act } from './turn.js';
import { render } from './render.js';
import { replayShot, SHOT_NAMES } from './shots.js';

document.title = `When the Mountain Calls — ${ENTRY_TITLE}`;
const canvas = document.getElementById('game');
const parameters = new URLSearchParams(location.search);
const requestedSeed = parameters.get('seed') || '731204';
const requestedShot = parameters.get('shot');
let state = SHOT_NAMES.includes(requestedShot) ? replayShot(requestedSeed, requestedShot).state : createRun(requestedSeed);

function redraw() {
  render(canvas, state);
  canvas.dataset.ready = 'true';
  canvas.dataset.turn = String(state.turns);
  canvas.dataset.outcome = state.outcome || 'playing';
}

const movement = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
  a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1],
};
const stances = { 1: 'hold', h: 'hold', 2: 'flurry', f: 'flurry', 3: 'withdraw', x: 'withdraw' };
const cacheKeys = Object.fromEntries(LOADOUT_OPTIONS.map(option => [option.key, option.kind]));

function handleKey(event) {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (!movement[key] && !stances[key] && !cacheKeys[key] && ![' ', 'e', 't', 'p', 'r', 'n', 'Enter'].includes(key)) return;
  event.preventDefault();
  if (key === 'r' || key === 'n') {
    const nextSeed = key === 'n' ? String((Number(state.seed) || 731204) + 1) : state.seed;
    state = createRun(nextSeed);
    redraw();
    return;
  }
  if (state.outcome) return;
  let action;
  if (movement[key]) {
    const [deltaX, deltaY] = movement[key];
    action = { type: 'move', deltaX, deltaY };
  } else if (stances[key]) action = { type: 'stance', stance: stances[key] };
  else if (cacheKeys[key]) action = { type: 'cache', choice: cacheKeys[key] };
  else action = { type: { e: 'interact', t: 'torch', p: 'stash', ' ': 'wait', Enter: 'wait' }[key] };
  act(state, action);
  redraw();
}

window.addEventListener('keydown', handleKey);
canvas.addEventListener('pointerdown', event => {
  canvas.focus();
  const bounds = canvas.getBoundingClientRect();
  const left = (event.clientX - bounds.left) * 1280 / bounds.width;
  const top = (event.clientY - bounds.top) * 480 / bounds.height;
  if (!state.outcome && top >= 387 && top <= 452) {
    const index = Math.floor((left - 24) / 416);
    const stance = ['hold', 'flurry', 'withdraw'][index];
    if (stance) act(state, { type: 'stance', stance });
    redraw();
  }
});

window.mountain = {
  get state() { return state; },
  act(action) { const accepted = act(state, action); redraw(); return accepted; },
};
redraw();
canvas.focus();
