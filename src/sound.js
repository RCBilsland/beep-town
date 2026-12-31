// Plays what can be heard from the camera: each vehicle's engine, tyres and siren, placed
// where the vehicle is, and the trains and level crossings. Browsers allow sound only after a click or a key press.

import { MPH } from './sim/sim.js';
import { ENGINES, RECORDED, RECORDED_SIRENS, LEAD, SIRENS, RATE, crashLoudness, hurry, soar, engineLoop, roadLoop, sirenLoop, loopRevs, heard, loudness, shift, sirenOn } from './engines.js';
import { RAIL, alarmsHeard, hornDue, hornOf, railSounds, trainsHeard } from './railsounds.js';
import { nextGear, revsAt, topSpeed } from './sim/gearbox.js';

const VOICES = 8;                        // more would be hard to tell apart, and work for a small computer
const TRAINS = 2;                        // and as many level crossings
const HORN_GAP = 15;                     // seconds before a train sounds its horn again, where crossings are close together
const EVERY = 0.04;                      // seconds between changes
const SMOOTH = 0.06;
const METRES = 12;                       // in one unit of the world
const LOUDNESS = 0.95;
const HIGHEST = 3.5;                     // from a high view, listen from lower down, or there would be nothing to hear

export class Sound {
  constructor(on) {
    this.on = on;
    this.volume = 1;                     // from 0 to 1
    this.voices = new Map();
    this.loops = new Map();
    this.recordings = new Map();
    this.trains = new Map();
    this.alarms = new Map();
    this.horns = new Map();              // when each train last sounded its own
    this.crashes = new WeakMap();        // the last one of each vehicle
    this.since = 0;
    const wake = () => this.#wake();
    for (const event of ['pointerup', 'keydown']) document.addEventListener(event, wake);
    document.addEventListener('visibilitychange', () => {
      if (!this.context) return;
      if (document.hidden) this.context.suspend();
      else this.#wake();
    });
  }

  set(on, volume = this.volume) {
    this.on = on;
    this.volume = volume;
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

  /** The recording of a real engine, or nothing until it has arrived. Without it, the made sound plays alone. */
  #recording(model) {
    return RECORDED[model] ? this.#file(RECORDED[model].file) : null;
  }

