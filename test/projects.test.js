// The learning path and the projects: every map, challenge, picture and program that they mention is real,
// and following a project's steps does what its text says.

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { PATH, isSolved, projectCalled, readSolved } from '../src/path.js';
import { readProject, readYaml, toHtml } from '../src/markup.js';
import { challengesOn, faults, progress } from '../src/challenges.js';
import { mapFor } from '../src/sim/maps.js';
import { isCode } from '../src/sim/maps.js';
import { showCode, tidyCode } from '../src/sim/mapcode.js';
import { Sim } from '../src/sim/sim.js';
import { bumps, drive, pushedIn } from './helpers.js';
import { compileBlocks } from './advanced-checks.js';
import { EXAMPLES, sameBlocks } from '../src/programs.js';

const { BLOCKS } = await import('../src/blocks.js');
const folder = (id) => new URL(`../projects/${id}/en/`, import.meta.url);
const text = (id, name) => readFileSync(new URL(name, folder(id)), 'utf8');
const written = PATH.filter(({ id }) => existsSync(folder(id)));

test('the path is three Explore projects, two Design and one Invent, on maps and challenges that exist', () => {
  assert.deepEqual(PATH.map((p) => p.kind), ['Explore', 'Explore', 'Explore', 'Design', 'Design', 'Invent']);
  for (const { map, place, challenges } of PATH.filter((p) => p.map)) {
    assert.equal(mapFor(map).name, place);
    const names = Object.fromEntries(challengesOn(mapFor(map)).map((c) => [c.id, c.name]));
    for (const [id, name] of Object.entries(challenges)) assert.equal(names[id], name, `${id} on ${map}`);
  }
  for (const id of readdirSync(new URL('../projects/', import.meta.url), { withFileTypes: true }).filter((f) => f.isDirectory())) assert.ok(projectCalled(id.name), id.name);
  assert.equal(projectCalled('constructor'), null);
});

test('a challenge is solved on the map where it was solved, and older ones count on every map', () => {
  const solved = readSolved('town:lap,signs');
  assert.ok(isSolved(solved, 'town', 'lap'));
  assert.ok(!isSolved(solved, 'countryside', 'lap'));
  assert.ok(isSolved(solved, 'countryside', 'signs'));
  assert.equal(readSolved(null).size, 0);
});

test('project text becomes a page', () => {
  assert.deepEqual(readYaml('---\ntitle: A\ndescription:\n  Two\n  lines\nsteps:\n  - title: "One"\n    completion:\n      - engaged\n  - title: Two\n    challenge: true\n---'),
    { title: 'A', description: 'Two lines', steps: [{ title: 'One', completion: ['engaged'] }, { title: 'Two', challenge: true }] });
  assert.equal(toHtml('## Go **now**\n\nTwo\nlines'), '<h2>Go <strong>now</strong></h2>\n<p>Two lines</p>');
  assert.match(toHtml('`a < b`{:class="labdrive"}'), /<code class="labdrive">a &lt; b<\/code>/);
  assert.match(toHtml('![A *car*](images/a.png){:width="30px"}', { picture: (from) => `x/${from}` }), /<img src="x\/images\/a\.png" alt="A \*car\*" width="30px">/);
  assert.match(toHtml('--- task ---\n\n- one\n- two\n\n--- /task ---'), /data-task="1".*<ul><li>one<\/li><li>two<\/li><\/ul>/s);
  assert.throws(() => toHtml('--- task ---\nnever closed'), /not closed/);
  assert.throws(() => toHtml('--- tsak ---\n--- /tsak ---'), /Unknown/);
});

test('blocks are compared by what they are, not where they are', () => {
  const one = EXAMPLES.rules.state;
  const moved = JSON.parse(JSON.stringify(one, (key, v) => (key === 'x' ? 300 : v)));
  moved.blocks.blocks.forEach((block, i) => { block.id = `b${i}`; });
  assert.ok(sameBlocks(one, moved));
  assert.ok(!sameBlocks(one, EXAMPLES.rulesTown.state));
});

