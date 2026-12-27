// How the page shares its space: the line between the blocks and the world, and showing the world on the full screen.

import { t } from './i18n.js';

const STEP = 0.02;                       // how far an arrow key moves the line
const [LEAST, MOST] = [0.1, 0.9];        // the style sheet also keeps each side wide enough to use

/** How much of the way across a point is, from 0 to 1, kept away from both ends. */
export const shareAt = (at, start, size) => Math.min(MOST, Math.max(LEAST, (at - start) / size));

/**
 * Makes the line between two parts of the page movable. They are side by side, or one above the other on a narrow
 * page, and the place of the line is kept apart for each: `store` has 'split' and 'split-rows'.
 */
export function setUpDivider(main, line, store) {
  const narrow = matchMedia('(max-width: 820px)');   // the same as in the style sheet
  const kind = () => (narrow.matches ? 'split-rows' : 'split');
  /** Where the line really is, which the style sheet may have limited. */
  const place = () => {
    const [all, own] = [main.getBoundingClientRect(), line.getBoundingClientRect()];
    return narrow.matches ? shareAt(own.top, all.top, all.height) : shareAt(own.left, all.left, all.width);
  };
  const tell = () => {
    line.setAttribute('aria-orientation', narrow.matches ? 'horizontal' : 'vertical');
    line.setAttribute('aria-valuenow', String(Math.round(place() * 100)));
  };
  const put = (share, keep = true) => {
    if (share) main.style.setProperty(`--${kind()}`, `${(share * 100).toFixed(2)}%`);
    else main.style.removeProperty(`--${kind()}`);
    if (keep) store.set(kind(), share ? share.toFixed(4) : '');
    tell();
  };
  for (const name of ['split', 'split-rows']) {
    const share = Number(store.get(name));
    if (share >= LEAST && share <= MOST) main.style.setProperty(`--${name}`, `${share * 100}%`);
  }
  tell();
  narrow.addEventListener('change', tell);

  let grip = null;                       // how far into the line it was picked up
  const across = (e) => (narrow.matches ? e.clientY : e.clientX);
  const move = (e, keep) => {
    const all = main.getBoundingClientRect();
    put(shareAt(across(e) - grip, narrow.matches ? all.top : all.left, narrow.matches ? all.height : all.width), keep);
  };
  line.onpointerdown = (e) => {
    if (e.button) return;
    const own = line.getBoundingClientRect();
    line.setPointerCapture(e.pointerId);
    grip = across(e) - (narrow.matches ? own.top : own.left);
  };
  line.onpointermove = (e) => { if (grip !== null) move(e, false); };
  line.onpointerup = () => {
    if (grip === null) return;
    grip = null;
    store.set(kind(), place().toFixed(4));
  };
  line.onpointercancel = () => { grip = null; };
  line.ondblclick = () => put(null);
  line.onkeydown = (e) => {
    const by = narrow.matches ? { ArrowUp: -STEP, ArrowDown: STEP }[e.key] : { ArrowLeft: -STEP, ArrowRight: STEP }[e.key];
    if (by) put(Math.min(MOST, Math.max(LEAST, place() + by)));
    else if (e.key === 'Home') put(LEAST);
    else if (e.key === 'End') put(MOST);
    else if (e.key === 'Enter') put(null);
    else return;
    e.preventDefault();
    e.stopPropagation();                 // or the driver would look round too
  };
}

/**
 * The button that shows part of the page on the full screen. It fills the browser's window at once, and then the
 * screen if the browser can: some phones cannot, and some browsers never answer. `behind` is what it covers.
 */
export function setUpFullScreen(part, button, behind) {
  let on = false;
  const show = (now) => {
    on = now;
    part.classList.toggle('filling', on);
    for (const other of behind) other.inert = on;        // so that Tab does not go to what cannot be seen
    const label = on ? t('Leave full screen') : t('Full screen');
    button.dataset.on = String(on);
    button.title = label;
    button.setAttribute('aria-label', label);
  };
  const leave = () => {
    show(false);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };
  show(false);
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) show(false);
    else if (!on) leave();               // the browser was slow, and it is no longer wanted
  });
  button.onclick = () => {
    if (on) { leave(); return; }
    show(true);
    part.requestFullscreen?.().catch(() => {});          // filling the window will do
  };
  addEventListener('keydown', (e) => {
    if (on && e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) leave();
  });
}
