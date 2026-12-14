// Deterministic showcase states for screenshots (?shot=cover|target|enemy|
// victory). Each stages a rich, honest mid-game moment using the real
// rules and forecast code, then freezes animation so the frame is stable.
import {
  loadMap, log, spawnParticles, floater, refreshReachable,
} from "./game-state.js";
import { updateHover } from "./input-controls.js";

function place(state, classId, x, y, hp = null, nth = 0) {
  const matches = state.units.filter((u) => u.classId === classId);
  const u = matches[nth];
  if (!u) return null;
  u.x = x; u.y = y; u.px = x; u.py = y;
  if (hp != null) u.hp = hp;
  return u;
}

function setQueue(state, firstClassId) {
  const first = state.units.find((u) => u.classId === firstClassId && u.alive);
  const rest = state.units
    .filter((u) => u.alive && u.id !== first.id)
    .sort((a, b) => b.speed - a.speed);
  state.queue = [first.id, ...rest.map((u) => u.id)];
  state.activePos = 0;
  first.moved = false;
  first.acted = false;
  state.selectedId = first.id;
  return first;
}

function stageBridgeBattle(state) {
  loadMap(state, 0);
  state.phase = "battle";
  state.round = 3;
  place(state, "warden", 4, 3, 26);
  place(state, "longbow", 3, 2, 18);
  place(state, "pyre", 3, 4, 20);
  place(state, "medic", 2, 5, 24);
  place(state, "skirmisher", 4, 5, 21);
  place(state, "spearman", 6, 3, 17, 0);
  place(state, "brute", 7, 4, 28);
  place(state, "slinger", 8, 2, 18);
  place(state, "hound", 7, 5, 9);
  place(state, "spearman", 9, 4, 26, 1);
  state.log = [];
  log(state, "Slinger: Missed — Sella in forest cover (60% to hit).", "miss");
  log(state, "Fen hits Rust Hound for 7 (flanked).", "hit");
  log(state, "Mira heals Bram for 6 and cleanses status.", "good");
  state.stats = { turns: 14, kills: 0, damage: 47 };
}

export function setupShot(state, shot) {
  state.shot = shot;
  state.freeze = true;
  state.time = 2.5;
  state.banner = null;

  if (shot === "cover") {
    stageBridgeBattle(state);
    const warden = setQueue(state, "warden");
    warden.cooldown = 0;
    state.mode = "move";
    refreshReachable(state);
    // Hover the spearman across the bridge: path + forecast appear.
    state.hover = { x: 6, y: 3 };
    state.cursor = { x: 6, y: 3 };
    updateHover(state);
  } else if (shot === "target") {
    stageBridgeBattle(state);
    place(state, "pyre", 4, 4, 16);
    place(state, "brute", 7, 4, 24);
    place(state, "spearman", 6, 4, 19, 0);
    place(state, "hound", 7, 5, 12);
    place(state, "slinger", 8, 4, 15);
    place(state, "warden", 4, 3, 22);
    const pyre = setQueue(state, "pyre");
    pyre.cooldown = 0;
    state.mode = "ability";
    state.reachable = null; // targeting frame: splash highlight only
    state.path = null;
    state.hover = { x: 7, y: 4 };
    state.cursor = { x: 7, y: 4 };
    state.log = [];
    log(state, "The Rustborn bunch up on the far bank — perfect for fire.", "objective");
    log(state, "Sella hits Slinger for 6 from the hill.", "hit");
    log(state, "Bram is guarding the bridge approach.", "good");
    updateHover(state);
  } else if (shot === "enemy") {
    stageBridgeBattle(state);
    place(state, "warden", 5, 3, 19);      // on the bridge, exposed
    place(state, "brute", 6, 3, 28);
    place(state, "spearman", 7, 3, 17, 0);
    place(state, "longbow", 4, 2, 18);     // in the forest
    const brute = setQueue(state, "brute");
    state.mode = "move";
    state.reachable = null;
    state.path = null;
    state.banner = { text: "Enemy phase — Rust Brute", kind: "enemy", until: Infinity };
    state.hover = { x: 5, y: 3 };
    state.cursor = { x: 5, y: 3 };
    state.log = [];
    log(state, "Slinger: Missed — Sella in forest cover (55% to hit).", "miss");
    log(state, "Rust Hound lunges at Fen and misses (70% to hit).", "miss");
    log(state, "Rust Brute hits Bram for 9 on the bridge!", "hurt");
    brute.lungeX = -0.3;
    const warden = state.units.find((u) => u.classId === "warden");
    warden.flash = 0.55;
    spawnParticles(state, 5, 3, "#ffd166", 26, 1.3);
    spawnParticles(state, 5, 3, "#e8e3d8", 14, 0.9);
    floater(state, 5, 2.45, "-9", "#ff6b5e", true);
    floater(state, 4, 1.45, "MISS", "#cfd8e3");
    state.shake = 3;
  } else if (shot === "victory") {
    loadMap(state, 2);
    state.round = 6;
    place(state, "warden", 5, 3, 21);      // seized the shrine
    place(state, "longbow", 3, 5, 14);
    place(state, "pyre", 4, 4, 11);
    place(state, "medic", 3, 3, 19);
    place(state, "skirmisher", 6, 4, 8);
    const boss = place(state, "boss", 6, 3, 0);
    boss.alive = false;
    place(state, "brute", 7, 4, 13);
    place(state, "spearman", 6, 2, 9);
    place(state, "slinger", 8, 1, 18);
    place(state, "shaman", 8, 5, 0).alive = false;
    place(state, "hound", 7, 6, 0, 0).alive = false;
    place(state, "hound", 6, 5, 7, 1);
    state.units.forEach((u) => {
      if (u.hero) { u.damageDealt = { warden: 38, longbow: 44, pyre: 61, medic: 12, skirmisher: 49 }[u.classId]; u.kills = u.classId === "pyre" ? 3 : 1; }
    });
    state.stats = { turns: 41, kills: 12, damage: 204 };
    state.log = [];
    log(state, "Odo hits Ember Shaman for 14 — CRITICAL!", "crit");
    log(state, "Ember Shaman is defeated.", "good");
    log(state, "The shrine stones go dark — the rite is broken!", "objective");
    setQueue(state, "warden");
    state.phase = "campaign";
    state.reachable = null;
    spawnParticles(state, 5, 3, "#ffd166", 30, 1.2);
    floater(state, 5, 2.4, "SHRINE SEIZED", "#ffd166", true);
  }
  // loadMap's opening activation leaves its banner behind; each staged
  // frame names the side actually acting in it.
  if (shot === "cover") state.banner = { text: "Your turn — Bram the Warden", kind: "hero", until: Infinity };
  else if (shot === "target") state.banner = { text: "Your turn — Odo the Pyre Mage", kind: "hero", until: Infinity };
  else if (shot === "victory") state.banner = null;
  return state;
}
