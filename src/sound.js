// Plays what can be heard from the camera: each vehicle's engine, tyres and siren, placed
// where the vehicle is. Browsers allow sound only after a click or a key press.

import { MPH } from './sim/sim.js';
import { ENGINES, SIRENS, RATE, engineLoop, roadLoop, sirenLoop, loopRevs, heard, shift, sirenOn } from './engines.js';
import { nextGear, revsAt, topSpeed } from './sim/gearbox.js';

const VOICES = 8;                        // more would be hard to tell apart, and work for a small computer
const EVERY = 0.04;                      // seconds between changes
const SMOOTH = 0.06;
const METRES = 12;                       // in one unit of the world
const LOUDNESS = 0.95;
const HIGHEST = 3.5;                     // from a high view, listen from lower down, or there would be nothing to hear

export class Sound {
  constructor(on) {
    this.on = on;
    this.voices = new Map();
    this.loops = new Map();
    this.since = 0;
    const wake = () => this.#wake();
    for (const event of ['pointerup', 'keydown']) document.addEventListener(event, wake);
    document.addEventListener('visibilitychange', () => {
      if (!this.context) return;
      if (document.hidden) this.context.suspend();
      else this.#wake();
    });
  }

  set(on) {
    this.on = on;
    this.#wake();
  }

