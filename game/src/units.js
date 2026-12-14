// Unit classes: five heroes, five Rustborn kinds plus the boss.
// Stats: hp, atk, def, move (movement points), speed (initiative),
// range [min, max] in Manhattan tiles for the basic attack.

export const CLASSES = {
  warden: {
    name: "Warden", hero: true, hp: 34, atk: 11, def: 5, move: 4, speed: 5,
    range: [1, 1], weapon: "Oathblade & tower shield",
    ability: { id: "shieldwall", name: "Shield Wall", cooldown: 3,
      blurb: "Guard an adjacent ally: half damage for 2 rounds." },
    trait: "Armoured — shrugs off chip damage.",
  },
  longbow: {
    name: "Longbow", hero: true, hp: 22, atk: 10, def: 2, move: 4, speed: 7,
    range: [2, 3], weapon: "Yew longbow (cannot fire point-blank)",
    ability: { id: "volley", name: "Volley", cooldown: 3,
      blurb: "Rain arrows on a tile and its neighbours (range 2–4)." },
    trait: "Hills extend range and accuracy.",
  },
  pyre: {
    name: "Pyre Mage", hero: true, hp: 20, atk: 12, def: 1, move: 4, speed: 6,
    range: [1, 2], weapon: "Ember staff",
    ability: { id: "fireball", name: "Fireball", cooldown: 3,
      blurb: "Splash fire on a tile + neighbours; survivors burn." },
    trait: "Fire ignores half of cover.",
  },
  medic: {
    name: "Medic", hero: true, hp: 24, atk: 6, def: 2, move: 5, speed: 8,
    range: [1, 1], weapon: "Field scalpel & cross satchel",
    ability: { id: "heal", name: "Field Dressing", cooldown: 2,
      blurb: "Heal an ally in range 2 for 12 and cleanse status." },
    trait: "Fast hands — acts early each round.",
  },
  skirmisher: {
    name: "Skirmisher", hero: true, hp: 24, atk: 9, def: 3, move: 6, speed: 10,
    range: [1, 1], weapon: "Twin daggers, cloaked",
    ability: { id: "dash", name: "Dash", cooldown: 2,
      blurb: "Move again, up to 4 extra tiles." },
    trait: "Backstab: flanked targets take +4 dmg, +20% crit.",
  },
  brute: {
    name: "Rust Brute", hero: false, hp: 36, atk: 12, def: 4, move: 3, speed: 4,
    range: [1, 1], weapon: "Scrap maul", ability: null,
    trait: "Slow, enormous, hits like a cart.",
  },
  spearman: {
    name: "Spearman", hero: false, hp: 26, atk: 9, def: 3, move: 4, speed: 6,
    range: [1, 1], weapon: "Rust spear", ability: null,
    trait: "Holds ground beside allies.",
  },
  slinger: {
    name: "Slinger", hero: false, hp: 18, atk: 8, def: 1, move: 4, speed: 8,
    range: [2, 3], weapon: "Stone sling", ability: null,
    trait: "Keeps its distance; loves hills.",
  },
  shaman: {
    name: "Ash Shaman", hero: false, hp: 20, atk: 8, def: 1, move: 4, speed: 7,
    range: [1, 2], weapon: "Cinder charm",
    ability: { id: "mend", name: "Cinder Mend", cooldown: 2,
      blurb: "Heals a wounded Rustborn ally." },
    trait: "Heals the pack — kill it early.",
  },
  hound: {
    name: "Rust Hound", hero: false, hp: 16, atk: 8, def: 1, move: 6, speed: 11,
    range: [1, 1], weapon: "Iron-shod jaws", ability: null,
    trait: "Fastest thing on the field.",
  },
  boss: {
    name: "Ember Shaman", hero: false, hp: 46, atk: 13, def: 3, move: 4, speed: 7,
    range: [1, 2], weapon: "Shrine-fire sceptre",
    ability: { id: "mend", name: "Cinder Mend", cooldown: 2,
      blurb: "Heals a wounded Rustborn ally." },
    trait: "The rite's keeper. Defeat him to win.",
  },
};

const HERO_NAMES = {
  warden: "Bram", longbow: "Sella", pyre: "Odo", medic: "Mira", skirmisher: "Fen",
};

let nextId = 1;

export function makeUnit(classId, x, y, difficulty = "standard") {
  const c = CLASSES[classId];
  let hp = c.hp;
  let atk = c.atk;
  if (!c.hero) {
    if (difficulty === "story") { hp = Math.round(hp * 0.85); atk = Math.max(1, atk - 2); }
    if (difficulty === "hard") { hp = Math.round(hp * 1.15); atk = atk + 2; }
  }
  return {
    id: nextId++,
    classId, name: HERO_NAMES[classId] || c.name,
    hero: c.hero, x, y, hp, maxHp: hp,
    atk, def: c.def, movePts: c.move, speed: c.speed,
    range: c.range, cooldown: 0,
    moved: false, acted: false, alive: true,
    status: { burn: 0, guard: 0, slowed: 0 },
    // presentation-only fields
    px: x, py: y, flash: 0, lungeX: 0, lungeY: 0, kills: 0, damageDealt: 0,
  };
}

export function resetUnitIds() { nextId = 1; }
