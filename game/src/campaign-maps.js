// Campaign definition: three hand-built maps, objectives and deployments.
// Terrain legend (see board-terrain.js):
//   . plains   F forest   H hill   R river   B bridge
//   U ruins    = road     S ember shrine

export const MAP_W = 11;
export const MAP_H = 8;

export const CAMPAIGN = [
  {
    name: "Map 1 — The Toll Bridge",
    objective: "Rout the Rustborn holding the bridge",
    brief:
      "Rustborn raiders hold the only bridge over the Ashwater. " +
      "Forests and ruins blunt their slings; the hill on your bank " +
      "gives the Longbow the height. Cross, flank, and clear the far bank.",
    rows: [
      "..F..R..F..",
      ".H...R...U.",
      "....FR.....",
      "=====B=====",
      "....FR.F...",
      ".U..FR...H.",
      "..F..R.....",
      "....HR..F..",
    ],
    heroes: [
      ["warden", 1, 3], ["longbow", 1, 1], ["pyre", 2, 4],
      ["medic", 0, 4], ["skirmisher", 2, 2],
    ],
    enemies: [
      ["brute", 8, 3], ["spearman", 7, 4], ["slinger", 9, 2],
      ["hound", 8, 5], ["spearman", 9, 4],
    ],
    win: "rout",
  },
  {
    name: "Map 2 — Ashes of Millow",
    objective: "Rout the Rustborn in the ruined village",
    brief:
      "Millow burned a week ago; the Rustborn nest in its ruins and their " +
      "shaman keeps them standing. Ruins give cover — use them, and drop " +
      "the shaman before his healing undoes your work.",
    rows: [
      ".F..U..F...",
      "..H....U.F.",
      ".U..==...H.",
      "...U==.U...",
      ".F..==..F..",
      "..U.==.U...",
      ".H..==...U.",
      "...F..F....",
    ],
    heroes: [
      ["warden", 2, 3], ["longbow", 1, 5], ["pyre", 2, 4],
      ["medic", 1, 3], ["skirmisher", 3, 5],
    ],
    enemies: [
      ["brute", 8, 3], ["spearman", 7, 2], ["slinger", 9, 4],
      ["shaman", 9, 3], ["hound", 7, 5], ["spearman", 8, 5],
    ],
    win: "rout",
  },
  {
    name: "Map 3 — The Ember Shrine",
    objective: "Defeat the Ember Shaman — or seize the shrine (S)",
    brief:
      "The Ember Shaman feeds the shrine fire with stolen grain and worse. " +
      "End him, or put a hero on the shrine stones to break the rite. " +
      "His hounds are fast; his slingers love the high ground.",
    rows: [
      "..F...F....",
      ".H..U...H..",
      "....FFF....",
      ".U...S...U.",
      "....FFF....",
      ".H..U...H..",
      "..F.....F..",
      "....===....",
    ],
    heroes: [
      ["warden", 1, 4], ["longbow", 1, 6], ["pyre", 2, 5],
      ["medic", 0, 5], ["skirmisher", 2, 3],
    ],
    enemies: [
      ["boss", 6, 3], ["brute", 7, 4], ["spearman", 6, 2],
      ["slinger", 8, 1], ["shaman", 8, 5], ["hound", 7, 6], ["hound", 6, 5],
    ],
    win: "bossOrShrine",
    shrine: { x: 5, y: 3 },
  },
];
