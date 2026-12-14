// Rustborn AI: picks a target (prefers wounded heroes and the Medic),
// pathfinds over real terrain costs, favours cover and hills, keeps
// ranged units at range, and lets shamans heal instead of attacking.
import {
  reachableTiles, pathTo, inRange, manhattan, terrainAt, key,
} from "./board-terrain.js";
import { forecastAttack } from "./combat-forecast.js";
import {
  performAttack, performHeal, performMove, endActivation, log, checkEnd,
} from "./game-state.js";

function targetScore(state, enemy, hero) {
  let score = 100 - hero.hp;                       // finish the wounded
  if (hero.classId === "medic") score += 18;       // silence the healer
  if (hero.classId === "pyre") score += 10;
  score -= manhattan(enemy.x, enemy.y, hero.x, hero.y) * 2;
  return score;
}

// Best tile to stand on: can attack a good target, sits in cover or on a
// hill, and (for ranged units) is not point-blank.
function chooseDestination(state, enemy, heroes) {
  const reachable = reachableTiles(state, enemy);
  let best = null;
  for (const node of reachable.values()) {
    const tile = terrainAt(state, node.x, node.y);
    let score = (tile?.cover || 0) * 0.5 + (tile?.height || 0) * 14 - node.cost;
    let canHit = null;
    for (const hero of heroes) {
      if (inRange(state, enemy, hero.x, hero.y, node.x, node.y)) {
        const f = forecastAttack(state, enemy, hero,
          { fromX: node.x, fromY: node.y, counter: false });
        const value = targetScore(state, enemy, hero) + f.dmg * 2 + f.hit * 0.3 +
          (f.lethal ? 60 : 0);
        if (!canHit || value > canHit.value) canHit = { hero, value };
      }
    }
    if (canHit) score += 100 + canHit.value;
    else {
      // No shot from here: close the distance to the preferred target.
      const nearest = Math.min(...heroes.map((h) => manhattan(node.x, node.y, h.x, h.y)));
      score -= nearest * 9;
      if (enemy.range[1] > 1 && nearest < 2) score -= 30; // slingers back off
    }
    if (!best || score > best.score) best = { node, score, target: canHit?.hero || null };
  }
  return { reachable, ...best };
}

function shamanShouldHeal(state, enemy) {
  if (!enemy.classId.includes("shaman") && enemy.classId !== "boss") return null;
  if (enemy.cooldown > 0) return null;
  const wounded = state.units
    .filter((u) => !u.hero && u.alive && u.id !== enemy.id &&
      u.hp < u.maxHp * 0.55 && manhattan(enemy.x, enemy.y, u.x, u.y) <= 2)
    .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
  return wounded[0] || null;
}

// Runs one enemy activation with timed steps so the player can follow it.
// `done` is called when the activation is fully resolved.
export function runEnemyActivation(state, enemy, done) {
  const heroes = state.units.filter((u) => u.hero && u.alive);
  if (!heroes.length || state.phase !== "battle") { done(); return; }
  state.busy = true;

  const healTarget = shamanShouldHeal(state, enemy);
  const { reachable, node, target } = chooseDestination(state, enemy, heroes);
  const path = node ? pathTo(reachable, node.x, node.y) : null;

  const finish = () => {
    state.busy = false;
    if (state.phase === "battle" && !checkEnd(state)) endActivation(state);
    done();
  };

  const act = () => {
    if (state.phase !== "battle" || !enemy.alive) { finish(); return; }
    const healNow = shamanShouldHeal(state, enemy) || healTarget;
    if (healNow && healNow.alive &&
        manhattan(enemy.x, enemy.y, healNow.x, healNow.y) <= 2) {
      performHeal(state, enemy, healNow);
      setTimeout(finish, 650);
      return;
    }
    const victim = (target && target.alive &&
        inRange(state, enemy, target.x, target.y))
      ? target
      : heroes.filter((h) => h.alive && inRange(state, enemy, h.x, h.y))
          .sort((a, b) => targetScore(state, enemy, b) - targetScore(state, enemy, a))[0];
    if (victim) {
      performAttack(state, enemy, victim);
      setTimeout(finish, 800);
    } else {
      log(state, `${enemy.name} advances, looking for an opening.`);
      setTimeout(finish, 420);
    }
  };

  if (path && path.length > 1 && !enemy.moved) {
    // Walk the path one tile at a time for readability.
    let step = 1;
    const walk = () => {
      if (state.phase !== "battle") { state.busy = false; done(); return; }
      const tile = path[step];
      enemy.x = tile.x; enemy.y = tile.y;
      step++;
      if (step < path.length) setTimeout(walk, 150);
      else {
        enemy.moved = true;
        setTimeout(act, 260);
      }
    };
    setTimeout(walk, 380);
  } else {
    setTimeout(act, 480);
  }
}

export { key };
