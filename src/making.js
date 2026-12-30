// The page for making a map: choices, a small picture, and the code that makes the same map anywhere.

import { CHOICES, SEEDS, readCode, showCode, tidyCode, writeCode } from './sim/mapcode.js';
import { VERSION, goTogether } from './sim/generate.js';
import { isCode, planFor } from './sim/maps.js';
import { ARROWS } from './sim/road.js';
import { PLACES } from './sim/town.js';
import { t } from './i18n.js';

const $ = (id) => document.getElementById(id);
export const GROUND = { sand: '#e6cf96', paving: '#cfd3dc', snow: '#eef3f8', autumn: '#d3bd62' };
export const GRASS = '#a5cc6b';
export const COLOURS = { '#': '#4b5378', z: '#ffffff', Z: '#ffffff', h: '#c98b6b', c: '#8f7fb5', s: '#6b7488', f: '#5d9440', w: '#e3bd4e', g: '#7fae3a', y: '#b9bfcc', r: '#5aa9d6', '~': '#5aa9d6', b: '#4b5378', O: '#4b5378', o: '#4b5378', '@': '#4b5378' };
const PIXELS = 16;                       // for each square
const START = { land: 'countryside', size: 'medium', roads: 'some', traffic: 'normal', railway: 'none', water: 'none', hills: 'none', rings: 'none', oneway: 'none', single: 'none' };

/** What is wrong with some tidy text that is not a code we can use. */
export const whyNot = (text) => (readCode(text) ? t('That code was made by a newer version of this page.') : t('That is not a map code. Please check each letter and number.'));

const link = (code) => `${location.origin}${location.pathname}?map=${showCode(code)}`;

