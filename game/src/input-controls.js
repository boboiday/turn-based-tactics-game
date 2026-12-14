// Mouse and keyboard input: hover forecasts, click-to-confirm actions,
// ability targeting modes, and overlay buttons. All rules live in
// game-state.js; this module only translates intent.
import { CLASSES } from "./units.js";
import { unitAt, inRange, manhattan, pathTo } from "./board-terrain.js";
import { forecastAttack } from "./combat-forecast.js";
import {
  activeUnit, performAttack, performAreaAbility, performHeal,
  performGuard, performMove, endActivation, refreshReachable,
  updatePathPreview, log,
} from "./game-state.js";
import { tileFromPixel } from "./render-board.js";
import { ensureAudio, toggleMute, sfx } from "./audio-synth.js";

export const ABILITY_RANGE = { volley: [2, 4], fireball: [1, 3] };

function areaTiles(cx, cy) {
  return [[cx, cy], [cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]
    .filter(([x, y]) => x >= 0 && y >= 0 && x < 11 && y < 8);
}

// Recompute path preview + forecast for the current hover tile.
export function updateHover(state) {
  const active = activeUnit(state);
  state.forecast = null;
  if (state.phase !== "battle" || !active || !active.hero || state.busy) {
    updatePathPreview(state);
    return;
  }
  const { x: hx, y: hy } = state.hover;
  const hovered = unitAt(state, hx, hy);

  if (state.mode === "ability") {
    const ability = CLASSES[active.classId].ability;
    const [min, max] = ABILITY_RANGE[ability.id] || [1, 3];
    const d = manhattan(active.x, active.y, hx, hy);
    const tiles = areaTiles(hx, hy);
    const targets = tiles
      .map(([tx, ty]) => unitAt(state, tx, ty))
      .filter((u) => u && !u.hero)
      .map((u) => forecastAttack(state, active, u,
        { ability: ability.id, counter: false }));
    state.forecast = {
      area: true, attacker: active, abilityName: ability.name,
      areaTiles: tiles, targets,
      note: d < min || d > max
        ? `Out of range — ${ability.name} reaches ${min}–${max} tiles.`
        : ability.id === "fireball"
          ? "Survivors burn for 2 rounds. Click to unleash."
          : "Click to unleash the volley.",
      inRange: d >= min && d <= max,
    };
    state.path = null;
    return;
  }

  if (state.mode === "heal" && hovered?.hero &&
      manhattan(active.x, active.y, hx, hy) <= 2) {
    state.forecast = {
      heal: true, source: active, target: hovered,
      amount: Math.min(12, hovered.maxHp - hovered.hp),
    };
    return;
  }
  if (state.mode === "guard" && hovered?.hero &&
      manhattan(active.x, active.y, hx, hy) <= 1) {
    state.forecast = { guard: true, source: active, target: hovered };
    return;
  }

  updatePathPreview(state);

  // Hovering an enemy: forecast from here if possible, otherwise from the
  // cheapest reachable tile that brings them into range (path shown too).
  if (hovered && !hovered.hero && !active.acted &&
      (state.mode === "move" || state.mode === "attack")) {
    if (inRange(state, active, hx, hy)) {
      state.forecast = forecastAttack(state, active, hovered);
    } else if (!active.moved && state.reachable) {
      let best = null;
      for (const node of state.reachable.values()) {
        if (inRange(state, active, hx, hy, node.x, node.y)) {
          if (!best || node.cost < best.cost) best = node;
        }
      }
      if (best) {
        state.path = pathTo(state.reachable, best.x, best.y);
        state.forecast = forecastAttack(state, active, hovered,
          { fromX: best.x, fromY: best.y });
        state.forecast.needsMove = { x: best.x, y: best.y };
      }
    }
  }
}

export function setHover(state, x, y) {
  state.hover = { x, y };
  state.cursor = { x, y };
  updateHover(state);
}

function enterAbilityMode(state) {
  const active = activeUnit(state);
  if (!active || !active.hero || active.acted) return;
  const ability = CLASSES[active.classId].ability;
  if (!ability || active.cooldown > 0) return;
  sfx.select();
  if (ability.id === "dash") {
    state.dashFromMoved = active.moved;
    active.moved = false;
    state.mode = "dash";
    refreshReachable(state);
  } else if (ability.id === "heal") state.mode = "heal";
  else if (ability.id === "shieldwall") state.mode = "guard";
  else state.mode = "ability";
  updateHover(state);
}

export function cancelMode(state) {
  const active = activeUnit(state);
  if (state.mode === "dash" && active) {
    active.moved = state.dashFromMoved ?? active.moved;
  }
  state.mode = "move";
  refreshReachable(state);
  updateHover(state);
}

// Confirm the tile at (x, y): move, attack, or resolve the current mode.
export function confirmTile(state, x, y) {
  if (state.phase !== "battle" || state.busy || state.freeze) return;
  const active = activeUnit(state);
  if (!active || !active.hero) return;
  const target = unitAt(state, x, y);
  setHover(state, x, y);

  if (state.mode === "ability") {
    const ability = CLASSES[active.classId].ability;
    const [min, max] = ABILITY_RANGE[ability.id] || [1, 3];
    const d = manhattan(active.x, active.y, x, y);
    if (d >= min && d <= max) {
      state.mode = "move";
      performAreaAbility(state, active, x, y);
      refreshReachable(state);
      updateHover(state);
    }
    return;
  }
  if (state.mode === "heal") {
    if (target?.hero && manhattan(active.x, active.y, x, y) <= 2) {
      state.mode = "move";
      performHeal(state, active, target);
      refreshReachable(state);
      updateHover(state);
    }
    return;
  }
  if (state.mode === "guard") {
    if (target?.hero && manhattan(active.x, active.y, x, y) <= 1) {
      state.mode = "move";
      performGuard(state, active, target);
      refreshReachable(state);
      updateHover(state);
    }
    return;
  }

  // Attack: direct click on an enemy in range (move mode or attack mode).
  if (target && !target.hero && !active.acted && state.mode !== "dash") {
    if (inRange(state, active, x, y)) {
      state.mode = "move";
      performAttack(state, active, target);
      refreshReachable(state);
      updateHover(state);
      return;
    }
    // Forecast promised a move-then-strike: walk there first.
    if (state.forecast?.needsMove && !active.moved && state.path) {
      const path = state.path;
      performMove(state, active, path);
      if (state.phase === "battle" && active.alive && target.alive &&
          inRange(state, active, x, y)) {
        performAttack(state, active, target);
      }
      refreshReachable(state);
      updateHover(state);
      return;
    }
    log(state, `${target.name} is out of ${active.name}'s range.`);
    return;
  }

  // Inspect any other unit.
  if (target && target.id !== active.id) {
    state.selectedId = target.id;
    sfx.select();
    return;
  }

  // Move.
  if ((state.mode === "move" || state.mode === "dash") &&
      state.reachable?.has(x + "," + y) && !(x === active.x && y === active.y)) {
    const path = pathTo(state.reachable, x, y);
    state.selectedId = active.id;
    performMove(state, active, path);
    refreshReachable(state);
    updateHover(state);
  }
}

export function handleButton(state, id, hooks) {
  ensureAudio();
  const active = activeUnit(state);
  switch (id) {
    case "mute": toggleMute(); break;
    case "help": state.showHelp = !state.showHelp; break;
    case "attack":
      if (active?.hero && !active.acted) {
        state.mode = state.mode === "attack" ? "move" : "attack";
        sfx.select(); updateHover(state);
      }
      break;
    case "ability": enterAbilityMode(state); break;
    case "wait":
      if (state.phase === "battle" && active?.hero && !state.busy) {
        log(state, `${active.name} waits.`);
        state.mode = "move";
        endActivation(state);
        updateHover(state);
      }
      break;
    default:
      if (id.startsWith("diff-")) state.difficulty = id.slice(5);
      else if (hooks[id]) hooks[id]();
  }
}

export function attachInput(canvas, state, hooks) {
  const toStage = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (1280 / rect.width),
      y: (event.clientY - rect.top) * (720 / rect.height),
    };
  };

  canvas.addEventListener("pointermove", (event) => {
    const p = toStage(event);
    const tile = tileFromPixel(p.x, p.y);
    if (tile && (tile.x !== state.hover.x || tile.y !== state.hover.y)) {
      setHover(state, tile.x, tile.y);
    }
  });

  canvas.addEventListener("pointerdown", (event) => {
    ensureAudio();
    const p = toStage(event);
    const btn = [...state.buttons].reverse()
      .find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
    if (btn) { handleButton(state, btn.id, hooks); return; }
    if (state.showHelp) return;
    const tile = tileFromPixel(p.x, p.y);
    if (tile) confirmTile(state, tile.x, tile.y);
  });

  window.addEventListener("keydown", (event) => {
    ensureAudio();
    const k = event.key.toLowerCase();
    const move = {
      arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
      arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
    }[k];
    if (move) {
      event.preventDefault();
      setHover(state,
        Math.max(0, Math.min(10, state.cursor.x + move[0])),
        Math.max(0, Math.min(7, state.cursor.y + move[1])));
    } else if (k === "enter") {
      if (state.phase === "title") hooks.start?.();
      else if (state.phase === "brief") hooks.begin?.();
      else confirmTile(state, state.cursor.x, state.cursor.y);
    } else if (k === "escape") {
      if (state.showHelp) state.showHelp = false;
      else cancelMode(state);
    } else if (k === "tab") {
      event.preventDefault();
      const heroes = state.units.filter((u) => u.hero && u.alive);
      if (heroes.length) {
        const idx = heroes.findIndex((u) => u.id === state.selectedId);
        const next = heroes[(idx + 1) % heroes.length];
        state.selectedId = next.id;
        setHover(state, next.x, next.y);
      }
    } else if (k === " ") {
      event.preventDefault();
      handleButton(state, "wait", hooks);
    } else if (k === "1") handleButton(state, "attack", hooks);
    else if (k === "2") handleButton(state, "ability", hooks);
    else if (k === "3") handleButton(state, "wait", hooks);
  });
}
