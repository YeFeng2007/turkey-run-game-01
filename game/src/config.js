// Gobble Dash — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// fit the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundTop: 380, groundBottom: 700 };

// Three running lanes; a lane value is the y of the turkey's feet.
export const LANES = [450, 540, 630];

export const STEP = 1 / 60;

export const TURKEY = {
  x: 230,
  minX: 170,
  maxX: 330,
  width: 84,
  height: 92,
  laneMove: 720, // px per second while switching lanes
  nudge: 260, // px per second while holding left/right
  jumpVelocity: 700,
  gravity: 1750,
  maxJumpRise: 140,
};

export const FARMER = {
  startX: 30,
  catchGap: 46, // caught when the farmer gets this close behind the turkey
  lungeOnHit: 48, // how far he leaps forward each time the turkey is hit
  dashPushback: 95, // how far a dash shoves him back
  hidePushback: 55, // how far hiding in a haystack sets him back
  baseGain: 14, // px per second he gains on the turkey while it just runs
  gainPerStage: 4,
};

export const RUN = {
  startSpeed: 300, // world px per second scrolling past
  speedPerStage: 34,
  dashSpeed: 1.65, // multiplier while dashing
  dashTime: 1.15,
  dashCooldown: 3.0,
  metresPerPx: 1 / 12, // 12 px of scrolling = 1 metre of escape
  escapeMetres: 1200, // reach the forest gate at this distance
  stageLength: 400, // metres per stage: farmyard, barn, kitchen
};

export const LIVES = 3;

export const OBSTACLE = {
  fenceWidth: 52,
  fenceHeight: 62,
  ovenWidth: 98,
  ovenHeight: 152,
  knifeFlyWidth: 64,
  knifeFlyHeight: 20,
  fallingWidth: 34,
  fallingHeight: 78,
  fallSpeed: 620,
  spawnGap: 0.92, // seconds between spawn waves at stage 1
  gapPerStage: 0.13,
  minGap: 0.5,
};

export const PICKUP = {
  cornPoints: 10,
  pumpkinPoints: 25,
  size: 30,
};

export const POOL_SIZE = 72;

export const STAGES = [
  { name: 'FARMYARD', sky: '#f7b733', skyTop: '#ffd98a', ground: '#c98f3d', track: '#a9712c', accent: '#7a4a1f' },
  { name: 'BARN', sky: '#e08a3c', skyTop: '#f2b25c', ground: '#8a5a2b', track: '#6e4520', accent: '#5d3a1a' },
  { name: 'KITCHEN', sky: '#c65a3a', skyTop: '#e07a4a', ground: '#7a3b2e', track: '#5d2c22', accent: '#e8a33c' },
];

export const PALETTE = {
  backdrop: '#241708',
  turkeyBody: '#8a5230',
  turkeyDark: '#6b3d20',
  turkeyBelly: '#c98d5a',
  tail: ['#b34724', '#d2691e', '#e8a33c', '#8a5a2b', '#c65a3a'],
  head: '#f2e3c9',
  beak: '#e8a33c',
  wattle: '#e5534b',
  eye: '#241708',
  farmerShirt: '#c0392b',
  farmerOveralls: '#3a5a8a',
  farmerSkin: '#e8b98a',
  farmerHat: '#d9b23c',
  ovenBody: '#3c3c46',
  ovenDoor: '#ff7a1a',
  ovenGlow: '#ffb347',
  knifeBlade: '#dfe5ec',
  knifeHandle: '#7a4a26',
  corn: '#f2c94c',
  cornHusk: '#5a8a3c',
  pumpkin: '#e8722a',
  feather: '#ffd94c',
  hay: '#e8c33c',
  panel: 'rgba(32, 18, 6, 0.92)',
  panelEdge: '#e8a33c',
  text: '#fff6e0',
  muted: '#e8c98a',
  danger: '#ff5347',
  good: '#7ddc7d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'gobble-dash.best';
