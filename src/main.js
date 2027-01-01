import { Sim, TICK, THINK_EVERY, RADAR_LENGTHS, SEE_LENGTHS, NOBODY } from './sim/sim.js';
import { View } from './view.js';
import { Sound } from './sound.js';
import { setUpVolume } from './volume.js';
import { createEditor, showLevel, save, load, reload, canOpen, setUnits, light, resize, setArrows, setRoads } from './blocks.js';
import { PLACES } from './sim/town.js';
import { VEHICLES, ratings } from './sim/vehicles.js';
import { OWN_PAINT, PAINTS, canPaint, paintsFor, readPaints } from './paint.js';
import { refusal, SharedTown } from './shared.js';
import { copyText, inviteLink } from './invite.js';
import { compile } from './compile.js';
import { EXAMPLES, sayExample } from './programs.js';
import { setUpCode } from './mycode.js';
import { isSolved, projectCalled, readSolved } from './path.js';
import { challengesOn as englishChallenges, cleanLaps, progress } from './challenges.js';
import { STARTS, startAfter } from './starts.js';
import { isRoadSide, mirrorProgram } from './sim/sides.js';
import { LIGHTS } from './sim/lights.js';
import { SIGNS } from './sim/signs.js';
import { convertProgram, limitIn, speedText, unitOf } from './sim/units.js';
import { p } from './sim/words.js';
import { t, language, LANGUAGES } from './i18n.js';
import { Arriving } from './download.js';
import { closeSplash, failSplash, openSplash, splashText } from './splash.js';
import { MAP_LIST, isCode, isMap, planFor } from './sim/maps.js';
import { showCode, tidyCode } from './sim/mapcode.js';
import { setUpMaking, whyNot } from './making.js';
import { FIRST_ZOOM, LocalMap, ZOOMS, nextZoom } from './localmap.js';
import { isAddress, squareAt } from './sim/addresses.js';
import { setUpMenus } from './menus.js';
import { Notice } from './notice.js';
import { lettering } from './look.js';
import { setUpDivider, setUpFullScreen } from './layout.js';
import { setUpFlying } from './flying.js';
import { Glancing, setUpLooking, waitingAt } from './looking.js';
import { setUpArrows } from './arrows.js';
import { version } from '../package.json';

const $ = (id) => document.getElementById(id);
const store = {                          // kept on this device only
  get(key) { try { return localStorage.getItem(`lab-${key}`); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(`lab-${key}`, value); } catch { /* storage is blocked */ } },
};

/** GitHub Pages has no server of ours, so there the browser that makes a shared world runs it. */
const DIRECT = import.meta.env.MODE === 'pages';
const DIGITS = DIRECT ? 6 : 4;           // in a world's number
Object.assign($('town-wanted'), { maxLength: DIGITS, pattern: `[0-9]{${DIGITS}}`, title: t('{n} digits', { n: DIGITS }) });
$('town-direct').hidden = !DIRECT;

const linked = new URLSearchParams(location.search).get('map');   // someone's code, in the address
const project = projectCalled(new URLSearchParams(location.search).get('project'));   // opened from the projects page
const ownMap = isCode(tidyCode(linked ?? '')) ? tidyCode(linked) : project?.map ?? store.get('map');
const ownSide = project ? 'left' : store.get('side');   // the projects are written for driving on the left
let alone = new Sim({ map: isMap(ownMap) || isCode(ownMap) ? ownMap : 'town', side: isRoadSide(ownSide) ? ownSide : 'left', empty: !project && store.get('traffic') === 'off' });   // the projects need traffic
let sim = alone;                         // or the shared town, while in one
let town = null;
const saved = store.get('vehicle');
let ownCar = alone.addCar({ name: 'My car', model: Object.hasOwn(VEHICLES, saved ?? '') ? saved : 'sedan-cockpit' });
let car = ownCar;
const TOUCH = { ArrowUp: $('arrow-up'), ArrowDown: $('arrow-down'), ArrowLeft: $('arrow-left'), ArrowRight: $('arrow-right') };
const arrows = ownCar.arrows = setUpArrows(TOUCH);   // a car in a shared world has none
const LEVELS = ['simple', 'starter', 'advanced'];
// someone new starts with Simple; a program from before there were levels opens as it was
let level = project ? project.level : LEVELS.includes(store.get('level')) ? store.get('level') : store.get('program') ? 'starter' : 'simple';
store.set('level', level);
let metric = store.get('units') === 'kmh';
setUnits(metric);
setRoads(sim.map);
const better = store.get('graphics') === 'better';
document.body.classList.toggle('better', better);
await lettering();
const workspace = createEditor($('editor'), level);
const sound = new Sound(store.get('sound') !== 'off');
let view;
let running = false;
let behind = 0;                          // simulated time still to run
let last = 0;
let fps = 0;                             // pictures drawn in the last second
let test = null;
let finished = false;
let finishedAt = 0;                      // the challenge clock stops here
let shownLaps = 0;                       // laps of a race track that have been told about
let checking = null;                     // the worker trying the program from the other traffic starts
let toShow = null;                       // the traffic start where it went wrong, if it did
let shownLog = null;
let wantEmergencies = false;
let shownCall = null;
let shownStops = 0;
const message = new Notice($('notice'));
const notice = (...what) => message.show(...what);

// ---- program ----

/** An example, for the units, side of the road and language in use. They are written for mph, the left and English. */
function example(key) {
  const { state, metric: written } = EXAMPLES[key];
  const inUnits = !metric ? state : written ?? convertProgram(state, true).state;
  return sayExample(sim.side === 'right' ? mirrorProgram(inUnits) : inUnits, t);
}

function deploy() {
  car.program = compile(workspace, metric, language);
  car.error = null;
  town?.program(car.program);
  const byArrows = car.program.arrows ?? [];
  arrows.use(town ? [] : byArrows);
  for (const [arrow, button] of Object.entries(TOUCH)) button.hidden = !arrows.uses(arrow);
  $('arrows').hidden = Boolean(town) || !byArrows.length;
}

/** Whether the child drives by hand, or has since the last restart. Challenges are then off. */
const byHand = () => !town && Boolean(car.program.arrows || car.trip.byHand);

/** The blocks a project starts with, if it has any and the child does not have them already. */
const STARTERS = import.meta.glob('../projects/*/en/resources/starter.json', { import: 'default' });
const starter = await STARTERS[`../projects/${project?.id}/en/resources/starter.json`]?.().catch((e) => { console.error(e); });
const code = setUpCode({
  now: () => ({ level, metric }),
  read: () => save(workspace),
  write: (state) => load(workspace, state),
  canOpen,
  notice,
  opened(text, madeAt) {
    if (LEVELS.includes(madeAt)) setLevel(madeAt);
    deploy();
    restart();
    message.opened(text, town && running);
  },
});
// any other blocks may be a child's work, even if they are the same as an example, so ask before opening the project's
const offerStarter = code.begin(project, starter);
deploy();
workspace.addChangeListener((e) => {
  if (e.isUiEvent) return;
  deploy();
  if (!workspace.isDragging()) code.changed();
});

const levelOf = (e) => (e.simple ? 'simple' : e.advanced ? 'advanced' : 'starter');
for (const [value, label] of [['simple', t('Simple')], ['starter', t('Starter')], ['advanced', t('Advanced')]]) {
  const group = Object.assign(document.createElement('optgroup'), { label });
  group.append(...Object.entries(EXAMPLES).filter(([, e]) => levelOf(e) === value).map(([key, e]) => new Option(t(e.name), key)));
  $('example').append(group);
}

function setLevel(wanted) {
  level = wanted;
  store.set('level', level);
  $('level').value = level;
  showLevel(workspace, level);
}
$('level').value = level;
$('level').onchange = (e) => setLevel(e.target.value);

$('example').onchange = (e) => {
  if (!e.target.value) return;
  const needed = levelOf(EXAMPLES[e.target.value]);
  const change = level === 'simple' ? needed !== 'simple' : needed !== 'starter';   // Advanced has every Starter block
  code.start({ name: t(EXAMPLES[e.target.value].name), state: example(e.target.value), level: change ? needed : level });
  e.target.value = '';
};

// ---- projects ----

window.name = 'self-driving-lab';        // so that the projects page comes back to this tab
const latest = project ?? projectCalled(store.get('project'));
if (latest) $('projects').href += `?project=${latest.id}`;
$('start-new').onclick = () => {
  $('start-dialog').close();
  code.start({ name: project.title, project: project.id, metric: false, state: starter });
};
$('start-keep').onclick = () => $('start-dialog').close();

// ---- controls ----

