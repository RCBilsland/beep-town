// Every vehicle: its measured size, and how it drives.
// The driving figures are chosen to make the vehicles feel different and be fun to
// program. They are not real specifications.
//
//   half        half the width and half the length
//   offset      how far the middle sits ahead of the origin
//   axles       how far the front and back axles are from the origin
//   height      ground to roof
//   cut         how much the front and back corners are rounded off
//   top         top speed, mph
//   accelerate  how quickly it picks up speed
//   brake       how quickly it stops under full braking
//   grip        how fast it can corner; less grip means wider turns at speed
//   circle      radius of its tightest turn, in tiles
//   single      one seat, so the driver sits in the middle
//   beacons     emergency vehicles only: where the flashing lights are on the model, each as
//               [inner, outer, bottom, back, front], with one on each side

const size = (halfWidth, halfLength, offset, front, back, height, frontCut, backCut) =>
  ({ half: [halfWidth, halfLength], offset, axles: [front, back], height, cut: [frontCut, backCut] });
const drive = (top, accelerate, brake, grip, circle) => ({ top, accelerate, brake, grip, circle });

export const VEHICLES = {
  'sedan-cockpit': { name: 'Saloon', ...size(0.09, 0.153, -0.003, 0.079, 0.079, 0.156, 0.025, 0.025), ...drive(60, 1.4, 3.4, 5.2, 0.18) },
  'sedan-sports': { name: 'Sports saloon', ...size(0.078, 0.153, -0.003, 0.079, 0.079, 0.132, 0.013, 0.013), ...drive(75, 1.9, 3.8, 6.2, 0.18) },
  'hatchback-sports': { name: 'Sports hatchback', ...size(0.078, 0.171, -0.003, 0.097, 0.097, 0.132, 0.013, 0.013), ...drive(70, 1.8, 3.7, 6, 0.19) },
  taxi: { name: 'Taxi', ...size(0.09, 0.165, -0.003, 0.091, 0.091, 0.18, 0.025, 0.025), ...drive(60, 1.3, 3.4, 5, 0.16) },
  police: { name: 'Police car', ...size(0.09, 0.186, 0, 0.097, 0.097, 0.156, 0.043, 0.025), ...drive(80, 2, 4, 6.2, 0.19), beacons: [[0.017, 0.042, 0.144, 0, 0.024]] },
  suv: { name: '4×4', ...size(0.09, 0.162, 0, 0.091, 0.067, 0.156, 0.025, 0.043), ...drive(55, 1.1, 3.1, 4.4, 0.19) },
  'suv-luxury': { name: 'Luxury 4×4', ...size(0.09, 0.171, 0.003, 0.097, 0.085, 0.156, 0.025, 0.024), ...drive(65, 1.4, 3.3, 4.6, 0.2) },
  truck: { name: 'Pick-up', ...size(0.09, 0.177, -0.003, 0.103, 0.091, 0.156, 0.025, 0.025), ...drive(55, 1.2, 3, 4.4, 0.21) },
  'truck-flat': { name: 'Flatbed pick-up', ...size(0.09, 0.165, 0, 0.094, 0.076, 0.156, 0.025, 0.024), ...drive(55, 1.1, 2.9, 4.3, 0.2) },
  van: { name: 'Van', ...size(0.09, 0.165, -0.003, 0.091, 0.091, 0.162, 0.025, 0.025), ...drive(55, 1, 2.9, 4.2, 0.2) },
  ambulance: { name: 'Ambulance', ...size(0.09, 0.195, -0.003, 0.121, 0.109, 0.216, 0.025, 0.018), ...drive(65, 1.3, 3.2, 4.2, 0.22), beacons: [[0.027, 0.048, 0.192, 0.006, 0.03], [0.027, 0.048, 0.192, -0.168, -0.144]] },
  firetruck: { name: 'Fire engine', ...size(0.09, 0.204, 0, 0.115, 0.079, 0.204, 0.025, 0.012), ...drive(50, 0.9, 2.7, 3.6, 0.23), beacons: [[0.036, 0.066, 0.18, 0.115, 0.139], [0.036, 0.066, 0.192, -0.186, -0.162]] },
  delivery: { name: 'Delivery lorry', ...size(0.09, 0.195, -0.003, 0.121, 0.073, 0.198, 0.025, 0.018), ...drive(45, 0.8, 2.6, 3.5, 0.23) },
  'delivery-flat': { name: 'Flatbed lorry', ...size(0.09, 0.195, -0.003, 0.121, 0.073, 0.162, 0.025, 0.018), ...drive(50, 0.9, 2.7, 3.7, 0.23) },
  'garbage-truck': { name: 'Bin lorry', ...size(0.096, 0.207, 0.003, 0.133, 0.061, 0.192, 0.017, 0.03), ...drive(40, 0.65, 2.4, 3.2, 0.24) },
  tractor: { name: 'Tractor', single: true, ...size(0.081, 0.132, 0, 0.088, 0.069, 0.192, 0.024, 0.009), ...drive(25, 0.7, 2.6, 4, 0.15) },
  'tractor-police': { name: 'Police tractor', single: true, ...size(0.081, 0.138, 0.006, 0.088, 0.069, 0.204, 0.028, 0.009), ...drive(35, 1, 2.8, 4.2, 0.15), beacons: [[0.017, 0.042, 0.192, -0.024, 0]] },
  'tractor-shovel': { name: 'Loader', single: true, ...size(0.1, 0.148, 0, 0.049, 0.082, 0.181, 0.021, 0.012), ...drive(20, 0.6, 2.6, 4, 0.15) },
  race: { name: 'Racing car', single: true, ...size(0.078, 0.154, 0, 0.077, 0.106, 0.088, 0.024, 0.017), ...drive(100, 2.8, 5, 8.5, 0.2) },
  'race-future': { name: 'Future racer', single: true, ...size(0.072, 0.16, 0, 0.071, 0.112, 0.1, 0.006, 0.011), ...drive(120, 3.2, 5.5, 9, 0.2) },
};

/** The four bars shown in the garage, each from 0 to 1. */
export function ratings(id) {
  const v = VEHICLES[id];
  return {
    'Top speed': v.top / 120,
    Acceleration: v.accelerate / 3.2,
    Brakes: v.brake / 5.5,
    Cornering: v.grip / 9,
  };
}
