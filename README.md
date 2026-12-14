# Emberline Tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/boboiday/turn-based-tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/boboiday/turn-based-tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

A complete, original turn-based tactics game that runs entirely in the
browser: five heroes — Warden, Longbow, Pyre Mage, Medic and Skirmisher —
cross a river bridge, clear a ruined village and storm an ember shrine held
by the Rustborn. No downloads, no network requests, no external assets;
every unit, tile and sound is drawn or synthesised in code.

## How to play

- Units act in **initiative order** (fastest first, heroes and enemies
  interleaved). The strip along the top shows who acts next.
- On a hero's activation they may **move once** (blue tiles, path previewed)
  and take **one action**: attack, use their ability, or Wait.
- Hovering an enemy in range opens the **combat forecast**: damage, hit %,
  crit %, counterattack damage and every reason behind the numbers —
  forest and ruins give cover, hills grant height advantage, an adjacent
  ally means a flank. Nothing is committed until you click to confirm.
- Abilities run on cooldowns: Shield Wall (guard an ally), Volley and
  Fireball (area damage, Fireball also burns), Heal (restore + cleanse),
  and Dash (move again; the Skirmisher crits hard from a flank).
- Terrain matters: forests slow and shelter, hills extend reach, roads are
  fast, and the river can only be crossed at the bridge.
- Win each map's objective — rout the Rustborn, then defeat the Ember
  Shaman or seize the shrine. Lose if the party falls.

**Mouse:** click to select, move and confirm; hover for forecasts; buttons
in the right panel for abilities and Wait.

**Keyboard:** arrows / WASD move the cursor, Enter selects and confirms,
Esc cancels, Tab cycles heroes, 1–3 trigger attack / ability / wait,
Space ends the activation.

## Run it

Serve the `game/` folder with any static file server, for example:

```sh
cd game
python3 -m http.server 8000
```

then open the local address it prints in a browser. The game is fully
offline once loaded.

Deterministic showcase states are available for screenshots via
`?shot=cover`, `?shot=target`, `?shot=enemy` and `?shot=victory`
(an optional `?seed=` reseeds the random generator).

## Layout

- `game/index.html` — page shell and canvas.
- `game/src/` — ES modules split by job: terrain and pathfinding, unit
  definitions, combat forecasting, enemy AI, rendering, input, synthesised
  audio, campaign maps and screenshot states.
- `main.ts` — builds the submission dossier from `game/` and
  `screenshots/`.

## License

MIT — see `LICENSE`.
