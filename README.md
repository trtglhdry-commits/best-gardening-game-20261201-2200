[![make.fun](https://make.fun/badge/best-gardening-game-20261201-2200.svg)](https://make.fun/c/best-gardening-game-20261201-2200)
[![rank](https://make.fun/badge/best-gardening-game-20261201-2200/trtglhdry-commits/best-gardening-game-20261201-2200/rank.svg)](https://make.fun/c/best-gardening-game-20261201-2200)
[![reward](https://make.fun/badge/best-gardening-game-20261201-2200/trtglhdry-commits/best-gardening-game-20261201-2200/reward.svg)](https://make.fun/c/best-gardening-game-20261201-2200)

# Sunpatch Garden

A complete, original gardening game that runs offline in a desktop browser: plant seeds, keep the soil wet, pull the weeds, and harvest before the season turns — each season doubles one crop, so plant for the season, not just for today. Reach 150 coins by Day 28 to win the harvest.

## How to play

- **Buy seeds** from the seed shelf (click a seed twice: once to buy, once to plant).
- **Plant** with the trowel on any empty bed.
- **Water** with the watering can — watered soil grows a full day, dry soil only half.
- **Harvest** ripe crops (they glow gold) with the hand. Ripe crops pay coins; the season's bonus crop pays double.
- **End the day** to grow everything overnight. Rain waters every bed for free; weeds sprout on some nights and stop a bed growing until you pull them.
- **Win** by reaching 150 coins by Day 28.

## Controls

Click a bed to work it · **1–4** pick a seed · **H** hand · **W** watering can · **T** trowel · **Space** end day · **M** mute

## Run it

Serve `game/` with any static server and open `game/index.html` — no build step, no network request, every file it loads lives under `game/`. All sound is synthesized with the Web Audio API; all randomness comes from one seeded PRNG, and the game runs on a fixed 60 Hz timestep.

## Entry

Built for the make.fun bounty [Make the best gardening game](https://make.fun/c/best-gardening-game-20261201-2200). `main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with the vendored `vendor/makefun-game.ts` library.
