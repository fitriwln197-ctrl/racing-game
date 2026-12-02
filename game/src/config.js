// Lantern Drift GP — tuning constants for the whole game.
// One place for every number a designer would tweak: world size, track
// width, race length and the four cars' personalities.
export const WORLD = {
  width: 2600,
  height: 1800,
};

export const TRACK = {
  // Asphalt half-width in world units; the drivable ribbon is twice this.
  halfWidth: 59,
  // Grass beyond the asphalt before the barrier pushes a car back.
  runOff: 42,
  // How many samples the closed centreline is cut into.
  subdivisions: 32,
};

// The centreline control points of "Sirkuit Lampion Pasar Kunang".
// A lantern-shaped loop: a long main straight, a sweeping carousel on the
// right, a tight hairpin at the top and an S-chicane on the way home.
// Points run clockwise, starting mid-way along the start/finish straight
// so the grid behind the line sits on the straight, not in a corner.
export const TRACK_POINTS = [
  [1400, 980],
  [1850, 900],
  [2150, 700],
  [2300, 400],
  [2200, 150],
  [1800, 120],
  [1500, 180],
  [1300, 350],
  [1350, 650],
  [1100, 800],
  [850, 650],
  [650, 750],
  [450, 850],
  [400, 1000],
  [900, 1000],
];

export const RACE = {
  laps: 3,
  countdownSeconds: 3,
  // km/h shown for one world unit per second of forward speed.
  kmhPerUnit: 0.55,
};

// Four cars, four silhouettes and four personalities. Names are Indonesian
// night insects — original, no commercial brand anywhere.
export const CAR_DEFS = [
  {
    id: 'kunang',
    name: 'Kunang',
    color: '#ffd23f',
    dark: '#b8860b',
    accent: '#fff3b0',
    topSpeed: 560,
    accel: 430,
    grip: 8.2,
    driftGrip: 1.7,
    // Long tail + big rear wing.
    body: 'wing',
  },
  {
    id: 'capung',
    name: 'Capung',
    color: '#2dd4bf',
    dark: '#0f766e',
    accent: '#99f6e4',
    topSpeed: 578,
    accel: 398,
    grip: 7.6,
    driftGrip: 1.5,
    // Slim nose, small wing.
    body: 'dart',
  },
  {
    id: 'kumbang',
    name: 'Kumbang',
    color: '#f472b6',
    dark: '#9d174d',
    accent: '#fbcfe8',
    topSpeed: 532,
    accel: 472,
    grip: 8.6,
    driftGrip: 1.9,
    // Wide, square shoulders.
    body: 'box',
  },
  {
    id: 'laron',
    name: 'Laron',
    color: '#fb923c',
    dark: '#9a3412',
    accent: '#fed7aa',
    topSpeed: 552,
    accel: 442,
    grip: 8.0,
    driftGrip: 2.3,
    // Rounded, drift-happy.
    body: 'round',
  },
];

export const PLAYER_CAR_INDEX = 0;

export const BOOST = {
  // Drift builds this much meter per second.
  chargePerSecond: 34,
  // One boost burst costs this much meter.
  cost: 50,
  // Seconds a burst lasts.
  duration: 1.2,
  // Extra acceleration while boosting.
  extraAccel: 320,
};

export const CAMERA = {
  zoomNear: 0.88,
  zoomFar: 0.7,
  lookAhead: 0.22,
};
