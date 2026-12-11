import { currentRegion, distance, gateAt, note, settleQuest, finishRun } from './world.js';

export function maximumBreath(state) {
  return state.gear.pitons > 0 ? 4 : 6;
}

export function chooseCache(state, kind) {
  const cache = currentRegion(state).cache;
  if (!cache || distance(state.player, cache) > 1 || cache.chosen) {
    note(state, 'Choose beside an unopened & cache. Its other tool stays behind for good.');
    return false;
  }
  const option = cache.options.find(item => item.kind === kind);
  if (!option) {
    note(state, 'That tool is not offered. Choose one of the two cache options.');
    return false;
  }
  const left = cache.options.find(item => item.kind !== kind);
  cache.chosen = kind;
  cache.leftBehind = left.kind;
  state.gear[kind] += option.quantity;
  if (!state.gear.found.includes(kind)) state.gear.found.push(kind);
  state.player.breath = Math.min(state.player.breath, maximumBreath(state));
  note(state, `CACHE: ${option.label} x${option.quantity} taken; ${left.label} left permanently. Route: ${option.route}.`);
  return true;
}

export function collect(state) {
  const region = currentRegion(state);
  if (region.cache && !region.cache.chosen && distance(state.player, region.cache) <= 1) {
    const offers = region.cache.options.map(option => `[${option.key.toUpperCase()}] ${option.label} x${option.quantity}`).join(' or ');
    note(state, `CACHE &: pick ONE: ${offers}. The other tool stays behind permanently.`);
    return false;
  }
  const itemIndex = region.items.findIndex(item => distance(state.player, item) <= 1);
  if (itemIndex !== -1) {
    const item = region.items.splice(itemIndex, 1)[0];
    state.gear[item.kind] += item.quantity;
    if (!state.gear.found.includes(item.kind)) state.gear.found.push(item.kind);
    state.player.breath = Math.min(state.player.breath, maximumBreath(state));
    note(state, {
      rope: `Found ${item.quantity} rope coils: bridge a chasm or lash a flood line. Each is spent.`,
      torch: `Found a torch with ${item.quantity} oil. [T] reveals the clue and draws beasts.`,
      pitons: `Found ${item.quantity} pitons. Climb high routes; carrying them cuts breath 6 to 4.`,
    }[item.kind]);
    return true;
  }
  if (region.clue && distance(state.player, region.clue) <= 1) {
    if (!state.gear.lit) {
      note(state, 'The slate is blank in the cold. Light the torch [T] to read its true clue.');
      return false;
    }
    state.clueRead = true;
    note(state, `TRUE CLUE: ${state.quest.clue}`);
    return true;
  }
  if (state.region === state.quest.target && distance(state.player, state.quest) <= 1) {
    return settleQuest(state);
  }
  if (state.returning && state.region === 0 && state.player.x <= 3) {
    finishRun(state, 'victory');
    return true;
  }
  if (region.camp && distance(state.player, region.camp) <= 1) {
    if (region.camp.used) {
      note(state, 'This camp is spent. Rest [Space] for breath; wounds stay.');
      return false;
    }
    region.camp.used = true;
    state.player.hp = Math.min(state.player.maximum, state.player.hp + 10);
    state.player.breath = maximumBreath(state);
    note(state, 'Camp C: +10 health, full breath. This fire can shelter you only once.');
    return true;
  }
  note(state, 'Nothing to gather here. Use [E] beside }, t, p, ?, C or O; choose [Z]/[V] at &.');
  return false;
}

export function toggleTorch(state) {
  if (state.gear.torch <= 0) {
    note(state, 'No torch oil. Find t in Lantern Wood before seeking the clue.');
    return false;
  }
  state.gear.lit = !state.gear.lit;
  note(state, state.gear.lit ? 'Torch lit: read the true clue at ?; beasts hear you from 7 tiles, not 3. Oil burns each turn.' : 'Torch dark: save oil and draw fewer beasts. Relight to read the clue at ?.');
  return true;
}

export function stashPitons(state) {
  if (state.gear.pitons <= 0) {
    note(state, 'No pitons to stash. Gather p beside a cache with [E].');
    return false;
  }
  currentRegion(state).items.push({ kind: 'pitons', quantity: state.gear.pitons, x: state.player.x, y: state.player.y });
  state.gear.pitons = 0;
  note(state, 'Pitons stashed at p. Breath cap returns to 6; high routes are now closed.');
  return true;
}

export function openGate(state, column, row) {
  const gate = gateAt(state, column, row);
  if (!gate || gate.opened) return true;
  const tool = gate.kind === 'climb' ? 'pitons' : 'rope';
  if (state.gear[tool] <= 0) {
    note(state, tool === 'rope' ? 'Danger = / ~: a rope coil is required. Find } in Waycamp.' : 'Danger ^: a piton is required. Find p in Echo Rooms. Rope cannot stop rockfall.');
    return false;
  }
  state.gear[tool] -= 1;
  state.spent[tool] += 1;
  gate.opened = true;
  currentRegion(state).tiles[row][column] = ':';
  note(state, tool === 'rope' ? 'One rope spent. The fixed line : stays for your return.' : 'One piton spent. A safe high traverse : stays open.');
  return true;
}

export function spendBreath(state, moved) {
  if (state.gear.lit) {
    state.gear.torch -= 1;
    state.spent.oil += 1;
    if (state.gear.torch <= 0) {
      state.gear.lit = false;
      note(state, 'The last oil burns away. Your torch goes dark.');
    }
  }
  if (!moved) return;
  state.player.stride += 1;
  const pace = state.gear.pitons > 0 ? 5 : 8;
  if (state.player.stride < pace) return;
  state.player.stride = 0;
  if (state.player.breath > 0) state.player.breath -= 1;
  else {
    state.player.hp -= 1;
    note(state, 'Exhaustion: -1 health. Rest [Space] or Withdraw to recover breath.');
  }
}

export function spendRest(state) {
  state.restDebt += 1;
  if (state.restDebt < 3) return;
  state.restDebt = 0;
  state.player.hp -= 1;
  note(state, 'Cold costs 1 health per 3 stationary turns: rest, gather, torch, stash and combat all count.');
}
