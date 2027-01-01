// The arrows that a child can drive with: the arrow keys, and a touch area for each arrow that the program uses.
// They work only in the child's own world. What an arrow does is up to the program.

/** Each arrow, by the name of its key. These names hold no separate word "left" or "right", so sides.js does not swap them. */
export const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
/** Where the arrow keys already do something else. */
const BUSY = '#editor, #bar, #divider, .items, select, input:not([type="checkbox"]), textarea, dialog, .blocklyWidgetDiv, .blocklyDropDownDiv';

export class Arrows {
  #held = new Map();                     // the key or button being pressed, to its arrow
  #tapped = new Set();                   // pressed since the last decision, so that a quick tap is not missed
  #used = new Set();

  /** Sets which arrows the program uses. The others do nothing. */
  use(list) {
    this.#used = new Set(list);
    for (const [by, arrow] of this.#held) if (!this.uses(arrow)) this.#held.delete(by);
    for (const arrow of this.#tapped) if (!this.uses(arrow)) this.#tapped.delete(arrow);
  }

  uses(arrow) { return this.#used.has(arrow); }

  press(by, arrow) {
    if (!this.uses(arrow)) return;
    this.#held.set(by, arrow);
    this.#tapped.add(arrow);
  }

  release(by) { this.#held.delete(by); }

  letGo() {
    this.#held.clear();
    this.#tapped.clear();
  }

  /** The arrows held now. */
  get held() { return new Set(this.#held.values()); }

  /** The arrows for one decision of the program: those held now, and any tapped since the last decision. */
  read() {
    const now = new Set([...this.#held.values(), ...this.#tapped]);
    this.#tapped.clear();
    return now;
  }
}

/** Connects the arrow keys and the touch areas, which are given by the names of their keys. */
export function setUpArrows(buttons) {
  const arrows = new Arrows();
  for (const [arrow, button] of Object.entries(buttons)) {
    const release = () => arrows.release(button);
    button.onpointerdown = (e) => {
      if (e.button) return;
      button.setPointerCapture(e.pointerId);
      arrows.press(button, arrow);
    };
    button.onpointerup = button.onpointercancel = button.onlostpointercapture = button.onblur = release;
    button.oncontextmenu = (e) => e.preventDefault();       // a long press on a touch screen
    button.onkeydown = (e) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      if (!e.repeat) arrows.press(button, arrow);
    };
    button.onkeyup = (e) => { if (e.key === ' ' || e.key === 'Enter') release(); };
  }
  addEventListener('keydown', (e) => {
    if (!arrows.uses(e.key) || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest?.(BUSY) || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    if (!e.repeat) arrows.press(e.key, e.key);
  });
  addEventListener('keyup', (e) => arrows.release(e.key));
  addEventListener('blur', () => arrows.letGo());
  return arrows;
}
