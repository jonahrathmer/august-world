// Global constants for August Republic
export const N = 128;            // map is N x N tiles
export const LAND_H = 0.25;      // flat land height (world units)
export const WATER_H = 0.0;      // sea level
export const CHUNK = 16;         // render chunk size in tiles

export const T = { WATER: 0, SAND: 1, GRASS: 2, FOREST: 3, MOUNTAIN: 4 };
export const Z = { NONE: 0, R: 1, C: 2, I: 3 };
export const ZONE_NAMES = ['None', 'Residential', 'Commercial', 'Industrial'];

export const DAYS_PER_MONTH = 30;
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const START_YEAR = 2027;

// real seconds per game day at speed 1
export const SEC_PER_DAY = 0.8;
// real seconds for a full visual day/night cycle at speed 1
export const SEC_PER_VISUAL_DAY = 240;

export const CURRENCY = '₳'; // August Coin

export const idx = (x, y) => y * N + x;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
