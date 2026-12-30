// The challenges. Each goal counts something the simulation records, up to a target.
// A timed challenge also has `seconds`, on the simulation's clock, and a speed `limit`
// in mph, so that it rewards better decisions and not simply driving faster.
// One with `emergencies` has an ambulance and a police car answering calls.
// With `vehicle` too, the programmed car answers them, and is lent that one if it is not an emergency vehicle.
// A delivery also has the `addresses` its parcels go to, and `gaps` to fill in its brief.
// No drawing or page code here, so the tests can check that every one can be solved.

// With `laps`, the lap times of a race track are what counts. A mistake spoils only the lap it is made in.
// With `signs`, time spent over the speed limit on the road signs counts as a mistake.

// `maps` lists the maps a challenge is for. Without it, it works on every map. For maps made from codes, `made`
// says which ones a challenge is for, where that is different. Some layouts of the roads make some challenges too hard.
// It may also give the parts of the challenge that depend on the map, such as the addresses of its parcels.

import { mirrorText } from './sim/sides.js';
import { speaker } from './sim/words.js';
import { readCode } from './sim/mapcode.js';
import { seeded } from './sim/road.js';

const lapsDone = (car, map) => {
  const length = map.lanes[car.lapLane ?? car.lane].length;
  return car.laps.length + Math.max(0, car.lap.distance / length);
};
/** The laps of a race track without a mistake. */
export const cleanLaps = (car) => car.laps.filter((lap) => !lap.bumps && !lap.offRoad && !lap.pushedIn);
const tookExit = (n) => (car) => car.trip.exits.filter((e) => e === n).length;

/** The stops a car has made after first stopping at a place. */
const since = (place, { trip }) => (trip.stops.includes(place) ? trip.stops.slice(trip.stops.indexOf(place) + 1) : []);
const HOMES = ['red', 'blue', 'yellow'];
/** Goals for stopping at each of some places, in any order. */
const visits = (places) => places.map(([place, text]) => ({ text, target: 1, count: (car) => (car.trip.stops.includes(place) ? 1 : 0) }));

/** Collect from one place, then take it to another. */
const carry = (from, to, text) => [
  { text: 'Collect', target: 1, count: (car) => (car.trip.stops.includes(from) ? 1 : 0) },
  { text, target: 1, count: (car) => (since(from, car).includes(to) ? 1 : 0) },
];

/** Parcels to take from the shop to some addresses. Each map has its own, on some roads with nothing built there. */
const parcels = (map, id, addresses) => ({
  id: `${id}-${map}`, gaps: { addresses: addresses.join(', ') }, addresses,
  goals: [
    { text: 'Collect', target: 1, count: (car) => (car.trip.stops.includes('shop') ? 1 : 0) },
    ...addresses.map((address) => ({ text: address, target: 1, count: (car) => (since('shop', car).includes(address) ? 1 : 0) })),
  ],
});
const deliver = (map, id, name, brief, hint, addresses, more = {}) => ({ name, maps: [map], brief, hint, ...parcels(map, id, addresses), ...more });
const FIRST = ['First delivery', 'Collect a parcel from the shop, then deliver it to {addresses}. Stop outside each for 2 seconds.',
  'The Places blocks can head for an address. If your last stop was the shop, where should you go? Click the map to find an address.'];
const ROUND = ['Delivery round', 'Collect parcels from the shop, then deliver them to {addresses}, in any order.',
  'Let each stop decide the next one. The “Whole map” view shows where the parcels go. Which order makes the shortest round?'];