const SLOW = 4000;                        // milliseconds before saying why it may be taking so long
/**
 * Says that a map is on its way, and how much of it has arrived. The number is not read out, as it changes all the time.
 * Call what this returns when it is over. `began` is in milliseconds since the page was opened.
 */
function showLoading(map, began = performance.now()) {
  const arriving = view.arriving = new Arriving();
  const percent = new Intl.NumberFormat(LANGUAGES[language].tag, { style: 'percent' });
  const count = Object.assign(document.createElement('span'), { className: 'count' });
  const bar = Object.assign(document.createElement('progress'), { max: 1, value: 0 });
  for (const part of [count, bar]) part.setAttribute('aria-hidden', 'true');
  openSplash();
  splashText.replaceChildren(t('Loading {map}…', { map: t(map.name) }), ' ', count, bar);
  let told = false;
  const update = () => {
    if (!bar.isConnected) return;        // another map is on its way instead
    bar.value = arriving.part;
    count.textContent = percent.format(Math.floor(arriving.part * 100) / 100);
    if (told || performance.now() - began < SLOW) return;
    told = true;
    splashText.append(Object.assign(document.createElement('span'), { className: 'slow', textContent: t('This can take longer on a slow connection.') }));
  };
  update();
  const timer = setInterval(update, 50);
  return (close = true) => {
    clearInterval(timer);
    if (close && bar.isConnected) closeSplash();
  };
}

function setRunning(on, tell = true) {
  if (town && tell && on !== running) {
    if (on) {
      finished = false;
      town.drive();
    } else {
      town.stop();
    }
  }
  running = on;
  behind = 0;
  const label = !on ? t('Drive') : town ? t('Stop') : t('Pause');
  $('drive').dataset.does = !on ? 'drive' : town ? 'stop' : 'pause';   // which picture it shows
  $('drive').title = label;
  $('drive').setAttribute('aria-label', label);
}

function restart() {
  stopChecking();
  if (town) {
    if (running) town.drive();
    else {
      town.forget();
      town.program(car.program);         // and the vehicle, in case the host starts the car
    }
  } else {
    sim.reset();
  }
  view?.resetCamera();
  finished = false;
  behind = 0;
}

$('drive').onclick = () => {
  notice('');
  setRunning(!running);
  if (running && byHand()) notice($('by-hand').textContent, '', 8);
};
$('restart').onclick = restart;
/** Moves the other cars to their next start, or to the one where the program has just gone wrong. */
$('traffic').onclick = () => {
  sim.trafficShift = toShow ?? startAfter(sim.trafficShift);
  toShow = null;
  restart();
  const n = STARTS.indexOf(sim.trafficShift);
  notice(n ? t('The other cars now start in different places ({n} of {total}). Restart ↻ keeps them there.', { n, total: STARTS.length - 1 })
    : t('The other cars start in their usual places again.'), '', 8);
};
$('step').onclick = () => {
  setRunning(false);
  for (let i = 0; i < THINK_EVERY; i++) sim.tick();
};
/** Emergencies happen when the box is ticked, or when the challenge needs them. */
function setEmergencies() {
  if (town) {                            // a shared town has none
    restart();
    return;
  }
  const needed = Boolean(challenge.emergencies) && !byHand();
  $('emergency').disabled = needed || Boolean(sim.map.circuit);   // a race track has only its lap times
  $('emergency').checked = needed || (wantEmergencies && !sim.map.circuit);
  // where the challenge is to make way, the traffic answers the calls whatever the child drives
  sim.setEmergencies($('emergency').checked, { answer: !needed || Boolean(challenge.vehicle) });
  restart();
}
$('emergency').onchange = (e) => {
  wantEmergencies = e.target.checked;
  setEmergencies();
  if (wantEmergencies && isEmergency(car.model)) notice(t('Emergency calls will come to you. Blocks for answering them are in the Advanced Emergencies menu.'), '', 8);
  else if (wantEmergencies && sim.empty) notice(t('There is no traffic to answer emergency calls. Choose an emergency vehicle, or turn on Traffic in the World menu.'), '', 8);
  else if (wantEmergencies) notice(t('The ambulance and police car will answer emergency calls. Other traffic makes way. Will your car?'), '', 8);
};
$('sensors').onchange = (e) => { view.showSensors = e.target.checked; };

// ---- drawers at the sides of the picture, and below the controls ----

/** A tab that brings its panel into view. Whether it is out is remembered on this device. */
function setUpDrawer(id, key) {
  const drawer = $(id);
  const tab = drawer.querySelector('[aria-expanded]');
  const show = (on) => {
    drawer.classList.toggle('open', on);
    tab.setAttribute('aria-expanded', String(on));
  };
  show(store.get(key) === 'on');
  tab.onclick = () => {
    show(!drawer.classList.contains('open'));
    store.set(key, drawer.classList.contains('open') ? 'on' : 'off');
  };
}
setUpDivider(document.querySelector('main'), $('divider'), store);
setUpFullScreen($('world'), $('full'), [document.querySelector('header'), $('editor'), $('divider')]);
setUpDrawer('values-drawer', 'live');
setUpDrawer('map-drawer', 'local-map');
setUpDrawer('details', 'details');

const localMap = new LocalMap($('local-map'));
function setZoom(zoom) {
  localMap.zoom = ZOOMS.includes(zoom) ? zoom : FIRST_ZOOM;
  // a button that is turned off would lose the keyboard's place, so these are only marked as off
  $('zoom-in').setAttribute('aria-disabled', String(localMap.zoom === ZOOMS[0]));
  $('zoom-out').setAttribute('aria-disabled', String(localMap.zoom === ZOOMS.at(-1)));
  store.set('map-zoom', localMap.zoom);
}
setZoom(Number(store.get('map-zoom')));
$('zoom-in').onclick = () => setZoom(nextZoom(localMap.zoom, true));
$('zoom-out').onclick = () => setZoom(nextZoom(localMap.zoom, false));
let wheeled = 0;                         // a trackpad sends many small turns
$('map-panel').addEventListener('wheel', (e) => {
  e.preventDefault();
  if (Math.sign(e.deltaY) !== Math.sign(wheeled)) wheeled = 0;
  wheeled += e.deltaY * (e.deltaMode ? 30 : 1);
  if (Math.abs(wheeled) < 60) return;
  setZoom(nextZoom(localMap.zoom, wheeled < 0));
  wheeled = 0;
}, { passive: false });

/** The button for the views has the picture of the one in use. Looking both ways is only seen from the driver's seat. */
function showView() {
  const { value, selectedOptions: [{ text: name }] } = $('view');
  for (const picture of $('view-open').querySelectorAll('svg')) picture.toggleAttribute('hidden', picture.dataset.for !== value);
  $('view-open').title = `${t('View')}: ${name}`;
  $('view-open').setAttribute('aria-label', $('view-open').title);
  $('glance').disabled = value !== 'driver';
}
$('view').onchange = () => {
  showView();
  if (!town?.watching) view.mode = $('view').value;
  if (byHand()) $('canvas').focus();     // so that the arrow keys drive, and do not open the menu again
};
showView();
const LOOKS = { left: $('look-left'), right: $('look-right') };
const looking = setUpLooking(LOOKS, () => view?.mode === 'driver');
const glancing = new Glancing();
$('glance').checked = (store.get('glance') ?? (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'on')) !== 'off';
$('glance').onchange = (e) => store.set('glance', e.target.checked ? 'on' : 'off');
setUpVolume($('sound-bar'), sound, store);
$('units').value = metric ? 'kmh' : 'mph';
$('units').onchange = (e) => {
  const { state, sure } = convertProgram(save(workspace), e.target.value === 'kmh');
  metric = e.target.value === 'kmh';
  setUnits(metric);
  reload(workspace, state);
  showLevel(workspace, level);
  store.set('units', e.target.value);
  code.converted();
  deploy();
  view?.setUnits(metric);
  showGoals();
  notice(`${t('Speeds are now in {unit}, and the ones in your blocks have been changed to match.', { unit: metric ? 'km/h' : 'mph' })}${sure ? ''
    : ` ${t('Some of your blocks do sums with speeds, so check their numbers.')}`}`, '', sure ? 6 : 12);
};
setUpMenus($('bar'));
setUpMenus($('view-bar'));
$('language').append(...Object.entries(LANGUAGES).map(([id, { name, tag }]) => Object.assign(new Option(name, id, false, id === language), { lang: tag })));
$('language').onchange = (e) => {
  store.set('language', e.target.value);
  location.reload();
};
$('graphics').value = better ? 'better' : 'simple';
$('graphics').onchange = (e) => {
  store.set('graphics', e.target.value);
  location.reload();
};

// ---- addresses ----

/** The blocks offer the roads of the map in use. */
function showRoads() {
  setRoads(sim.map);
  showLevel(workspace, level);
}

