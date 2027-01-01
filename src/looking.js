// Which way the driver is looking. A quick press of a button keeps looking that way until it is pressed again.
// Holding a button, or its key, looks that way only until it is let go.
// While the car waits to give way, the driver can also look both ways without being asked.

import { CAR_LENGTH } from './sim/sim.js';
import { VEHICLES } from './sim/vehicles.js';

const QUICK = 350;                       // milliseconds
/** The keys, by their letters, so that they match the words on the buttons. The arrow keys are for driving: see arrows.js. */
const WAYS = { q: 'left', e: 'right' };
const wayOf = (e) => WAYS[e.key?.toLowerCase()];
/** Where letters already do something else. */
const BUSY = '#editor, #bar, .items, select, input, textarea, dialog, .blocklyWidgetDiv, .blocklyDropDownDiv';

const SLOW = 0.1;                        // squares a second: as good as stopped
const BACK = 0.1;                        // a car at the line may be just over the end of its road
const FIRST = 0.25;                      // seconds of waiting before the first look, so that a short pause turns nobody's head
/** What a waiting driver does, over and over: which way, and for how many seconds. */
const BOTH = [['near', 1], ['far', 1], ['near', 1], [null, 1.5]];
const RING = [['near', 1.6], [null, 1.5]];

/** What a vehicle is waiting at to give way: 'junction' or 'roundabout', or null. Works for any vehicle that can be seen. */
export function waitingAt(map, { model, x, z, heading, speed }) {
  if (!(speed < SLOW)) return null;
  const [fx, fz] = [Math.sin(heading), Math.cos(heading)];
  const found = map.findEdge(x - fx * BACK, z - fz * BACK, fx, fz);
  if (!found) return null;
  const { edge, s } = found;
  const gives = edge.kind === 'road' && edge.line > edge.length && !edge.light && !edge.junction?.straight?.against;
  if (!gives || edge.line - s - BACK - VEHICLES[model].half[1] > CAR_LENGTH) return null;
  return edge.roundabout ? 'roundabout' : 'junction';
}

/** Looks both ways, starting with the side the nearest traffic comes from. */
export class Glancing {
  #waited = 0;

  /** at: what the car is waiting at, or null. right: whether traffic drives on the right. Returns 'left', 'right' or null. */
  look(at, right, dt) {
    if (!at) {
      this.#waited = 0;
      return null;
    }
    this.#waited += dt;
    const steps = at === 'roundabout' ? RING : BOTH;
    let into = this.#waited - FIRST;
    if (into < 0) return null;
    into %= steps.reduce((sum, [, seconds]) => sum + seconds, 0);
    const [side] = steps.find(([, seconds]) => (into -= seconds) < 0) ?? [null];
    return side && ((side === 'near') === right ? 'left' : 'right');
  }
}

export class Looking {
  #kept = null;
  #held = null;

  /** 'left', 'right', or null for straight ahead. */
  get way() { return this.#held?.way ?? this.#kept; }

  press(way, now) { this.#held = { way, now }; }

  /** Lets go of a button. */
  release(now) {
    if (!this.#held) return;
    const { way, now: since } = this.#held;
    this.#held = null;
    if (now - since < QUICK) this.toggle(way);
    else this.#kept = null;
  }

  toggle(way) { this.#kept = this.#kept === way ? null : way; }

  /** Lets go of a key, if it is the one being held. */
  letGo(way) { if (this.#held?.way === way) this.#held = null; }

  ahead() { this.#kept = this.#held = null; }
}

/** Connects the two buttons and their keys. `active` says whether the driver's view is showing. */
export function setUpLooking(buttons, active) {
  const looking = new Looking();
  for (const [way, button] of Object.entries(buttons)) {
    button.onpointerdown = (e) => {
      if (e.button) return;
      button.setPointerCapture(e.pointerId);
      looking.press(way, e.timeStamp);
    };
    button.onpointerup = (e) => looking.release(e.timeStamp);
    button.onpointercancel = () => looking.ahead();
    button.oncontextmenu = (e) => e.preventDefault();       // a long press on a touch screen
    button.onclick = (e) => { if (!e.detail) looking.toggle(way); };   // pressed with the keyboard
  }
  addEventListener('keydown', (e) => {
    const way = wayOf(e);
    if (!way || !active() || e.repeat || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (e.target.closest?.(BUSY) || document.querySelector('dialog[open]')) return;
    looking.press(way, e.timeStamp);
  });
  addEventListener('keyup', (e) => { if (wayOf(e)) looking.letGo(wayOf(e)); });
  addEventListener('blur', () => looking.letGo(looking.way));
  return looking;
}
