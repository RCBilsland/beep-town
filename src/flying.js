// The camera that the host of a shared world can fly anywhere. Drag the picture to look round, and use the
// keys, the buttons or the wheel to move. It works in the picture's own directions, so left is always left.

const TURN = 1.4;                        // radians a second
const TILT = 0.9;                        // the same, for looking up and down
const LOWEST = 0.25;                     // above the ground
const BEYOND = 4;                        // squares past the edges of the map
const STEEPEST = 1.5;                    // just short of straight up or down
const EASE = 7;                          // how quickly it gets up to speed, and stops
const DRAG = 0.0035;                     // radians for each pixel
const STILL = 5;                         // pixels a press can move and still be a click
const BUSY = '.menu, select, input, textarea, dialog';
/** What each key does, by its place on the keyboard, so that W A S D is Z Q S D in France. */
const KEYS = {
  ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'turnLeft', ArrowRight: 'turnRight', PageUp: 'up', PageDown: 'down',
  KeyW: 'forward', KeyS: 'back', KeyA: 'left', KeyD: 'right', KeyE: 'up', KeyQ: 'down',
  KeyR: 'lookUp', KeyF: 'lookDown',
};

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

export class Flight {
  constructor() {
    Object.assign(this, { x: 0, y: 5, z: 0, heading: 0, pitch: -0.5 });
    this.stop();
  }

  stop() { this.going = { ahead: 0, across: 0, up: 0, turn: 0, tilt: 0 }; }

  /** Takes off from where a camera is. */
  from({ position: { x, y, z }, rotation }) {
    Object.assign(this, { x, y, z, heading: rotation.y, pitch: rotation.x });
    this.stop();
  }

  look(dx, dy) {
    this.heading += dx * DRAG;
    this.pitch = clamp(this.pitch + dy * DRAG, -STEEPEST, STEEPEST);
  }

  /** Moves straight towards what is in the middle of the picture, or away from it. */
  zoom(distance) {
    const level = Math.cos(this.pitch);
    this.x -= Math.sin(this.heading) * level * distance;
    this.z -= Math.cos(this.heading) * level * distance;
    this.y += Math.sin(this.pitch) * distance;
  }

  /** Squares a second. Higher up, everything looks slower, so it goes faster. */
  get pace() { return clamp(1.2 + this.y * 0.7, 1.2, 14); }

  /** doing: a set of the things in KEYS. `ground(x, z)` is the height of the land, and W, H and high are the size of the space. */
  move(dt, doing, fast, { W, H, high, flip, ground }) {
    const way = (more, less) => (doing.has(more) ? 1 : 0) - (doing.has(less) ? 1 : 0);
    const wanted = { ahead: way('forward', 'back'), across: way('right', 'left'), up: way('up', 'down') * 0.7, turn: way('turnLeft', 'turnRight'), tilt: way('lookUp', 'lookDown') };
    const ease = 1 - Math.exp(-EASE * dt);
    for (const part of Object.keys(wanted)) this.going[part] += (wanted[part] - this.going[part]) * ease;
    const { ahead, across, up, turn, tilt } = this.going;
    const step = this.pace * (fast ? 2.5 : 1) * dt;
    this.heading += turn * TURN * dt;
    this.pitch = clamp(this.pitch + tilt * TILT * dt, -STEEPEST, STEEPEST);
    const [sin, cos] = [Math.sin(this.heading), Math.cos(this.heading)];
    this.x += (-sin * ahead + cos * across) * step;
    this.z += (-cos * ahead - sin * across) * step;
    this.y += up * step;
    // when driving on the right, the map lies the other way from 0
    this.x = flip < 0 ? clamp(this.x, -W - BEYOND, BEYOND) : clamp(this.x, -BEYOND, W + BEYOND);
    this.z = clamp(this.z, -BEYOND, H + BEYOND);
    this.y = clamp(this.y, ground(this.x * flip, this.z) + LOWEST, high);
  }
}

/** Connects the picture, the buttons and the keys to a flight. `active` says whether it is flying. */
export function setUpFlying(canvas, buttons, flight, active) {
  const held = new Map();                // what is being pressed, to what it does
  let drag = null;
  let fast = false;
  let moved = false;
  for (const [does, button] of Object.entries(buttons)) {
    button.onpointerdown = (e) => {
      if (e.button) return;
      button.setPointerCapture(e.pointerId);
      held.set(button, does);
    };
    button.onpointerup = button.onpointercancel = button.onblur = () => held.delete(button);
    button.oncontextmenu = (e) => e.preventDefault();       // a long press on a touch screen
    button.onkeydown = (e) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      held.set(button, does);
    };
    button.onkeyup = (e) => { if (e.key === ' ' || e.key === 'Enter') held.delete(button); };
  }
  canvas.addEventListener('pointerdown', (e) => {
    moved = false;
    if (!active() || e.button || drag) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
    Object.assign(drag, { x: e.clientX, y: e.clientY, far: drag.far + Math.hypot(dx, dy) });
    moved ||= drag.far > STILL;
    if (moved && active()) flight.look(dx, dy);           // the picture follows the hand
  });
  const drop = (e) => { if (drag?.id === e.pointerId) drag = null; };
  canvas.addEventListener('pointerup', drop);
  canvas.addEventListener('pointercancel', drop);
  canvas.addEventListener('wheel', (e) => {
    if (!active()) return;
    e.preventDefault();
    flight.zoom(clamp(-e.deltaY * (e.deltaMode ? 30 : 1), -120, 120) * 0.004 * flight.pace);
  }, { passive: false });
  addEventListener('keydown', (e) => {
    fast = e.shiftKey;
    const does = KEYS[e.code];
    if (!does || !active() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest?.(BUSY) || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    held.set(e.code, does);
  });
  addEventListener('keyup', (e) => {
    fast = e.shiftKey;
    held.delete(e.code);
  });
  const stop = () => { held.clear(); drag = null; };
  addEventListener('blur', stop);
  return {
    stop,
    /** Whether the last press of the picture was a drag, and not a click on something. */
    get dragged() { return moved; },
    get fast() { return fast; },
    get doing() { return new Set(held.values()); },
  };
}
