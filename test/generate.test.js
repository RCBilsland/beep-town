// Maps from codes: the codes themselves, and that a code always makes the same good map.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { CHOICES, SEEDS, readCode, showCode, tidyCode, writeCode } from '../src/sim/mapcode.js';
import { VERSION, goTogether } from '../src/sim/generate.js';
import { isCode, isMap, mapFor, planFor } from '../src/sim/maps.js';
import { CHALLENGES, challengesOn, suits } from '../src/challenges.js';
import { checkGround } from './ground-checks.js';
import { checkRailways } from './railway-checks.js';

const of = (part) => Object.keys(CHOICES[part].of);
const code = (land, size, roads, traffic, seed, more = {}) => writeCode({ version: VERSION, land, size, roads, traffic, seed, ...more });

test('a code holds every choice and the seed', () => {
  for (const land of of('land')) for (const size of of('size')) for (const roads of of('roads')) for (const traffic of of('traffic')) for (const seed of [0, 12345, SEEDS - 1]) {
    const written = code(land, size, roads, traffic, seed);
    assert.match(written, /^[0-9A-HJKMNP-TV-Z]{10}$/);
    assert.deepEqual(readCode(written), { version: VERSION, land, size, roads, traffic, railway: 'none', water: 'none', hills: 'none', rings: 'none', oneway: 'none', single: 'none', later: 0, seed });
    assert.ok(isCode(written) && !isMap(written));
  }
  for (const railway of of('railway')) for (const water of of('water')) {
    const { railway: r, water: w } = readCode(code('town', 'large', 'some', 'busy', 99, { railway, water }));
    assert.deepEqual([r, w], [railway, water]);
  }
  for (const hills of of('hills')) for (const rings of of('rings')) for (const oneway of of('oneway')) for (const single of of('single')) {
    const read = readCode(code('town', 'large', 'some', 'busy', 99, { hills, rings, oneway, single }));
    assert.deepEqual([read.hills, read.rings, read.oneway, read.single], [hills, rings, oneway, single]);
  }
  assert.equal(readCode(code('town', 'large', 'some', 'busy', 99, { rings: 'large' })).later, 0);
  assert.throws(() => code('town', 'large', 'some', 'busy', 99, { version: 1, rings: 'large' }), /no rings large/);
  assert.throws(() => code('moon', 'small', 'few', 'quiet', 1));
  assert.throws(() => code('town', 'small', 'few', 'quiet', SEEDS));
});

test('a code can be typed in any style, and mistakes are found', () => {
  const right = code('forest', 'medium', 'many', 'busy', 1234567);
  assert.equal(tidyCode(` ${showCode(right).toLowerCase()} `), right);
  assert.equal(tidyCode('oil-0'), '0110');
  const letters = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  for (let i = 0; i < 10; i++) {
    for (const c of letters) if (c !== right[i]) assert.equal(readCode(right.slice(0, i) + c + right.slice(i + 1)), null, `${c} at ${i}`);
    for (let j = i + 1; j < 10; j++) {
      const swapped = [...right];
      [swapped[i], swapped[j]] = [swapped[j], swapped[i]];
      if (swapped.join('') !== right) assert.equal(readCode(swapped.join('')), null, `${i} and ${j} swapped`);
    }
  }
  for (const wrong of ['', 'town', '0000000000', right.slice(1), `${right}0`, null, undefined, 7]) assert.ok(!isCode(wrong), String(wrong));
});

test('a code from a later version is not made into the wrong map', () => {
  const later = writeCode({ version: VERSION + 1, land: 'town', size: 'small', roads: 'few', traffic: 'quiet', seed: 1 });
  assert.ok(readCode(later) && !isCode(later));
  assert.ok(!isCode(writeCode({ version: 1, later: 1, land: 'town', size: 'medium', roads: 'few', traffic: 'quiet', rings: 'some', seed: 1 })));
  assert.ok(!isCode(writeCode({ version: 0, land: 'town', size: 'small', roads: 'few', traffic: 'quiet', seed: 1 })));
  assert.ok(!isCode(writeCode({ version: VERSION, later: 1, land: 'town', size: 'small', roads: 'few', traffic: 'quiet', seed: 1 })));
});

