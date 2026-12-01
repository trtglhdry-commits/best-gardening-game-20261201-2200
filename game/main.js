// main.js — Sunpatch Garden: boot, the fixed 60 Hz loop, game state,
// and every action a player can take. Gameplay logic reads only the
// fixed-step state and the seeded streams; the wall clock only drives
// the loop itself, never a decision.

import { CROPS, CROP_ORDER, harvestValue, isRipe } from './crops.js';
import { newGarden, plantBed, waterBed, pullWeed, harvestBed, endDayOnBeds } from './soil.js';
import { seasonOf, seasonBonusCrop, weatherForDay, weedDay, TOTAL_DAYS } from './calendar.js';
import { createInput, TOOLS } from './input.js';
import {
  drawGarden, updateHud, showDaySummary, showWin, showTitle,
  spawnWater, spawnPlant, spawnHarvest, spawnPop, tickEffects, bedAt,
} from './render.js';
import { SFX, startMusic, unlockAudio, toggleMute, isMuted } from './audio.js';

const GOAL_COINS = 150;
const START_COINS = 40;
const DEFAULT_SEED = 20261201;

const params = new URLSearchParams(window.location.search);
const runSeed = Number(params.get('seed') || DEFAULT_SEED) >>> 0;
const shotKind = params.get('shot') || null;

// ---- state ----
const game = {
  day: 1,
  coins: START_COINS,
  earned: 0,
  totalHarvested: 0,
  goal: GOAL_COINS,
  seeds: { dawnpea: 2, emberTomato: 1, starberry: 0, lanternSquash: 0 },
  harvested: { dawnpea: 0, emberTomato: 0, starberry: 0, lanternSquash: 0 },
  beds: newGarden(),
  tool: 'water',
  selectedSeed: 'dawnpea',
  weather: weatherForDay(runSeed, 1),
  season: seasonOf(1),
  phase: 'title',
  combo: 0,
  step: 0,
  message: 'Welcome to Sunpatch Garden!',
  simLog: [],
};

function logEvent(kind, detail) {
  game.simLog.push(`d${game.day} ${kind} ${detail}`);
}

function seasonBonus() {
  return seasonBonusCrop(game.day);
}

// ---- actions ----
function selectTool(toolId) {
  game.tool = toolId;
  game.message = TOOLS[toolId].hint;
  SFX.click();
  updateHud(game);
}

function selectSeed(cropId) {
  game.selectedSeed = cropId;
  game.tool = 'trowel';
  game.message = `Trowel ready — plant ${CROPS[cropId].name} (takes ${CROPS[cropId].daysToRipe} day${CROPS[cropId].daysToRipe === 1 ? '' : 's'}).`;
  updateHud(game);
}

function buySeed(cropId) {
  const crop = CROPS[cropId];
  if (game.coins < crop.seedCost) {
    game.message = `Not enough coins for ${crop.name} seeds (${crop.seedCost}c). Harvest something first!`;
    return false;
  }
  game.coins -= crop.seedCost;
  game.seeds[cropId] = (game.seeds[cropId] || 0) + 1;
  SFX.coin();
  logEvent('buy', `${cropId} -${crop.seedCost}c`);
  return true;
}

function onSeedRow(cropId) {
  const owned = game.seeds[cropId] || 0;
  if (owned > 0) {
    selectSeed(cropId);
    return;
  }
  if (buySeed(cropId)) selectSeed(cropId);
  updateHud(game);
}

function bedCenter(index) {
  const row = Math.floor(index / 4);
  const col = index % 4;
  return { x: 43 + col * 178 + 80, y: 58 + row * 144 + 64 };
}