const KINDS = {
  parking: t('Car park'), crossing: t('Zebra crossing'), tunnel: t('Tunnel'), sea: t('Sea'), forest: t('Forest'), field: t('Field'),
  levelCrossing: t('Level crossing'), railway: t('Railway'),
  bridge: t('Bridge'), river: t('River'), narrow: t('Single track road'), oneWay: t('One way road'),
  land: t('Open land'), road: t('Road'), building: t('Building'),
};
/** What is at a point of the map, and its address, for someone to read. */
function describeSpot(x, z) {
  const { kind, place, ring, roads, address, near } = sim.map.lookAt(x, z);
  const square = squareAt(sim.map, x, z, sim.side === 'right');
  const what = ring ?? (kind === 'junction' ? t('Junction of {roads}', { roads: roads.join(', ') }) : place ? capital(t(place.name)) : KINDS[kind]);
  const where = ring || kind === 'junction' ? '' : near ? t('near {address}', { address }) : address;
  return [what, where, square && t('square {square}', { square })].filter(Boolean).join(', ');
}
$('canvas').onclick = (e) => {
  if (flying?.dragged) return;
  const at = view?.map && view.pick(e.clientX, e.clientY);
  if (at) notice(`${describeSpot(...at)}.`, '', 8);
};

// ---- maps ----

for (const id of ['map', 'town-map']) $(id).append(...MAP_LIST.map((m) => new Option(t(m.name), m.id)));
const ANY_CODE = 'code';                 // the choice of typing a code for a new shared world
$('town-map').append(new Option(t('Type a map code…'), ANY_CODE));
/** Puts a map made from a code in the lists, in place of the last one. */
function listMade({ id, name }) {
  for (const list of [$('map'), $('town-map')]) {
    list.querySelector('.made')?.remove();
    list.insertBefore(Object.assign(new Option(name, id), { className: 'made' }), list.querySelector(`[value="${ANY_CODE}"]`));
  }
  $('town-map').value = id;              // most likely the one to share
  aboutMap();
}
/** The map chosen for a new shared world: one of ours, or a tidy code, which may be wrong. */
const mapToShare = () => ($('town-map').value === ANY_CODE ? tidyCode($('town-map-code').value) : $('town-map').value);
function aboutMap() {
  const map = mapToShare();
  const typing = $('town-map').value === ANY_CODE;
  $('town-map-code-label').hidden = !typing;
  $('town-map-code').required = typing;
  const { name, about, most } = MAP_LIST.find((m) => m.id === map) ?? (isCode(map) ? planFor(map) : {});
  $('town-map-about').textContent = most ? `${about ? t(about) : `${name}.`} ${t('Room for {n} cars.', { n: most })}` : map.length >= 10 ? whyNot(map) : '';
}
$('town-map').value = 'countryside';
$('town-map').onchange = $('town-map-code').oninput = aboutMap;
aboutMap();
if (isCode(sim.map.id)) listMade(sim.map);
$('map').value = sim.map.id;

/** Draws a map, unless it is there already. */
async function showMap(map) {
  if (view.map === map) return;
  const stop = showLoading(map);
  try { await view.setMap(map); } finally { stop(); }
  notice('');
}

/** The tick for traffic shows what the world in use has. A shared one stays as it was made. */
function showTraffic() {
  const none = !town && !sim.traffic.length;   // a race track never has any, whatever was chosen for other maps
  $('others').checked = !sim.empty && !(sim.map.circuit && !town);
  $('others').disabled = Boolean(town) || Boolean(sim.map.circuit);
  $('traffic').disabled = Boolean(town) || none;   // nothing to start in different places
}

/** Starts the child's own world again on another map, on the other side of the road, or with or without traffic. */
async function changeWorld({ map = alone.map.id, side = alone.side, empty = alone.empty }, news) {
  setRunning(false);
  const controls = ['map', 'side', 'others', 'drive', 'step', 'restart', 'traffic', 'garage-open', 'town-open', 'make-open', 'challenge-pick'];
  for (const c of controls) $(c).disabled = true;
  let stop = () => {};
  try {
    if (map !== alone.map.id) {
      stop = showLoading(isCode(map) ? planFor(map) : MAP_LIST.find((m) => m.id === map));
      await new Promise((ready) => { setTimeout(ready, 30); });    // so that it can be seen before the work starts
    }
    const next = new Sim({ map, side, empty });
    const all = challengesIn(next);
    const wanted = all.find((c) => c.id === challenge.id) ?? all.find((c) => c.maps) ?? all[0];
    const nextCar = next.addCar({ name: 'My car', model: modelFor(wanted), program: car.program });
    nextCar.arrows = arrows;
    await Promise.all([view.fetchMap(next.map), ...next.vehicles.map((v) => view.prepare(v.model))]);
    await view.setMap(next.map);         // last, so that everything below changes at the same moment as the picture
    sim = alone = next;
    car = ownCar = nextCar;
    challenge = wanted;
    toShow = null;
    store.set('map', map);
    store.set('side', side);
    store.set('traffic', empty ? 'off' : 'on');
    store.set('challenge', challenge.id);
    showRoads();
    showVehicle();
    listChallenges();
    showGoals();
    view.show(sim);
    setEmergencies();
    notice(news, '', 0);
  } catch (error) {
    console.error(error);
    await showMap(alone.map).catch(() => {});
    notice(t('That could not be loaded. Please try again.'), 'bad');
  }
  for (const c of controls) $(c).disabled = false;
  showTraffic();
  if (isCode(alone.map.id)) listMade(alone.map);
  $('map').value = alone.map.id;
  $('side').value = alone.side;
  stop();
}

$('map').onchange = (e) => {
  if (isCode(e.target.value)) {
    changeWorld({ map: e.target.value }, aboutMade(e.target.value, e.target.selectedOptions[0].text));
    return;
  }
  const { id, name, about } = MAP_LIST.find((m) => m.id === e.target.value);
  changeWorld({ map: id }, `${t(name)}: ${t(about)}`);
};
const aboutMade = (code, name) => t('{map} has the code {code}. It makes the same map for anyone who types it into Make a map.', { map: name, code: showCode(code) });
setUpMaking({
  now: () => ({ map: alone.map.id, side: alone.side }),
  opening: () => setRunning(false),
  drive: (code, name) => changeWorld({ map: code }, aboutMade(code, name)),
});
$('side').value = $('town-side').value = alone.side;
$('side').onchange = (e) => {
  const side = $('town-side').value = e.target.value;
  changeWorld({ side }, `${side === 'left' ? t('Everyone now drives on the left, and the map is a mirror image.')
    : t('Everyone now drives on the right, and the map is a mirror image.')} ${t('Your blocks have not changed, so check any that say left or right.')}`);
};

showTraffic();
$('others').onchange = (e) => changeWorld({ empty: !e.target.checked }, e.target.checked ? t('The traffic is back.')
  : t('There is no traffic now, so you can check your program on empty roads. Challenges count as solved only with traffic.'));

// ---- garage ----

let picked = car.model;
let paints = readPaints(store.get('paints'));   // vehicle -> the colour the child has painted it
let trying = { ...paints };              // the same while choosing, until the child decides

const isEmergency = (model) => Boolean(VEHICLES[model].beacons);

/** The vehicle to use: the child's own, unless the challenge needs an emergency vehicle and it is not one. */
function modelFor(c) {
  const saved = store.get('vehicle');
  const own = Object.hasOwn(VEHICLES, saved ?? '') ? saved : 'sedan-cockpit';
  return c.vehicle && !byHand() && !isEmergency(own) ? c.vehicle : own;
}

/** Shows a vehicle's picture. A painted one is made from its model, and the old picture stays until it is ready. */
async function showPicture(image, model, paint = null) {
  const wanted = image.dataset.shows = `${model} ${paint}`;
  const plain = `./previews/${model}.png`;
  if (paint === null || !view) {
    image.src = plain;
    return;
  }
  let src = plain;
  try { src = await view.picture(model, paint); } catch (e) { console.error(e); }
  if (image.dataset.shows === wanted) image.src = src;
}

/** Shows which vehicle the car is, and gives it its colour. */
function showVehicle() {
  car.paint = paints[car.model] ?? null;
  showPicture($('my-picture'), car.model, car.paint);
  $('my-vehicle').textContent = t(VEHICLES[car.model].name);
}

function showProfile(id) {
  picked = id;
  $('profile-name').textContent = t(VEHICLES[id].name);
  $('profile-top').textContent = t('Up to {speed}', { speed: speedText(VEHICLES[id].top, metric) });
  $('bars').replaceChildren(...Object.entries(ratings(id)).flatMap(([name, value]) => {
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    const bar = document.createElement('i');
    dt.textContent = t(name);
    dd.setAttribute('aria-label', `${Math.round(value * 100)}%`);
    bar.style.width = `${value * 100}%`;
    dd.append(bar);
    return [dt, dd];
  }));
  showPaints(id);
}

