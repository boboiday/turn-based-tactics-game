// Combat maths and the pre-commit forecast: every modifier is named so
// the panel (and the battle log) can explain exactly why a shot landed
// or missed. Nothing here mutates state.
import { terrainAt, manhattan, isFlanked, inRange } from "./board-terrain.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Forecast one attack. opts: {fromX, fromY} hypothetical attacker tile,
// {ability} for volley/fireball scaling, {counter:false} to skip counter.
export function forecastAttack(state, attacker, defender, opts = {}) {
  const fromX = opts.fromX ?? attacker.x;
  const fromY = opts.fromY ?? attacker.y;
  const reasons = [];
  let hit = 85;
  reasons.push("Base accuracy 85%");

  const atkTile = terrainAt(state, fromX, fromY);
  const defTile = terrainAt(state, defender.x, defender.y);
  const heightDiff = (atkTile?.height || 0) - (defTile?.height || 0);
  if (heightDiff > 0) { hit += 10; reasons.push("Height advantage +10%"); }
  if (heightDiff < 0) { hit -= 10; reasons.push("Shooting uphill -10%"); }

  let cover = defTile?.cover || 0;
  if (cover > 0) {
    if (attacker.classId === "pyre") {
      cover = Math.floor(cover / 2);
      reasons.push(`${defTile.name} cover halved by fire -${cover}%`);
    } else {
      reasons.push(`${defTile.name} cover -${cover}%`);
    }
    hit -= cover;
  }

  const flanked = isFlanked(state, attacker, defender);
  if (flanked) { hit += 15; reasons.push("Flanked by an ally +15%"); }

  const dist = manhattan(fromX, fromY, defender.x, defender.y);
  if (dist >= 3) { hit -= 5; reasons.push("Long shot -5%"); }
  hit = clamp(hit, 35, 98);

  let crit = 10;
  if (attacker.classId === "skirmisher" && flanked) {
    crit += 20;
    reasons.push("Backstab: +20% crit, +4 damage");
  }
  if (atkTile?.height > 0) crit += 5;

  let dmg = Math.max(1, attacker.atk - defender.def);
  if (attacker.classId === "skirmisher" && flanked) dmg += 4;
  if (opts.ability === "volley") dmg = Math.max(1, Math.round(dmg * 0.8));
  if (opts.ability === "fireball") dmg += 2;
  if (defender.status.guard > 0) {
    dmg = Math.max(1, Math.floor(dmg / 2));
    reasons.push("Guarded: damage halved");
  }
  const critDmg = Math.round(dmg * 1.6);

  let counter = null;
  if (opts.counter !== false && defender.alive &&
      inRange(state, defender, fromX, fromY)) {
    const c = forecastAttack(state, defender, attacker, {
      fromX: defender.x, fromY: defender.y, counter: false,
    });
    // Counter forecast must be computed against the attacker's tile.
    counter = { dmg: c.dmg, hit: c.hit, crit: c.crit, lethal: c.dmg >= attacker.hp };
  }

  return {
    attacker, defender, fromX, fromY,
    dmg, critDmg, hit, crit, reasons, flanked, cover,
    lethal: dmg >= defender.hp,
    counter,
    ability: opts.ability || null,
  };
}

// Why did that miss? Used verbatim in the battle log.
export function missExplanation(forecast) {
  const coverReason = forecast.reasons.find((r) => r.includes("cover"));
  if (coverReason) {
    return `Missed — ${forecast.defender.name} in ${coverReason.split(" cover")[0].toLowerCase()} cover (${forecast.hit}% to hit).`;
  }
  return `Missed — the shot went wide (${forecast.hit}% to hit).`;
}
