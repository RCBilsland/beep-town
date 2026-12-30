// The maps. Each is a drawing, with one letter for each square of land (about 12 metres):
//
//   # road   v crossroads where the north to south road has priority (otherwise east to west)
//   @ corner of a wide bend, which also takes up the road on each side of it and the open land inside it
//   x T-junction with traffic lights. Crossroads have them too, unless they are on the main road
//   p road with pavements   z Z zebra crossing, on a grass or pavement road   t tunnel, through a hill made to fit: see mounds.js
//   k K parking on the south or east side, or the north or west side
//   O the middle of a roundabout, with o in the 8 squares round it. In a larger one, o goes round the edge of a rectangle at
//     least 4 squares each way, with one O and any land inside it. Roads can meet it anywhere except its corners
//   n single track road, where vehicles take turns   > < ^ V one way road, all the way between two junctions
//   = bridge, climbing for its first two squares and coming down for its last two   + the same, over another road
//   r river, which flows off the map at the top and bottom   b road across a river
//   h home   c shop or office   s tower   (beside a road, they face it)
//   . land with trees   , open land   f forest   w g fields   y paved yard   ~ sea
//   capital letters are places, listed in `marks`
//
// Squares of road that touch are joined up, so leave a gap between roads that should not
// meet. A bridge is at least 5 squares long, over land or the sea. A single track road needs 3 squares to the
// nearest junction. Neither one way nor single track roads can be on the main road, and no place in `marks` can be beside a one way road. Junctions need at least 2 squares between them, and a roundabout needs at least 2 roads.
// The main road starts at the first corner and goes straight on at every junction until it
// gets back. Laps are counted on it, and cars start on it. The tests check every map.
//
//   hills    [x, z, how wide, how tall] each, added together. Roads stay level at junctions
//   traffic  other vehicles, for each lane of the main road
//   start    how far along the main road the first car starts, if it matters
//   most     how many children's cars a shared world has room for
//   sight    how far can be seen before the haze, to keep slow computers quick on busy maps
//   around   what lies beyond the drawing
//   streets  the names of the roads: see addresses.js
//   railways lines of track with their trains, which cross straight roads by level crossings: see railways.js
//   boats    moored or sailing. Big ships keep to the open sea: see boats.js
//   things   small scenery, as [model, x, z, degrees]
//   buildings that stand somewhere in particular, as [model, x, z, degrees]. The drawing's letters choose their own
//   zones    parts of the map with a landscape of their own: { at: [x0, z0, x1, z1], ... } and what differs from `theme`
//   circuit  for a race track, where everyone goes the same way round: { line, wide, boxes }. `line` is the square of the main
//            road where laps are timed, which counts for `wide` squares to the left too. `boxes` are where cars start,
//            all before the line
//   limit    the usual speed limit, in mph: 30 without one. signs.js slows it by schools and crossings

import { buildGround } from './road.js';
import { buildNetwork } from './network.js';
import { placeLights } from './lights.js';
import { placeSigns } from './signs.js';
import { placeAddresses } from './addresses.js';
import { placeCrossings } from './railways.js';
import { CHOICES, readCode } from './mapcode.js';
import { goTogether, makePlan, VERSION } from './generate.js';

const HOMES = ['a', 'c', 'e', 'g', 'h', 'i', 'k', 'r'].map((n) => `homes/building-type-${n}`);
const SHOPS = ['a', 'c', 'd', 'f', 'h'].map((n) => `city/building-${n}`);
const TOWERS = ['a', 'c', 'e'].map((n) => `city/building-skyscraper-${n}`);
const MARKS = { R: 'red', B: 'blue', Y: 'yellow', S: 'school', M: 'shop', H: 'hospital' };

const WORKS = ['a', 'g', 'k', 'p', 'r', 's', 't'].map((n) => `industry/building-${n}`);
const nature = (...names) => names.map((n) => `nature/${n}`);
const TREES = ['tree', 'tree-tall', 'tree-pine', 'tree-pine-tall'];
const FLOWERS = nature('grass', 'grass_large', 'plant_bush', 'flower_redA', 'flower_yellowA', 'flower_purpleA');

const GREEN = { road: 'grass-road', homes: HOMES, shops: SHOPS, towers: TOWERS, kinds: [...TREES, ...nature('tree_default', 'tree_oak')], plants: FLOWERS };

// trains, from the front
const GOODS = ['diesel-a', 'carriage-container-blue', 'carriage-container-red', 'carriage-tank', 'carriage-box'];
const TIMBER = ['diesel-box-a', 'carriage-lumber', 'carriage-wood', 'carriage-flatbed-wood'];
const COAL = ['locomotive-a', 'carriage-coal', 'carriage-coal', 'carriage-dirt'];
const STEAM = ['locomotive-c', 'locomotive-passenger-a', 'locomotive-passenger-b', 'locomotive-passenger-a'];
const BULLET = ['electric-bullet-a', 'electric-bullet-b', 'electric-bullet-b', 'electric-bullet-c'];
const CITY_LINE = ['electric-city-a', 'electric-city-b', 'electric-city-c'];
const DOUBLE = ['electric-double-a', 'electric-double-b', 'electric-double-c'];
/** A loop for a boat to sail, round the edge of a rectangle. */
const around = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
/** The same model in a row: from x, z, stepping by dx, dz. */
const row = (n, model, x, z, dx, dz, degrees = 0) => Array.from({ length: n }, (_, i) => [model, x + dx * i, z + dz * i, degrees]);

