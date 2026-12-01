// soil.js — the garden beds: planting, watering, weeds, and what a
// night does to soil. Moisture carries between days: water today and
// the bed is still damp tomorrow; let it dry and growth slows.

import { growthForDay, isRipe } from './crops.js';

export const BED_ROWS = 3;
export const BED_COLS = 4;
export const BED_COUNT = BED_ROWS * BED_COLS;

// A bed: one crop (or none), growth points, moisture 0-100, and a weed.
export function emptyBed() {
  return { cropId: null, growth: 0, moisture: 55, weed: false };
}

export function newGarden() {
  const beds = [];
  for (let i = 0; i < BED_COUNT; i++) beds.push(emptyBed());
  return beds;
}

export function plantBed(bed, cropId) {
  if (bed.cropId) return false;
  bed.cropId = cropId;
  bed.growth = 0;
  return true;
}

export function waterBed(bed) {
  bed.moisture = 100;
}

// Pull a weed out of a bed. Returns true when there was one to pull.
export function pullWeed(bed) {
  if (!bed.weed) return false;
  bed.weed = false;
  return true;
}

// Harvest a ripe bed: clears it and returns the crop id, or null.
export function harvestBed(bed) {
  if (!bed.cropId) return null;
  const cropId = bed.cropId;
  bed.cropId = null;
  bed.growth = 0;
  return cropId;
}

// What one night does: crops grow by the day's moisture, soil dries,
// rain tops the beds up again. Returns a small report for the day summary.
export function endDayOnBeds(beds, crops, rainWater) {
  const report = { grew: 0, ripened: 0, driedOut: 0 };
  for (const bed of beds) {
    if (rainWater > 0) bed.moisture = Math.min(100, bed.moisture + rainWater);
    if (bed.cropId) {
      const crop = crops[bed.cropId];
      const wasRipe = isRipe(crop, bed.growth);
      bed.growth += growthForDay(bed.moisture, bed.weed);
      if (!wasRipe && isRipe(crop, bed.growth)) report.ripened++;
      if (bed.growth > 0) report.grew++;
    }
    bed.moisture = Math.max(0, bed.moisture - 35);
    if (bed.moisture < 40 && bed.cropId) report.driedOut++;
  }
  return report;
}

// A bed's soil colour by moisture: dark damp earth down to pale dry dust.
export function soilShade(moisture) {
  if (moisture >= 75) return '#5d3a22';
  if (moisture >= 40) return '#7a4a2b';
  return '#9a6b45';
}