const DELIVERIES = Object.entries({
  town: ['6 Elm Lane', ['12 Maple Avenue', '2 Mill Lane', '17 Tunnel Road']],
  countryside: ['7 School Lane', ['4 Willow Lane', '3 Wheatfield Lane', '40 Meadow Road']],
  hills: ['3 Falcon Lane', ['24 Quarry Lane', '20 Bluebell Lane', '30 Lookout Lane']],
  city: ['19 Garden Street', ['20 Queen Street', '46 Castle Street', '25 Library Street']],
  coast: ['12 Gull Lane', ['20 Harbour Road', '25 Anchor Lane', '22 Causeway Road']],
  desert: ['41 Camel Road', ['30 Oasis Road', '22 Scorpion Road', '30 Sunrise Road']],
  harbour: ['6 Cargo Lane', ['20 Sailor Road', '32 Ferry Road', '12 Warehouse Road']],
  industrial: ['12 Copper Road', ['20 Canal Road', '10 Bridge Lane', '30 Toymaker Road']],
  railway: ['12 Platform Road', ['30 Engine Road', '20 Sleeper Road', '12 Station Road']],
  park: ['5 Duck Lane', ['12 Campsite Lane', '20 Badger Road', '30 Heron Road']],
}).flatMap(([map, [one, several]]) => [
  deliver(map, 'delivery', ...FIRST, [one]),
  deliver(map, 'round', ...ROUND, several),
]);

/**
 * Somewhere to deliver on up to four roads of a map from a code, always the same for that code. Each is on an ordinary
 * piece of road, away from junctions, level crossings and the places that have names.
 */
function doorsteps(map) {
  const random = seeded(readCode(map.id).seed);
  const named = Object.keys(map.places).flatMap((place) => map.spotsFor(place));
  const good = ({ edge, s, at }) => !edge.oneWay && s > 1 && edge.length - s > 1 && edge.rails.every((r) => Math.abs(r.s - s) > 1.5)
    && named.every((spot) => Math.hypot(spot.at[0] - at[0], spot.at[1] - at[1]) > 1);
  const found = [];
  for (const { name, numbers } of map.streets) {
    const all = Array.from({ length: numbers }, (_, i) => `${i + 1} ${name}`).filter((address) => map.spotsFor(address)?.length === 2 && map.spotsFor(address).every(good));
    const [n, order] = [random(), random()];
    if (all.length) found.push({ address: all[Math.floor(n * all.length)], order });
  }
  return found.sort((a, b) => a.order - b.order).slice(0, 4).map(({ address }) => address);
}
const enough = (map) => doorsteps(map).length === 4;
/** The address of the middle of the first road that passes a test, for a brief. */
const addressOf = (map, test) => {
  const edge = map.edges.find(test);
  return edge && { gaps: { address: map.addressAt(...edge.path.at(edge.length / 2)).address } };
};
// The slowest vehicle can do the best order in this time, and the fastest cannot do any other.
const QUICKEST = deliver('town', 'quick', 'Quickest round', 'Collect parcels from the shop, then deliver them to {addresses}, in the best order.',
  'There are 6 different orders. How could you work out which is shortest before you try it?', ['3 Tunnel Road', '22 Maple Avenue', '17 Tunnel Road'], { seconds: 52, limit: 30 });