/** Draws a plan from above, with a dot for each place. */
function drawPlan(canvas, { rows, theme, marks, around, railways = [], hills = [] }, mirrored) {
  const g = canvas.getContext('2d');
  const edge = around ? 1 : 0;           // squares of sea to show beyond the drawing
  canvas.width = (rows[0].length + edge * 2) * PIXELS;
  canvas.height = (rows.length + edge * 2) * PIXELS;
  if (mirrored) g.setTransform(-1, 0, 0, 1, canvas.width, 0);
  g.fillStyle = GROUND[theme.paint] ?? GRASS;
  g.fillRect(0, 0, canvas.width, canvas.height);
  if (around) {                          // the sea
    g.fillStyle = COLOURS[around];
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = GROUND[theme.paint] ?? GRASS;
    rows.forEach((row, z) => [...row].forEach((mark, x) => { if (mark !== around) g.fillRect((x + edge) * PIXELS, (z + edge) * PIXELS, PIXELS, PIXELS); }));
  }
  g.translate(edge * PIXELS, edge * PIXELS);
  for (const [x, z, wide, tall] of hills) {              // darker rings, more of them for a taller hill
    const rings = tall < 0.8 ? 2 : 4;
    g.fillStyle = 'rgba(70, 60, 20, 0.13)';
    for (let i = 1; i <= rings; i++) {
      g.beginPath();
      g.arc((x + 0.5) * PIXELS, (z + 0.5) * PIXELS, (wide * PIXELS * i) / rings, 0, Math.PI * 2);
      g.fill();
    }
  }
  rows.forEach((row, z) => [...row].forEach((mark, x) => {
    const inset = 'hcs'.includes(mark) ? 3 : 0;
    if (COLOURS[mark]) {
      g.fillStyle = COLOURS[mark];
      g.fillRect(x * PIXELS + inset, z * PIXELS + inset, PIXELS - inset * 2, PIXELS - inset * 2);
    }
    if (!marks[mark]) return;
    g.fillStyle = PLACES[marks[mark]].colour;
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2;
    g.beginPath();
    g.arc((x + 0.5) * PIXELS, (z + 0.5) * PIXELS, PIXELS * 0.5, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }));
  rows.forEach((row, z) => [...row].forEach((mark, x) => drawSpecial(g, rows, mark, x, z, GROUND[theme.paint] ?? GRASS)));
  g.strokeStyle = '#8a3b2a';
  g.lineWidth = 4;
  g.setLineDash([5, 3]);
  for (const { points, loop } of railways) {
    g.beginPath();
    for (const [x, z] of points) g.lineTo((x + 0.5) * PIXELS, (z + 0.5) * PIXELS);
    if (loop) g.closePath();
    g.stroke();
  }
}

/** A wide bend, from the middle of its corner: land over the squares it takes up, then the curve. Its roads go to the right (1) or left (-1), and down (1) or up (-1). */
function drawBend(g, dx, dz, ground) {
  g.save();
  g.scale(dx, dz);
  g.beginPath();
  g.rect(-PIXELS / 2, -PIXELS / 2, PIXELS * 2, PIXELS * 2);
  g.clip();
  g.fillStyle = ground;
  g.fillRect(-PIXELS / 2, -PIXELS / 2, PIXELS * 2, PIXELS * 2);
  g.strokeStyle = COLOURS['#'];
  g.lineWidth = PIXELS;
  g.beginPath();
  g.arc(PIXELS * 1.5, PIXELS * 1.5, PIXELS * 1.5, Math.PI, Math.PI * 1.5);
  g.stroke();
  g.restore();
}

/** A wide bend, the middle of a roundabout, the arrow of a one way road, or a piece of single track road. */
function drawSpecial(g, rows, mark, x, z, ground) {
  if (!'On@'.includes(mark) && !(mark in ARROWS)) return;
  g.save();
  g.translate((x + 0.5) * PIXELS, (z + 0.5) * PIXELS);
  if (mark === '@') drawBend(g, rows[z][x + 1] === '#' ? 1 : -1, rows[z + 1]?.[x] === '#' ? 1 : -1, ground);
  else if (mark === 'O' && rows[z][x + 1] !== 'o') {     // a large roundabout, which has a wide bend at each corner
    g.fillStyle = ground;
    g.fillRect(-PIXELS / 2, -PIXELS / 2, PIXELS, PIXELS);
    const [across, down] = [1, 2, 3, 4].reduce(([a, b], n) => [a || (rows[z][x + n] === 'o' && n), b || (rows[z + n][x] === 'o' && n)], [0, 0]);
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
      g.save();
      g.translate(-dx * across * PIXELS, -dz * down * PIXELS);
      drawBend(g, dx, dz, ground);
      g.restore();
    }
  } else if (mark === 'O') {
    g.fillStyle = GRASS;
    g.beginPath();
    g.arc(0, 0, PIXELS * 0.7, 0, Math.PI * 2);
    g.fill();
  } else {
    const across = mark === 'n' ? /[#n]/.test(rows[z][x - 1]) && /[#n]/.test(rows[z][x + 1]) : ARROWS[mark] % 2 === 0;
    g.rotate(mark === 'n' ? (across ? 0 : Math.PI / 2) : (ARROWS[mark] * Math.PI) / 2);
    g.fillStyle = COLOURS['#'];
    if (mark === 'n') g.fillRect(-PIXELS / 2, -PIXELS / 4, PIXELS, PIXELS / 2);
    else {
      g.fillRect(-PIXELS / 2, -PIXELS / 2, PIXELS, PIXELS);
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.moveTo(-4, -5);
      g.lineTo(5, 0);
      g.lineTo(-4, 5);
      g.fill();
    }
  }
  g.restore();
}

/**
 * `now` gives { map, side } for the world in use, `opening` is called as the page opens, and `drive` is given
 * the code of the map that was chosen, and its name.
 */
export function setUpMaking({ now, opening, drive }) {
  let code = null;
  let name = '';
  const chosen = () => Object.fromEntries(Object.keys(CHOICES).map((part) => [part, $(`make-${part}`).value]));

  $('make-choices').append(...Object.entries(CHOICES).map(([part, choice]) => {
    const label = document.createElement('label');
    const select = Object.assign(document.createElement('select'), { id: `make-${part}` });
    select.append(...Object.entries(choice.of).map(([id, text]) => new Option(t(text), id, id === START[part], id === START[part])));
    select.onchange = () => { limitChoices(); another(); };
    label.append(`${t(choice.name)} `, select);
    return label;
  }));

  /** Turns off each choice that does not go with the others. */
  function limitChoices() {
    const now = chosen();
    let limited = false;
    for (const part of ['size', 'railway', 'water', 'rings', 'oneway', 'single']) {
      for (const option of $(`make-${part}`).options) {
        option.disabled = !goTogether({ ...now, [part]: option.value });
        limited ||= option.disabled;
      }
    }
    $('make-limited').hidden = !limited;
  }

  /** Shows the map of a tidy code, which has been checked. */
  function show(next) {
    code = next;
    const plan = planFor(code);
    name = plan.name;
    for (const [part, value] of Object.entries(chosen())) if (readCode(code)[part] !== value) $(`make-${part}`).value = readCode(code)[part];
    limitChoices();
    if (tidyCode($('make-code').value) !== code) $('make-code').value = showCode(code);
    $('make-name').textContent = name;
    drawPlan($('make-picture'), plan, now().side === 'right');
    $('make-picture').setAttribute('aria-label', t('Plan of {map}', { map: name }));
    problem('');
  }
  function problem(text) {
    $('make-problem').textContent = text;
    $('make-problem').classList.remove('good');
    $('make-drive').disabled = $('make-copy').disabled = Boolean(text);
  }
  function another() {
    $('make-code').value = '';
    let next;
    do next = writeCode({ version: VERSION, ...chosen(), seed: Math.floor(Math.random() * SEEDS) });
    while (!isCode(next));               // a very few have no room for everything
    show(next);
  }
  /** Reads what has been typed. A code that is not finished is only a problem once someone moves on. */
  function typed(done) {
    const text = tidyCode($('make-code').value);
    if (isCode(text)) show(text);
    else if (done || text.length >= 10) problem(whyNot(text));
    else {
      problem('');
      $('make-drive').disabled = $('make-copy').disabled = true;
    }
  }

  $('make-another').onclick = another;
  $('make-code').oninput = () => typed(false);
  $('make-code').onchange = () => typed(true);
  $('make-copy').onclick = async () => {
    let good = true;
    let said = t('The link is copied. Whoever opens it gets this map.');
    try {
      await navigator.clipboard.writeText(link(code));
    } catch {                            // not allowed, or this page is not on a secure address
      $('make-code').select();
      good = false;
      said = t('The link could not be copied. Share the code instead.');
    }
    problem('');
    $('make-problem').textContent = said;
    $('make-problem').classList.toggle('good', good);
  };
  $('make-form').onsubmit = (e) => {
    e.preventDefault();
    typed(true);
    if ($('make-drive').disabled) return;
    $('make-dialog').close();
    drive(code, name);
  };
  $('make-cancel').onclick = () => $('make-dialog').close();
  $('make-open').onclick = () => {
    opening();
    const { map } = now();
    if (isCode(map)) {
      $('make-code').value = '';
      show(map);
    } else another();
    $('make-dialog').showModal();
  };
}