function onAction(x, y) {
  if (game.phase !== 'play') return;
  unlockAudio();
  const index = bedAt(x, y);
  if (index < 0) return;
  const bed = game.beds[index];
  const center = bedCenter(index);
  if (game.tool === 'water') {
    waterBed(bed);
    spawnWater(center.x, center.y + 20);
    SFX.water();
    logEvent('water', `bed${index}`);
  } else if (game.tool === 'trowel') {
    if (bed.cropId) {
      game.message = 'That bed is already planted. Water it, or wait for harvest.';
    } else if ((game.seeds[game.selectedSeed] || 0) <= 0) {
      game.message = `No ${CROPS[game.selectedSeed].name} seeds left — buy more from the seed shelf.`;
    } else {
      game.seeds[game.selectedSeed]--;
      plantBed(bed, game.selectedSeed);
      spawnPlant(center.x, center.y + 20);
      SFX.plant();
      logEvent('plant', `${game.selectedSeed} bed${index}`);
      game.message = `${CROPS[game.selectedSeed].name} planted! Keep its soil wet.`;
    }
  } else {
    // Hand: harvest ripe crops, pull weeds.
    if (bed.weed) {
      pullWeed(bed);
      SFX.weed();
      logEvent('weed', `bed${index}`);
      game.message = 'Weed pulled — the bed can grow again.';
    } else if (bed.cropId && isRipe(CROPS[bed.cropId], bed.growth)) {
      const cropId = harvestBed(bed);
      const crop = CROPS[cropId];
      const value = harvestValue(crop, seasonBonus());
      game.coins += value;
      game.earned += value;
      game.totalHarvested++;
      game.harvested[cropId] = (game.harvested[cropId] || 0) + 1;
      game.combo++;
      spawnHarvest(center.x, center.y, crop.fruitColor);
      spawnPop(center.x, center.y - 30, `+${value}c`, '#2e5d33');
      SFX.harvest(game.combo);
      logEvent('harvest', `${cropId} +${value}c`);
      game.message = `${crop.name} harvested for ${value} coins${cropId === seasonBonus() ? ' — season bonus!' : ''}.`;
      if (game.coins >= game.goal) {
        game.phase = 'won';
        SFX.win();
        showWin(game);
      }
    } else if (bed.cropId) {
      game.message = 'Not ripe yet — water it and end the day to help it grow.';
    } else {
      game.message = 'An empty bed. Pick a seed and plant it with the trowel.';
    }
  }
  updateHud(game);
}

function onEndDay() {
  if (game.phase !== 'play') return;
  unlockAudio();
  const rainWater = game.weather.waters;
  const report = endDayOnBeds(game.beds, CROPS, rainWater);
  report.harvested = 0;
  report.coins = 0;
  report.weeds = 0;
  // Overnight weeds: at most one new weed, on a seeded day.
  if (weedDay(runSeed, game.day)) {
    const empty = game.beds.map((b, i) => i).filter((i) => !game.beds[i].weed);
    if (empty.length > 0) {
      const pick = empty[(game.day * 7 + 3) % empty.length];
      game.beds[pick].weed = true;
      report.weeds = 1;
    }
  }
  const oldSeason = game.season.id;
  game.day++;
  game.combo = 0;
  game.season = seasonOf(game.day);
  game.weather = weatherForDay(runSeed, game.day);
  report.seasonChanged = game.season.id !== oldSeason;
  SFX.dayEnd();
  if (report.seasonChanged) SFX.season();
  logEvent('day', `ended d${game.day - 1} grew${report.grew} ripe${report.ripened}`);
  if (game.day > TOTAL_DAYS) {
    game.phase = 'won';
    showWin(game);
    updateHud(game);
    return;
  }
  game.phase = 'summary';
  updateHud(game);
  showDaySummary(game, report);
}

function onSummaryClosed() {
  game.phase = 'play';
  updateHud(game);
}

function onPlay() {
  game.phase = 'play';
  unlockAudio();
  startMusic();
  updateHud(game);
}

// ---- demo gardens for screenshots (deterministic, seeded) ----
function setBed(index, cropId, growth, moisture, weed = false) {
  const bed = game.beds[index];
  bed.cropId = cropId;
  bed.growth = growth;
  bed.moisture = moisture;
  bed.weed = weed;
}