export const CHALLENGES = [
  {
    id: 'lap', name: 'A clean lap',
    brief: 'Drive once round the main road, back to where you started.',
    hint: 'The other cars are slower than you. What could your car do when the gap gets small?',
    goals: [{ text: 'Lap', target: 1, count: lapsDone, percent: true }],
  },
  {
    id: 'signs', name: 'Read the signs', signs: true,
    brief: 'Drive a whole lap without going over the speed limit on the signs.',
    hint: 'The Signs blocks know the speed limit. It changes near schools and crossings. Which signs tell you to slow down for a bend?',
    goals: [{ text: 'Lap', target: 1, count: lapsDone, percent: true }],
  },
  {
    id: 'lights', maps: ['city', 'coast', 'desert', 'industrial'], made: (map) => map.lights.length > 0, name: 'Green for go',
    brief: 'Go through 3 sets of traffic lights without passing a red one.',
    hint: 'The lights are away from the main road, so turn off first. When should your car stop, and what tells it to go again?',
    goals: [{ text: 'Lights', target: 3, count: (car) => car.trip.greens }],
  },
  {
    id: 'town', maps: ['town'], name: 'Into town',
    brief: 'Turn off the main road, use the roundabout, then get back to the main road.',
    hint: 'Choose a turn before you reach the junction. When should your car wait for the way to be clear?',
    goals: [
      { text: 'Turn off', target: 1, count: (car) => car.trip.turnedOff },
      { text: 'Roundabout', target: 1, count: (car) => car.trip.exits.length },
      { text: 'Main road', target: 1, count: (car) => car.trip.rejoined },
    ],
  },
  {
    id: 'sides', maps: ['town'], name: 'All four side roads',
    brief: 'Drive along every side road that leads to the roundabout.',
    hint: 'Some exits keep bringing you back to the same roads. Watch from the “Whole map” view and try another.',
    goals: [{ text: 'Side roads', target: 4, count: (car) => car.trip.sides.length }],
  },
  {
    id: 'manners', maps: ['town', 'countryside', 'hills', 'city', 'coast', 'harbour', 'industrial', 'railway', 'park'], name: 'Good manners',
    brief: 'Go through 10 junctions where you may have to give way.',
    hint: 'Look at two things together: how close the junction is, and whether the way is clear.',
    goals: [{ text: 'Junctions', target: 10, count: (car) => car.trip.giveWays }],
  },
  {
    id: 'right', name: 'Three right turns',
    brief: 'Turn right 3 times at T-junctions.',
    hint: 'At first every side road is on your left. Where could you make your first right turn?',
    goals: [{ text: 'Right turns', target: 3, count: (car) => car.trip.rights }],
  },
  {
    id: 'exits', maps: ['town'], name: 'Every exit',
    brief: 'Use the 1st, 2nd and 3rd exits of the roundabout, in any order.',
    hint: 'Watch how “junctions passed” changes as you drive. Could it help you choose a different exit each time?',
    goals: [1, 2, 3].map((n) => ({ text: ['1st', '2nd', '3rd'][n - 1] + ' exit', target: 1, count: tookExit(n) })),
  },
  {
    id: 'tour', maps: ['town'], name: 'Town tour', seconds: 50, limit: 30,
    brief: 'Use the 1st, 2nd and 3rd exits and make 4 right turns, all within 50 seconds.',
    hint: 'A poor route wastes more time than slow driving. Can you use a different exit every time you reach the roundabout?',
    goals: [
      { text: 'Exits', target: 3, count: (car) => [1, 2, 3].filter((n) => tookExit(n)(car)).length },
      { text: 'Right turns', target: 4, count: (car) => car.trip.rights },
    ],
  },
  {
    id: 'gaps', maps: ['town'], name: 'Mind the gap', seconds: 68, limit: 30,
    brief: 'Go through 10 junctions where you may have to give way, within 68 seconds.',
    hint: '“The way is clear” is very careful. With the Advanced blocks, could your car use a gap that it would refuse?',
    goals: [{ text: 'Junctions', target: 10, count: (car) => car.trip.giveWays }],
  },
  {
    id: 'rights', maps: ['town'], name: 'Ten right turns', seconds: 95, limit: 30,
    brief: 'Turn right 10 times at T-junctions, within 95 seconds.',
    hint: 'Turning right crosses more traffic. Which sides matter when you leave a side road, and which when you turn into one?',
    goals: [{ text: 'Right turns', target: 10, count: (car) => car.trip.rights }],
  },
  {
    id: 'way', maps: ['town', 'countryside', 'hills', 'coast', 'desert', 'harbour', 'industrial', 'railway', 'park'], name: 'Make way', emergencies: true,
    brief: 'Let an emergency vehicle past, then finish your lap.',
    hint: 'With the Simple or Advanced blocks, how can your car tell that flashing lights are near? What should it do then, and when should it set off again?',
    goals: [
      { text: 'Let past', target: 1, count: (car) => car.trip.letPast },
      { text: 'Lap', target: 1, count: lapsDone, percent: true },
    ],
  },
  {
    id: 'answer', made: () => false, name: 'Answer the call', emergencies: true, vehicle: 'ambulance',
    brief: 'Drive an emergency vehicle to two calls. Stop beside each warning sign for 3 seconds with your lights flashing.',
    hint: 'The Emergencies blocks know the way and how far it is. How close should you be before you brake? You still have to give way and keep a safe gap.',
    goals: [{ text: 'Calls answered', target: 2, count: (car) => car.trip.answered }],
  },
  {
    id: 'school', name: 'School run',
    brief: 'Collect a passenger from the red house, then take them to the school. Stop outside each for 2 seconds.',
    hint: 'The Places blocks know the way. If your last stop was the red house, where should you go? If it was not, where then? How close should you be before you brake?',
    goals: [
      { text: 'Collect', target: 1, count: (car) => (car.trip.stops.includes('red') ? 1 : 0) },
      { text: 'Drop off', target: 1, count: (car) => (since('red', car).includes('school') ? 1 : 0) },
    ],
  },
  {
    id: 'parcels', name: 'Parcel round',
    brief: 'Collect parcels from the shop, then deliver to all 3 coloured houses, in any order.',
    hint: 'Each stop can decide the next one. Look at the “Whole map” view: which order makes the shortest round?',
    goals: [
      { text: 'Collect', target: 1, count: (car) => (car.trip.stops.includes('shop') ? 1 : 0) },
      { text: 'Deliveries', target: 3, count: (car) => HOMES.filter((home) => since('shop', car).includes(home)).length },
    ],
  },
  {
    id: 'harvest', name: 'Harvest', maps: ['countryside'],
    brief: 'Collect vegetables from the farm, then take them to the shop and the school.',
    hint: 'What should your car do if its last stop was the farm? What if it was the shop?',
    goals: [
      { text: 'Farm', target: 1, count: (car) => (car.trip.stops.includes('farm') ? 1 : 0) },
      { text: 'Deliveries', target: 2, count: (car) => ['shop', 'school'].filter((place) => since('farm', car).includes(place)).length },
    ],
  },
  {
    id: 'summit', name: 'Up to the lookout', maps: ['hills'],
    brief: 'Climb to the lookout and stop there, then come back down to the hospital.',
    hint: 'Try it in a heavy vehicle. With manual gears, which gear climbs best? How early should you brake on the way down?',
    goals: [
      { text: 'Lookout', target: 1, count: (car) => (car.trip.stops.includes('lookout') ? 1 : 0) },
      { text: 'Hospital', target: 1, count: (car) => (since('lookout', car).includes('hospital') ? 1 : 0) },
    ],
  },
  {
    id: 'errands', name: 'City errands', maps: ['city'],
    brief: 'Stop at the town hall, the hospital and the school, in any order.',
    hint: 'At a crossroads, one road has priority. How will your car know when to wait?',
    goals: visits([['hall', 'Town hall'], ['hospital', 'Hospital'], ['school', 'School']]),
  },
  {
    id: 'light', name: 'Round the bay', maps: ['coast'],
    brief: 'Collect supplies from the shop and take them across the bay to the lighthouse.',
    hint: 'The Places blocks know the way. Which two stops do you need, and in which order?',
    goals: [
      { text: 'Collect', target: 1, count: (car) => (car.trip.stops.includes('shop') ? 1 : 0) },
      { text: 'Lighthouse', target: 1, count: (car) => (since('shop', car).includes('lighthouse') ? 1 : 0) },
    ],
  },
  {
    id: 'crossing', name: 'Desert crossing', maps: ['desert'],
    brief: 'Stop at the service station, then at the hospital and the school.',
    hint: 'The straights are long, so a fast car can really go. When does it need to slow down?',
    goals: [
      { text: 'Services', target: 1, count: (car) => (car.trip.stops.includes('services') ? 1 : 0) },
      { text: 'Hospital and school', target: 2, count: (car) => ['hospital', 'school'].filter((place) => since('services', car).includes(place)).length },
    ],
  },
  {
    id: 'trains', name: 'Mind the train', maps: ['railway', 'harbour', 'industrial'],
    made: (map) => map.railways.lines.some(({ path }) => !path.closed),   // a line that leaves the map always crosses the main road
    brief: 'Go over 4 level crossings without passing the lights once the barriers are down.',
    hint: 'Your radar sees a lowered barrier just as it sees a car. How big a gap does your car need to stop in time?',
    goals: [{ text: 'Level crossings', target: 4, count: (car) => car.trip.rails }],
  },
  {
    id: 'cargo', name: 'Load the ship', maps: ['harbour'],
    brief: 'Collect goods from the shop and take them to the docks.',
    hint: 'Goods trains cross the side roads. Which way to the docks has the fewest level crossings?',
    goals: [
      { text: 'Collect', target: 1, count: (car) => (car.trip.stops.includes('shop') ? 1 : 0) },
      { text: 'Docks', target: 1, count: (car) => (since('shop', car).includes('docks') ? 1 : 0) },
    ],
  },
  {
    id: 'toys', name: 'Toys for the shop', maps: ['industrial'],
    brief: 'Collect new toys from the toy factory, then take them to the shop.',
    hint: 'The Places blocks know the way, but not when a train is coming. What should your car do at a level crossing?',
    goals: carry('factory', 'shop', 'Shop'),
  },
  {
    id: 'catch', name: 'Catch the train', maps: ['railway'], made: (map) => 'station' in map.places,
    brief: 'Collect a passenger from the blue house, then take them to the railway station.',
    hint: 'The Places blocks know the way, but not when a train is coming. What should your car do at a level crossing?',
    goals: carry('blue', 'station', 'Railway station'),
  },
  {
    id: 'camp', name: 'Camping trip', maps: ['park'],
    brief: 'Collect food from the shop, then take it to the campsite.',
    hint: 'The Places blocks know the way. Which two stops do you need, and in which order?',
    goals: [
      { text: 'Collect', target: 1, count: (car) => (car.trip.stops.includes('shop') ? 1 : 0) },
      { text: 'Campsite', target: 1, count: (car) => (since('shop', car).includes('campsite') ? 1 : 0) },
    ],
  },
  {
    id: 'laps', name: 'Lap times', maps: ['circuit'], laps: true,
    brief: 'Leave the pits, drive a clean lap as fast as you can, then stop in the pits. Each vehicle has its own best lap.',
    hint: 'Where could your car go faster, and how early must it slow down for each bend? A second lap crosses the line at full speed. “Junctions passed” can tell your car when to head for the pits.',
    goals: [
      { text: 'Clean lap', target: 1, count: (car, map) => (cleanLaps(car).length ? 1 : car.lap.timed ? Math.min(0.99, Math.max(0, car.lap.distance / map.lanes[1].length)) : 0), percent: true },
      { text: 'Stop in the pits', target: 1, count: (car) => (cleanLaps(car).length && car.lastStop === 'pits' ? 1 : 0) },
    ],
  },
  // these are only for maps from codes
  {
    id: 'keeper', name: 'Lighthouse supplies', maps: [], made: (map) => 'lighthouse' in map.places,
    brief: 'Collect supplies from the shop and take them to the lighthouse.',
    hint: 'The Places blocks know the way. Which two stops do you need, and in which order?',
    goals: carry('shop', 'lighthouse', 'Lighthouse'),
  },
  {
    id: 'ring', name: 'Round and out', maps: [], made: (map) => map.ringNames.length > 0 && { gaps: { roundabout: map.ringNames[0] } },
    brief: 'Go through a roundabout twice. There is one called {roundabout}.',
    hint: 'Click the map to find the roundabout and an address on each side of it. If your car heads for one and then the other, which way will it go?',
    goals: [{ text: 'Roundabouts', target: 2, count: (car) => car.trip.exits.length }],
  },
  {
    id: 'oneway', name: 'One way only', maps: [], made: (map) => addressOf(map, (e) => e.oneWay),
    brief: 'Drive all the way along a one way road twice. There is one at {address}.',
    hint: 'The Places blocks can head for an address. Where could your car go next, so that it comes round to the one way road again?',
    goals: [{ text: 'One way roads', target: 2, count: (car) => car.trip.oneWays }],
  },
  {
    id: 'turns', name: 'Take turns', maps: [], made: (map) => addressOf(map, (e) => e.against),
    brief: 'Go through a single track road twice, without pushing in. There is one at {address}.',
    hint: 'Only one vehicle fits at a time. When should your car wait, and what tells it that the way is clear?',
    goals: [{ text: 'Single track roads', target: 2, count: (car) => car.trip.narrows }],
  },
  { id: 'delivery', name: FIRST[0], brief: FIRST[1], hint: FIRST[2], maps: [], goals: [], made: (map) => enough(map) && parcels(map.id, 'delivery', doorsteps(map).slice(0, 1)) },
  { id: 'round', name: ROUND[0], brief: ROUND[1], hint: ROUND[2], maps: [], goals: [], made: (map) => enough(map) && parcels(map.id, 'round', doorsteps(map).slice(1)) },
  ...DELIVERIES, QUICKEST,
];