  #wake() {
    if (!this.on || document.hidden) return;
    try {
      if (!this.context) this.#build();
      if (this.context.state === 'suspended') this.context.resume().catch(() => {});
    } catch {
      this.on = false;                   // this browser has no sound
    }
  }

  #build() {
    const c = this.context = new AudioContext();
    this.master = new GainNode(c, { gain: 0 });
    this.cabin = new BiquadFilterNode(c, { type: 'lowpass', frequency: 18000, Q: 0.3 });
    const limiter = new DynamicsCompressorNode(c, { threshold: -14, ratio: 8, attack: 0.004, release: 0.2 });
    this.cabin.connect(this.master).connect(limiter).connect(c.destination);
  }

  #loop(name, make) {
    if (!this.loops.has(name)) {
      const samples = make();
      const buffer = this.context.createBuffer(1, samples.length, RATE);
      buffer.copyToChannel(samples, 0);
      this.loops.set(name, buffer);
    }
    return this.loops.get(name);
  }

  #play(buffer, ...through) {
    const source = new AudioBufferSourceNode(this.context, { buffer, loop: true });
    source.start(0, Math.random() * buffer.duration);   // so that two of the same do not sound like one
    through.reduce((from, to) => from.connect(to), source);
    return source;
  }

  #place(refDistance, rolloffFactor) {
    const panner = new PannerNode(this.context, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance, rolloffFactor });
    panner.connect(this.cabin);
    return panner;
  }

  #start(v) {
    const c = this.context;
    const e = ENGINES[v.model];
    const place = this.#place(0.6, 1.3);
    const tone = new BiquadFilterNode(c, { type: 'lowpass', frequency: 600, Q: 0.6 });
    const loud = new GainNode(c, { gain: 0 });
    const roll = new GainNode(c, { gain: 0 });
    return {
      model: v.model, e, place, tone, loud, roll, siren: null, gear: 0, speed: v.speed, load: 0, still: 0, distance: null, closing: 0,
      engine: this.#play(this.#loop(v.model, () => engineLoop(e)), tone, loud, place),
      road: this.#play(this.#loop('road', roadLoop), roll, place),
    };
  }

  #end(voice) {
    const { context: c } = this;
    for (const g of [voice.loud, voice.roll]) g.gain.setTargetAtTime(0, c.currentTime, 0.05);
    voice.engine.stop(c.currentTime + 0.4);
    voice.road.stop(c.currentTime + 0.4);
    voice.engine.onended = () => voice.place.disconnect();
    this.#hush(voice);
  }

  #hush(voice) {
    if (!voice.siren) return;
    const { source, loud, place } = voice.siren;
    loud.gain.setTargetAtTime(0, this.context.currentTime, 0.06);
    source.stop(this.context.currentTime + 0.5);
    source.onended = () => place.disconnect();
    voice.siren = null;
  }

  /** Call for every picture. `playing` is false while the world is paused, and `flip` is -1 if it is drawn mirrored. */
  frame(vehicles, camera, { playing, inside, dt, flip = 1 }) {
    if (!this.context) return;
    this.flip = flip;
    this.since += dt;
    if (this.since < EVERY) return;
    const passed = this.since;
    this.since = 0;
    const now = this.context.currentTime;
    const ease = (param, value, by = SMOOTH) => param.setTargetAtTime(value, now, by);
    const audible = this.on && playing;
    ease(this.master.gain, audible ? LOUDNESS : 0);
    if (!audible) {
      for (const voice of this.voices.values()) this.#end(voice);
      this.voices.clear();
      return;
    }
    ease(this.cabin.frequency, inside ? 1500 : 18000);   // shut windows keep the high notes out
    const ears = this.#listen(camera);
    const near = heard(vehicles, ears, VOICES);
    for (const [v, voice] of this.voices) {
      if (near.includes(v) && voice.model === v.model) continue;
      this.#end(voice);
      this.voices.delete(v);
    }
    for (const v of near) {
      if (!this.voices.has(v)) this.voices.set(v, this.#start(v));
      this.#follow(v, this.voices.get(v), ears, passed, ease);
    }
  }

  #listen(camera) {
    const m = camera.matrixWorld.elements;
    const ears = [m[12], Math.min(m[13], HIGHEST), m[14]];
    const l = this.context.listener;
    const ahead = [-m[8], -m[9], -m[10]];
    const up = [m[4], m[5], m[6]];
    if (l.positionX) {
      [l.positionX.value, l.positionY.value, l.positionZ.value] = ears;
      [l.forwardX.value, l.forwardY.value, l.forwardZ.value] = ahead;
      [l.upX.value, l.upY.value, l.upZ.value] = up;
    } else {                             // older browsers
      l.setPosition(...ears);
      l.setOrientation(...ahead, ...up);
    }
    return [ears[0] * this.flip, ears[1], ears[2]];   // where they are among the vehicles
  }

  #follow(v, voice, ears, passed, ease) {
    const { e } = voice;
    const place = (panner) => {
      ease(panner.positionX, v.x * this.flip, 0.02);
      ease(panner.positionY, 0.08, 0.02);
      ease(panner.positionZ, v.z, 0.02);
    };
    if (voice.distance === null) {       // begin in the right place, rather than sliding there
      voice.place.positionX.value = v.x * this.flip;
      voice.place.positionZ.value = v.z;
    }
    place(voice.place);

    // coming closer raises the pitch; a jump of the camera does not count
    const distance = Math.hypot(v.x - ears[0], ears[1], v.z - ears[2]);
    const closing = voice.distance === null ? 0 : ((voice.distance - distance) / passed) * METRES;
    voice.closing += ((Math.abs(closing) < 80 ? closing : 0) - voice.closing) * 0.3;
    voice.distance = distance;
    const bend = shift(voice.closing);

    const share = Math.min(1, Math.abs(v.speed) * MPH / topSpeed(v.model));
    const gain = (v.speed - voice.speed) / passed;
    voice.speed = v.speed;
    // an engine works hard to gain speed, and hardly at all to lose it
    const work = gain > 0.05 ? 1 : gain < -0.05 ? 0 : share * 0.5;
    voice.load += (work - voice.load) * 0.2;
    voice.gear = v.gear ?? nextGear(e, voice.gear, share);   // traffic is always automatic
    const revs = revsAt(e, voice.gear, share);
    const spin = revs / e.red;
    ease(voice.engine.playbackRate, Math.max(0.02, revs / loopRevs(e)) * bend, 0.1);
    ease(voice.tone.frequency, 350 + spin * 2600 + voice.load * 1500);
    ease(voice.loud.gain, e.level * (e.electric ? spin : 0.3 + 0.3 * spin + 0.4 * voice.load));
    ease(voice.roll.gain, Math.min(0.5, (Math.abs(v.speed) * MPH / 60) ** 1.4 * 0.6));

    voice.still = Math.abs(v.speed) < 0.05 ? voice.still + passed : 0;
    if (!sirenOn(v, voice.still)) return void this.#hush(voice);
    if (!voice.siren) {
      const spot = this.#place(1.6, 1);  // a siren carries much further than an engine
      spot.positionX.value = v.x * this.flip;
      spot.positionZ.value = v.z;
      const loud = new GainNode(this.context, { gain: 0 });
      const kind = SIRENS[v.model];
      voice.siren = { place: spot, loud, source: this.#play(this.#loop(kind, () => sirenLoop(kind)), loud, spot) };
      ease(loud.gain, 0.42);
    }
    place(voice.siren.place);
    ease(voice.siren.source.playbackRate, bend);
  }
}