/** The colours for a vehicle, starting with its own. */
function showPaints(model) {
  const name = (paint) => (paint === null ? t('Original') : t(PAINTS[paint].name));
  const now = trying[model] ?? null;
  $('paint-name').textContent = canPaint(model) ? name(now) : t('This vehicle keeps its own colours.');
  $('paints').replaceChildren(...(canPaint(model) ? [null, ...paintsFor(model)] : []).map((paint) => {
    const label = document.createElement('label');
    const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'paint', value: paint ?? '', checked: paint === now });
    input.setAttribute('aria-label', name(paint));
    label.title = name(paint);
    label.style.setProperty('--paint', (paint === null ? OWN_PAINT[model] : PAINTS[paint]).shown);
    input.onchange = () => {
      if (paint === null) delete trying[model];
      else trying[model] = paint;
      $('paint-name').textContent = name(paint);
      showPicture(pictures.get(model), model, paint);
    };
    label.append(input);
    return label;
  }));
}

const pictures = new Map();              // vehicle -> its picture in the garage

$('vehicles').append(...Object.keys(VEHICLES).map((id) => {
  const label = document.createElement('label');
  const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'vehicle', value: id });
  const picture = Object.assign(new Image(), { src: `./previews/${id}.png`, alt: '', loading: 'lazy' });
  pictures.set(id, picture);
  input.onchange = () => showProfile(id);
  label.append(input, picture, t(VEHICLES[id].name));
  return label;
}));
showVehicle();
$('garage-open').onclick = () => {
  setRunning(false);
  trying = { ...paints };
  for (const [model, picture] of pictures) {
    const wanted = `${model} ${trying[model] ?? null}`;
    if ((picture.dataset.shows ?? `${model} null`) !== wanted) showPicture(picture, model, trying[model]);
  }
  showProfile(car.model);
  for (const input of $('vehicles').querySelectorAll('input')) input.disabled = Boolean(challenge.vehicle) && !byHand() && !isEmergency(input.value);
  $('vehicles').querySelector(`[value="${car.model}"]`).checked = true;
  $('garage').showModal();
};
$('garage-choose').onclick = async () => {
  const model = picked;
  $('garage-choose').disabled = true;
  try {
    await view.prepare(model);
    paints = { ...trying };
    store.set('paints', JSON.stringify(paints));
    if (model === car.model) {           // a new colour changes nothing about the drive
      showVehicle();
      town?.program(car.program);        // which sends the colour too
      $('garage-choose').disabled = false;
      $('garage').close();
      return;
    }
    car.model = model;
    store.set('vehicle', model);
    showVehicle();
    showBest();                          // each vehicle has its own on a race track
    restart();
    notice(t('{vehicle}: up to {speed}. Does your program still work?', { vehicle: t(VEHICLES[model].name), speed: speedText(VEHICLES[model].top, metric) }), '', 8);
  } catch (e) {
    console.error(e);
    notice(t('That vehicle could not be loaded. Please try again.'), 'bad');
  }
  $('garage-choose').disabled = false;
  $('garage').close();
};

// ---- challenges ----

const worded = new Map();
/** The challenges on a map, worded for the side of the road and the language. They are always the same ones, so that they can be compared. */
function challengesOn(map, side) {
  const key = `${map.id} ${side}`;
  if (!worded.has(key)) {
    worded.set(key, englishChallenges(map, side).map((c) => ({
      ...c, name: t(c.name), brief: t(c.brief, c.gaps), hint: t(c.hint), goals: c.goals.map((g) => ({ ...g, text: t(g.text) })),
    })));
  }
  return worded.get(key);
}
/** Challenges that can be done in one of the child's own worlds. Without traffic there is nobody to make way for. */
const challengesIn = ({ map, side, empty }) => challengesOn(map, side).filter((c) => !(empty && c.emergencies && !c.vehicle));
/** Challenges that can be done where the car is now. Shared worlds have no emergencies, and no timed ones as cars start in different places. */
const usable = () => challengesIn(sim).filter((c) => !(town && (c.emergencies || c.seconds)));
let challenge = usable().find((c) => c.id === (project ? Object.keys(project.challenges)[0] : store.get('challenge'))) ?? usable()[0];
const solved = readSolved(store.get('solved'));
const ticked = (c) => isSolved(solved, sim.map.id, c.id);

function listChallenges() {
  const option = (c) => new Option(`${usable().indexOf(c) + 1}. ${c.name}${ticked(c) ? ' ✓' : ''}`, c.id, false, c === challenge);
  const list = usable();
  const timed = Object.assign(document.createElement('optgroup'), { label: t('Against the clock') });
  timed.append(...list.filter((c) => c.seconds).map(option));
  const deliveries = Object.assign(document.createElement('optgroup'), { label: t('Deliveries') });
  deliveries.append(...list.filter((c) => c.addresses && !c.seconds).map(option));
  $('challenge-pick').replaceChildren(...list.filter((c) => !c.seconds && !c.addresses).map(option), deliveries, ...(timed.children.length ? [timed] : []));
}

/** Where the best time is kept. Each vehicle has its own on a race track, as they are so different. */
const bestKey = ({ id, laps }) => (laps ? `best-${id}-${sim.map.id}-${car.model}` : `best-${id}`);
/** The quickest clean finish of a timed challenge on this device, in seconds, or 0. */
const best = (c) => Number(store.get(bestKey(c))) || 0;

/** A board on the map for each parcel to deliver. Someone who only watches has none. */
function showParcels() {
  if (view?.map === sim.map) view.setParcels(town?.watching || byHand() ? [] : challenge.addresses ?? []);
}

let shownByHand = false;
/** Puts the challenge away while the child drives by hand, and brings it back after. */
function showByHand() {
  if (byHand() === shownByHand) return;
  shownByHand = !shownByHand;
  $('challenge').classList.toggle('by-hand', shownByHand);
  showParcels();
  if (!challenge.emergencies || town) return;
  // such a challenge decides about emergencies, and may lend a vehicle
  if (shownByHand) $('emergency').disabled = Boolean(sim.map.circuit);
  else $('challenge-pick').onchange({ target: $('challenge-pick') });
}

function showGoals() {
  showParcels();
  $('goals').replaceChildren(...challenge.goals.map(({ text: name }) => {
    const li = document.createElement('li');
    li.append(`${name} `, document.createElement('b'));
    return li;
  }));
  $('clock').hidden = !challenge.seconds && !challenge.laps;
  $('g-last').hidden = !challenge.laps;
  $('g-speed').hidden = !challenge.limit;
  $('g-limit').hidden = !challenge.signs;
  $('g-held').hidden = !challenge.emergencies || Boolean(challenge.vehicle);
  $('g-speed').querySelector('span').textContent = t('Over {speed}', { speed: speedText(challenge.limit, metric) });
  showBest();
}

function showBest() {
  $('g-best').hidden = !best(challenge);
  goal($('g-best'), challenge.laps ? lapText(best(challenge)) : `${best(challenge).toFixed(1)} s`, '');
}

const lapText = (seconds) => `${seconds.toFixed(2)} s`;

/** Tells about each lap of a race track as it ends, and keeps the best clean one. */
function checkLaps() {
  if (car.laps.length === shownLaps) return;
  const more = car.laps.length > shownLaps;
  shownLaps = car.laps.length;
  if (!more || !challenge.laps || byHand()) return;
  const lap = car.laps.at(-1);
  const says = { n: shownLaps, time: lapText(lap.seconds) };
  if (!cleanLaps(car).includes(lap)) {
    notice(t('Lap {n}: {time}, but not cleanly ({list}), so it does not count.', { ...says, list: listFaults({ bumps: lap.bumps, pushedIn: lap.pushedIn, offRoad: lap.offRoad }) }), '', 8);
    return;
  }
  const record = !best(challenge) || lap.seconds < best(challenge) - 0.005;
  if (record) store.set(bestKey(challenge), lap.seconds);
  showGoals();
  notice(`${t('Lap {n}: {time}.', says)}${record ? ` ${t('Your best lap with this vehicle!')}` : ''}`, 'good', 8);
}

/** A vehicle's name inside an English sentence. Other languages keep their capitals, as German needs them. */
const inSentence = (model) => (language === 'en' ? VEHICLES[model].name.toLowerCase() : t(VEHICLES[model].name));