for (const { id, title } of written) {
  test(`${title}: every file, picture and block name is there`, () => {
    const pictures = new Set();
    const project = readProject((name) => text(id, name), (name) => { pictures.add(name); return name; });
    assert.equal(project.title, title);
    assert.ok(project.steps.length >= 6 && project.steps.length <= 10);
    for (const name of pictures) assert.ok(existsSync(new URL(name, folder(id))), name);
    const labels = BLOCKS.map(({ message0, args0 = [] }) => message0.replace(/%(\d)/g, (_, i) => {
      const { type, options } = args0[i - 1] ?? {};
      return type === 'field_dropdown' && options ? `(${options.map(([label]) => label).join('|')})` : '';
    }).replace(/%\{[^}]*\}/g, 'mph').replace(/\s+/g, ' ').trim());
    project.steps.forEach((step, i) => {
      assert.ok(step.html.startsWith(`<h2>${step.title}</h2>`), step.title);
      assert.doesNotMatch(step.html, /—|undefined|\*\*|\{:/, step.title);
      assert.equal((step.html.match(/<img(?![^>]*alt="[^"]{10,}")/g) ?? []).length, 0, `${step.title}: every picture is described`);
      if (step.questions) for (const question of step.html.split('<fieldset').slice(1)) assert.equal(question.split('data-right').length, 2, 'one right answer');
      for (const [, colour, name] of step.html.matchAll(/<code class="lab(\w+)">([^<]+)<\/code>/g)) {
        assert.equal(colour, /^when/.test(name) ? 'rules' : /speed limit/.test(name) ? 'signs' : /^head for/.test(name) ? 'places' : 'drive', name);
        const found = labels.some((label) => new RegExp(`^${label}`).test(name.replace(/drive at \d+ mph/, 'drive at mph')) || label.startsWith(name));
        assert.ok(found, `step ${i + 1} names a block that does not exist: ${name}`);
      }
    });
  });
}

const program = (id, name) => {
  const { blocks } = JSON.parse(text(id, name), (_, v) => (v?.shadow ? { block: v.shadow } : v));
  return compileBlocks(...blocks.blocks);
};
/** Drives one of a project's programs on its map, as the page does. Says when each of its challenges was first solved. */
const watcher = (id) => (name, seconds, model, each = () => {}) => {
  const { map, challenges } = projectCalled(id);
  const sim = new Sim({ map });
  const car = sim.addCar({ name: 'a', program: program(id, name), ...(model && { model }) });
  const solved = {};
  drive(sim, seconds, () => {
    if (sim.ticks % 6) return;
    each(sim, car);
    for (const c of challengesOn(sim.map).filter((one) => one.id in challenges)) {
      const p = progress(c, car, sim.map);
      if (p.done && p.clean) solved[c.id] ??= Math.round(sim.time);
    }
  });
  return { car, solved, mistakes: faults(car) };
};

test('First drive: each step does what its text says', () => {
  const watch = watcher('first-drive');
  const still = watch('resources/starter.json', 10);
  assert.equal(still.car.speed, 0, 'step 2: the car stays where it is');
  assert.ok(bumps(watch('solutions/1-set-off.json', 12).car) > 0, 'step 3: it bumps within about 10 seconds');
  const gap = watch('solutions/2-safe-gap.json', 90);
  assert.equal(bumps(gap.car), 0, 'step 4: it no longer bumps');
  assert.ok(gap.solved.lap, 'step 4: A clean lap is solved');
  const lucky = watch('resources/without-giving-way.json', 90);
  assert.ok(lucky.solved.town < 30, 'step 6: Into town is solved by luck');
  assert.ok(pushedIn(lucky.car) > 0, 'step 6: then it pushes in within a minute and a half');
  const town = watch('solutions/3-into-town.json', 240);
  assert.ok(town.solved.town);
  assert.deepEqual([bumps(town.car), pushedIn(town.car)], [0, 0], 'step 6: with the rule, it waits its turn');
});

test('Rules of the road: each step does what its text says', () => {
  const watch = watcher('rules-of-the-road');
  assert.ok(watch('resources/starter.json', 10).mistakes.overLimit > 0, 'step 2: it goes over the limit within about 10 seconds');
  const limit = watch('solutions/1-speed-limit.json', 150);
  assert.ok(limit.solved.signs < 100, 'step 3: Read the signs is solved on the first lap');
  assert.ok(limit.mistakes.bumps > 0, 'step 4: but it bumps within two and a half minutes');
  const bends = watch('solutions/2-bends.json', 240);
  assert.ok(bends.solved.signs);
  assert.deepEqual([bends.mistakes.bumps, bends.mistakes.overLimit], [0, 0], 'step 4: with the rule for bends it does not');
  const turn = watch('resources/turn-only.json', 65).mistakes;
  assert.ok(turn.bumps && turn.pushedIn && turn.jumped, 'step 5: everything goes wrong in about a minute');
  const fast = watch('resources/too-fast.json', 65).mistakes;
  assert.deepEqual([fast.bumps, fast.pushedIn, fast.jumped], [0, 0, 1], 'step 5: giving way leaves only the red light');
  const manners = watch('solutions/3-good-manners.json', 280);
  assert.ok(manners.solved.manners < 200, 'step 6: Good manners is solved in about three minutes');
  assert.deepEqual([manners.mistakes.bumps, manners.mistakes.pushedIn, manners.mistakes.jumped, manners.mistakes.overLimit], [0, 0, 0, 0]);
  let waited = 0;
  const trains = watch('solutions/3-good-manners.json', 600, undefined, (sim, car) => { if (car.active.has('shut') && car.speed < 0.05) waited ||= sim.time; });
  assert.ok(waited > manners.solved.manners && waited < manners.solved.manners + 120, 'step 6: it waits for a train within two more minutes');
  assert.deepEqual([trains.mistakes.bumps, trains.mistakes.jumped], [0, 0], 'step 6: it makes no mistakes in ten minutes');
  const order = program('rules-of-the-road', 'solutions/3-good-manners.json').rules.map(({ when }) => when);
  assert.ok(order.indexOf('shut') < order.indexOf('bend'), 'step 6: the crossing rule is above the one for bends');
  assert.ok(watch('resources/wrong-order.json', 80).mistakes.jumped > 0, 'quiz and step 8: in the wrong order it passes a red light');
});

test('Special delivery: each step does what its text says', () => {
  const watch = watcher('special-delivery');
  const wrong = ({ mistakes: { bumps, pushedIn, offRoad, jumped } }) => bumps + pushedIn + offRoad + jumped;
  assert.deepEqual(watch('resources/starter.json', 60).car.trip.stops, [], 'step 2: it never stops outside a house');
  assert.deepEqual(watch('solutions/1-head.json', 60).car.trip.stops, [], 'step 3: it drives past the red house');
  const stop = watch('solutions/2-stop.json', 60);
  assert.deepEqual([stop.car.trip.stops, stop.car.speed], [['red'], 0], 'step 4: it stops there and stays');
  assert.deepEqual(watch('solutions/2-stop.json', 20).car.trip.stops, ['red'], 'step 3: it takes less than 20 seconds to get there');
  const school = watch('solutions/3-school-run.json', 100);
  assert.ok(school.solved.school < 60);
  assert.deepEqual(school.car.trip.stops.slice(0, 3), ['red', 'school', 'red'], 'step 5: it goes back by itself');
  for (const name of ['solutions/4-round.json', 'solutions/5-talking.json']) {
    const round = watch(name, 130);
    assert.deepEqual(round.car.trip.stops.slice(0, 5), ['red', 'school', 'shop', 'campsite', 'red'], 'step 6: all four stops, then the first again');
    assert.ok(round.solved.school && round.solved.camp < 100, 'step 6: about a minute and a half');
    assert.equal(wrong(round), 0);
  }
  assert.equal(watch('solutions/5-talking.json', 30).car.said, 'Next stop, school!');
  assert.deepEqual(watch('resources/shop-and-campsite.json', 100).car.trip.stops.slice(0, 3), ['shop', 'campsite', 'shop'], 'quiz');
  const parcels = watch('resources/parcel-round.json', 120);
  assert.deepEqual([parcels.car.trip.stops.slice(0, 4), wrong(parcels)], [['shop', 'blue', 'yellow', 'red'], 0], 'step 8: the parcel round can be done');
});

test('Station taxi: each step does what its text says', () => {
  const watch = watcher('station-taxi');
  const wrong = ({ mistakes }) => Object.values(mistakes).reduce((sum, n) => sum + n, 0);
  assert.deepEqual([watch('resources/starter.json', 40).car.trip.stops, mapFor('railway').railways.crossings.length], [[], 7], 'step 2');
  for (const model of ['taxi', 'van', 'tractor-shovel', 'firetruck']) {
    const before = watch('solutions/1-catch.json', 200, model).mistakes;
    assert.ok(before.jumped > 0, `step 4: without the rule it goes past a closed one within about three minutes (${model})`);
    let waited = 0;
    let said = 0;
    // not just any stop near a crossing, as that may be a queue
    const taxi = watch('resources/crossing-message.json', 200, model, (sim, car) => {
      if (car.active.has('shut') && car.speed < 0.05) waited ||= sim.time;
      if (car.said === 'Waiting for the train') said ||= sim.time;
    });
    assert.ok(taxi.solved.catch <= 65, `step 3: about a minute (${model})`);
    assert.ok(taxi.solved.trains <= 90, `step 4: it goes over four level crossings in about a minute (${model})`);
    assert.ok(waited > 0 && waited < 200, `step 4: it waits at a closed one within about three minutes (${model})`);
    assert.ok(said > 0 && said <= waited + 1, `step 4: it says why (${model})`);
    assert.equal(wrong(taxi), 0, model);
  }
  let mistakes = 0;
  for (const [name, stops] of [['school-link', ['blue', 'station', 'red', 'school', 'blue']], ['hospital-visitors', ['blue', 'station', 'hospital', 'blue']], ['shopping-trip', ['shop', 'station', 'yellow', 'shop']]]) {
    for (const model of ['taxi', 'van', 'tractor']) {
      const careful = watch(`resources/${name}-20.json`, 180, model);
      assert.deepEqual([careful.car.trip.stops.slice(0, stops.length), wrong(careful)], [stops, 0], `step 6: ${name} is safe at 20 mph (${model})`);
      mistakes += wrong(watch(`resources/${name}-limit.json`, 180, model));
    }
  }
  assert.ok(mistakes > 0, 'step 6: some rounds make mistakes at the speed limit');
  assert.equal(watch('solutions/2-school-link.json', 40).car.said, 'All aboard for the station!');
});

test('City driver: each step does what its text says', () => {
  const watch = watcher('city-driver');
  const right = { bumps: 0, pushedIn: 0, jumped: 0 };
  const wrong = ({ mistakes: { bumps, pushedIn, jumped } }) => ({ bumps, pushedIn, jumped });
  const total = ({ mistakes }) => Object.values(mistakes).reduce((sum, n) => sum + n, 0);
  assert.deepEqual(wrong(watch('resources/starter.json', 30)), { ...right, jumped: 1 }, 'step 3: it passes a red light in the first half minute');
  assert.equal(total(watch('solutions/1-lights.json', 60)), 0, 'step 3: with the rule it waits');
  assert.deepEqual(wrong(watch('solutions/1-lights.json', 240)), { ...right, pushedIn: 1 }, 'step 4: then it pushes in within four minutes');
  for (const name of ['solutions/2-give-way.json', 'resources/without-lights.json']) {
    const fixed = watch(name, 240);
    assert.ok(fixed.solved.lights && total(fixed) === 0, `step 4: no mistakes in four minutes (${name})`);
  }
  // step 5: how long each order takes
  const orders = ['hospital school hall', 'hospital hall school', 'school hospital hall', 'school hall hospital', 'hall school hospital', 'hall hospital school'];
  const times = Object.fromEntries(orders.map((order) => {
    const [a, b, c] = order.split(' ');
    const places = { hospital: a, school: b, hall: c };
    const state = JSON.parse(text('city-driver', 'solutions/2-give-way.json'), (key, v) => (key === 'PLACE' ? places[v] : v));
    const sim = new Sim({ map: 'city' });
    const car = sim.addCar({ name: 'a', program: compileBlocks(...state.blocks.blocks) });
    while (car.trip.stops.length < 3 && sim.time < 150) sim.tick();
    assert.equal(car.trip.stops.join(' '), order);
    return [order, sim.time];
  }));
  const [best, ...others] = Object.entries(times).sort(([, a], [, b]) => a - b);
  assert.equal(best[0], 'school hall hospital');
  assert.ok(Math.abs(best[1] - 45) < 4 && Math.abs(others.at(-1)[1] - best[1] - 30) < 5, 'the slowest takes about half a minute longer');
  assert.ok(watch('solutions/3-quickest.json', 60).solved.errands < 50);
  // step 6: the example services
  for (const [name, stops] of [['resources/tour', ['hall', 'shop', 'hospital', 'school']], ['solutions/4-courier', ['shop', 'red', 'blue', 'yellow']], ['resources/clinic', ['red', 'hospital', 'yellow']]]) {
    for (const model of ['taxi', 'van', 'delivery', 'race-future']) {
      const service = watch(`${name}.json`, 180, model);
      assert.deepEqual([service.car.trip.stops.slice(0, stops.length), total(service)], [stops, 0], `${name} (${model})`);
    }
  }
  assert.ok(total(watch('resources/clinic-too-fast.json', 180, 'taxi')) > 0, 'step 6: without the junction rule it can still make a mistake');
});

test('Your own service: the example maps and services work', () => {
  const examples = [['island-post', '2T4RTBCC36', 'Hazel Pines', ['shop', 'red', 'blue', 'yellow']], ['works-shuttle', '38JM1N468G', 'Ivy Foundry', ['blue', 'red', 'shop']], ['night-taxi', '2JG00CS1AF', 'Plum Park', ['hospital', 'yellow', 'school', 'red']]];
  const ideas = text('your-own-service', 'step_2.md');
  assert.deepEqual([...ideas.matchAll(/Map code: \*\*([^*]+)\*\*/g)].map(([, code]) => code), examples.map(([, code]) => showCode(code)));
  for (const [name, code, place, stops] of examples) {
    assert.ok(isCode(tidyCode(code)) && ideas.includes(place));
    assert.equal(mapFor(code).name, place);
    for (const model of ['sedan-cockpit', 'van', 'truck', 'taxi']) {
      const sim = new Sim({ map: code });
      const car = sim.addCar({ name: 'a', model, program: program('your-own-service', `solutions/${name}.json`) });
      drive(sim, 180);
      assert.deepEqual(car.trip.stops.slice(0, stops.length), stops, `${name} (${model})`);
      assert.ok(Object.values(faults(car)).every((n) => !n), `${name}: three minutes without a mistake (${model})`);
    }
  }
});

test('the finished program of every project whose map has level crossings stops at them', () => {
  const finished = { 'rules-of-the-road': 'solutions/3-good-manners.json', 'station-taxi': 'solutions/2-school-link.json' };
  assert.deepEqual(PATH.filter(({ map }) => map && mapFor(map).railways?.crossings?.length).map(({ id }) => id), Object.keys(finished));
  for (const [id, name] of [...Object.entries(finished), ['your-own-service', 'resources/toolkit.json']]) {
    assert.ok(program(id, name).rules.some(({ when }) => when === 'shut'), id);
  }
});

// the text says which place in the list each challenge has
for (const { id, title, map, challenges } of written.filter((one) => one.map)) {
  test(`${title}: its challenges have the numbers that the text gives`, () => {
    const list = challengesOn(mapFor(map)).map((c) => c.name);
    const words = readdirSync(folder(id)).filter((f) => f.endsWith('.md')).map((f) => text(id, f)).join('\n');
    const numbered = [...words.matchAll(/\*\*(\d+)\. ([^*]+)\*\*/g)];
    for (const [, n, name] of numbered) assert.equal(list[n - 1], name);
    for (const name of Object.values(challenges)) assert.ok(numbered.some((found) => found[2] === name), name);
  });
}
