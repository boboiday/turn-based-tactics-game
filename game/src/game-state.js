// Central game state and rules engine: initiative, activations, movement,
// attacks, abilities, status effects, win/lose checks. Rendering and input
// live elsewhere; this module only mutates state and reports events.
import { CAMPAIGN, MAP_W, MAP_H } from "./campaign-maps.js";
import { CLASSES, makeUnit, resetUnitIds } from "./units.js";
import {
  terrainAt, unitAt, reachableTiles, pathTo, inRange, manhattan, key,
} from "./board-terrain.js";
import { forecastAttack, missExplanation } from "./combat-forecast.js";
import { sfx } from "./audio-synth.js";

// Deterministic RNG (mulberry32) so ?seed= and shot states reproduce.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createState(seed = 1234567) {
  return {
    w: MAP_W, h: MAP_H, rows: CAMPAIGN[0].rows,
    mapIdx: 0, round: 1, difficulty: "standard",
    units: [], queue: [], activePos: 0,
    phase: "title", // title | brief | battle | victory | defeat | campaign
    mode: "move",   // move | attack | ability | dash | guard | heal
    selectedId: null, hover: { x: 1, y: 3 }, cursor: { x: 1, y: 3 },
    reachable: null, path: null, forecast: null, forecastTile: null,
    log: [], particles: [], floaters: [], shake: 0, banner: null,
    stats: { turns: 0, kills: 0, damage: 0 },
    rng: makeRng(seed), seed,
    busy: false, freeze: false, shot: null, showHelp: false,
    buttons: [], time: 0, message: "",
  };
}

export function activeUnit(state) {
  const id = state.queue[state.activePos];
  return state.units.find((u) => u.id === id && u.alive) || null;
}
export function unitById(state, id) {
  return state.units.find((u) => u.id === id) || null;
}
export function log(state, text, kind = "info") {
  state.log.push({ text, kind });
  if (state.log.length > 40) state.log.shift();
}

export function loadMap(state, mapIdx, keepPartyHp = null) {
  const map = CAMPAIGN[mapIdx];
  state.mapIdx = mapIdx;
  state.rows = map.rows;
  state.round = 1;
  state.units = [];
  if (mapIdx === 0) resetUnitIds();
  for (const [classId, x, y] of map.heroes) {
    const u = makeUnit(classId, x, y, state.difficulty);
    if (keepPartyHp && keepPartyHp[classId] != null) {
      u.hp = Math.min(u.maxHp, keepPartyHp[classId] + Math.round(u.maxHp * 0.4));
    }
    state.units.push(u);
  }
  for (const [classId, x, y] of map.enemies) {
    state.units.push(makeUnit(classId, x, y, state.difficulty));
  }
  state.log = [];
  state.particles = [];
  state.floaters = [];
  state.forecast = null;
  log(state, `${map.name}. Objective: ${map.objective}.`, "objective");
  startRound(state);
}

export function startRound(state) {
  state.queue = state.units
    .filter((u) => u.alive)
    .sort((a, b) => b.speed - a.speed || (a.hero === b.hero ? a.id - b.id : a.hero ? -1 : 1))
    .map((u) => u.id);
  state.activePos = 0;
  beginActivation(state);
}

export function beginActivation(state) {
  // Skip the dead; roll into a new round when the queue is exhausted.
  while (state.activePos < state.queue.length && !activeUnit(state)) state.activePos++;
  if (state.activePos >= state.queue.length) {
    state.round++;
    tickStatuses(state);
    if (checkEnd(state)) return;
    startRound(state);
    return;
  }
  const u = activeUnit(state);
  u.moved = false;
  u.acted = false;
  if (u.cooldown > 0) u.cooldown--;
  if (u.status.slowed > 0) { u.moved = true; log(state, `${u.name} is slowed and cannot move.`); }
  state.selectedId = u.id;
  state.cursor = { x: u.x, y: u.y };
  state.mode = "move";
  refreshReachable(state);
  state.forecast = null;
  state.banner = u.hero
    ? { text: `${u.name} the ${CLASSES[u.classId].name} — your move`, kind: "hero", until: state.time + 1.4 }
    : { text: `Enemy phase — ${u.name}`, kind: "enemy", until: state.time + 1.4 };
}

function tickStatuses(state) {
  for (const u of state.units) {
    if (!u.alive) continue;
    if (u.status.burn > 0) {
      u.status.burn--;
      damageUnit(state, u, 3, null, "burn");
      log(state, `${u.name} burns for 3.`, "hurt");
    }
    if (u.status.guard > 0) u.status.guard--;
    if (u.status.slowed > 0) u.status.slowed--;
  }
}