  #file(file) {
    if (!this.recordings.has(file)) {
      this.recordings.set(file, null);
      fetch(`./sounds/${file}.mp3`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status}`))))
        .then((bytes) => this.context.decodeAudioData(bytes))
        .then((buffer) => this.recordings.set(file, buffer))
        .catch((error) => console.warn(`No recording of ${file}:`, error.message));
    }
    return this.recordings.get(file);
  }

  #play(buffer, ...through) {
    return this.#playPart(buffer, 0, buffer.duration, ...through);
  }

  #playPart(buffer, from, seconds, ...through) {
    const source = new AudioBufferSourceNode(this.context, { buffer, loop: true, loopStart: from, loopEnd: from + seconds });
    source.start(0, from + Math.random() * seconds);    // so that two of the same do not sound like one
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
    if (SIRENS[v.model]) this.#file(RECORDED_SIRENS[v.model].file);   // so that it is ready for an emergency
    const place = this.#place(0.6, 1.3);
    const tone = new BiquadFilterNode(c, { type: 'lowpass', frequency: 600, Q: 0.6 });
    const loud = new GainNode(c, { gain: 0 });
    const roll = new GainNode(c, { gain: 0 });
    const made = new GainNode(c, { gain: 1 });
    return {
      model: v.model, e, place, tone, loud, roll, made, real: null, siren: null, gear: 0, speed: v.speed, load: 0, still: 0, distance: null, closing: 0,
      engine: this.#play(this.#loop(v.model, () => engineLoop(e)), tone, made, loud, place),
      road: this.#play(this.#loop('road', roadLoop), roll, place),
    };
  }

  #end(voice) {
    const { context: c } = this;
    for (const g of [voice.loud, voice.roll]) g.gain.setTargetAtTime(0, c.currentTime, 0.05);
    voice.engine.stop(c.currentTime + 0.4);
    voice.road.stop(c.currentTime + 0.4);
    voice.real?.source.stop(c.currentTime + 0.4);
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
  frame(vehicles, camera, { playing, inside, dt, flip = 1, railways = null, time = 0 }) {
    if (!this.context) return;
    this.flip = flip;
    this.since += dt;
    if (this.since < EVERY) return;
    const passed = this.since;
    this.since = 0;
    const now = this.context.currentTime;
    const ease = (param, value, by = SMOOTH) => param.setTargetAtTime(value, now, by);
    const audible = this.on && playing;
    const crashed = this.#crashed(vehicles);   // also while silent, so that old ones are not heard later
    ease(this.master.gain, audible ? LOUDNESS * loudness(this.volume) : 0);
    if (!audible) {
      for (const voice of this.voices.values()) this.#end(voice);
      this.voices.clear();
      this.#quietRailways();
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
    for (const v of crashed) this.#once('crash', v, 1.2, crashLoudness(v.crash.speed), 0.94 + Math.random() * 0.12);
    if (railways !== this.railways) {    // another map
      this.#quietRailways();
      this.horns.clear();
      this.railways = railways;
      if (railways) for (const name of railSounds(railways)) this.#file(name);   // so that a horn is ready when it is due
    }
    if (railways) this.#rail(railways, time, ears, passed, ease);
  }

  // ---- trains and level crossings ----

  /** One recording playing round and round at a place, once it has arrived. */
  #startRail(name, spot, refDistance, rolloff) {
    const buffer = this.#file(name);
    if (!buffer) return null;
    const { seconds, gain, level } = RAIL[name];
    const place = this.#place(refDistance, rolloff);
    this.#put(place, spot);
    const loud = new GainNode(this.context, { gain: 0 });
    loud.gain.setTargetAtTime(gain * level, this.context.currentTime, 0.1);
    return { place, loud, source: this.#playPart(buffer, LEAD, seconds, loud, place) };
  }

  #endRail(voice) {
    if (!voice) return;
    voice.loud.gain.setTargetAtTime(0, this.context.currentTime, 0.08);
    voice.source.stop(this.context.currentTime + 0.6);
    voice.source.onended = () => voice.place.disconnect();
  }

  #endTrain({ engine, wheels }) {
    this.#endRail(engine);
    this.#endRail(wheels);
  }

  #quietRailways() {
    for (const train of this.trains.values()) this.#endTrain(train);
    for (const alarm of this.alarms.values()) this.#endRail(alarm);
    this.trains.clear();
    this.alarms.clear();
  }

  #put(place, { x, z }) {
    place.positionX.value = x * this.flip;
    place.positionY.value = 0.2;
    place.positionZ.value = z;
  }

  /** A horn, a whistle or a crash: a recording that plays once, from one place. */
  #once(name, spot, refDistance, level, playbackRate = 1) {
    const buffer = this.#file(name);
    if (!buffer) return;
    const place = this.#place(refDistance, 1.1);
    this.#put(place, spot);
    const source = new AudioBufferSourceNode(this.context, { buffer, playbackRate });
    source.connect(new GainNode(this.context, { gain: level })).connect(place);
    source.onended = () => place.disconnect();
    source.start();
  }

  /** The vehicles that have bumped into something since this was last asked. */
  #crashed(vehicles) {
    this.#file('crash');                 // ready for the first
    return vehicles.filter((v) => {
      const id = v.crash?.id ?? null;
      const last = this.crashes.get(v);
      this.crashes.set(v, id);
      return !v.off && id !== null && last !== undefined && id !== last;
    });
  }

  #rail(railways, time, ears, passed, ease) {
    const trains = trainsHeard(railways, time, ears, TRAINS);
    for (const [id, train] of this.trains) {
      if (trains.some((t) => t.id === id)) continue;
      this.#endTrain(train);
      this.trains.delete(id);
    }
    for (const { id, sound, engine, wheels } of trains) {
      if (!this.trains.has(id)) this.trains.set(id, { engine: null, wheels: null, distance: null, closing: 0 });
      const train = this.trains.get(id);
      train.engine ??= this.#startRail(sound, engine, 1.3, 1.3);
      train.wheels ??= this.#startRail('train-wheels', wheels, 1, 1.4);
      const bend = this.#closing(train, engine, ears, passed);
      for (const [voice, spot] of [[train.engine, engine], [train.wheels, wheels]]) {
        if (!voice) continue;
        ease(voice.place.positionX, spot.x * this.flip, 0.05);
        ease(voice.place.positionZ, spot.z, 0.05);
        ease(voice.source.playbackRate, bend);
      }
      const now = this.context.currentTime;
      if (hornDue(railways, id, time) && now - (this.horns.get(id) ?? -Infinity) > HORN_GAP) {
        this.horns.set(id, now);
        this.#once(hornOf(sound), engine, 2, RAIL[hornOf(sound)].level);
      }
    }
    const alarms = alarmsHeard(railways, time, ears, TRAINS);
    for (const [crossing, alarm] of this.alarms) {
      if (alarms.includes(crossing)) continue;
      this.#endRail(alarm);
      this.alarms.delete(crossing);
    }
    for (const crossing of alarms) {
      if (!this.alarms.get(crossing)) this.alarms.set(crossing, this.#startRail('crossing-alarm', crossing, 0.8, 1.4));
    }
  }

  /** How its pitch shifts as it comes closer or goes away. A jump of the camera does not count. */
  #closing(voice, { x, z }, ears, passed) {
    const distance = Math.hypot(x - ears[0], ears[1], z - ears[2]);
    const closing = voice.distance === null ? 0 : ((voice.distance - distance) / passed) * METRES;
    voice.closing += ((Math.abs(closing) < 80 ? closing : 0) - voice.closing) * 0.3;
    voice.distance = distance;
    return shift(voice.closing);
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

  /** Plays the recording of a real engine, where there is one, in place of the made sound. */
  #real(model, voice, revs, bend, ease) {
    const buffer = this.#recording(model);
    if (!buffer) return;
    const { seconds, revs: usual, gain, pitch } = RECORDED[model];
    if (!voice.real) {
      const loud = new GainNode(this.context, { gain: 0 });
      voice.real = { loud, source: this.#playPart(buffer, LEAD, seconds, loud, voice.loud) };
    }
    ease(voice.real.source.playbackRate, hurry(revs / usual) * pitch * bend, 0.1);
    ease(voice.real.loud.gain, gain);
    ease(voice.made.gain, 0);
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

    const bend = this.#closing(voice, v, ears, passed);

    const share = Math.min(1, Math.abs(v.speed) * MPH / topSpeed(v.model));
    const gain = (v.speed - voice.speed) / passed;
    voice.speed = v.speed;
    // an engine works hard to gain speed, and hardly at all to lose it
    const work = gain > 0.05 ? 1 : gain < -0.05 ? 0 : share * 0.5;
    voice.load += (work - voice.load) * 0.2;
    voice.gear = v.gear ?? nextGear(e, voice.gear, share);   // traffic is always automatic
    const revs = revsAt(e, voice.gear, share);
    const spin = revs / e.red;
    ease(voice.engine.playbackRate, (e.electric ? soar(spin) : revs / loopRevs(e)) * bend, 0.1);
    this.#real(v.model, voice, revs, bend, ease);
    // the future racer's whistle must be heard
    ease(voice.tone.frequency, (e.electric ? 2500 : 350) + spin * 2600 + voice.load * 1500);
    ease(voice.loud.gain, e.level * (0.3 + 0.3 * spin + 0.4 * voice.load));
    ease(voice.roll.gain, Math.min(0.5, (Math.abs(v.speed) * MPH / 60) ** 1.4 * 0.6));

    voice.still = Math.abs(v.speed) < 0.05 ? voice.still + passed : 0;
    if (!sirenOn(v, voice.still)) return void this.#hush(voice);
    if (!voice.siren) {
      const spot = this.#place(1.6, 1);  // a siren carries much further than an engine
      spot.positionX.value = v.x * this.flip;
      spot.positionZ.value = v.z;
      const loud = new GainNode(this.context, { gain: 0 });
      const kind = SIRENS[v.model];
      const { file, seconds, gain } = RECORDED_SIRENS[v.model];
      const buffer = this.#file(file);
      const source = buffer ? this.#playPart(buffer, LEAD, seconds, loud, spot) : this.#play(this.#loop(kind, () => sirenLoop(kind)), loud, spot);
      voice.siren = { place: spot, loud, source };
      ease(loud.gain, 0.42 * (buffer ? gain : 1));
    }
    place(voice.siren.place);
    ease(voice.siren.source.playbackRate, bend);
  }
}