function demoGarden(kind) {
  game.phase = 'play';
  if (kind === 'cover') {
    // Day 3, Spring: every growth stage on show, can in hand, full shelves.
    game.day = 3;
    game.coins = 86;
    game.earned = 46;
    game.seeds = { dawnpea: 3, emberTomato: 2, starberry: 2, lanternSquash: 1 };
    game.harvested = { dawnpea: 4, emberTomato: 2, starberry: 0, lanternSquash: 0 };
    game.totalHarvested = 6;
    setBed(0, 'dawnpea', 1, 90);
    setBed(1, 'emberTomato', 1.2, 70);
    setBed(2, 'starberry', 0.5, 85);
    setBed(3, 'lanternSquash', 1.4, 60);
    setBed(4, 'dawnpea', 0.4, 45);
    setBed(5, 'emberTomato', 2, 95);
    setBed(6, null, 0, 80);
    setBed(7, 'starberry', 2, 88);
    setBed(8, 'dawnpea', 0.8, 30);
    setBed(9, null, 0, 25, true);
    setBed(10, 'lanternSquash', 0.6, 55);
    setBed(11, 'emberTomato', 0.9, 65);
    game.tool = 'water';
    game.selectedSeed = 'emberTomato';
    game.message = 'Watering can in hand — click a bed to water it.';
    game.weather = weatherForDay(runSeed, 3);
    game.season = seasonOf(3);
  } else if (kind === 'planting') {
    // Day 1: fresh soil, a seed just tucked in, trowel in hand.
    game.day = 1;
    game.coins = 40;
    game.seeds = { dawnpea: 1, emberTomato: 1, starberry: 0, lanternSquash: 0 };
    setBed(0, 'dawnpea', 0, 90);
    setBed(5, 'emberTomato', 0, 70);
    game.tool = 'trowel';
    game.selectedSeed = 'dawnpea';
    game.message = 'Trowel ready — click an empty bed to plant Dawnpea.';
    game.weather = weatherForDay(runSeed, 1);
    game.season = seasonOf(1);
    const c = bedCenter(0);
    spawnPlant(c.x, c.y + 20);
  } else if (kind === 'harvest') {
    // Day 5: ripe beds everywhere, hand out, day summary on screen.
    game.day = 5;
    game.coins = 118;
    game.earned = 78;
    game.totalHarvested = 11;
    game.seeds = { dawnpea: 2, emberTomato: 1, starberry: 1, lanternSquash: 1 };
    game.harvested = { dawnpea: 6, emberTomato: 3, starberry: 2, lanternSquash: 0 };
    setBed(0, 'dawnpea', 1, 80);
    setBed(1, 'emberTomato', 2, 75);
    setBed(2, 'starberry', 2, 90);
    setBed(3, 'lanternSquash', 2.2, 60);
    setBed(4, 'dawnpea', 1, 50);
    setBed(5, 'emberTomato', 2, 85);
    setBed(6, 'starberry', 2, 95);
    setBed(7, null, 0, 70);
    setBed(8, 'dawnpea', 0.6, 40);
    setBed(9, 'lanternSquash', 3, 88);
    setBed(10, 'emberTomato', 1.5, 65);
    setBed(11, 'dawnpea', 1, 92);
    game.tool = 'hand';
    game.selectedSeed = 'dawnpea';
    game.message = 'Ripe crops glow gold — click them with the hand to harvest.';
    game.weather = weatherForDay(runSeed, 5);
    game.season = seasonOf(5);
    const c = bedCenter(5);
    spawnHarvest(c.x, c.y, CROPS.emberTomato.fruitColor);
    spawnPop(c.x, c.y - 30, '+14c', '#2e5d33');
  } else if (kind === 'season') {
    // Day 8, Summer begins: the calendar turns, the bonus crop changes.
    game.day = 8;
    game.coins = 104;
    game.earned = 64;
    game.totalHarvested = 9;
    game.seeds = { dawnpea: 2, emberTomato: 3, starberry: 1, lanternSquash: 1 };
    game.harvested = { dawnpea: 5, emberTomato: 2, starberry: 2, lanternSquash: 0 };
    setBed(0, 'emberTomato', 2, 85);
    setBed(1, 'emberTomato', 1.2, 70);
    setBed(2, 'starberry', 2, 60);
    setBed(3, 'lanternSquash', 2.4, 55);
    setBed(4, 'dawnpea', 1, 40);
    setBed(5, 'emberTomato', 0.5, 95);
    setBed(6, null, 0, 80);
    setBed(7, 'starberry', 1.1, 75);
    setBed(8, 'lanternSquash', 1.8, 65);
    setBed(9, 'dawnpea', 1, 50);
    setBed(10, 'emberTomato', 2, 90);
    setBed(11, null, 0, 30, true);
    game.tool = 'water';
    game.selectedSeed = 'emberTomato';
    game.message = 'Summer begins — Ember Tomato now pays double.';
    game.weather = weatherForDay(runSeed, 8);
    game.season = seasonOf(8);
  }
}

// ---- wiring ----
const canvas = document.getElementById('garden');
const ctx = canvas.getContext('2d');
const input = createInput(canvas, {
  onHover: () => {},
  onAction,
  onTool: selectTool,
  onEndDay,
  onSeedKey: (key) => {
    const cropId = CROP_ORDER[Number(key) - 1];
    if (cropId) selectSeed(cropId);
  },
  onEscape: () => {
    if (game.phase === 'summary') onSummaryClosed();
  },
});

game.onSeedRow = onSeedRow;
game.onSummaryClosed = onSummaryClosed;
game.onPlay = onPlay;
Object.defineProperty(game, 'toolHint', {
  get() {
    return TOOLS[game.tool].hint;
  },
});