export function refreshReachable(state) {
  const u = activeUnit(state);
  if (!u || u.moved) { state.reachable = null; state.path = null; return; }
  const budget = state.mode === "dash" ? 4 : u.movePts;
  state.reachable = reachableTiles(state, u, budget);
}

export function updatePathPreview(state) {
  const u = activeUnit(state);
  if (!u || !state.reachable) { state.path = null; return; }
  state.path = pathTo(state.reachable, state.hover.x, state.hover.y);
}

// --- presentation helpers -------------------------------------------------
export function spawnParticles(state, x, y, colour, count = 14, speed = 1) {
  for (let i = 0; i < count; i++) {
    const a = state.rng() * Math.PI * 2;
    const v = (0.4 + state.rng()) * speed;
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.6,
      life: 0.5 + state.rng() * 0.5, maxLife: 1, colour,
      size: 2 + state.rng() * 3.5,
    });
  }
}
export function floater(state, x, y, text, colour, big = false) {
  state.floaters.push({ x, y, text, colour, life: 1.25, big });
}

// --- combat resolution ----------------------------------------------------
export function damageUnit(state, target, amount, source, kind = "hit") {
  if (!target.alive) return 0;
  target.hp -= amount;
  target.flash = 1;
  if (source) { source.damageDealt += amount; if (source.hero) state.stats.damage += amount; }
  floater(state, target.x, target.y - 0.55, `-${amount}`,
    kind === "burn" ? "#ff9a3c" : target.hero ? "#ff6b5e" : "#ffd166", amount >= 12);
  spawnParticles(state, target.x, target.y,
    kind === "burn" ? "#ff8c42" : "#e8e3d8", amount >= 12 ? 22 : 12);
  if (target.hp <= 0) {
    target.hp = 0;
    target.alive = false;
    if (source) source.kills++;
    if (target.hero) log(state, `${target.name} has fallen!`, "hurt");
    else { state.stats.kills++; log(state, `${target.name} is defeated.`, "good"); }
    spawnParticles(state, target.x, target.y, target.hero ? "#7fd4c1" : "#c96f4a", 30, 1.4);
  }
  return amount;
}

function resolveStrike(state, attacker, defender, opts = {}) {
  const f = forecastAttack(state, attacker, defender, opts);
  attacker.lungeX = Math.sign(defender.x - attacker.x) * 0.32;
  attacker.lungeY = Math.sign(defender.y - attacker.y) * 0.32;
  sfx.swing();
  const roll = state.rng() * 100;
  if (roll > f.hit) {
    floater(state, defender.x, defender.y - 0.55, "MISS", "#cfd8e3");
    log(state, `${attacker.name}: ${missExplanation(f)}`, "miss");
    sfx.miss();
    return { hit: false, forecast: f };
  }
  const crit = state.rng() * 100 < f.crit;
  const dmg = crit ? f.critDmg : f.dmg;
  if (crit) { state.shake = Math.max(state.shake, 7); sfx.crit(); }
  else sfx.hit();
  damageUnit(state, defender, dmg, attacker);
  log(state,
    `${attacker.name} hits ${defender.name} for ${dmg}${crit ? " — CRITICAL!" : ""}` +
    (f.flanked ? " (flanked)" : "") + `.`,
    crit ? "crit" : "hit");
  if (opts.ability === "fireball" && defender.alive) {
    defender.status.burn = 2;
    log(state, `${defender.name} is burning.`, "hurt");
  }
  return { hit: true, crit, dmg, forecast: f };
}

// Basic attack with counterattack. Returns true if the action happened.
export function performAttack(state, attacker, defender) {
  if (!inRange(state, attacker, defender.x, defender.y)) return false;
  const result = resolveStrike(state, attacker, defender);
  attacker.acted = true;
  state.stats.turns++;
  if (defender.alive && attacker.alive &&
      inRange(state, defender, attacker.x, attacker.y)) {
    const counter = resolveStrike(state, defender, attacker, { counter: false });
    if (counter.hit) log(state, `${defender.name} counterattacks!`, "hit");
  }
  afterAction(state);
  return result;
}