const MAPS = {
  town: {
    name: 'Town', about: 'Small, with side roads and a roundabout. Best for learning.',
    theme: GREEN, most: 12, start: 8.2, sight: 26,
    railways: [{ points: [[-3, -2], [11, -2]], trains: [STEAM, CITY_LINE] }],
    traffic: [['taxi', 'van', 'ambulance', 'suv'], ['police', 'delivery', 'hatchback-sports', 'truck']],
    streets: {
      names: { 'Tunnel Road': [2, 0], 'Maple Avenue': [0, 2], 'Hospital Road': [8, 2], 'High Street': [2, 6], 'Oak Lane': [4, 1], 'Mill Lane': [1, 3], 'Elm Lane': [7, 3], 'Market Street': [4, 5] },
      ends: [[0, 0], [8, 0], [8, 6], [0, 6]], rings: ['Oak Roundabout'],
    },
    rows: [
      '#####tt##',
      '#...#...#',
      '#..ooo..#',
      '###oOo###',
      '#..ooo..#',
      '#...#...#',
      '##z##pkp#',
    ],
    buildings: [
      // north of the town
      ['homes/building-type-k', 0.9, -0.97, 0],
      ['homes/building-type-b', 2, -1.01, 0, 'yellow'],
      ['homes/building-type-h', 3.25, -0.95, 0],
      ['homes/building-type-r', 4.15, -0.97, 0],
      ['homes/building-type-a', 7.2, -0.97, 0],
      // west
      ['homes/building-type-i', -0.97, 0.45, 90],
      ['homes/building-type-c', -0.97, 1.5, 90, 'red'],
      ['homes/building-type-g', -1.02, 2.95, 90],
      ['homes/building-type-e', -0.97, 4.1, 90],
      ['homes/building-type-h', -0.95, 5.2, 90],
      // east
      ['homes/building-type-k', 8.97, 0.4, 270],
      ['city/building-i', 9.06, 1.5, 270],
      ['homes/building-type-m', 9.1, 2.95, 270],
      ['homes/building-type-s', 8.98, 4.5, 270, 'blue'],
      ['homes/building-type-a', 8.97, 5.6, 270],
      // south, with the high street on the right
      ['homes/building-type-r', 0.8, 6.97, 180],
      ['city/building-e', 2, 6.97, 180],
      ['homes/building-type-u', 3.4, 6.98, 180],
      ['city/building-a', 4.5, 6.95, 180],
      ['city/building-d', 5.2, 6.95, 180],
      ['city/building-c', 6, 6.99, 180],
      ['city/building-h', 6.7, 6.97, 180],
      ['city/building-f', 7.4, 6.97, 180],
      // inside the loop
      ['homes/building-type-i', 1.3, 0.97, 180],
      ['homes/building-type-r', 2.6, 0.97, 180],
      ['homes/building-type-c', 1.2, 2.03, 0],
      ['homes/building-type-k', 2.1, 2.03, 0],
      ['homes/building-type-r', 5.95, 2.03, 0],
      ['homes/building-type-u', 6.9, 2.03, 0],
      ['homes/building-type-s', 1.2, 3.98, 180],
      ['homes/building-type-k', 2.1, 3.97, 180],
      ['homes/building-type-e', 1.2, 5.03, 0],
      ['homes/building-type-h', 2.7, 5.05, 0],
      ['homes/building-type-k', 5.95, 3.97, 180],
      ['homes/building-type-a', 6.9, 3.97, 180],
      ['city/building-d', 5.1, 5.05, 0],
      ['city/building-f', 5.8, 5.03, 0],
      ['city/building-a', 6.5, 5.03, 0],
      ['city/building-h', 7.15, 5.03, 0],
      // the skyline
      ['city/building-skyscraper-a', 9, 7.4, 180],
      ['city/building-skyscraper-c', 10.4, 7, 270],
      ['city/building-skyscraper-e', 8, 8.5, 180],
      ['city/building-skyscraper-c', 6.4, 8.6, 180],
      ['city/building-skyscraper-a', 10, 8.7, 270],
      ['city/building-skyscraper-e', 10.6, 4.4, 270],
    ],
    places: {
      red: { at: [-0.97, 1.5], road: [0, 1.5] },
      blue: { at: [8.98, 4.5], road: [8, 4.5] },
      yellow: { at: [2, -1.01], road: [2, 0] },
      school: { at: [2, 6.97], road: [2, 6] },
      shop: { at: [6, 6.99], road: [6, 6] },
      hospital: { at: [9.06, 1.5], road: [8, 1.5] },
    },
  },
  countryside: {
    name: 'Countryside', about: 'Large and quiet: a farm, a river with bridges and a single track road.',
    theme: { ...GREEN, fields: { w: 'wheat', g: 'crops' }, most: 3 },
    railways: [{ points: [[13, -3], [13, 11], [14, 11], [14, 17]], trains: [STEAM, GOODS] }],
    boats: [{ model: 'boat-row-small', at: [5, 5, 0] }, { model: 'boat-row-large', at: [5, 9, 180] }, { model: 'nature/canoe', at: [5, 12, 10] }],
    buildings: [['industry/windmill', 18.5, 7.5, 90], ['industry/water-tower', 16.2, 1.6, 0]],
    things: [...row(3, 'nature/log_stack', 16.3, 6.4, 0.35, 0), ['nature/tent_detailedOpen', 1.4, 12.2, 90], ['nature/tent_smallClosed', 1.3, 13, 60], ['nature/campfire_logs', 1.9, 12.7, 0]],
    most: 20, limit: 40, seed: 11,
    traffic: [['tractor', 'van', 'suv', 'ambulance', 'truck', 'sedan-sports'], ['police', 'delivery', 'tractor', 'hatchback-sports', 'suv-luxury', 'truck-flat']],
    hills: [[3, 3, 3.5, 0.45], [17, 4, 4, 0.6], [13, 12, 3, 0.35], [2, 9, 3, 0.3]],
    marks: { ...MARKS, F: 'farm' },
    streets: {
      names: { 'Meadow Road': [2, 0], 'Harvest Road': [20, 4], 'Church Road': [10, 14], 'Long Lane': [0, 3], 'Wheatfield Lane': [8, 4], 'School Lane': [3, 6], 'Orchard Lane': [12, 6], 'Willow Lane': [8, 11], 'Farm Road': [18, 9] },
      ends: [[0, 0], [20, 0], [16, 14], [3, 14]], rings: ['Wheatfield Roundabout'],
    },
    rows: [
      '@####@fr..##########@',
      '#wwww#.rf.#...ww.ww.#',
      '#wwww##b###...ww.ww.#',
      '#Y...rrr#www..ww.ww.#',
      '#..h.r.h#h....gg.gg.#',
      '#....r.ooo....gg.gg.#',
      '####zb#oOo######....#',
      '#..S.r.ooo.hM.R#.ff.#',
      '#....r.h#h.....#.ff.#',
      '#ggggr..#...###x#####',
      '#ggggrh.nww.#.ff.ww.#',
      '@###.r..#ww.#.ff..wF#',
      'ff.#.rf.#ww.#...@####',
      'ff.#.rH.#.B.#...#.fff',
      'fff@#b###########.fff',
    ],
  },
  hills: {
    name: 'High hills', about: 'Steep and winding, with forests and tunnels. Heavy vehicles slow down on the way up.',
    theme: {
      ...GREEN, kinds: ['tree-pine', 'tree-pine-tall', 'tree-pine-tall', ...nature('tree_pineTallA', 'tree_pineRoundA')], island: 'tree-pine-tall', most: 3, rocks: 0.06,
      stones: ['rocks', ...nature('rock_tallA', 'rock_largeA')], plants: nature('grass', 'plant_bush', 'mushroom_redGroup', 'stump_round', 'flower_purpleA'),
    },
    railways: [{ points: [[5, -3], [5, 19]], trains: [TIMBER, STEAM] }],
    things: [...row(3, 'nature/log_stack', 3.9, 11.4, 0, 0.33, 90), ['nature/tent_smallClosed', 14.2, 13.4, 30], ['nature/campfire_stones', 14.8, 13.9, 0]],
    most: 20, limit: 40, seed: 5,
    traffic: [['suv', 'van', 'ambulance', 'truck', 'delivery-flat'], ['police', 'truck-flat', 'hatchback-sports', 'suv-luxury', 'delivery']],
    hills: [[4, 6, 4, 1.3], [16, 3, 4, 1.4], [9, 12, 3.5, 1], [17, 14, 3.5, 0.7]],
    marks: { ...MARKS, L: 'lookout' },
    streets: {
      names: { 'Ridge Road': [3, 0], 'Eagle Road': [20, 2], 'Valley Road': [3, 16], 'Pine Road': [0, 2], 'Lookout Lane': [11, 4], 'Falcon Lane': [16, 4], 'Short Hill': [16, 8], 'Quarry Lane': [8, 10], 'Bluebell Lane': [16, 12] },
      ends: [[0, 0], [20, 0], [20, 16], [0, 16]], rings: ['Summit Roundabout'],
    },
    rows: [
      '@#######@ffff@######@',
      '#..Y....#.ff.#..R...#',
      '#.......######......#',
      '#ff.f..f.f.#.ff.....#',
      '#ff.f..f.fL#.f@######',
      '@##@ff.@####.f#ff...#',
      'ff.#ff.#.....h#..@##@',
      'ff.#.f.#.....ooo.#.ff',
      '@##@ff.@#####oOo##.ff',
      '#..f.........ooo.#.ff',
      '#..f..@##tt####..@##@',
      '#H....#.f.ff........#',
      '#.....#.f.f.@##nnn###',
      '#######.....#.......#',
      '#.....f.ff..#......B#',
      '#..S..f..f..#..M....#',
      '@######tt###########@',
    ],
  },
  city: {
    name: 'Big city', about: 'Busy streets with two roundabouts, one way roads and a flyover. The most junctions.',
    theme: { ...GREEN, road: 'pavement-road', homes: SHOPS, built: 'paving', most: 3 },
    railways: [{ points: [[-3, -2], [24, -2], [24, 21]], trains: [CITY_LINE, DOUBLE, BULLET] }],
    most: 20, seed: 3, sight: 11, start: 9.6,
    traffic: [
      ['taxi', 'van', 'ambulance', 'suv', 'taxi', 'garbage-truck', 'sedan-sports', 'delivery'],
      ['police', 'delivery', 'hatchback-sports', 'taxi', 'truck', 'suv-luxury', 'van', 'firetruck'],
    ],
    marks: { ...MARKS, T: 'hall' },
    streets: {
      names: {
        'North Parade': [3, 1], 'East Parade': [21, 3], 'South Parade': [4, 17], 'West Parade': [1, 3], 'King Street': [6, 3], 'Queen Street': [11, 3], 'Castle Street': [3, 5],
        'Garden Street': [16, 7], 'Theatre Street': [3, 9], 'Museum Street': [18, 9], 'Library Street': [11, 12], 'Tower Street': [8, 13], 'Lantern Street': [19, 13], 'Clock Street': [16, 16],
      },
      ends: [[1, 1], [21, 1], [21, 17], [1, 17]], rings: ['Theatre Roundabout', 'Tower Roundabout'],
    },
    rows: [
      '.c.cc.schcc.cscch.ccsc.',
      'c@#Z##############Z##@c',
      '.#.shc#hcch#ccsc.cshc#s',
      'c#c..h#c..c#s......ss#c',
      'c#h..c#c..h#c......sc#.',
      'h#######K==+==K#######c',
      '.#chcc^cssc#csscVchcc#h',
      's#h..c^s..s#s..sVc..c#c',
      'c#c.Hc^cc.ooo.ccVc..h#c',
      'c##k##v###oOo######k##s',
      's#c..c#cc.ooo.cc#cM.c#c',
      '.#h..B#s..s#s..s#c..c#.',
      'c#cc.c#cssc#c..ooo..c#c',
      'h#....#########oOo####s',
      'c#ff..#cY.c#cc.ooo.ch#h',
      's#f.f.#c..c#s..s#s..s#c',
      'c#.ff.#hRcc#cS.c#hTc.#.',
      'c@######Z####Z########s',
      '.ccs.hcsc.chccs.cch..c.',
    ],
  },
  coast: {
    name: 'Island coast', about: 'Beaches, a long bridge across the bay and a lighthouse.',
    theme: { ...GREEN, kinds: [...TREES, ...nature('tree_palm', 'tree_palmTall', 'tree_palmBend', 'tree_palmShort')], most: 3 },
    most: 20, limit: 40, seed: 9, start: 5, around: '~',
    boats: [
      { model: 'ship-ocean-liner', route: around(-4.5, -4.5, 26.5, 20.5), turn: 3, pace: 0.3 },
      { model: 'ship-cargo-a', route: around(-4.5, -4.5, 26.5, 20.5), turn: 3, pace: 0.3, part: 0.35 },
      { model: 'ship-large', route: around(-4.5, -4.5, 26.5, 20.5), turn: 3, pace: 0.3, part: 0.7 },
      { model: 'boat-sail-a', route: around(-1.8, -1.8, 23.8, 17.8), turn: 2, pace: 0.2 },
      { model: 'boat-sail-b', route: around(-1.8, -1.8, 23.8, 17.8), turn: 2, pace: 0.2, part: 0.3 },
      { model: 'boat-fishing-small', route: around(-1.8, -1.8, 23.8, 17.8), turn: 2, pace: 0.2, part: 0.6 },
      { model: 'boat-speed-d', route: around(8.2, 12.8, 11.2, 14), turn: 0.5, pace: 0.45 },
      { model: 'boat-row-small', at: [9.6, 13.4, 70] }, { model: 'boat-house-c', at: [8.2, 15.9, 90] },
      { model: 'buoy-flag', at: [21, 0, 0] }, { model: 'buoy', at: [-0.8, 7, 0] }, { model: 'buoy', at: [10, 16.4, 0] },
    ],
    traffic: [['taxi', 'van', 'police', 'suv', 'ambulance', 'truck'], ['police', 'delivery', 'hatchback-sports', 'suv-luxury', 'truck-flat', 'sedan-sports']],
    hills: [[6, 4, 3.5, 0.7], [15, 4, 3, 0.5], [17, 13, 2.5, 0.25]],
    marks: { ...MARKS, L: 'lighthouse' },
    streets: {
      names: { 'Cliff Road': [7, 1], 'Lighthouse Road': [19, 8], 'Causeway Road': [10, 15], 'Beach Road': [2, 5], 'Gull Lane': [10, 3], 'Harbour Road': [5, 7], 'Shell Lane': [15, 7], 'Anchor Lane': [12, 10], 'Sandy Lane': [14, 13] },
      ends: [[4, 1], [19, 5], [16, 15], [5, 15]], rings: ['Harbour Roundabout'],
    },
    rows: [
      '~~~~~..........~~~~~~~~',
      '~~..@#########@...~~~~~',
      '~...#..Y..#...#....~~~~',
      '~.@##.....#h..###@..~~~',
      '~.#..f.f..#..f...#...~~',
      '~.#.ff....#.f.ff.##@..~',
      '~.#.h.h..ooo.hh..h.#..~',
      '~.#######oOo########..~',
      '~.#..H.h.ooo..cMc..#..~',
      '~.#S.f....#....h...#..~',
      '~.#..f....@###x#####..~',
      '~.###@........#.hh.#..~',
      '~.hh.#..~~~~.B#.@##@..~',
      '~~..R#.~~~~~~.#.#.....~',
      '~~~..#.~~~~~~.#.#L..~~~',
      '~~~..@#======####..~~~~',
      '~~~~~.~~~~~~~...~~~~~~~',
    ],
  },
  desert: {
    name: 'Desert', about: 'Long straights over the dunes, with a flyover and a giant roundabout. Good for fast cars.',
    theme: {
      ...GREEN, paint: 'sand', kinds: [], rocks: 1, island: 'rocks', most: 2, stones: ['rocks', ...nature('rock_largeA', 'rock_tallA')],
      plants: nature('cactus_short', 'cactus_tall', 'cactus_tall'), growth: 1,
    },
    railways: [{ points: [[-3, 2], [21, 2], [21, -3]], trains: [GOODS, COAL] }],
    buildings: [...row(3, 'industry/solar-panel-landscape-group', 9, 4.2, 1.4, 0), ['industry/water-tower', 15, 3.6, 0]],
    most: 20, limit: 60, seed: 8, start: 4,
    traffic: [['truck', 'police', 'suv', 'ambulance', 'sedan-sports', 'delivery-flat'], ['police', 'truck-flat', 'taxi', 'hatchback-sports', 'suv-luxury', 'van']],
    hills: [[4, 3, 2.5, 0.6], [12, 3, 3, 0.5], [20, 6, 2.5, 0.8], [12, 9, 3, 0.7], [3, 11, 3, 0.4], [5, 21, 2.5, 0.5]],
    marks: { ...MARKS, G: 'services' },
    streets: {
      names: { 'Dune Road': [3, 0], 'Sunrise Road': [23, 2], 'Cactus Road': [5, 12], 'Sunset Road': [0, 5], 'Camel Road': [7, 3], 'Scorpion Road': [20, 3], 'Oasis Road': [3, 6], 'Mirage Road': [18, 10], 'Lizard Road': [21, 8], 'Gecko Lane': [10, 14], 'Cobra Lane': [13, 14], 'Sandstorm Road': [5, 18] },
      ends: [[0, 0], [23, 0], [21, 12], [3, 12]], rings: ['Oasis Roundabout'],
    },
    rows: [
      '@######################@',
      '#..Y...#...R.......S...#',
      '#......#...............#',
      '#......#........@#######',
      '#......#........#.#....#',
      '#.H....#.h..G.h.#.#....#',
      '#################.=....#',
      '#..h...#..h..h..#h=....#',
      '#......#........##+#####',
      '@##@...#........#.=....#',
      '...#...#h.......#.=..@##',
      '...#...#........#.#..#..',
      '...@##################..',
      '..........#..#....#.....',
      '..........#..#....#.....',
      '..........#..#...M#.....',
      '........oooooooo..#.....',
      '.....B..o......o..#.....',
      '..@#####o..O...o##@.....',
      '..#.....o......o........',
      '..#.....oooooooo........',
      '..#..h.....#............',
      '..#..h.....#............',
      '..@########@............',
    ],
  },
  harbour: {
    name: 'Harbour', about: 'Docks, warehouses and a goods railway, with ships out at sea.',
    theme: { ...GREEN, towers: WORKS, built: 'paving', shore: 'paving', most: 2 },
    most: 20, seed: 21, around: '~',
    traffic: [['truck', 'van', 'ambulance', 'truck-flat', 'taxi'], ['police', 'delivery', 'delivery-flat', 'suv', 'garbage-truck', 'hatchback-sports']],
    marks: { ...MARKS, D: 'docks' },
    streets: {
      names: { 'Beacon Road': [5, 2], 'Crane Road': [22, 4], 'Dock Road': [5, 12], 'Ferry Road': [2, 5], 'Sailor Road': [9, 4], 'Warehouse Road': [12, 7], 'Cargo Lane': [16, 9] },
      ends: [[2, 2], [22, 2], [22, 12], [2, 12]],
    },
    railways: [{ points: [[4, 4], [20, 4], [20, 10], [4, 10]], loop: true, trains: [GOODS] }],
    boats: [
      { model: 'ship-cargo-a', route: around(-5, -5, 29, 21), turn: 3, pace: 0.3 },
      { model: 'ship-ocean-liner-small', route: around(-5, -5, 29, 21), turn: 3, pace: 0.3, part: 0.25 },
      { model: 'ship-cargo-b', route: around(-5, -5, 29, 21), turn: 3, pace: 0.3, part: 0.5 },
      { model: 'ship-small', route: around(-5, -5, 29, 21), turn: 3, pace: 0.3, part: 0.75 },
      { model: 'boat-tug-a', route: around(-1.8, -1.8, 25.8, 17.8), turn: 2, pace: 0.25, part: 0.55 },
      { model: 'boat-fishing-small', route: around(-1.8, -1.8, 25.8, 17.8), turn: 2, pace: 0.25 },
      { model: 'boat-tow-a', at: [5, 15.1, 90] }, { model: 'boat-tug-b', at: [7, 15.1, 90] }, { model: 'boat-fishing-small', at: [9, 15.1, 270] },
      { model: 'boat-tow-b', at: [12, 15.1, 90] }, { model: 'boat-house-a', at: [15, 15.1, 90] }, { model: 'boat-tug-c', at: [17, 15.1, 270] },
      { model: 'boat-speed-a', at: [19, 15.1, 90] }, { model: 'buoy', at: [10.5, 16, 0] }, { model: 'buoy-flag', at: [21, 16, 0] },
    ],
    buildings: [
      ['industry/chimney-large', 6.6, 8.4, 0], ['industry/chimney-medium', 5.6, 8, 0], ['industry/detail-tank-large', 7, 6.4, 0], ['industry/water-tower', 11, 8.9, 0],
      ['industry/detail-tank', 18.4, 5.4, 0], ['industry/chimney-small', 13.5, 5.2, 0],
    ],
    things: [
      ...row(5, 'boats/cargo-container-a', 2.6, 13, 0.24, 0), ...row(5, 'boats/cargo-container-c', 2.6, 13.4, 0.24, 0), ...row(4, 'boats/cargo-container-b', 7.4, 13, 0.24, 0), ...row(4, 'boats/cargo-container-a', 7.4, 13.4, 0.24, 0),
      ...row(6, 'boats/cargo-container-b', 11.6, 13.4, 0.24, 0), ...row(4, 'boats/cargo-container-c', 11.6, 13, 0.24, 0), ...row(3, 'boats/cargo-pile-b', 16.4, 13, 0.5, 0), ...row(6, 'boats/cargo-container-a', 16.2, 13.4, 0.24, 0),
      ...row(6, 'boats/cargo-container-b', 19.2, 13, 0.24, 0), ...row(6, 'boats/cargo-container-c', 19.2, 13.4, 0.24, 0), ...row(2, 'boats/cargo-pile-a', 5, 9.2, 0.5, 0),
    ],
    rows: [
      '~~~~~~~~~~~~~~~~~~~~~~~~~',
      '~~...s..s....h.h.h.h...~~',
      '~.@###################@.~',
      '~.#..s.s.#.c.c.M.h.R..#.~',
      '~.#......#............#.~',
      '~.#h....B#............#.~',
      '~.#......#.h..h...S...#.~',
      '~.#......#<<<<<<#######.~',
      '~.#h.....#...c..#.h...#.~',
      '~.#......#......#.....#.~',
      '~.#......#......#.....#.~',
      '~.#..s.Y.#..s.s.#..s..#.~',
      '~.@#########z#########@.~',
      '~.,,,H,,,,s,,,D,,,,,,,,.~',
      '~~,,,,,,,,,,,,,,,,,,,,,~~',
      '~~~~~~~~~~~~~~~~~~~~~~~~~',
      '~~~~~~~~~~~~~~~~~~~~~~~~~',
    ],
  },
  industrial: {
    name: 'Factory town', about: 'Busy factories, tall chimneys and a canal, with goods trains and traffic lights.',
    theme: { ...GREEN, towers: WORKS, built: 'paving', most: 3 },
    most: 20, seed: 12,
    traffic: [['truck', 'van', 'ambulance', 'garbage-truck', 'delivery-flat', 'suv'], ['police', 'delivery', 'truck-flat', 'taxi', 'tractor-shovel', 'hatchback-sports']],
    marks: { ...MARKS, F: 'factory' },
    streets: {
      names: { 'Foundry Road': [12, 1], 'Piston Road': [23, 5], 'Canal Road': [12, 15], 'Weaver Road': [1, 4], 'Chimney Lane': [9, 3], 'Boiler Lane': [9, 9], 'Bridge Lane': [3, 6], 'Toymaker Road': [16, 5], 'Copper Road': [20, 10] },
      ends: [[1, 1], [23, 1], [23, 15], [1, 15]], rings: ['Foundry Roundabout'],
    },
    railways: [{ points: [[13, -3], [13, 13], [27, 13]], trains: [GOODS, COAL, TIMBER] }],
    boats: [{ model: 'boat-row-large', at: [5, 3.4, 0] }, { model: 'boat-row-small', at: [5, 8.6, 180] }, { model: 'boat-row-large', at: [5, 11.8, 180] }],
    buildings: [
      ['industry/chimney-large', 11, 7.6, 0], ['industry/chimney-large', 19.6, 5.4, 0], ['industry/chimney-medium', 20.8, 5.2, 0], ['industry/chimney-medium', 11.8, 6.2, 0],
      ['industry/detail-tank-large', 18.6, 7.4, 0], ['industry/detail-tank-large', 20.2, 7.4, 0], ['industry/detail-tank', 14.6, 7.3, 90], ['industry/water-tower', 7.2, 4.1, 0], ['industry/water-tower', 11.4, 12.2, 0],
      ...row(2, 'industry/solar-panel-landscape-group', 18.6, 3.6, 1.3, 0),
    ],
    things: [
      ...row(5, 'boats/cargo-container-a', 14.2, 11.9, 0.24, 0), ...row(4, 'boats/cargo-container-b', 14.2, 12.3, 0.24, 0), ...row(5, 'boats/cargo-container-c', 17.6, 12.1, 0.24, 0), ...row(4, 'boats/cargo-container-b', 19.4, 12.1, 0.24, 0),
      ...row(3, 'boats/cargo-pile-a', 6.2, 3.4, 0, 0.45), ...row(3, 'boats/cargo-pile-b', 14.4, 8.3, 0.45, 0), ...row(4, 'boats/cargo-container-a', 11.2, 4.4, 0.24, 0), ...row(4, 'boats/cargo-container-c', 11.2, 4.8, 0.24, 0),
      ...row(3, 'nature/log_stack', 10.8, 13.2, 0.4, 0),
    ],
    rows: [
      '.h.Y.r.s..s....s..s..h.f.',
      '.@###b#################@.',
      '.#.h.ryMy#ysyyyy#ysyysy#.',
      '.#...ryyy#yyyyyy#yyyyyy#.',
      'h#.f.ryys#yyyyys#yyyyys#h',
      '.#h..ryyoooyyyyF#yyyyyy#.',
      '.####b##oOoyyyyy#yyyyyy#H',
      '.#.S.rh.oooyyyyy#yyyyyy#.',
      'h#...r...#syyyys#syyyys#f',
      '.#...r.f.#ysyysy#ysyysy#h',
      '.#h..r..h###############.',
      'R#.f.r...#ysyyyy#yyByyh#.',
      '.#...r.f.#yyyyyy#yyyyyy#f',
      '.#...r..h#yyyyyy#yyyyyy#.',
      '.#.h.rh.y#yysyys#ysyysy#.',
      '.@###b#z###############@.',
      '.f.h.r.h..s..s..s..h.....',
    ],
  },
  railway: {
    name: 'Railway town', about: 'A main line, a steam railway, a large roundabout and seven level crossings. Stop when the red lights flash.',
    theme: { ...GREEN, kinds: [...TREES, ...nature('tree_oak', 'tree_oak_fall', 'tree_default_fall')], most: 3 },
    most: 20, limit: 40, seed: 17,
    traffic: [['taxi', 'van', 'ambulance', 'suv', 'truck'], ['police', 'delivery', 'hatchback-sports', 'tractor', 'suv-luxury', 'sedan-sports']],
    hills: [[4, 15, 3, 0.35], [23, 5, 3, 0.4]],
    marks: { ...MARKS, N: 'station' },
    streets: {
      names: { 'Signal Road': [5, 1], 'Whistle Road': [25, 5], 'Steam Road': [5, 17], 'Sleeper Road': [1, 5], 'Station Road': [13, 3], 'Platform Road': [13, 12], 'Engine Road': [3, 9], 'Carriage Road': [20, 9], 'Buffer Road': [22, 12] },
      ends: [[1, 1], [25, 1], [25, 17], [1, 17]], rings: ['Turntable Roundabout'],
    },
    railways: [
      { points: [[-3, 3], [28, 3]], trains: [BULLET, GOODS, DOUBLE, COAL] },
      { points: [[5, 5], [18, 5], [18, 14], [5, 14]], loop: true, trains: [STEAM] },
    ],
    buildings: [['industry/water-tower', 20, 13.2, 0], ['industry/detail-tank', 10, 13, 0], ['industry/chimney-medium', 23.4, 13.4, 0], ['industry/windmill', 3, 15, 90]],
    things: [...row(3, 'nature/log_stack', 14.4, 12.9, 0.4, 0), ...row(2, 'boats/cargo-container-a', 16.2, 12.8, 0.4, 0), ...row(2, 'boats/cargo-container-b', 16.2, 13.2, 0.4, 0)],
    rows: [
      '..f..h..h..c..c..h..h..f..',
      '.@#######################@',
      '.#..Y..h..N..#..c.M..h...#',
      '.#...........#...........#',
      '.#...........#...........#',
      '.#...........#...........#',
      '.#.ff..f.....#....f..ff..#',
      '.#.........ooooo.........#',
      '.#.h...h.S.o.f.o.H.h...h.#',
      '.##########ofOfo##########',
      '.#.h...B.h.o.f.o.c.c..Vh.#',
      '.#.........ooooo......V..#',
      '.#...........#........V..#',
      '.#..f.ff.....#.....ff.V..#',
      '.#...........#........V..#',
      '.#..f........#........V..#',
      '.#...h..R..h.#...h...cV..#',
      '.@#################z#####@',
      '..f.h...h..f....h...h..f..',
    ],
  },
  park: {
    name: 'Lakeside park', about: 'A forest in autumn, with a campsite and small boats on the lake.',
    theme: {
      ...GREEN, kinds: [...TREES, ...nature('tree_oak', 'tree_oak_fall', 'tree_default_fall', 'tree_fat_fall', 'tree_detailed', 'tree_detailed_fall')], most: 4, rocks: 0.05,
      stones: nature('rock_largeA', 'rock_tallA', 'stone_largeA'), plants: [...FLOWERS, ...nature('mushroom_redGroup', 'mushroom_tanGroup', 'log', 'stump_round')], growth: 3,
    },
    most: 20, seed: 30,
    traffic: [['suv', 'police', 'van', 'ambulance', 'suv-luxury', 'taxi'], ['police', 'hatchback-sports', 'delivery', 'tractor', 'sedan-sports']],
    hills: [[3, 6, 3, 0.45], [19, 15, 3, 0.35]],
    marks: { ...MARKS, C: 'campsite' },
    streets: {
      names: { 'Lakeside Road': [8, 1], 'Heron Road': [21, 5], 'Acorn Road': [4, 17], 'Badger Road': [1, 5], 'Campsite Lane': [5, 5], 'Otter Road': [8, 12], 'Kingfisher Road': [18, 12], 'Duck Lane': [13, 15] },
      ends: [[1, 1], [21, 1], [21, 17], [1, 17]], rings: ['Otter Roundabout'],
    },
    boats: [
      { model: 'boat-sail-a', route: around(9.4, 4.9, 16.6, 8.1), turn: 1.2, pace: 0.16 }, { model: 'boat-sail-b', route: around(9.4, 4.9, 16.6, 8.1), turn: 1.2, pace: 0.16, part: 0.5 },
      { model: 'boat-row-small', route: around(10.8, 5.9, 15, 7.2), turn: 0.6, pace: 0.09 }, { model: 'nature/canoe', route: around(10.8, 5.9, 15, 7.2), turn: 0.6, pace: 0.09, part: 0.5 },
      { model: 'boat-row-large', at: [8.4, 7.4, 20] }, { model: 'nature/canoe', at: [8.3, 6.5, 0] },
      ...[[16.2, 9, 0], [15.8, 9.2, 80], [15.4, 9, 200], [9, 8.6, 40], [9.4, 8.9, 120]].map((at) => ({ model: 'nature/lily_large', at })),
    ],
    things: [
      ['nature/tent_detailedOpen', 6.5, 5.2, 0], ['nature/tent_detailedClosed', 7.2, 4.4, 40], ['nature/tent_smallOpen', 6.3, 4.2, 330], ['nature/tent_smallClosed', 6.6, 8.6, 60], ['nature/tent_detailedOpen', 7.1, 9.4, 150],
      ['nature/campfire_stones', 6.9, 4.8, 0], ['nature/campfire_logs', 6.9, 4.8, 0], ['nature/campfire_stones', 7.3, 8.9, 0], ['nature/campfire_logs', 7.3, 8.9, 0], ['nature/statue_obelisk', 18.4, 10.3, 0],
      ['nature/log_stack', 6.4, 9.9, 90], ['nature/sign', 5.45, 3, 90],
    ],
    rows: [
      '.f.h..h..f.h..ff..h..f.',
      '.@###################@.',
      '.#.h.#..Y..h..h..S...#.',
      '.#...#...............#.',
      '.#f..#...~~~~~~~~....#.',
      '.#ff.#..~~~~~~~~~~.f.#.',
      '.#.f.#..~~~~~~~~~~ff.#.',
      '.#ff.#C.~~~~~~~~~~f..#.',
      '.#f..#..~~~~~~~~~~.f.#.',
      '.#.f.#...~~~~~~~~..ff#.',
      '.#...#...............#.',
      '.#.R.#.hB...ooo....M.#.',
      '.###########oOo#######.',
      '.#.h....h...ooo..H.h.#.',
      '.#.f.ff....f.#.f..f..#.',
      '.#..f........#....f..#.',
      '.#.h.....ff..#..f..h.#.',
      '.@###################@.',
      '..f...h..f..h...f..h...',
    ],
  },
  circuit: {
    name: 'World circuit', about: 'A long race track through beach, desert, snow, forest and farmland. Start and stop in the pits, and beat your best lap.',
    // everyone goes the same way round, anticlockwise. Laps are timed at the line, which goes across the pits too. A car
    // starts in the first box that is free, just before the line, and the pits are a place to stop, just after it
    circuit: { line: [20, 29], wide: 2.5, boxes: Array.from({ length: 12 }, (_, i) => [19.4 - i * 0.8, 27]) },
    theme: { ...GREEN, fields: { w: 'wheat', g: 'crops' }, most: 3 },
    zones: [
      { at: [13, 10, 30, 19], plants: [...FLOWERS, ...nature('plant_bushLarge')], growth: 4 },
      {
        at: [-3, -3, 12, 16], paint: 'autumn', kinds: nature('tree_oak_fall', 'tree_default_fall', 'tree_fat_fall', 'tree_detailed_fall', 'tree_oak'), most: 4, growth: 3,
        plants: nature('mushroom_redGroup', 'mushroom_tanGroup', 'log', 'stump_round', 'grass'),
      },
      { at: [13, -3, 29, 9], paint: 'snow', leaves: 'frost', shore: 'snow', kinds: ['tree-pine', 'tree-pine-tall', 'tree-pine-tall'], most: 4, rocks: 0.12, stones: ['rocks'], plants: [] },
      {
        at: [30, -3, 48, 14], paint: 'sand', kinds: [], rocks: 1, most: 2, stones: ['rocks', ...nature('rock_largeA', 'rock_tallA')], growth: 1,
        plants: nature('cactus_short', 'cactus_tall', 'cactus_tall'),
      },
      { at: [34, 13, 48, 24], paint: 'sand', kinds: nature('tree_palm', 'tree_palmTall', 'tree_palmBend', 'tree_palmShort'), most: 3, plants: nature('grass', 'plant_bush') },
      { at: [29, 24, 48, 35], built: 'paving', most: 2 },
    ],
    most: 12, limit: 120, seed: 26, around: '~', sight: 20,
    traffic: [[], []],                    // only the cars that children drive
    hills: [[18, 3, 5, 1.7], [26, 5, 3.5, 0.9], [36, 7, 3, 0.8], [30, 7, 2.5, 0.7], [6, 10, 3.5, 0.7], [20, 21, 3.5, 0.6], [9, 21, 3, 0.35]],
    marks: { P: 'pits' },
    streets: {
      names: {
        'Grand Prix Straight': [20, 29], 'Palm Bay Drive': [42, 17], 'Red Rock Run': [37, 11], 'Snow Pass': [27, 5], 'Alpine Descent': [18, 9],
        'Golden Wood Road': [11, 9], 'Windmill Bends': [12, 18], 'Pit Lane': [15, 27],
      },
      ends: [[2, 29], [39, 29], [42, 9], [33, 3], [14, 2], [16, 13], [3, 16]],
    },
    boats: [
      { model: 'ship-ocean-liner', route: around(-6, -6, 50, 38), turn: 3, pace: 0.3 }, { model: 'ship-cargo-b', route: around(-6, -6, 50, 38), turn: 3, pace: 0.3, part: 0.5 },
      { model: 'boat-speed-d', route: around(38.2, 15.4, 40.6, 20.4), turn: 0.6, pace: 0.5 }, { model: 'boat-sail-a', at: [37, 17, 30] }, { model: 'boat-sail-b', at: [44.2, 16, 200] },
      { model: 'boat-row-small', at: [21.6, 14.2, 60] }, { model: 'nature/canoe', at: [22.6, 15, 140] }, { model: 'boat-row-large', at: [30, 16, 10] },
    ],
    buildings: [
      ...row(3, 'industry/building-s', 13, 26.06, 1.7, 0), ...row(3, 'industry/building-s', 24.4, 26.06, 1.7, 0),   // garages
      ...row(6, 'made/grandstand', 12.5, 29.95, 1.5, 0, 180), ...row(6, 'made/grandstand', 23.5, 29.95, 1.5, 0, 180), ['industry/windmill', 13.6, 17.6, 90], ['industry/water-tower', 10.8, 25.2, 0],
    ],
    things: [['made/gantry', 20, 29, 90], ['nature/tent_detailedOpen', 8.6, 9.2, 40], ['nature/tent_smallClosed', 8.9, 10.2, 100], ['nature/campfire_logs', 8.2, 9.8, 0], ['nature/statue_obelisk', 39.6, 7.6, 0], ...row(3, 'nature/log_stack', 5, 6, 0.4, 0)],
    rows: [
      '~~~~~~~~~~~~~..~~....~~..~~~~~~~~~~~~~~~~~~~~',
      '~~~~~~~~~~~~..............~~....~~..~~~~~~~~~',
      '~~~~~~~~~~~~..@##ttt###@.~..........~~~~~~~~~',
      '~~~~....~~....#........#.~.@#####@..~~~~~~~~~',
      '~~............#........#...#.....#.~~~~~~~~~~',
      '~~.@#######@..#........#...#.....#.~~~~~~~~~~',
      '~~.#.......#..#........#...#.....#.~~~~~~~~~~',
      '~..#ffffff.#..@###@....#...#.....#.~...~~...~',
      '~f.#ffffff.#......#....#####.....#..........~',
      '~f.#ffffff.#.fff..#..............#...@####@.~',
      '~f.#ffffff.#.fff..#..............#...#....#.~',
      '~f.#ffffff.#.fff..@########@.....#...#....#.~',
      '~f.#ffffff.#...............#.....#...#..~~#~~',
      '~~.#ffffff.######...~~~~~..#.....@###@..~~=~~',
      '~~.#ffffff......#...~~~~~..#.~~~...~~~~~~~=~~',
      '~~.#.h..........#...~~~~~..#.~~~...~~~~~~~=~~',
      '~..@########@...#....~~~...#.~~~...~~~~~~~=~~',
      '~...wwwwwww.#...#..........#.~~~...~~~~~~~=~~',
      '~...wwwwwww.#...@##########@.~~~...~~~~~~~=~~',
      '~~~....h..h.#......................~~~~~~~=~~',
      '~~~...#######.ffff......fff........~~~~~~~=~~',
      '~~~gg.#.h.....ffff......fff........~~~~~~~=~~',
      '~~~gg.#.wwwwwgggffwwww..fff........~~~~~~~#~~',
      '~...h.#.wwwwwgggffwwww..fff.........s.....#~~',
      '~.@###@.wwwwwggg..wwww.................@##@..',
      '~.#............................c.s.c...#.....',
      '~.#...................P................#....~',
      '..#......>>>>>>>>>>>>>>>>>>>>>>V..s.s..#..~~~',
      '..#......^,,,,,,,,,,,,,,,,,,,,,V.......#..~~~',
      '..@####################################@..~~~',
      '.........................................~~~~',
      '~~~....~~....~~...~~....~~....~~...~~....~~~~',
    ],
  },
};