/** The challenges, worded for one side of the road. Turns across the traffic are to the right when driving on the left. */
export const challengesFor = (side) => (side === 'right' ? MIRRORED : CHALLENGES);
const mirrored = (c) => ({
  ...c, name: mirrorText(c.name), brief: mirrorText(c.brief), hint: mirrorText(c.hint), goals: c.goals.map((g) => ({ ...g, text: mirrorText(g.text) })),
});
const MIRRORED = CHALLENGES.map(mirrored);

/** Whether a challenge can be done on a map. A race track has only those about lap times, and nowhere else has them. */
export const suits = (challenge, map) => Boolean(map.circuit) === Boolean(challenge.laps) && Boolean(map.made && challenge.made ? challenge.made(map) : !challenge.maps || challenge.maps.includes(map.id));

/** The challenges that can be done on a map, with the parts that depend on it filled in. */
export const challengesOn = (map, side = 'left') => challengesFor(side).filter((c) => suits(c, map)).map((c) => (map.made && c.made ? { ...c, ...c.made(map) } : c));

/** Everything that went wrong since the last restart. */
export function faults(car, laps = car.laps) {
  const total = (key) => laps.reduce((t, l) => t + l[key], car.lap[key]);
  return { bumps: total('bumps'), pushedIn: total('pushedIn'), offRoad: total('offRoad'), heldUp: total('heldUp'), overLimit: total('speeding'), jumped: total('jumped') };
}

/** How a car is getting on, on its map: each goal, the faults, and whether it is finished. */
export function progress(challenge, car, map, t = speaker('en')) {
  const goals = challenge.goals.map(({ text, target, count, percent }) => {
    const n = Math.min(target, count(car, map));
    return { text, met: n >= target, value: percent ? `${Math.floor(n * 100)}%` : target > 1 ? t('{n} of {total}', { n, total: target }) : '' };
  });
  const wrong = challenge.laps ? faults(car, []) : faults(car);     // on a race track, only this lap
  // half a mile an hour of grace, so the reading on the dial is what counts
  wrong.speeding = challenge.limit && car.trip.fastest >= challenge.limit + 0.5 ? Math.round(car.trip.fastest) : 0;
  wrong.overLimit = challenge.signs ? faults(car).overLimit : 0;
  return { goals, faults: wrong, done: goals.every((g) => g.met), clean: Boolean(challenge.laps) || Object.values(wrong).every((v) => !v) };
}
