# tideglass-banner-dec13
[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/xomgenit/tideglass-banner-dec13/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/xomgenit/tideglass-banner-dec13/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

# TIDEGLASS BANNER — kills raise the flood, drowning the low ground: 8 classes, 18 abilities, 8 enemy kinds, 7 missions, 4 modes, height+cover, forecast & undo, 12 draft boons, flood-clock boss

A complete turn-based tactics game in plain canvas JavaScript: no assets, no
network, no build step. Command a banner of heroes on a 12×9 grid against the
drowned — and mind the water. **Every kill fills the flood gauge; every third
kill the sea rises one elevation band**, drowning the marsh first, then the
plain and pinewood, then everything but high ground and shrines. Tiles that
drown next wear an amber corner. Standing in the flood costs 4 HP and slows
you, so the best kill is often a knockback into deep water — and the enemy
knows it too.

## Systems

- **The rising flood**: kill-driven water level (0–3) with gauge, telegraphed
  next band, drowning damage, wading movement costs, and a cleric who can
  hold the tide back. Bells rung and the Tidewise boon slow it further.
- **8 hero classes** with distinct silhouettes, stats and jobs: Banner Knight,
  Tide Archer, Glassmage, Reef Cleric, Dune Rogue, Stormcaller, Bulwark,
  Pyre Alchemist.
- **18 named abilities** on cooldowns: Cleave, Rally Banner, Banner Surge,
  Piercing Shot, Rain Volley, Shatter, Glass Wall, Mend, Aegis, Tidecall,
  Shadowstep, Venom Strike, Chain Lightning, Gale Push, Shield Slam,
  Hold the Line, Firebomb, Frost Flask.
- **8 enemy kinds** with a real AI: Drowned Thralls swarm, Salt Archers kite
  to high ground, Mire Brutes knock you back, Hex Eels poison, Shellbacks
  tank, Gale Harpies fly over flood and walls, Tide Priests heal their pack,
  and **THE FLOODWARDEN** summons thralls at 2/3 HP, surges the flood at 1/3,
  and tidal-slams clustered heroes. Enemies finish wounded heroes, respect
  taunts, hunt your cleric, use cover and height — and flee rising water.
- **7 campaign missions** with distinct maps and objectives: rout the shore,
  hold the shrine 6 turns, escape to the boats, rescue the falconer, ring 3
  tide bells, survive the rising, slay the Floodwarden. Briefings, victory /
  defeat ledgers, XP and levels, wounded-not-dead heroes between missions.
- **12 draft boons**: pick 1 of 3 after every campaign victory (and every
  Endless wave) — Marsh Waders, Banner Leech, Second Wind, Tidewise, and more.
- **4 modes**: Campaign, Skirmish (any map, full 8-hero roster), Daily Seed
  (one seeded shore for everyone today), Endless (waves + boon drafts +
  score). Three difficulties: Story, Standard, Dread Tide.
- **Terrain that changes the plan**: pinewood cover (+2 DEF), high ground
  (+1 damage, +8 hit, +1 range feel), ruin walls block movement and line of
  sight, shrines mend heroes, marsh drowns first, boat landings and tide
  bells are objectives.
- **Feel**: movement-range and attack-range overlays that never hide the
  board, path preview, **damage forecast** (damage / hit % / crit % /
  counterattack / lethal warning) before you commit, undo move, initiative
  bar, phase banners, damage numbers, particles, screen shake, procedural
  WebAudio SFX with mute, help overlay, pause, `localStorage` save.

## Controls

| Input | Action |
|---|---|
| Click hero | select (blue = move range, red = attack range) |
| Click blue tile | move (terrain costs apply) |
| Click enemy in red | attack — hover first for the forecast |
| Ability buttons / 1–3 | use ability, then click a highlighted target |
| U | undo move (before acting) |
| Tab | next hero |
| Enter / Space | end turn |
| Right-click | cancel targeting |
| H / P / M | help / pause / mute |

## Run it

Serve `game/` with any static server and open `index.html`, or just open
`game/index.html` in desktop Chrome. To hand the entry in (copies `game/` and
`screenshots/` to the output directory and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are real renders staged by the game's own
`?shot=battle|forecast|draft|boss` scenes (see `shots.json`). Source is split
by job: `game/src/data.js` (classes, abilities, enemies, boons, missions),
`engine.js` (grid, BFS movement, forecast combat, flood, AI, objectives),
`render.js` (board, silhouettes, panels, screens), `main.js` (input, loop,
campaign flow), `audio.js` (procedural SFX).

<sub>Entered on [make.fun](https://make.fun/?ref=x90fkarn&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