// If this fails, codes that people have shared no longer make the map they had. Do not just change the
// numbers: keep the old way of making maps for old codes, and add a new version. See src/sim/generate.js.
test('codes still make the maps they always did', () => {
  const round = (list) => list.map(({ model, x, z, degrees }) => [model, x.toFixed(3), z.toFixed(3), Math.round(degrees)]);
  const mark = (id) => {
    const { name, buildings, trees, plants, streets, traffic, most, signs } = mapFor(id);
    const { rows, railways, boats, hills } = planFor(id);
    return createHash('sha256').update(JSON.stringify([rows, name, round(buildings), round(trees), round(plants), streets.map((s) => [s.name, s.numbers]), traffic, most, signs.length, ...(railways || boats ? [railways, boats] : []), ...(hills ? [hills] : []), ...(planFor(id).streets.rings ? [planFor(id).streets.rings] : []), ...(planFor(id).things ? [planFor(id).things] : [])])).digest('hex').slice(0, 12);
  };
  assert.deepEqual(Object.fromEntries(Object.keys(GOLDEN).map((id) => [id, mark(id)])), GOLDEN);
});
const GOLDEN = {
  '22M50001AM': '3e2b12cb8ea8',
  '2WPBR0007H': 'bb7844c2b37b',
  '314WG000B3': '07a6563f3ff9',
  '2K40R0005T': 'b81016dd1902',
  '2CNR3AEX74': '32c93c90030a',
  '34P80001CS': '07c6c1097a97',
  '2WQG0001Q6': '4a32e15a88c9',
  '22M00001AK': 'a54c80c77770',
  '29803T281V': 'f289b9a5b929',
  '2N800QQHHN': '34d4a4ed0f29',
  '2W002C9D0V': 'e647cd8cc0ba',
  '32M00000Z2': 'eef8658ef821',
  '3AP000001H': '2890829a4ce2',
  '3F81000020': '638b70abb48c',
  '260M00003N': 'c61a11cb2a9f',
  // version 2
  '4NAKC3A5FF': 'e0d9a4a98694',
  '44SBG9YBKT': '2bbd230c95bb',
  '4HAG0D8ENA': '95b9f17aa5e4',
  '54R3CGJHQ4': '612d9b26dcf8',
  '4T9XMEXG68': '24aa536e4f4d',
  '4Y9SW4Z702': '16ecfa1313ec',
  '5EA14J7K85': '43562de455f8',
  '5A8N8W5WE2': '42975fc40005',
};