const built = new Map();
const made = new Map();                 // maps from codes. There is no end of these, so only the last few are kept
const plans = new Map();                // and their plans
const KEEP = 4;

/** The names of the maps, to choose from. */
export const MAP_LIST = Object.entries(MAPS).map(([id, { name, about, most }]) => ({ id, name, about, most }));
export const isMap = (id) => typeof id === 'string' && Object.hasOwn(MAPS, id);

/** Whether some text is a tidy code that this version can make a map from. */
export function isCode(code) {
  const what = readCode(code);
  return Boolean(what && Object.keys(CHOICES).every((part) => what[part]) && what.version >= 1 && what.version <= VERSION && !what.later && goTogether(what) && planned(code));
}

/** The plan for a code: quick to make, and enough for a small picture. */
export function planFor(code) {
  const plan = planned(code);
  if (!plan) throw new Error(`No map could be made from ${code}`);
  return plan;
}

/** The same, or null for the very few codes with no room for everything that was asked for. */
function planned(code) {
  if (!plans.has(code)) {
    if (plans.size >= KEEP) plans.delete(plans.keys().next().value);
    plans.set(code, makePlan(readCode(code), GREEN));
  }
  return plans.get(code);
}

/** A map, ready to drive on. It never changes, so any number of worlds can share it. */
export function mapFor(id) {
  if (isCode(id)) {
    const map = made.get(id) ?? { ...build(id, planFor(id)), made: true };
    made.delete(id);
    made.set(id, map);                   // the latest is last
    if (made.size > KEEP) made.delete(made.keys().next().value);
    return map;
  }
  if (!isMap(id)) throw new Error(`There is no map called ${id}`);
  if (!built.has(id)) built.set(id, build(id, MAPS[id]));
  return built.get(id);
}

function build(id, plan) {
  const ground = buildGround(plan);
  const network = buildNetwork(ground);
  placeCrossings(ground, network);
  return { id, name: plan.name, circuit: plan.circuit ?? null, theme: plan.theme, around: plan.around ?? '.', sight: plan.sight ?? 17, traffic: plan.traffic, most: plan.most, start: plan.start, ...ground, ...network, ...placeSigns(ground, network, plan.limit ?? 30), ...placeLights(ground, network), ...placeAddresses(ground, network, plan.streets) };
}
