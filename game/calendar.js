// calendar.js — the season's calendar: four seasons of seven days,
// the weather each day brings, and the crop each season rewards.
// Water and soil carry between days, so the calendar is the long game:
// plant now, or wait for the season that doubles your crop.

import { streamFor } from './rng.js';

export const SEASONS = [
  { id: 'spring', name: 'Spring', bonusCrop: 'starberry', sky: '#bfe3a8', accent: '#e58fb1' },
  { id: 'summer', name: 'Summer', bonusCrop: 'emberTomato', sky: '#ffe9a8', accent: '#e2492f' },
  { id: 'autumn', name: 'Autumn', bonusCrop: 'lanternSquash', sky: '#f6cf9a', accent: '#d98a2b' },
  { id: 'winter', name: 'Winter', bonusCrop: 'dawnpea', sky: '#cfe4ef', accent: '#5b8fb0' },
];

export const DAYS_PER_SEASON = 7;
export const TOTAL_DAYS = SEASONS.length * DAYS_PER_SEASON;

export function seasonOf(day) {
  return SEASONS[Math.floor((day - 1) / DAYS_PER_SEASON) % SEASONS.length];
}

export function dayInSeason(day) {
  return ((day - 1) % DAYS_PER_SEASON) + 1;
}

export function seasonBonusCrop(day) {
  return seasonOf(day).bonusCrop;
}

// Weather is drawn from a stream seeded by the run seed and the day, so
// the forecast is identical on every replay of the same seed.
export function weatherForDay(runSeed, day) {
  const rnd = streamFor(runSeed, 1000 + day);
  const roll = rnd();
  if (roll < 0.22) return { id: 'rain', name: 'Rain', label: 'beds watered free', waters: 45 };
  if (roll < 0.5) return { id: 'cloud', name: 'Cloudy', label: 'soil holds its damp', waters: 0 };
  return { id: 'sun', name: 'Sunny', label: 'soil dries fast', waters: 0 };
}

// Which days of the current season already carry a weed forecast. Kept
// tiny: at most one new weed a day, and only on some days.
export function weedDay(runSeed, day) {
  const rnd = streamFor(runSeed, 5000 + day);
  return rnd() < 0.3;
}

// All 28 calendar cells for the sidebar: season, day number, whether it
// is today, and whether it is already past.
export function calendarCells(day) {
  const cells = [];
  for (let s = 0; s < SEASONS.length; s++) {
    for (let d = 1; d <= DAYS_PER_SEASON; d++) {
      const n = s * DAYS_PER_SEASON + d;
      cells.push({
        season: SEASONS[s],
        day: n,
        isToday: n === day,
        isPast: n < day,
        isBonusDay: d === DAYS_PER_SEASON,
      });
    }
  }
  return cells;
}
