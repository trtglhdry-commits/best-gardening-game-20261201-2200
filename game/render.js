// render.js — everything Sunpatch Garden shows: the canvas garden
// (beds, crops at four growth stages, weeds, particles, the tool in
// hand) and the DOM panels around it (seed and harvest inventories,
// the season calendar, the day summary). One file, one job: presentation.

import { CROPS, GROWTH_STAGES, stageOf, isRipe } from './crops.js';
import { soilShade } from './soil.js';
import { VIEW_W, VIEW_H } from './input.js';
import { calendarCells, dayInSeason } from './calendar.js';

// Bed geometry in the virtual garden (780 x 620).
export const BED_W = 160;
export const BED_H = 128;
export const GAP_X = 18;
export const GAP_Y = 16;
export const ORIGIN_X = 43;
export const ORIGIN_Y = 58;

// Which bed, if any, sits under a virtual point. -1 when none.
export function bedAt(x, y) {
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const bx = ORIGIN_X + col * (BED_W + GAP_X);
      const by = ORIGIN_Y + row * (BED_H + GAP_Y);
      if (x >= bx && x <= bx + BED_W && y >= by && y <= by + BED_H) {
        return row * 4 + col;
      }
    }
  }
  return -1;
}

function bedCenter(index) {
  const row = Math.floor(index / 4);
  const col = index % 4;
  return {
    x: ORIGIN_X + col * (BED_W + GAP_X) + BED_W / 2,
    y: ORIGIN_Y + row * (BED_H + GAP_Y) + BED_H / 2,
  };
}

// ---- particles and pop numbers (pooled, fixed-step driven) ----
const particles = [];
const pops = [];

export function spawnWater(x, y) {
  for (let i = 0; i < 14; i++) {
    particles.push({
      x: x - 14 + i * 2.2, y: y - 18, vx: (i % 3 - 1) * 12, vy: 90 + (i % 5) * 14,
      life: 22, maxLife: 22, size: 2.5, color: '#4aa3d8', kind: 'drop',
    });
  }
}

export function spawnPlant(x, y) {
  for (let i = 0; i < 10; i++) {
    particles.push({
      x, y: y - 6, vx: (i - 5) * 9, vy: -30 - (i % 4) * 10,
      life: 20, maxLife: 20, size: 3, color: '#7a4a2b', kind: 'dot',
    });
  }
}

export function spawnHarvest(x, y, color) {
  for (let i = 0; i < 16; i++) {
    particles.push({
      x, y: y - 10, vx: (i - 8) * 11, vy: -55 - (i % 5) * 12,
      life: 26, maxLife: 26, size: 3.5, color: color || '#f2c14e', kind: 'dot',
    });
  }
}

export function spawnPop(x, y, text, color) {
  pops.push({ x, y, text, color: color || '#2e5d33', life: 50, maxLife: 50 });
}

export function tickEffects() {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx / 60;
    p.y += p.vy / 60;
    if (p.kind === 'dot') p.vy += 3.2;
    p.life--;
    if (p.life <= 0) particles.splice(i, 1);
  }
  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i];
    p.y -= 0.7;
    p.life--;
    if (p.life <= 0) pops.splice(i, 1);
  }
  if (particles.length > 220) particles.splice(0, particles.length - 220);
}

