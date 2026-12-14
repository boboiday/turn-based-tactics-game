// Terrain rules and grid maths: movement costs, cover, height,
// breadth-first reachable tiles with path reconstruction.

export const TERRAIN = {
  ".": { name: "Plains", cost: 1, cover: 0, height: 0, passable: true,
         blurb: "Open ground. No cover." },
  F: { name: "Forest", cost: 2, cover: 25, height: 0, passable: true,
       blurb: "Cover: attackers suffer -25% hit. Costs 2 to enter." },
  H: { name: "Hill", cost: 2, cover: 0, height: 1, passable: true,
       blurb: "Height: +10% hit, +1 max range for ranged units." },
  R: { name: "River", cost: 99, cover: 0, height: 0, passable: false,
       blurb: "Impassable. Cross at the bridge." },
  B: { name: "Bridge", cost: 1, cover: 0, height: 0, passable: true,
       blurb: "The only way over the river. No cover — move fast." },
  U: { name: "Ruins", cost: 2, cover: 20, height: 0, passable: true,
       blurb: "Broken walls: -20% to be hit. Costs 2 to enter." },
  "=": { name: "Road", cost: 1, cover: 0, height: 0, passable: true,
         blurb: "Fast, open, exposed." },
  S: { name: "Ember Shrine", cost: 1, cover: 10, height: 0, passable: true,
       blurb: "Seize this tile to break the rite and win." },
};

export const key = (x, y) => x + "," + y;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

export function terrainAt(state, x, y) {
  if (x < 0 || y < 0 || x >= state.w || y >= state.h) return null;
  return TERRAIN[state.rows[y][x]];
}
export function tileChar(state, x, y) {
  if (x < 0 || y < 0 || x >= state.w || y >= state.h) return null;
  return state.rows[y][x];
}
export function unitAt(state, x, y) {
  return state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

// Effective attack range, including the hill bonus for ranged classes.
export function effectiveRange(state, unit, fromX = unit.x, fromY = unit.y) {
  const [min, max] = unit.range;
  const hill = terrainAt(state, fromX, fromY)?.height > 0 && max > 1;
  return [min, max + (hill ? 1 : 0)];
}
export function inRange(state, unit, tx, ty, fromX = unit.x, fromY = unit.y) {
  const [min, max] = effectiveRange(state, unit, fromX, fromY);
  const d = manhattan(fromX, fromY, tx, ty);
  return d >= min && d <= max;
}

// Breadth-first search over movement points. Enemies block passage,
// allies can be passed through but not stopped on. Returns a Map of
// "x,y" -> {x, y, cost, prev} for every tile the unit can end on.
export function reachableTiles(state, unit, budget = unit.movePts) {
  const start = key(unit.x, unit.y);
  const seen = new Map([[start, { x: unit.x, y: unit.y, cost: 0, prev: null }]]);
  const queue = [seen.get(start)];
  while (queue.length) {
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      const t = terrainAt(state, nx, ny);
      if (!t || !t.passable) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.hero !== unit.hero) continue; // foe blocks
      const cost = cur.cost + t.cost;
      if (cost > budget) continue;
      const k = key(nx, ny);
      if (seen.has(k) && seen.get(k).cost <= cost) continue;
      const node = { x: nx, y: ny, cost, prev: cur };
      seen.set(k, node);
      queue.push(node);
    }
  }
  // Cannot end a move on an occupied tile (other than the start).
  for (const [k, node] of [...seen]) {
    if (k === start) continue;
    if (unitAt(state, node.x, node.y)) seen.delete(k);
  }
  return seen;
}

export function pathTo(reachable, x, y) {
  let node = reachable.get(key(x, y));
  if (!node) return null;
  const path = [];
  while (node) { path.unshift({ x: node.x, y: node.y }); node = node.prev; }
  return path;
}

// All tiles a unit could attack after moving (for the red threat ring),
// plus tiles attackable from where it stands.
export function attackableTiles(state, unit, reachable) {
  const out = new Set();
  const origins = reachable ? [...reachable.values()] : [{ x: unit.x, y: unit.y }];
  for (const o of origins) {
    const [min, max] = effectiveRange(state, unit, o.x, o.y);
    for (let dx = -max; dx <= max; dx++) {
      for (let dy = -max; dy <= max; dy++) {
        const d = Math.abs(dx) + Math.abs(dy);
        if (d < min || d > max) continue;
        const tx = o.x + dx, ty = o.y + dy;
        if (tx >= 0 && ty >= 0 && tx < state.w && ty < state.h) out.add(key(tx, ty));
      }
    }
  }
  return out;
}

// Is the defender flanked? An ally of the attacker stands beside them.
export function isFlanked(state, attacker, defender) {
  return state.units.some(
    (u) => u.alive && u.id !== attacker.id && u.hero === attacker.hero &&
           manhattan(u.x, u.y, defender.x, defender.y) === 1
  );
}
