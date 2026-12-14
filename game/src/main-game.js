// Entry point: wires state, input, rendering, the animation loop and the
// enemy-phase driver. Query params: ?shot=cover|target|enemy|victory for
// deterministic showcase frames, ?seed=N to reseed the dice.
import {
  createState, loadMap, activeUnit, partyHpSnapshot,
} from "./game-state.js";
import { render } from "./render-board.js";
import { attachInput, updateHover } from "./input-controls.js";
import { runEnemyActivation } from "./enemy-ai.js";
import { setupShot } from "./shot-states.js";
import { sfx } from "./audio-synth.js";

const params = new URLSearchParams(window.location.search);
const seed = Number.parseInt(params.get("seed") || "1234567", 10) || 1234567;
const state = createState(seed);
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const hooks = {
  start() {
    loadMap(state, 0);
    state.phase = "brief";
    sfx.turn();
  },
  begin() {
    state.phase = "battle";
    state.banner = { text: "Battle start — fastest acts first", kind: "hero", until: state.time + 1.6 };
    updateHover(state);
    sfx.turn();
  },
  next() {
    const hp = partyHpSnapshot(state);
    loadMap(state, Math.min(2, state.mapIdx + 1), hp);
    state.phase = "brief";
  },
  restart() {
    loadMap(state, 0);
    state.phase = "brief";
  },
};

loadMap(state, 0);
state.phase = "title";
const shot = params.get("shot");
if (shot && ["cover", "target", "enemy", "victory"].includes(shot)) {
  setupShot(state, shot);
}
attachInput(canvas, state, hooks);
window.__emberline = state; // handy for debugging and screenshot checks

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (!state.freeze) {
    state.time += dt;
    // ease display positions toward grid positions (walk animation)
    for (const u of state.units) {
      const k = Math.min(1, dt * 7);
      u.px += (u.x - u.px) * k;
      u.py += (u.y - u.py) * k;
      u.lungeX *= Math.pow(0.0015, dt);
      u.lungeY *= Math.pow(0.0015, dt);
      u.flash = Math.max(0, u.flash - dt * 2.4);
    }
    state.shake = Math.max(0, state.shake - dt * 26);
    for (const p of state.particles) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += 1.6 * dt;
      p.life -= dt;
    }
    state.particles = state.particles.filter((p) => p.life > 0);
    for (const f of state.floaters) {
      f.y -= dt * 0.55;
      f.life -= dt;
    }
    state.floaters = state.floaters.filter((f) => f.life > 0);

    // Drive enemy activations as soon as one becomes active.
    if (state.phase === "battle" && !state.busy && !state.showHelp) {
      const active = activeUnit(state);
      if (active && !active.hero) {
        runEnemyActivation(state, active, () => updateHover(state));
      }
    }
  }

  render(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
