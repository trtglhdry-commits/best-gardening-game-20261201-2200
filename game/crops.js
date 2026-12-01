// crops.js — every crop Sunpatch Garden grows: its cost, its schedule,
// its value, and how it looks at each of its four growth stages.
// The depth of the game lives here: fast, mid and slow crops pay off on
// different schedules, and one crop each season earns a bonus.

export const GROWTH_STAGES = ['seed', 'sprout', 'growing', 'ripe'];

export const CROPS = {
  dawnpea: {
    id: 'dawnpea',
    name: 'Dawnpea',
    blurb: 'Fast and friendly. Ready tomorrow.',
    daysToRipe: 1,
    seedCost: 2,
    sellValue: 5,
    seedColor: '#7fae5a',
    leafColor: '#5da244',
    fruitColor: '#8fd14f',
    fruitShape: 'pod',
    key: '1',
  },
  emberTomato: {
    id: 'emberTomato',
    name: 'Ember Tomato',
    blurb: 'A steady two-day bush, heavy with red fruit.',
    daysToRipe: 2,
    seedCost: 5,
    sellValue: 14,
    seedColor: '#c96a4a',
    leafColor: '#3f7d3a',
    fruitColor: '#e2492f',
    fruitShape: 'round',
    key: '2',
  },
  starberry: {
    id: 'starberry',
    name: 'Starberry',
    blurb: 'Sweet star fruit. Spring loves it most.',
    daysToRipe: 2,
    seedCost: 8,
    sellValue: 22,
    seedColor: '#b678c9',
    leafColor: '#4a7d5a',
    fruitColor: '#c05fd0',
    fruitShape: 'star',
    key: '3',
  },
  lanternSquash: {
    id: 'lanternSquash',
    name: 'Lantern Squash',
    blurb: 'Slow and grand. Three days to a golden prize.',
    daysToRipe: 3,
    seedCost: 9,
    sellValue: 30,
    seedColor: '#d98a2b',
    leafColor: '#2f6b34',
    fruitColor: '#f2a541',
    fruitShape: 'squash',
    key: '4',
  },
};

export const CROP_ORDER = ['dawnpea', 'emberTomato', 'starberry', 'lanternSquash'];

// Growth points a crop earns per day: watered soil grows a full day,
// dry soil only half a day, a weed in the bed stops growth outright.
export function growthForDay(moisture, weeded) {
  if (weeded) return 0;
  if (moisture >= 40) return 1;
  return 0.5;
}

// Stage index (0-3) from growth points earned so far.
export function stageOf(crop, growth) {
  const span = crop.daysToRipe;
  if (growth <= 0) return 0;
  if (growth < span * 0.45) return 1;
  if (growth < span) return 2;
  return 3;
}

export function isRipe(crop, growth) {
  return growth >= crop.daysToRipe;
}

// Coins a harvest pays, with the season bonus applied.
export function harvestValue(crop, seasonBonusId) {
  return crop.id === seasonBonusId ? crop.sellValue * 2 : crop.sellValue;
}
