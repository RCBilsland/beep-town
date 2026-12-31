// The screen that covers the page while a world loads. Its picture and its style are in index.html, not here, so that
// it can be seen on the first visit before any of the code or the style sheet has arrived.

const splash = document.getElementById('splash');
/** Where to say what is happening. */
export const splashText = document.getElementById('splash-text');
const covered = document.querySelectorAll('body > header, body > main');
const LEAST = 600;                       // milliseconds, as a world that is here already would only make it flicker
let timer, before = null, opened = -LEAST;   // the first time, it goes as soon as it can

/** Covers the page again, for another world. It is there already when the page opens. */
export function openSplash() {
  clearTimeout(timer);                     // it may be about to close
  if (!splash.hidden && !splash.classList.contains('done')) return;
  opened = performance.now();
  before = document.activeElement;
  for (const el of covered) el.inert = true;
  splash.hidden = false;
  splash.classList.remove('done');
  if (!splash.showPopover) return;
  splash.popover = 'manual';               // this puts it above a dialog that is open, and the full screen picture
  if (splash.matches(':popover-open')) splash.hidePopover();
  splash.showPopover();
}

/** Shows the page, once there is something to see. */
export function closeSplash() {
  clearTimeout(timer);
  const left = opened + LEAST - performance.now();
  if (left > 0) timer = setTimeout(uncover, left);
  else uncover();
}

function uncover() {
  // the full screen picture still covers the header, if someone is using it
  for (const el of covered) el.inert = el.matches('header') && Boolean(document.querySelector('#world.filling'));
  if (document.activeElement === document.body) before?.focus();   // for people using the keyboard
  before = null;
  splash.classList.add('done');
  timer = setTimeout(() => {               // when it has faded
    if (splash.popover && splash.matches(':popover-open')) splash.hidePopover();
    splash.hidden = true;
  }, 400);
}

/** Stops the car and says what went wrong. The page stays covered, as nothing on it would work. */
export function failSplash(text) {
  splash.classList.add('bad');
  splashText.textContent = text;
}