/** What to do, with the rules that apply to a timed challenge. */
const describe = (c) => `${c.name}: ${c.brief}${c.limit ? ` ${t('The speed limit is {speed}.', { speed: speedText(c.limit, metric) })}` : ''}`;

car.model = modelFor(challenge);
showVehicle();
listChallenges();
showGoals();
setEmergencies();
$('challenge-pick').onchange = async (e) => {
  const wanted = challenge = usable().find((c) => c.id === e.target.value);
  store.set('challenge', challenge.id);
  toShow = null;
  if (!town) sim.trafficShift = STARTS[0];
  showGoals();
  setRunning(false);
  setEmergencies();
  notice(describe(challenge), '', 0);
  const model = modelFor(challenge);
  if (model === car.model) return;
  $('drive').disabled = true;
  try {
    await view.prepare(model);
    if (challenge !== wanted) return;    // another was chosen while the model loaded
    car.model = model;
    showVehicle();
    restart();
    if (challenge.vehicle) notice(`${describe(challenge)} ${t('You have been lent the {vehicle}.', { vehicle: inSentence(model) })}`, '', 0);
  } catch (error) {
    console.error(error);
    notice(t('The vehicle for this challenge could not be loaded. Please try again.'), 'bad');
  } finally {
    if (challenge === wanted) $('drive').disabled = false;
  }
};
$('hint').onclick = () => notice(challenge.hint, '', 12);

/** Seconds since this car set off. */
const clock = () => sim.time - car.since;

function checkFinished({ done, clean, faults }) {
  if (!done || finished || byHand()) return;
  finished = true;
  finishedAt = clock();
  if (challenge.laps) {
    markSolved('');
    return;
  }
  const usual = Boolean(town) || sim.trafficShift === STARTS[0];   // the target times are only for the usual start
  if (clean && usual && challenge.seconds && finishedAt > challenge.seconds) {
    const times = { n: finishedAt.toFixed(1), target: challenge.seconds };
    notice(challenge.addresses ? t('No mistakes, but it took {n} seconds and the target is {target}. Could a different order be shorter?', times)
      : t('No mistakes, but it took {n} seconds and the target is {target}. Where did your car wait when it could have gone?', times), '', 12);
  } else if (clean && sim.empty) {
    notice(t('No mistakes on empty roads! To solve the challenge, do it again in a world with traffic.'), 'good', 12);
  } else if (clean) {
    let record = '';
    if (usual && challenge.seconds && (!best(challenge) || finishedAt < best(challenge) - 0.05)) {
      if (best(challenge)) record = ` ${t('A new best time!')}`;
      store.set(`best-${challenge.id}`, finishedAt);
      showGoals();
    }
    if (town) markSolved(record);        // the traffic in a shared world never starts again
    else checkStarts(record);
  } else {
    notice(t('You got there, but not cleanly ({list}). Improve your program and press Restart ↻.', { list: listFaults(faults, car.trip.fastest) }), '', 12);
  }
}

function markSolved(record) {
  solved.add(`${sim.map.id}:${challenge.id}`);
  store.set('solved', [...solved].join());
  listChallenges();
  if (challenge.laps) {
    notice(t('Back in the pits. Your best lap this time was {time}. Can you change your program to beat it?', { time: lapText(Math.min(...cleanLaps(car).map((lap) => lap.seconds))) }), 'good', 0);
    return;
  }
  const list = usable();
  const at = list.indexOf(challenge);
  const next = [...list.slice(at), ...list.slice(0, at)].find((c) => !ticked(c));
  notice(`${t('Solved: {challenge}, in {n} seconds!', { challenge: challenge.name, n: challenge.seconds ? finishedAt.toFixed(1) : Math.round(finishedAt) })}${record} ${next
    ? t('Try “{challenge}” next.', { challenge: next.name }) : t('You have solved them all here.')}`, 'good', 12);
}

const listFaults = (faults, fastest) => [
  faults.bumps && t('bumps: {n}', { n: faults.bumps }),
  faults.pushedIn && t('pushed in: {n}', { n: faults.pushedIn }),
  faults.offRoad && t('off the road: {n} s', { n: faults.offRoad.toFixed(1) }),
  faults.heldUp && t('held up an emergency vehicle: {n}', { n: faults.heldUp }),
  faults.jumped && t('red lights passed: {n}', { n: faults.jumped }),
  faults.overLimit && t('over the speed limit: {n} s', { n: faults.overLimit.toFixed(1) }),
  faults.speeding && t('reached {speed}', { speed: speedText(fastest, metric) }),
].filter(Boolean).join(', ');

/** Tries the program with the traffic starting in other places, before counting the challenge as solved. */
function checkStarts(record) {
  stopChecking();
  toShow = null;
  notice(`${t('No mistakes! Now trying your program with the other cars in different places…')}${record}`, '', 0);
  checking = new Worker(new URL('./starts-worker.js', import.meta.url), { type: 'module' });
  checking.onmessage = ({ data: problem }) => {
    stopChecking();
    if (!problem) {
      markSolved(record);
      return;
    }
    toShow = problem.shift;
    const list = listFaults(problem.faults, problem.fastest) || (problem.slow ? t('took {n} s', { n: problem.seconds.toFixed(1) }) : t('did not finish'));
    notice(t('No mistakes this time, but there were with the other cars in different places ({list}). Press Different traffic to see.', { list }), '', 0);
  };
  checking.onerror = (error) => {        // not the child's fault, so it counts
    console.error(error);
    stopChecking();
    markSolved(record);
  };
  checking.postMessage({
    map: sim.map.id, side: sim.side, id: challenge.id, program: car.program, model: car.model, seconds: finishedAt, shift: sim.trafficShift,
  });
}

function stopChecking() {
  if (!checking) return;
  checking.terminate();
  checking = null;
  notice('');
}

// ---- readings ----

const text = (id, value) => { const el = $(id); if (el.textContent !== value) el.textContent = value; };

function goal(li, value, state) {
  const b = li.querySelector('b');
  if (b.textContent !== value) b.textContent = value;
  if (li.className !== state) li.className = state;
}

const capital = (name) => name[0].toUpperCase() + name.slice(1);

/** The advanced senses and the program's memory, over the 3D view. */
function showValues() {
  const { others, bend, slope, closing, near, junction, signs, light: signal } = car.sensors;
  const place = car.command.place && car.sensors.wayTo(car.command.place);
  const doing = (o) => [
    o.signal && (o.signal === 'left' ? t('indicating left') : t('indicating right')), o.slowing && t('slowing down'), o.flashing && t('lights flashing'),
  ].filter(Boolean).map((s) => `, ${s}`).join('');
  const lengths = (n) => t('{n} lengths', { n: n.toFixed(1) });
  const away = (n) => t('{n} lengths away', { n: n.toFixed(1) });
  const lines = [
    ...[['ahead', t('Ahead')], ['behind', t('Behind')], ['oncoming', t('Oncoming')]].map(([place, name]) =>
      `${name}: ${near[place] ? `${lengths(near[place].lengths)}${doing(near[place])}` : t('nobody')}`),
    ...(junction >= RADAR_LENGTHS ? [] : [['left', t('Junction, left')], ['ahead', t('Junction, ahead')], ['right', t('Junction, right')]]).map(([side, name]) => {
      const [first] = others[side];
      if (!first) return `${name}: ${t('nobody')}`;
      const when = first.lengths === 0 ? t('crossing') : first.seconds >= NOBODY ? t('stopped') : t('{n} s away', { n: first.seconds.toFixed(1) });
      return `${name}: ${when}${doing(first)}`;
    }),
    ...(car.sensors.flashing < SEE_LENGTHS ? [`${t('Flashing lights')}: ${lengths(car.sensors.flashing)}`, `${t('Room to pull over')}: ${car.sensors.room ? t('yes') : t('no')}`] : []),
    ...(car.sensors.emergency ? [`${t('Emergency')}: ${away(car.sensors.emergency.lengths)}`] : []),
    ...(car.command.place ? [`${isAddress(car.command.place) ? car.command.place : capital(t(PLACES[car.command.place].name))}: ${place ? away(place.lengths) : t('not on this map')}`] : []),
    `${t('Next sign')}: ${signs?.next ? `${t(SIGNS[signs.next])}, ${lengths(signs.lengths)}` : t('none near|sign')}`,
    ...(signal ? [`${t('Traffic light')}: ${t(LIGHTS[signal.state])}, ${signal.seconds.toFixed(1)} s`] : []),
    `${t('Bend ahead')}: ${Math.round(bend) || 0}`,
    ...(sim.map.flat ? [] : [`${t('Steepness')}: ${Math.round(slope) || 0}`]),
    `${t('Closing speed')}: ${speedText(closing, metric)}`,
    ...[...car.memory.values()].map(({ name, v }) => `${name} = ${typeof v === 'number' ? Math.round(v * 10) / 10 : v ? t('true') : t('false')}`),
    `${t('Frames a second')}: ${fps}`,
  ];
  const list = $('values');
  while (list.children.length < lines.length) list.append(document.createElement('li'));
  while (list.children.length > lines.length) list.lastChild.remove();
  lines.forEach((line, i) => { if (list.children[i].textContent !== line) list.children[i].textContent = line; });
}