test('several hundred codes all make a map, different for each seed, with as much road as was asked for', () => {
  const squares = {};
  for (const land of of('land')) for (const size of of('size')) for (const roads of of('roads')) {
    const drawings = new Set();
    for (let i = 0; i < 12; i++) {
      const { rows, name, streets, most } = planFor(code(land, size, roads, 'normal', (i * 350003 + 17) % SEEDS));
      assert.ok(rows[0].length <= (size === 'xlarge' ? 35 : 26), `${size} is ${rows[0].length} across`);
      assert.ok(name && most >= 12 && Object.keys(streets.names).length >= 5);
      drawings.add(rows.join());
      squares[`${size} ${roads}`] = (squares[`${size} ${roads}`] ?? 0) + (rows.join('').match(/[#zZ]/g).length) / 60;
    }
    assert.equal(drawings.size, 12);
  }
  console.log('squares of road, on average:', Object.entries(squares).map(([what, n]) => `${what} ${Math.round(n)}`).join(', '));
  // the main road is most of a small map, so there the difference is only a few squares
  for (const size of of('size')) assert.ok(squares[`${size} few`] + 2 < squares[`${size} some`] && squares[`${size} some`] + 2 < squares[`${size} many`], size);
});

test('a map from a code has only the challenges that suit any roads', () => {
  const map = mapFor(code('town', 'small', 'some', 'normal', 1));
  assert.deepEqual(challengesOn(map).map((c) => c.id), ['lap', 'signs', 'right', 'school', 'parcels', `delivery-${map.id}`, `round-${map.id}`]);
});

test('each kind of road or landmark on a map from a code has its own challenge', () => {
  const extra = (more, land = 'town') => challengesOn(mapFor(code(land, 'medium', 'many', 'normal', 11, more))).map((c) => c.id.split('-')[0]);
  for (const [more, id] of [[{ rings: 'some' }, 'ring'], [{ oneway: 'some' }, 'oneway'], [{ single: 'some' }, 'turns']]) {
    assert.ok(extra(more).includes(id) && !extra({}).includes(id), id);
  }
  let found = 0;
  for (let i = 0; i < 40; i++) {
    const map = mapFor(code(of('land')[i % 5], of('size')[i % 3], of('roads')[i % 3], 'normal', i * 70001 + 9, { railway: ['none', 'loop'][i % 2], water: ['none', 'sea'][(i >> 1) % 2] }));
    const has = (id) => challengesOn(map).some((c) => c.id === id);
    assert.deepEqual([has('catch'), has('keeper'), has('lights')], ['station' in map.places, 'lighthouse' in map.places, map.lights.length > 0]);
    found += has('catch') + has('keeper') + has('lights');
  }
  assert.ok(found > 20);
});

test('deliveries on a map from a code go to four real addresses on different roads, the same every time and on either side', () => {
  for (let i = 0; i < 60; i++) {
    const id = code(of('land')[i % 5], of('size')[i % 3], of('roads')[(i >> 1) % 3], 'normal', i * 70001 + 5, i % 2 && i % 3 ? { rings: 'some', oneway: 'some', single: 'some' } : {});
    const map = mapFor(id);
    const list = (side) => challengesOn(map, side).filter((c) => c.addresses).map((c) => c.addresses);
    const [one, several] = list('left');
    assert.deepEqual([one.length, several.length], [1, 3], id);
    const all = [...one, ...several];
    assert.equal(new Set(all.map((address) => address.replace(/^\d+ /, ''))).size, 4);
    for (const address of all) assert.equal(map.spotsFor(address).length, 2, address);
    assert.deepEqual(list('right'), list('left'));
  }
});

test('industrial land has mostly factories, with tanks, chimneys and cargo in paved yards', () => {
  for (const size of of('size')) {
    const id = code('industrial', size, 'some', 'normal', 77);
    const { buildings, plants } = mapFor(id);
    const yards = planFor(id).rows.join('').match(/y/g).length;
    const works = buildings.filter(({ model }) => model.startsWith('industry/building')).length;
    assert.ok(works > buildings.length / 3 && works > buildings.filter(({ model }) => model.startsWith('homes/')).length, `${size}: ${works} of ${buildings.length}`);
    assert.ok(yards >= 5 && buildings.some(({ model }) => /chimney|tank|tower|solar/.test(model)) && plants.some(({ model }) => model.startsWith('boats/cargo')), size);
  }
  assert.ok(!/y/.test(planFor(code('town', 'large', 'some', 'normal', 77)).rows.join('')));
});

test('version 2 has wide bends on most maps, and roundabouts with 3 and 4 exits. Version 1 has neither', () => {
  const seen = { 1: { bends: 0, exits: new Set() }, 2: { bends: 0, exits: new Set() } };
  for (const version of [1, 2]) {
    for (let i = 0; i < 40; i++) {
      const map = mapFor(code(of('land')[i % 6], of('size')[1 + (i % 3)], of('roads')[i % 3], 'normal', i * 70001 + 9, { version, rings: 'some' }));
      if (map.bends.size) seen[version].bends++;
      map.rings.forEach(([, , { arms }]) => seen[version].exits.add(arms.length));
    }
  }
  assert.deepEqual([seen[1].bends, [...seen[1].exits]], [0, [4]]);
  assert.ok(seen[2].bends >= 36, `${seen[2].bends} of 40`);
  assert.deepEqual([...seen[2].exits].sort(), [3, 4]);
});

test('an extra large map is larger than a large one, with more traffic', () => {
  const [large, extra] = ['large', 'xlarge'].map((size) => mapFor(code('town', size, 'some', 'busy', 77)));
  assert.ok(extra.W * extra.H > large.W * large.H * 1.4, `${extra.W} by ${extra.H}`);
  assert.ok(extra.traffic.flat().length > large.traffic.flat().length);
});

test('choices that do not go together are not a map, and every other mix is', () => {
  let n = 0;
  for (const size of of('size')) for (const railway of of('railway')) for (const water of of('water')) for (const roads of of('roads')) for (let i = 0; i < 5; i++) {
    const land = of('land')[i];
    const id = code(land, size, roads, 'normal', i * 70001 + 3, { railway, water });
    if (!goTogether({ size, railway, water })) { assert.ok(!isCode(id)); continue; }
    n++;
    const { rows, railways = [], boats = [], around } = planFor(id);
    const drawn = rows.join('');
    assert.equal(railways.filter((r) => r.loop).length, railway === 'loop' || railway === 'both' ? 1 : 0);
    assert.equal(railways.filter((r) => !r.loop).length, railway === 'line' || railway === 'both' ? 1 : 0);
    assert.equal(/r/.test(drawn), water === 'river');
    assert.equal(around === '~', water === 'sea');
    assert.ok(water !== 'lake' || drawn.match(/~/g).length >= 9);
    assert.equal(boats.length > 0, water !== 'none');
  }
  assert.equal(n, 52 * 15);
});

test('the train challenge is only for maps where the main road crosses a railway', () => {
  const offered = (railway) => CHALLENGES.some((c) => c.id === 'trains' && suits(c, mapFor(code('town', 'medium', 'some', 'normal', 5, { railway }))));
  assert.deepEqual(of('railway').map(offered), [false, false, true, true]);
});

test('every mix of special roads and hills that goes together makes a map with all of them', () => {
  let [n, none] = [0, 0];
  for (const size of of('size')) for (const railway of of('railway')) for (const water of of('water')) for (const rings of of('rings')) for (const oneway of of('oneway')) for (const single of of('single')) {
    if ([rings, oneway, single].every((choice) => choice === 'none')) continue;
    const choices = { railway, water, rings, oneway, single, hills: of('hills')[n % 3] };
    const id = code(of('land')[n % 5], size, of('roads')[n % 3], 'normal', n * 9001 + 3, choices);
    if (!goTogether({ size, ...choices })) { assert.ok(!isCode(id)); none++; continue; }
    n++;
    assert.ok(isCode(id), `${id} ${size} ${JSON.stringify(choices)}`);
    const { rows, streets, hills = [], most } = planFor(id);
    const drawn = rows.join('');
    assert.equal(/O/.test(drawn), rings !== 'none');
    assert.equal(mapFor(id).rings.filter(([, , ring]) => !ring.small).length, rings === 'large' ? 1 : 0);
    assert.equal(streets.rings?.length ?? 0, drawn.match(/O/g)?.length ?? 0);
    assert.equal(/[<>^V]/.test(drawn), oneway === 'some');
    assert.equal(drawn.match(/n/g)?.length ?? 0, single === 'some' ? 2 : 0);
    assert.equal(hills.length > 0, choices.hills !== 'none');
    assert.ok(most >= 7);
  }
  assert.ok(n > 180 && none > 100, `${n} do and ${none} do not`);
});

let more = 7;
const mixed = [];
for (const size of of('size')) for (const [railway, water] of [['loop', 'none'], ['line', 'river'], ['both', 'none'], ['line', 'lake'], ['loop', 'sea'], ['none', 'sea']]) {
  mixed.push(code(of('land')[mixed.length % 5], size, of('roads')[mixed.length % 3], 'busy', more += 7919, { railway, water }));
}
for (const size of of('size')) for (const [rings, oneway, single, hills] of [['some', 'none', 'none', 'steep'], ['none', 'some', 'none', 'gentle'], ['none', 'none', 'some', 'steep'], ['none', 'some', 'some', 'none']]) {
  mixed.push(code(of('land')[mixed.length % 5], size, of('roads')[mixed.length % 3], 'busy', more += 7919, { rings, oneway, single, hills, railway: size === 'small' ? 'none' : 'both' }));
}
mixed.push(code('town', 'large', 'many', 'busy', more, { rings: 'some', oneway: 'some', single: 'some', hills: 'steep', railway: 'line', water: 'river' }));
for (const size of ['medium', 'large', 'xlarge']) for (const [railway, water, hills] of [['none', 'river', 'steep'], ['loop', 'none', 'gentle'], ['line', 'lake', 'none'], ['none', 'sea', 'steep']]) {
  mixed.push(code(of('land')[mixed.length % 6], size, of('roads')[mixed.length % 3], 'busy', more += 7919, { railway, water, hills, rings: 'large' }));
}
mixed.forEach(checkGround);
checkRailways('maps from codes', mixed.map(mapFor));

let seed = 101;
for (const land of of('land')) for (const size of of('size')) for (const roads of ['few', 'many']) checkGround(code(land, size, roads, 'busy', seed += 7919));