// Area ability (volley / fireball) centred on a tile.
export function performAreaAbility(state, attacker, cx, cy) {
  const ability = CLASSES[attacker.classId].ability;
  const tiles = [[cx, cy], [cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]];
  if (ability.id === "fireball") { sfx.fire(); state.shake = Math.max(state.shake, 5); }
  else sfx.swing();
  for (const [tx, ty] of tiles) {
    spawnParticles(state, tx, ty, ability.id === "fireball" ? "#ff8c42" : "#d8e6f0", 10, 0.8);
    const target = unitAt(state, tx, ty);
    if (target && target.hero !== attacker.hero) {
      resolveStrike(state, attacker, target, { ability: ability.id, counter: false });
    }
  }
  log(state, `${attacker.name} unleashes ${ability.name}!`, "ability");
  attacker.cooldown = ability.cooldown;
  attacker.acted = true;
  state.stats.turns++;
  afterAction(state);
}

export function performHeal(state, healer, target) {
  const amount = Math.min(12, target.maxHp - target.hp);
  target.hp += amount;
  target.status.burn = 0;
  target.status.slowed = 0;
  floater(state, target.x, target.y - 0.55, `+${amount}`, "#8fe388", true);
  spawnParticles(state, target.x, target.y, "#8fe388", 16, 0.7);
  log(state, `${healer.name} heals ${target.name} for ${amount} and cleanses status.`, "good");
  sfx.heal();
  healer.cooldown = CLASSES[healer.classId].ability.cooldown;
  healer.acted = true;
  state.stats.turns++;
  afterAction(state);
}

export function performGuard(state, warden, target) {
  target.status.guard = 2;
  floater(state, target.x, target.y - 0.55, "GUARD", "#ffd166");
  spawnParticles(state, target.x, target.y, "#ffd166", 14, 0.6);
  log(state, `${warden.name} raises Shield Wall over ${target.name}: half damage for 2 rounds.`, "good");
  sfx.guard();
  warden.cooldown = CLASSES[warden.classId].ability.cooldown;
  warden.acted = true;
  state.stats.turns++;
  afterAction(state);
}

// Move along a path tile by tile (animated by the renderer via px/py).
export function performMove(state, unit, path) {
  if (!path || path.length < 2) return false;
  const dest = path[path.length - 1];
  unit.x = dest.x; unit.y = dest.y;
  unit.moved = true;
  sfx.move();
  const tile = terrainAt(state, dest.x, dest.y);
  log(state, `${unit.name} moves to ${tile.name.toLowerCase()} (${dest.x + 1},${dest.y + 1}).`);
  if (state.mode === "dash") {
    unit.cooldown = CLASSES[unit.classId].ability.cooldown;
    state.mode = "move";
    log(state, `${unit.name} dashes!`, "ability");
  }
  state.reachable = null;
  state.path = null;
  if (checkEnd(state)) return true;
  if (unit.acted) endActivation(state);
  return true;
}

export function endActivation(state) {
  if (checkEnd(state)) return;
  state.activePos++;
  state.forecast = null;
  beginActivation(state);
}

function afterAction(state) {
  state.forecast = null;
  if (checkEnd(state)) return;
  const u = activeUnit(state);
  // Heroes who have both moved and acted are done. Enemy activations are
  // ended by the AI driver (enemy-ai.js) once its animation settles, so
  // they must not auto-advance here or a turn would be skipped.
  if (u && u.hero && u.moved) endActivation(state);
  else if (u && u.hero) { state.mode = "move"; refreshReachable(state); }
}

// Returns true when the battle ended (victory / defeat / campaign).
export function checkEnd(state) {
  if (state.phase !== "battle") return false;
  const heroesAlive = state.units.some((u) => u.hero && u.alive);
  const enemiesAlive = state.units.some((u) => !u.hero && u.alive);
  const map = CAMPAIGN[state.mapIdx];
  let won = false;
  if (!enemiesAlive) won = true;
  if (map.win === "bossOrShrine") {
    const boss = state.units.find((u) => u.classId === "boss");
    if (boss && !boss.alive) won = true;
    if (map.shrine && state.units.some(
      (u) => u.hero && u.alive && u.x === map.shrine.x && u.y === map.shrine.y)) {
      won = true;
      log(state, "The shrine stones go dark — the rite is broken!", "good");
    }
  }
  if (!heroesAlive) {
    state.phase = "defeat";
    sfx.defeat();
    return true;
  }
  if (won) {
    if (state.mapIdx >= CAMPAIGN.length - 1) {
      state.phase = "campaign";
      sfx.victory();
    } else {
      state.phase = "victory";
      sfx.victory();
    }
    return true;
  }
  return false;
}

export function partyHpSnapshot(state) {
  const snap = {};
  for (const u of state.units) if (u.hero) snap[u.classId] = Math.max(1, u.hp);
  return snap;
}

export { key, manhattan };