function showReadings() {
  showByHand();
  const { ahead, shut, lane, mph } = car.sensors;
  text('r-ahead', ahead >= RADAR_LENGTHS ? t('clear|gap') : t('{n} lengths', { n: ahead.toFixed(1) }));
  $('r-crossing-row').hidden = !sim.map.railways.crossings.length;
  text('r-crossing', shut >= RADAR_LENGTHS ? t('clear|gap') : t('{n} lengths', { n: shut.toFixed(1) }));
  const side = Math.round(Math.abs(lane));
  text('r-lane', !car.laneView ? t('not found') : side < 3 ? t('ahead|lane') : lane < 0 ? t('{n} left', { n: side }) : t('{n} right', { n: side }));
  text('r-mph', speedText(mph, metric));
  text('r-limit', car.sensors.limit ? `${limitIn(car.sensors.limit, metric)} ${unitOf(metric).name}` : '–');

  const { junction, clear, roundabout, light: signal } = car.sensors;
  text('r-junction', junction >= RADAR_LENGTHS ? t('none near') : t('{n} lengths', { n: junction.toFixed(1) }));
  text('r-junction-name', roundabout ? t('Roundabout') : t('Junction'));
  text('r-clear', junction >= RADAR_LENGTHS ? '–' : signal && signal.state !== 'green' ? t(LIGHTS[signal.state]) : clear ? t('clear|way') : t('give way'));

  const state = progress(challenge, car, sim.map, t);
  state.goals.forEach((g, i) => goal($('goals').children[i], g.value, g.met ? 'ok' : ''));
  view.showDelivered(state.goals.filter((g) => g.met).map((g) => g.text));
  const { bumps, pushedIn, offRoad, speeding, heldUp, overLimit, jumped } = state.faults;
  $('g-jumped').hidden = !sim.map.lights.length && !sim.map.railways.crossings.length;
  goal($('g-jumped'), String(jumped), jumped ? 'no' : 'ok');
  if (challenge.signs) goal($('g-limit'), `${overLimit.toFixed(1)} s`, overLimit ? 'no' : 'ok');
  if (challenge.emergencies) goal($('g-held'), String(heldUp), heldUp ? 'no' : 'ok');
  goal($('g-bumps'), String(bumps), bumps ? 'no' : 'ok');
  goal($('g-give'), String(pushedIn), pushedIn ? 'no' : 'ok');
  goal($('g-road'), `${offRoad.toFixed(1)} s`, offRoad ? 'no' : 'ok');
  if (challenge.limit) goal($('g-speed'), speeding ? speedText(car.trip.fastest, metric) : t('no'), speeding ? 'no' : 'ok');
  if (challenge.laps) {
    goal($('g-time'), car.lap.timed && !car.off ? lapText(sim.time - car.lap.start) : '–', '');
    goal($('g-last'), car.laps.length ? lapText(car.laps.at(-1).seconds) : '–', '');
    checkLaps();
  }
  if (challenge.seconds) {
    const taken = finished ? finishedAt : car.off ? 0 : clock();
    goal($('g-time'), t('{n} of {total} s', { n: taken.toFixed(1), total: challenge.seconds }), taken > challenge.seconds ? 'no' : finished ? 'ok' : '');
  }

  $('values-drawer').hidden = level !== 'advanced' || Boolean(town?.watching);   // the other levels have no live values
  if (!$('values-drawer').hidden && $('values-drawer').classList.contains('open')) showValues();

  const newest = car.log.at(-1);
  if (newest !== shownLog) {
    shownLog = newest;
    $('log').replaceChildren(...car.log.slice(-15).reverse().map((entry) => {
      const li = document.createElement('li');
      const time = document.createElement('time');
      time.textContent = `${entry.time.toFixed(1)} s`;
      const did = entry.did.join(', ') || t('do nothing');
      const line = entry.because.length ? t('{why}, so {did}', { why: entry.because.join('; '), did }) : did;
      li.append(time, line[0].toUpperCase() + line.slice(1));
      return li;
    }));
  }

  if (car.trip.stops.length !== shownStops) {
    shownStops = car.trip.stops.length;
    if (shownStops && !finished) {
      notice(isAddress(car.lastStop) ? t('You stopped at {address}.', { address: car.lastStop }) : t('You stopped at the {place}.', { place: t(PLACES[car.lastStop].name) }), '', 3);
    }
  }
  if (sim.call !== shownCall) {
    const answered = shownCall?.vehicle === car && car.trip.answered > 0;
    shownCall = sim.call;
    if (finished) { /* leave the result showing */ }
    else if (answered && !shownCall) notice(t('Well done, you answered the call!'), '', 4);
    else if (shownCall?.vehicle === car) notice(t('Emergency! You have been called. Look for the warning sign.'), '', 5);
    else if (shownCall) notice(t('Emergency! The {vehicle} is on its way.', { vehicle: inSentence(shownCall.vehicle.model) }), '', 4);
  }
  if (car.error) notice(t(car.error), 'bad');
  checkFinished(state);
}

function showBubble() {
  const at = car.said && view.labelPoint(car);
  $('bubble').hidden = !at;
  if (!at) return;
  text('bubble', car.said);
  $('bubble').style.transform = `translate(${at[0]}px, ${at[1]}px) translate(-50%, -100%)`;
}

/** The address of the car being shown, like a satnav. */
function showWhere() {
  const shown = carToShow();
  $('where').hidden = shown.off || view.mode === 'circuit';
  if (!$('where').hidden) text('where', sim.map.ringAt(shown.x, shown.z) ?? sim.map.addressAt(shown.x, shown.z).address);
}

// ---- shared town ----

/** Shows a shared town, or with null goes back to the child's own. */
async function enter(next) {
  setRunning(false);
  await showMap((next ?? alone).map);
  town = next;
  sim = next ?? alone;
  if (next) next.car.model = car.model;
  else ownCar.model = car.model;
  car = next?.car ?? ownCar;
  const wanted = next ? challenge.id : store.get('challenge') ?? challenge.id;   // after leaving, back to the one chosen before
  challenge = usable().find((c) => c.id === wanted) ?? usable()[0];
  car.model = modelFor(challenge);
  setArrows(!next);
  showRoads();
  view.show(sim);
  setWatching(Boolean(next?.watching));
  $('cars-drawer').hidden = !next?.host;
  $('cars-list').replaceChildren();
  shownLock = null;
  showCars(false);
  deploy();
  showVehicle();
  listChallenges();
  showGoals();
  $('step').disabled = $('test').disabled = Boolean(next);
  if (next) {
    $('emergency').disabled = true;
    $('emergency').checked = false;
  }
  showTraffic();
  setEmergencies();
  $('town-open').hidden = Boolean(next);
  $('make-open').hidden = Boolean(next);
  if (isCode(sim.map.id)) listMade(sim.map);
  $('map').disabled = Boolean(next);
  $('map').value = sim.map.id;
  $('side').disabled = $('language').disabled = Boolean(next);   // a new language loads the page again
  $('side').value = sim.side;
  $('town').hidden = !next;
  $('town-copy').hidden = !next?.host;
  if (next) {
    $('town-title-now').textContent = next.title;
    $('town-code').textContent = next.code;
    $('town-me').textContent = next.name;
  }
  // the address then opens the same world on another device
  const url = new URL(location.href);
  if (next) url.searchParams.set('world', next.code);
  else url.searchParams.delete('world');
  history.replaceState(null, '', url);
}

// ---- watching ----

let followed = '';                       // the id of the car being watched, '' for the whole world, or FLY
const FLY = 'fly';
let flying = null;                       // set up once there is a view
let shownCar = null;
let shownList = '';

/** Shows only what someone watching needs, or puts the page back. */
function setWatching(on) {
  document.body.classList.toggle('only-watching', on);
  for (const part of document.querySelectorAll('.driving')) part.hidden = on;
  for (const part of document.querySelectorAll('.watching')) part.hidden = !on;
  $('town-you').hidden = on;
  $('view').querySelector('[value="circuit"]').hidden = on;
  if (on && $('view').value === 'circuit') $('view').value = 'chase';
  showView();
  followed = shownList = '';
  shownCar = null;
  $('view-menu').hidden = on;
  view.mode = on ? 'circuit' : $('view').value;
}

