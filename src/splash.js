// The screen that covers the page on the first visit, and the picture of the world while another one loads. Its
// picture and its style are in index.html, so that it can be seen before any of the code or the style sheet has arrived.

const splash = document.getElementById('splash');
/** Where to say what is happening. */
export const splashText = document.getElementById('splash-text');
let covered = document.querySelectorAll('body > header, body > main');
const LEAST = 600;                       // milliseconds, as a world that is here already would only make it flicker
let timer, before = null, opened = -LEAST;   // the first time, it goes as soon as it can

/** Covers the picture of the world, for another one. When the page opens, it is there already and covers everything. */
export function openSplash() {
  clearTimeout(timer);                     // it may be about to close
  if (!splash.hidden && !splash.classList.contains('done')) return;
  opened = performance.now();
  before = document.activeElement;
  document.getElementById('stage').append(splash);
  covered = document.querySelectorAll('body > header, #editor, #divider, #controls, #panel, #stage > :not(#splash)');
  for (const el of covered) el.inert = true;   // not all of main, or what this says would not be read out
  splash.hidden = false;
  splash.classList.remove('done');
}

/** Shows the page, once there is something to see. */
export function closeSplash() {
  clearTimeout(timer);
  const left = opened + LEAST - performance.now();
  if (left > 0) timer = setTimeout(uncover, left);
  else uncover();
}

function uncover() {
  const filling = document.querySelector('#world.filling');   // the full screen picture still covers these
  for (const el of covered) el.inert = Boolean(filling) && el.matches('header, #editor, #divider');
  if (document.activeElement === document.body) before?.focus();   // for people using the keyboard
  before = null;
  splash.classList.add('done');
  timer = setTimeout(() => { splash.hidden = true; }, 400);   // when it has faded
}

/** Stops the car and says what went wrong. The page stays covered, as nothing on it would work. */
export function failSplash(text) {
  splash.classList.add('bad');
  splashText.textContent = text;
}
