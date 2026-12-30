// Buildings, and the kinds of place a car can be sent to. Where they stand is part
// of each map, in maps.js.

const SCALE = 0.7;                      // Kenney's city kits are a little large beside these vehicles
const DEEP = 0.2;                       // half the length of a driveway model

// half the width and depth of each model, before scaling
const SIZES = {
  'homes/building-type-a': [0.65, 0.51],
  'homes/building-type-b': [0.91, 0.57],
  'homes/building-type-c': [0.64, 0.51],
  'homes/building-type-e': [0.65, 0.51],
  'homes/building-type-g': [0.73, 0.59],
  'homes/building-type-h': [0.65, 0.46],
  'homes/building-type-i': [0.64, 0.51],
  'homes/building-type-k': [0.46, 0.51],
  'homes/building-type-m': [0.71, 0.71],
  'homes/building-type-r': [0.51, 0.51],
  'homes/building-type-s': [0.7, 0.54],
  'homes/building-type-u': [0.71, 0.54],
  'city/building-a': [0.44, 0.47],
  'city/building-c': [0.44, 0.55],
  'city/building-d': [0.42, 0.45],
  'city/building-e': [0.82, 0.5],
  'city/building-f': [0.42, 0.52],
  'city/building-h': [0.44, 0.5],
  'city/building-i': [0.62, 0.65],
  'city/building-skyscraper-a': [0.68, 0.68],
  'city/building-skyscraper-c': [0.64, 0.69],
  'city/building-skyscraper-e': [0.65, 0.62],
  'made/lighthouse': [0.4, 0.4],
  'made/grandstand': [0.95, 0.4],
  'industry/building-a': [1.04, 0.62],
  'industry/building-g': [0.84, 0.64],
  'industry/building-k': [0.65, 0.46],
  'industry/building-m': [0.66, 0.85],
  'industry/building-p': [0.84, 0.5],
  'industry/building-r': [1.24, 0.64],
  'industry/building-s': [1.07, 0.46],
  'industry/building-t': [0.86, 0.7],
  'industry/chimney-basic': [0.1, 0.1],
  'industry/chimney-large': [0.54, 0.54],
  'industry/chimney-medium': [0.23, 0.23],
  'industry/chimney-small': [0.15, 0.15],
  'industry/detail-tank': [0.43, 0.26],
  'industry/detail-tank-large': [0.76, 0.9],
  'industry/solar-panel-landscape-group': [0.76, 0.45],
  'industry/water-tower': [0.46, 0.45],
  'industry/windmill': [0.33, 0.57],
};

const facing = (degrees) => [Math.round(Math.sin((degrees * Math.PI) / 180)), Math.round(Math.cos((degrees * Math.PI) / 180))];

/** How far the front of a building is from its middle. */
export const depthOf = (model) => SIZES[model][1] * SCALE;

/** { model, x, z, degrees, scale, roof, box: [x0, z0, x1, z1] } for a building facing one way: 0 is +z, 90 is +x. */
export function makeBuilding([model, x, z, degrees, roof = null]) {
  const [across, deep] = SIZES[model].map((v) => v * SCALE);
  const [w, d] = degrees % 180 ? [deep, across] : [across, deep];
  return { model, x, z, degrees, scale: SCALE, roof, box: [x - w, z - d, x + w, z + d] };
}

/** A short drive between the front of a home and its road, or null for other buildings. */
export function driveway({ model, x, z, degrees }) {
  if (!model.startsWith('homes/')) return null;
  const [fx, fz] = facing(degrees);
  const out = depthOf(model) + DEEP * SCALE;
  return { model: 'homes/driveway-long', x: x + fx * out, z: z + fz * out, degrees, scale: SCALE };
}

// Everywhere a car can be told to go. The first six are on every map, so a program
// that uses them works on all of them. The others are each on one map.
export const PLACES = {
  red: { name: 'red house', colour: '#c8372d', model: 'homes/building-type-c', roof: 'red' },
  blue: { name: 'blue house', colour: '#2f62c4', model: 'homes/building-type-s', roof: 'blue' },
  yellow: { name: 'yellow house', colour: '#f2b91d', model: 'homes/building-type-b', roof: 'yellow' },
  school: { name: 'school', colour: '#7a3e9d', model: 'city/building-e' },
  shop: { name: 'shop', colour: '#c2571a', model: 'city/building-c' },
  hospital: { name: 'hospital', colour: '#1c7c8c', model: 'city/building-i' },
  farm: { name: 'farm', colour: '#5f7a1f', model: 'homes/building-type-m' },
  lookout: { name: 'lookout', colour: '#4a5480', model: 'homes/building-type-k' },
  hall: { name: 'town hall', colour: '#8a5a00', model: 'city/building-f' },
  lighthouse: { name: 'lighthouse', colour: '#b3263a', model: 'made/lighthouse' },
  station: { name: 'railway station', colour: '#9c3f1e', model: 'industry/building-p' },
  docks: { name: 'docks', colour: '#23607a', model: 'industry/building-s' },
  factory: { name: 'toy factory', colour: '#8c2f5a', model: 'industry/building-m' },
  campsite: { name: 'campsite', colour: '#4d7a2c', model: 'homes/building-type-k' },
  pits: { name: 'pits', colour: '#353f6e', model: 'industry/building-s' },
  services: { name: 'service station', colour: '#2d6b4f', model: 'city/building-h' },
};