/** Keeps the list of cars up to date, with the children's first. */
function listCars() {
  const all = town.vehicles.filter((v) => v !== town.car);
  const cars = all.filter((v) => v.name).map((v) => [v.id, v.name]);
  // a car that is off the road for a moment stays chosen
  if (followed && followed !== FLY && !all.some((v) => v.id === followed)) {
    const name = [...$('watch').options].find((o) => o.value === followed)?.dataset.name;
    cars.push([followed, t('{name} (off the road)', { name }), name]);
  }
  cars.sort((a, b) => a[1].localeCompare(b[1]));
  const traffic = all.filter((v) => !v.name).map((v) => [v.id, t(VEHICLES[v.model].name)]);
  const now = JSON.stringify([cars, traffic]);
  if (now === shownList) return;
  shownList = now;
  const group = (label, list) => {
    const g = Object.assign(document.createElement('optgroup'), { label });
    g.append(...list.map(([id, text]) => new Option(text, id)));
    [...g.children].forEach((o, i) => { o.dataset.name = list[i][2] ?? list[i][1]; });
    return g;
  };
  $('watch').replaceChildren(new Option(t('Whole world'), ''), ...(town.host ? [new Option(t('Fly freely'), FLY)] : []), ...(cars.length ? [group(t('Cars'), cars)] : []), ...(traffic.length ? [group(t('Traffic'), traffic)] : []));
  $('watch').value = followed;
}

/** The car to show. While the chosen one is off the road, the whole world is shown instead. */
function carToShow() {
  if (!town?.watching) return car;
  listCars();
  const chosen = town.vehicles.find((v) => v.id === followed);
  view.mode = chosen ? $('view').value : followed === FLY ? 'fly' : 'circuit';
  if (chosen !== shownCar) view.resetCamera();
  shownCar = chosen;
  return chosen ?? car;
}

$('watch').onchange = (e) => {
  followed = e.target.value;
  $('view-menu').hidden = !followed || followed === FLY;
  notice('');
  if (followed !== FLY) return;
  view.startFlying();
  flying.stop();
  $('canvas').focus();                   // so that the arrow keys fly, and do not open menus
  notice(t('Drag the picture to look round. Fly with the arrow keys or the buttons, and scroll to move closer. Page Up and Page Down change your height. R and F look up and down.'), '', 10);
};

// ---- hosting ----

const STATES = { driving: t('driving'), waiting: t('waiting for a space'), stopped: t('stopped'), away: t('not connected') };

/** The keys of worlds made on this device, so that their maker is still the host after closing the page. */
function hostKeys() {
  try { return JSON.parse(store.get('hosting')) ?? []; } catch { return []; }
}

/** This tab's place in a world, so that reloading the page does not lose it. */
function myPlace(code) {
  try {
    const place = JSON.parse(sessionStorage.getItem('lab-place'));
    return place?.code === code ? place : {};
  } catch { return {}; }
}

function keepPlace(key) {
  try { sessionStorage.setItem('lab-place', JSON.stringify(key)); } catch { /* storage is blocked */ }
}

function showCars(on) {
  $('cars-drawer').classList.toggle('open', on);
  $('cars-open').setAttribute('aria-expanded', String(on));
}
let shownLock = null;
$('lock').onchange = (e) => town.manage(e.target.checked ? 'lock' : 'unlock');
$('cars-open').onclick = () => showCars(!$('cars-drawer').classList.contains('open'));

/** Keeps the host's list up to date without replacing buttons that are about to be pressed. */
function listDrivers() {
  if (!$('cars-drawer').classList.contains('open')) return;
  if (town.locked !== shownLock) $('lock').checked = shownLock = town.locked;
  const rows = new Map([...$('cars-list').children].map((li) => [li.dataset.id, li]));
  for (const { id, name, state } of town.drivers) {
    let li = rows.get(id);
    rows.delete(id);
    if (!li) {
      li = document.createElement('li');
      li.dataset.id = id;
      const who = document.createElement('span');
      who.append(id === town.car.id ? t('{name} (you)', { name }) : name, document.createElement('small'));
      li.append(who, ...[['stop', t('Stop'), p('Stop {name}')], ['restart', t('Restart'), p('Restart {name}')], ['remove', t('Remove'), p('Remove {name}')]].map(([action, label, about]) => {
        const b = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
        b.setAttribute('aria-label', t(about, { name }));
        b.onclick = () => town.manage(action, id);
        return b;
      }));
      $('cars-list').append(li);
    }
    if (li.dataset.state === state) continue;
    li.dataset.state = state;
    li.querySelector('small').textContent = STATES[state];
    const [stop, again, remove] = li.querySelectorAll('button');
    stop.disabled = state === 'stopped' || state === 'away';
    again.disabled = state === 'away';
    remove.disabled = id === town.car.id;
  }
  for (const li of rows.values()) li.remove();
  $('cars-none').hidden = town.drivers.length > 0;
}

const townEvents = {
  prepare: (model) => view.prepare(model),
  problem: (message) => notice(message, 'bad'),
  started() {
    setRunning(true, false);             // the host may have started it
    finished = false;
    view.resetCamera();
    message.started();
  },
  waiting(on) {
    if (!on) return;
    setRunning(true, false);
    notice(t('Waiting for a space on the road…'), '', 0);
  },
  stopped(why) {
    setRunning(false, false);
    message.stopped();
    if (why === 'host') notice(t('The host has stopped your car. Press Drive ▶ when you are ready to go again.'), '', 0);
    if (why === 'lost') notice(t('Your connection dropped, so your car was taken off the road. You are back in the world. Press Drive ▶ to go again.'), '', 0);
    if (why === 'still') notice(t('Your car stood still for 30 seconds, so it was taken off the road to let others past. Press Drive ▶ to go again.'), '', 0);
  },
  async removed() {
    await enter(null);
    notice(t('The host has removed your car from the shared world. You are back in your own world.'), '', 0);
  },
  async lost() {
    await enter(null);
    notice(t('The shared world has closed or cannot be reached. You are back in your own world.'), 'bad', 0);
  },
};

/** Publishing an update removes the old version's files, so a page that is already open fetches this one before it is needed. */
const fetchPeers = () => import('./peers.js').catch(() => {
  throw refusal({ text: p('Part of the page is missing. Beep Town may have been updated. Load the page again, then try again.'), gaps: {} });
});

async function join(which) {
  $('town-problem').textContent = '';
  $('town-new').disabled = $('town-join').disabled = true;
  try {
    const host = hostKeys().find((h) => h.code === which.code)?.key;
    const link = DIRECT ? (await fetchPeers()).direct(which) : undefined;
    const joined = await SharedTown.join({ ...myPlace(which.code), ...which, host, watch: $('town-watch').checked }, ownCar, townEvents, link);
    $('town-dialog').close();            // or it would hide the loading screen
    await enter(joined);
    keepPlace(town.key);
    if (town.hostKey && !DIRECT) {       // a world in this page does not outlast it
      const others = hostKeys().filter((h) => h.code !== town.code);
      store.set('hosting', JSON.stringify([{ code: town.code, key: town.hostKey }, ...others].slice(0, 30)));
    }
    const welcome = town.side === 'left' ? p('Welcome to {title}. The map is {map}, driving on the left.') : p('Welcome to {title}. The map is {map}, driving on the right.');
    notice(`${which.title === undefined ? t(welcome, { title: town.title, map: t(town.map.name) }) : t('{title} is ready. Its number is {code}.', town)} ${town.watching
      ? t('You are watching. Choose a car at the top to follow it.') : town.empty ? `${t('Your car is called {name}.', town)} ${t('Press Drive ▶ to start.')}`
        : t('Your car is called {name}. Press Drive ▶ to join the traffic.', town)}${town.empty ? ` ${t('The only vehicles here are the ones people drive.')}` : ''}${car.program.arrows && !town.watching ? ` ${t('The arrow blocks in your program do nothing in a shared world.')}` : ''}`, '', town.watching ? 12 : 0);
  } catch (e) {
    if (!e.refused) console.error(e);
    if (!$('town-dialog').open) $('town-dialog').showModal();
    $('town-problem').textContent = e.refused ? e.message : t('The world could not be reached. Please try again.');
  }
  $('town-new').disabled = $('town-join').disabled = false;
}