// ---- crop drawing: one plant, recognisable at every stage ----
function drawLeaf(ctx, x, y, len, angle, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, -len / 2, len * 0.28, len / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFruit(ctx, crop, x, y, size) {
  ctx.fillStyle = crop.fruitColor;
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 1;
  if (crop.fruitShape === 'pod') {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.5);
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 0.9, size * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (crop.fruitShape === 'star') {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? size : size * 0.45;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (crop.fruitShape === 'squash') {
    ctx.beginPath();
    ctx.ellipse(x, y, size * 1.15, size * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y - size * 0.8);
    ctx.quadraticCurveTo(x + 3, y - size * 1.3, x + 7, y - size * 1.2);
    ctx.strokeStyle = '#2f6b34';
    ctx.lineWidth = 2;
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.arc(x - size * 0.3, y - size * 0.3, size * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCrop(ctx, crop, stage, cx, cy, step) {
  const sway = Math.sin((step + cx) / 28) * 0.04;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1.35, 1.35);
  ctx.rotate(sway);
  if (stage === 0) {
    // A fresh seed: a soil mound and two tiny leaves.
    ctx.fillStyle = '#4a2c17';
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    drawLeaf(ctx, -3, -2, 9, -0.6, crop.leafColor);
    drawLeaf(ctx, 3, -2, 9, 0.6, crop.leafColor);
  } else if (stage === 1) {
    ctx.strokeStyle = crop.leafColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.quadraticCurveTo(2, -12, 0, -20);
    ctx.stroke();
    drawLeaf(ctx, 0, -12, 14, -0.9, crop.leafColor);
    drawLeaf(ctx, 0, -12, 14, 0.9, crop.leafColor);
    drawLeaf(ctx, 0, -20, 11, -0.3, crop.leafColor);
    drawLeaf(ctx, 0, -20, 11, 0.3, crop.leafColor);
  } else if (stage === 2) {
    ctx.strokeStyle = crop.leafColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.quadraticCurveTo(-3, -16, 0, -34);
    ctx.stroke();
    drawLeaf(ctx, 0, -14, 18, -1.0, crop.leafColor);
    drawLeaf(ctx, 0, -14, 18, 1.0, crop.leafColor);
    drawLeaf(ctx, 0, -26, 16, -0.5, crop.leafColor);
    drawLeaf(ctx, 0, -26, 16, 0.5, crop.leafColor);
    drawLeaf(ctx, 0, -34, 13, 0, crop.leafColor);
    // Buds: the fruit colour, still small and pale.
    ctx.fillStyle = crop.fruitColor;
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.arc(-10, -22, 3.5, 0, Math.PI * 2);
    ctx.arc(11, -24, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  } else {
    // Ripe: full plant, fruit on show, a soft glow so ripe beds pop.
    ctx.fillStyle = 'rgba(242,193,78,0.22)';
    ctx.beginPath();
    ctx.arc(0, -16, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = crop.leafColor;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.quadraticCurveTo(-4, -18, 0, -40);
    ctx.stroke();
    drawLeaf(ctx, 0, -16, 22, -1.1, crop.leafColor);
    drawLeaf(ctx, 0, -16, 22, 1.1, crop.leafColor);
    drawLeaf(ctx, 0, -30, 19, -0.6, crop.leafColor);
    drawLeaf(ctx, 0, -30, 19, 0.6, crop.leafColor);
    drawLeaf(ctx, 0, -40, 15, 0, crop.leafColor);
    const fruitY = crop.fruitShape === 'squash' ? 2 : -18;
    drawFruit(ctx, crop, -14, fruitY, 8);
    drawFruit(ctx, crop, 13, fruitY - 4, 8);
    drawFruit(ctx, crop, 0, fruitY - 12, 7);
  }
  ctx.restore();
}

function drawWeed(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#3d5a2a';
  ctx.lineWidth = 3;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(i * 8, -14, i * 12, -22);
    ctx.stroke();
  }
  ctx.fillStyle = '#8a6fc9';
  ctx.beginPath();
  ctx.arc(0, -24, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---- the tool in hand, drawn at the cursor ----
function drawTool(ctx, tool, x, y, step) {
  ctx.save();
  ctx.translate(x, y);
  if (tool === 'water') {
    const bob = Math.sin(step / 10) * 1.5;
    ctx.translate(0, bob);
    ctx.rotate(-0.25);
    // Can body
    ctx.fillStyle = '#4a90c2';
    ctx.beginPath();
    ctx.roundRect(-16, -12, 30, 26, 5);
    ctx.fill();
    ctx.strokeStyle = '#2c5d7d';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Spout
    ctx.strokeStyle = '#2c5d7d';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(12, -6);
    ctx.lineTo(26, -16);
    ctx.stroke();
    // Rose head
    ctx.fillStyle = '#2c5d7d';
    ctx.beginPath();
    ctx.arc(28, -18, 5, 0, Math.PI * 2);
    ctx.fill();
    // Handle
    ctx.strokeStyle = '#2c5d7d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-18, 1, 8, Math.PI * 0.6, Math.PI * 1.5);
    ctx.stroke();
    // Falling droplets under the rose
    ctx.fillStyle = '#4aa3d8';
    for (let i = 0; i < 3; i++) {
      const dy = ((step * 2 + i * 9) % 26);
      ctx.globalAlpha = 1 - dy / 26;
      ctx.beginPath();
      ctx.arc(28 + (i - 1) * 4, -10 + dy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (tool === 'trowel') {
    ctx.rotate(0.5);
    ctx.fillStyle = '#8a8f96';
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(10, 14);
    ctx.lineTo(-10, 14);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#5a5f66';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#a8642f';
    ctx.fillRect(-3, -22, 6, 18);
  } else {
    // Hand: a soft glove mitt, palm open.
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c98f5f';
    ctx.lineWidth = 2;
    ctx.stroke();
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.arc(i * 7, -11, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

// ---- the canvas garden ----
export function drawGarden(ctx, game, input, step) {
  const season = game.season;
  // Grass: a warm green field with a soft vignette.
  const grass = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grass.addColorStop(0, '#8fbf6f');
  grass.addColorStop(1, '#6da34e');
  ctx.fillStyle = grass;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Mown stripes for a tended-garden feel.
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(0, i * 124 + 40, VIEW_W, 62);
  }
  // Season tint, very light so beds stay the hero.
  ctx.fillStyle = season.sky;
  ctx.globalAlpha = 0.1;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.globalAlpha = 1;

  // A low wooden fence along the bottom edge.
  ctx.fillStyle = '#a97c50';
  ctx.fillRect(0, VIEW_H - 34, VIEW_W, 6);
  for (let x = 20; x < VIEW_W; x += 64) {
    ctx.fillRect(x, VIEW_H - 52, 10, 52);
  }
  ctx.fillStyle = '#8a5f3c';
  ctx.fillRect(0, VIEW_H - 22, VIEW_W, 4);

  const hovered = input.mouseIn ? bedAt(input.mouseX, input.mouseY) : -1;
  for (let i = 0; i < game.beds.length; i++) {
    const row = Math.floor(i / 4);
    const col = i % 4;
    const bx = ORIGIN_X + col * (BED_W + GAP_X);
    const by = ORIGIN_Y + row * (BED_H + GAP_Y);
    const bed = game.beds[i];
    const center = bedCenter(i);

    // Soil mound with a rounded edge and a darker rim.
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.roundRect(bx + 3, by + 5, BED_W, BED_H, 12);
    ctx.fill();
    ctx.fillStyle = soilShade(bed.moisture);
    ctx.beginPath();
    ctx.roundRect(bx, by, BED_W, BED_H, 12);
    ctx.fill();
    // Furrows.
    ctx.strokeStyle = 'rgba(0,0,0,0.14)';
    ctx.lineWidth = 2;
    for (let f = 1; f <= 3; f++) {
      ctx.beginPath();
      ctx.moveTo(bx + 10, by + (f * BED_H) / 4);
      ctx.lineTo(bx + BED_W - 10, by + (f * BED_H) / 4);
      ctx.stroke();
    }
    // Hover ring.
    if (i === hovered) {
      ctx.strokeStyle = '#fff8e0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(bx - 3, by - 3, BED_W + 6, BED_H + 6, 14);
      ctx.stroke();
    }
    // Moisture bar along the bed's foot.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(bx + 12, by + BED_H - 14, BED_W - 24, 6);
    ctx.fillStyle = bed.moisture >= 40 ? '#4aa3d8' : '#d98a2b';
    ctx.fillRect(bx + 12, by + BED_H - 14, (BED_W - 24) * (bed.moisture / 100), 6);

    // The crop itself, or a ghost preview of the selected seed.
    if (bed.cropId) {
      const crop = CROPS[bed.cropId];
      const stage = stageOf(crop, bed.growth);
      drawCrop(ctx, crop, stage, center.x, center.y + 26, step);
      if (isRipe(crop, bed.growth)) {
        // A gold pill so READY reads over dark soil at any size.
        ctx.fillStyle = '#f2c14e';
        ctx.beginPath();
        ctx.roundRect(center.x - 30, by + 8, 60, 20, 10);
        ctx.fill();
        ctx.fillStyle = '#3a2a00';
        ctx.font = 'bold 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('READY', center.x, by + 22);
      }
    } else if (i === hovered && game.tool === 'trowel') {
      const crop = CROPS[game.selectedSeed];
      ctx.globalAlpha = 0.55;
      drawCrop(ctx, crop, 0, center.x, center.y + 26, step);
      ctx.globalAlpha = 1;
    }
    if (bed.weed) drawWeed(ctx, bx + BED_W - 24, by + BED_H - 26);
  }

  // Particles and pop numbers.
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const p of pops) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;

  // Rain streaks on rainy days, driven by the step counter.
  if (game.weather.id === 'rain') {
    ctx.strokeStyle = 'rgba(180,210,235,0.55)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 40; i++) {
      const rx = ((i * 173 + step * 7) % (VIEW_W + 40)) - 20;
      const ry = ((i * 97 + step * 13) % (VIEW_H + 40)) - 20;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 4, ry + 12);
      ctx.stroke();
    }
  }

  // The tool in hand follows the cursor.
  if (input.mouseIn) {
    drawTool(ctx, game.tool, input.mouseX, input.mouseY - 6, step);
  }
}

// ---- the DOM panels ----
function el(id) {
  return document.getElementById(id);
}

export function updateHud(game) {
  const season = game.season;
  el('dayLabel').textContent = `Day ${game.day} of 28`;
  el('seasonLabel').innerHTML = `<span class="season-dot" style="background:${season.accent}"></span>${season.name} · Day ${dayInSeason(game.day)} of 7`;
  el('coinsLabel').textContent = `${game.coins} coins`;
  el('weatherLabel').textContent = `${game.weather.name} — ${game.weather.label}`;
  el('goalLabel').textContent = `Goal: ${game.goal} coins by Day 28 · earned ${game.earned} so far`;
  el('messageLine').textContent = game.message;

  // Tools.
  for (const toolId of ['hand', 'water', 'trowel']) {
    const btn = el(`tool-${toolId}`);
    btn.classList.toggle('active', game.tool === toolId);
  }
  el('hintLine').textContent = game.toolHint;

  // Seed inventory: name, owned count, price, bonus star.
  const seedList = el('seedList');
  seedList.innerHTML = '';
  for (const cropId of ['dawnpea', 'emberTomato', 'starberry', 'lanternSquash']) {
    const crop = CROPS[cropId];
    const owned = game.seeds[cropId] || 0;
    const isBonus = cropId === season.bonusCrop;
    const row = document.createElement('button');
    row.className = 'seed-row' + (game.selectedSeed === cropId ? ' selected' : '');
    row.dataset.crop = cropId;
    row.innerHTML = `<span class="seed-dot" style="background:${crop.fruitColor}"></span>` +
      `<span class="seed-name">${crop.name}${isBonus ? ' ★' : ''}</span>` +
      `<span class="seed-meta">${crop.daysToRipe}d · ${crop.sellValue}c${isBonus ? ' ×2' : ''}</span>` +
      `<span class="seed-count">×${owned}</span>` +
      `<span class="seed-buy">Buy ${crop.seedCost}c</span>`;
    row.addEventListener('click', () => game.onSeedRow(cropId));
    seedList.appendChild(row);
  }

  // Harvest inventory: what the basket holds and what it is worth.
  const harvestList = el('harvestList');
  harvestList.innerHTML = '';
  let anyHarvest = false;
  for (const cropId of ['dawnpea', 'emberTomato', 'starberry', 'lanternSquash']) {
    const n = game.harvested[cropId] || 0;
    if (n === 0) continue;
    anyHarvest = true;
    const crop = CROPS[cropId];
    const row = document.createElement('div');
    row.className = 'harvest-row';
    row.innerHTML = `<span class="seed-dot" style="background:${crop.fruitColor}"></span>` +
      `<span class="seed-name">${crop.name}</span><span class="seed-count">×${n}</span>`;
    harvestList.appendChild(row);
  }
  if (!anyHarvest) {
    harvestList.innerHTML = '<div class="empty-note">Nothing harvested yet — ripe crops pay here.</div>';
  }

  // Season calendar: 28 cells, four seasons, today ringed.
  const cal = el('calendarGrid');
  cal.innerHTML = '';
  for (const cell of calendarCells(game.day)) {
    const div = document.createElement('div');
    div.className = 'cal-cell' + (cell.isToday ? ' today' : '') + (cell.isPast ? ' past' : '');
    div.style.background = cell.season.accent;
    div.textContent = cell.day;
    div.title = `${cell.season.name} Day ${dayInSeason(cell.day)}`;
    cal.appendChild(div);
  }
  el('bonusLine').innerHTML = `Season bonus: <b>${CROPS[season.bonusCrop].name}</b> pays double in ${season.name}.`;
}

export function showDaySummary(game, report) {
  const overlay = el('daySummary');
  const lines = [];
  lines.push(`<h2>Day ${game.day - 1} ends</h2>`);
  lines.push(`<p>${report.grew} crop${report.grew === 1 ? '' : 's'} grew · ${report.ripened} ripened · ${report.harvested} harvested for ${report.coins} coins</p>`);
  if (report.weeds > 0) lines.push(`<p>${report.weeds} weed${report.weeds === 1 ? '' : 's'} sprouted overnight — pull them to let beds grow.</p>`);
  if (report.seasonChanged) lines.push(`<p class="season-turn">A new season begins: <b>${game.season.name}</b>. Bonus crop is now <b>${CROPS[game.season.bonusCrop].name}</b> (double value).</p>`);
  lines.push(`<p class="summary-weather">Tomorrow: ${game.weather.name} — ${game.weather.label}</p>`);
  lines.push(`<p class="summary-coins">Coins: ${game.coins} · Goal: ${game.goal} by Day 28</p>`);
  overlay.innerHTML = lines.join('') + '<button id="summaryOk">Keep gardening</button>';
  overlay.classList.add('show');
  el('summaryOk').addEventListener('click', () => {
    overlay.classList.remove('show');
    game.onSummaryClosed();
  });
}

export function hideDaySummary() {
  el('daySummary').classList.remove('show');
}

export function showWin(game) {
  const overlay = el('daySummary');
  overlay.innerHTML = `<h2>The garden blooms!</h2>` +
    `<p>You reached <b>${game.coins} coins</b> — the ${game.goal}-coin goal, met on Day ${game.day}.</p>` +
    `<p>Harvested ${game.totalHarvested} crops across ${game.day} days. The garden is yours.</p>` +
    `<button id="summaryOk">Keep playing</button>`;
  overlay.classList.add('show');
  el('summaryOk').addEventListener('click', () => {
    overlay.classList.remove('show');
    game.onSummaryClosed();
  });
}

export function showTitle(game) {
  const overlay = el('titleScreen');
  overlay.innerHTML = `<h1>Sunpatch Garden</h1>` +
    `<p class="tagline">Plant, water, harvest — and outsmart the seasons.</p>` +
    `<p class="howto">Buy seeds, plant them with the trowel, keep the soil wet, and harvest when crops turn gold. ` +
    `Each season doubles one crop: plant for the season, not just for today. Reach ${game.goal} coins by Day 28.</p>` +
    `<button id="playBtn">Start gardening</button>` +
    `<p class="controls-line">Click a bed to work it · Keys 1–4 seeds · H hand · W watering can · T trowel · Space end day · M mute</p>`;
  overlay.classList.add('show');
  el('playBtn').addEventListener('click', () => {
    overlay.classList.remove('show');
    game.onPlay();
  });
}