// Buttons in the DOM panels.
document.getElementById('endDayBtn').addEventListener('click', () => {
  SFX.click();
  onEndDay();
});
for (const toolId of ['hand', 'water', 'trowel']) {
  document.getElementById(`tool-${toolId}`).addEventListener('click', () => selectTool(toolId));
}
const muteBtn = document.getElementById('muteBtn');
function paintMute() {
  muteBtn.textContent = isMuted() ? 'Muted' : 'Sound on';
  muteBtn.classList.toggle('muted', isMuted());
}
muteBtn.addEventListener('click', () => {
  unlockAudio();
  toggleMute();
  paintMute();
});
window.addEventListener('keydown', (event) => {
  if (event.key === 'm' || event.key === 'M') {
    unlockAudio();
    toggleMute();
    paintMute();
  }
});
window.addEventListener('pointerdown', unlockAudio, { passive: true });
window.addEventListener('keydown', unlockAudio, { passive: true });
paintMute();

// ---- canvas sizing (device pixels, letterboxed to the virtual garden) ----
function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(rect.width * dpr));
  canvas.height = Math.max(1, Math.round(rect.height * dpr));
}
// Setting canvas.width clears its bitmap, so a resize after the single
// screenshot render would blank the garden: repaint on every resize.
window.addEventListener('resize', () => {
  resizeCanvas();
  if (shotKind) render();
});

// ---- render + fixed-step loop ----
function render() {
  const w = canvas.width;
  const h = canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#6da34e';
  ctx.fillRect(0, 0, w, h);
  const scale = Math.min(w / 780, h / 620);
  const ox = (w - 780 * scale) / 2;
  const oy = (h - 620 * scale) / 2;
  ctx.setTransform(scale, 0, 0, scale, ox, oy);
  drawGarden(ctx, game, input, game.step);
}

function fixedStep() {
  game.step++;
  tickEffects();
}

let lastTime = 0;
let accumulator = 0;
const TIMESTEP = 1000 / 60;

function loop(now) {
  const frameTime = Math.min(now - lastTime, 250);
  lastTime = now;
  accumulator += frameTime;
  while (accumulator >= TIMESTEP) {
    fixedStep();
    accumulator -= TIMESTEP;
  }
  render();
  if (game.step % 30 === 0) updateHud(game);
  requestAnimationFrame(loop);
}

// ---- deterministic hooks for screenshots and tests ----
window.__SUNPATCH__ = {
  get state() {
    return {
      day: game.day,
      coins: game.coins,
      season: game.season.id,
      weather: game.weather.id,
      tool: game.tool,
      beds: game.beds.map((b) => ({ cropId: b.cropId, growth: b.growth, moisture: b.moisture, weed: b.weed })),
      simLog: [...game.simLog],
    };
  },
  endDay: onEndDay,
  act: onAction,
  selectTool,
  selectSeed,
  buySeed,
};

// ---- boot ----
resizeCanvas();
updateHud(game);
if (params.get('selftest')) {
  // Scripted playthrough for headless verification: plant, water, grow,
  // harvest, and buy — then report the state as JSON in #status.
  game.phase = 'play';
  const c0 = bedCenter(0);
  const c1 = bedCenter(1);
  selectSeed('dawnpea');
  onAction(c0.x, c0.y);
  selectTool('water');
  onAction(c0.x, c0.y);
  selectSeed('emberTomato');
  onAction(c1.x, c1.y);
  selectTool('water');
  onAction(c1.x, c1.y);
  onEndDay();
  onSummaryClosed();
  onEndDay();
  onSummaryClosed();
  selectTool('hand');
  onAction(c0.x, c0.y);
  buySeed('starberry');
  const state = window.__SUNPATCH__.state;
  document.getElementById('status').textContent = JSON.stringify({
    day: state.day,
    coins: state.coins,
    season: state.season,
    weather: state.weather,
    beds: state.beds.slice(0, 2),
    simLog: state.simLog,
  });
  render();
  window.__SUNPATCH__.ready = true;
} else if (shotKind) {
  // Screenshot mode: a fixed demo garden, a few fixed steps, one frame.
  demoGarden(shotKind);
  // Put the cursor over a bed so the tool in hand shows in the shot.
  const hoverBed = shotKind === 'planting' ? 1 : 5;
  const c = bedCenter(hoverBed);
  input.mouseX = c.x;
  input.mouseY = c.y - 10;
  input.mouseIn = true;
  for (let i = 0; i < 24; i++) fixedStep();
  updateHud(game);
  if (shotKind === 'harvest') {
    showDaySummary(game, { grew: 5, ripened: 3, harvested: 4, coins: 48, weeds: 1, seasonChanged: false });
  }
  render();
  window.__SUNPATCH__.ready = true;
} else {
  showTitle(game);
  requestAnimationFrame((now) => {
    lastTime = now;
    requestAnimationFrame(loop);
  });
}