$('town-open').onclick = () => {
  setRunning(false);
  $('town-problem').textContent = '';
  $('town-watch').checked = false;
  $('town-dialog').showModal();
};
$('town-make').onsubmit = (e) => {
  e.preventDefault();
  const map = mapToShare();
  if (isMap(map) || isCode(map)) join({ title: $('town-name').value, map, side: $('town-side').value, traffic: $('town-traffic').checked });
  else {
    $('town-problem').textContent = whyNot(map);
    $('town-map-code').focus();
  }
};
$('town-form').onsubmit = (e) => {
  e.preventDefault();
  join({ code: $('town-wanted').value.trim() });
};
$('town-cancel').onclick = () => $('town-dialog').close();
$('town-copy').onclick = async () => {
  const link = inviteLink(location.href, town.code, town.network);
  if (await copyText(link)) notice(t('The link is copied. Whoever opens it can join this world.'), 'good');
  else prompt(t('Copy this link:'), link);   // the browser shows it, already selected
};
$('town-leave').onclick = async () => {
  if (town.link.hosting && !confirm(t('This page runs the world. If you leave, it closes for everyone.'))) return;
  town.close();
  await enter(null);
  notice(t('You are back in your own world.'));
};

/** Asks before closing a page that others are using. */
addEventListener('beforeunload', (e) => { if (town?.link.hosting) e.preventDefault(); });

// ---- about ----

$('about-version').textContent = t('Version {number}', { number: version });
$('about-beta').hidden = !version.includes('-beta');
// the addresses are links in every language, without being separate phrases to translate
for (const p of document.querySelectorAll('#about .logos p')) {
  const [before, address, after] = p.textContent.split(/(www\.[\w.-]*\w)/);
  if (address) p.replaceChildren(before, Object.assign(document.createElement('a'), { href: `https://${address}/`, target: '_blank', rel: 'noopener', textContent: address }), after);
}
$('about-open').onclick = () => $('about').showModal();

// ---- speed test ----

$('test').onclick = () => {
  $('about').close();
  restart();
  setRunning(true);
  test = { frames: [], triangles: 0, calls: 0, skip: 30, seconds: 20 };
  notice(t('Speed test running for 20 seconds. Please leave this page in front.'), '', 0);
};

document.addEventListener('visibilitychange', () => {
  if (test && document.hidden) {
    test = null;
    notice(t('Speed test stopped because the page was hidden.'), 'bad');
  }
});

function finishTest() {
  const frames = test.frames.sort((a, b) => a - b);
  const drawn = t('{n} triangles in {parts} parts', { n: Math.round(test.triangles / frames.length), parts: Math.round(test.calls / frames.length) });
  test = null;
  setRunning(false);
  notice('');
  const average = frames.length / frames.reduce((t, f) => t + f, 0);
  const slowest = 1 / frames[Math.floor(frames.length * 0.95)];
  $('verdict').textContent = slowest >= 30 ? t('This device keeps above 30 frames a second. That is smooth enough.')
    : average >= 30 ? t('This device averages over 30 frames a second, but sometimes dips below.')
      : t('This device is below 30 frames a second. The graphics need to be simpler for it.');
  $('details').value = [
    t('Average: {n} frames a second', { n: average.toFixed(1) }),
    t('Slowest 5% of frames: {n} frames a second or less', { n: slowest.toFixed(1) }),
    t('Graphics: {graphics}, view: {view}', { graphics: better ? t('Better') : t('Simple|graphics'), view: $('view').selectedOptions[0].text }),
    t('Picture: {picture}, screen: {screen}', { picture: `${view.canvas.width} × ${view.canvas.height}`, screen: `${screen.width} × ${screen.height}` }),
    t('Drawn each time: {drawn}, on average', { drawn }),
    t('Graphics chip: {name}', { name: view.graphicsName }),
    t('Processor cores: {cores}, memory: {memory} GB', { cores: navigator.hardwareConcurrency ?? t('unknown'), memory: navigator.deviceMemory ?? t('unknown') }),
    t('Browser: {name}', { name: navigator.userAgent }),
  ].join('\n');
  $('report').showModal();
}

// ---- every frame ----

let fpsFrames = 0;
let fpsSince = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.25);   // a very slow screen slows time, not the physics
  last = now;
  if (town) {
    town.frame(dt);
    listDrivers();
    text('town-here', `${t('{n} of {total} drivers', { n: town.here, total: town.most })}${town.locked ? `, ${t('locked')}` : ''}`);
  } else if (running) {
    behind += dt;
    while (behind >= TICK) {
      sim.tick();
      behind -= TICK;
    }
  }
  const { held } = arrows;
  for (const [arrow, button] of Object.entries(TOUCH)) button.classList.toggle('held', held.has(arrow));
  const shown = carToShow();
  const inside = view.mode === 'driver';
  const aloft = view.mode === 'fly';
  if (aloft) view.fly(dt, flying.doing, flying.fast);
  $('fly').hidden = !aloft;
  if (!inside) looking.ahead();
  const moving = running || Boolean(town);
  const waiting = inside && moving && $('glance').checked && !looking.way && !shown.off ? waitingAt(sim.map, shown) : null;
  view.looking = looking.way ?? glancing.look(waiting, sim.side === 'right', dt);
  for (const [way, button] of Object.entries(LOOKS)) {
    button.hidden = !inside;
    button.setAttribute('aria-pressed', String(looking.way === way));
  }
  const part = running && !town ? behind / TICK : 1;
  view.draw(shown, part, dt);
  if ($('map-drawer').classList.contains('open')) localMap.draw(sim, aloft ? view.flyer : shown, part, { flip: view.flip, parcels: view.parcelsLeft });
  sound.frame(sim.vehicles, view.camera, { playing: moving, inside, dt, flip: view.flip, railways: sim.map.railways, time: sim.time });
  $('stage').classList.toggle('inside', inside);
  $('stage').classList.toggle('flying', aloft);
  showReadings();
  showBubble();
  showWhere();
  light(workspace, car.ran);

  if (test) {
    if (test.skip > 0) test.skip--;
    else {
      test.frames.push(dt);
      test.triangles += view.work.triangles;
      test.calls += view.work.calls;
      test.seconds -= dt;
      if (test.seconds <= 0) finishTest();
    }
  }
  fpsFrames++;
  if (now - fpsSince > 1000) {
    fps = Math.round((fpsFrames * 1000) / (now - fpsSince));
    fpsFrames = 0;
    fpsSince = now;
  }
}

let arrived = false;
try {
  view = new View($('canvas'), sim, { better, metric });
  const stop = showLoading(sim.map, 0);
  flying = setUpFlying($('canvas'), Object.fromEntries([...$('fly').children].map((b) => [b.id.slice(4), b])), view.flight, () => view.mode === 'fly');
  try { await Promise.all([view.load(), view.prepare(car.model)]); } finally { stop(false); }   // it closes once there is a picture
  arrived = true;
  showVehicle();                         // now that a painted one can have its picture taken
  new ResizeObserver(() => { view.resize(); resize(workspace); }).observe($('stage'));
  view.resize();
  showParcels();
  for (const id of ['drive', 'step', 'restart', 'traffic', 'garage-open', 'town-open', 'make-open']) $(id).disabled = false;
  showTraffic();
  notice(`${byHand() ? '' : describe(challenge)} ${code.empty ? t('Add some blocks, or choose some from Examples or Saved code, then press Drive ▶.') : t('Press Drive ▶ to start.')}`, '', 0);
  if (linked !== null) {
    if (isCode(sim.map.id) && sim.map.id === tidyCode(linked)) {
      store.set('map', sim.map.id);
      notice(aboutMade(sim.map.id, sim.map.name), '', 0);
    } else notice(t('That is not a map code. Please check each letter and number.'), 'bad', 0);
    const url = new URL(location.href);  // so that choosing another map and loading the page again works
    url.searchParams.delete('map');
    history.replaceState(null, '', url);
  }
  if (project) {
    for (const [key, value] of Object.entries({ map: sim.map.id, side: sim.side, traffic: 'on', challenge: challenge.id, project: project.id })) store.set(key, value);
    const url = new URL(location.href);
    url.searchParams.delete('project');
    history.replaceState(null, '', url);
    if (offerStarter) $('start-dialog').showModal();
  }
  const invited = new URLSearchParams(location.search).get('world');
  if (invited) {
    $('town-wanted').value = invited.slice(0, DIGITS);
    $('town-open').click();
  }
  requestAnimationFrame((now) => {
    last = now;
    fpsSince = now;
    requestAnimationFrame((next) => { closeSplash(); frame(next); });   // it fades as the first picture is drawn
  });
  if (DIRECT) setTimeout(() => fetchPeers().catch(() => {}), 1000);   // joining says if it is missing
} catch (e) {
  console.error(e);
  if (view && !arrived) failSplash(t('The page could not be loaded. Check the connection, then load the page again.'));
  else {
    closeSplash();                       // the blocks still work
    notice(t('The 3D view could not start. Check that this browser allows WebGL 2.'), 'bad', 0);
  }
}
