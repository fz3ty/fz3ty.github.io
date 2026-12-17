/* لعبة السيارة الحرة — free driving audio game
   All sound comes from real recordings (Freesound, CC0) except the wind,
   which is filtered noise. The engine, tyres, beds and events are mixed live. */

'use strict';

/* ------------------------------------------------------------------ */
/* data                                                                */
/* ------------------------------------------------------------------ */

const ASSETS = [
  'engine_idle', 'engine_drive', 'engine_start', 'engine_stop',
  'tyres', 'tyres_gravel', 'brake',
  'city_day', 'city_night', 'night_quiet', 'highway', 'birds', 'crickets', 'tunnel',
  'passby1', 'passby2', 'passby3', 'passby4', 'horn1', 'horn2',
  'truck', 'bus', 'moto',
  'engine_microbus', 'engine_tuk', 'engine_truck', 'engine_bus', 'engine_moto'
];

// the garage: what he drives, each with its own real engine recording
const GARAGE = [
  { id: 'car',      name: 'عربية عادية', engine: 'engine_drive', idle: 'engine_idle' },
  { id: 'microbus', name: 'ميكروباص',    engine: 'engine_microbus', idle: 'engine_microbus' },
  { id: 'tuk',      name: 'توك توك',     engine: 'engine_tuk', idle: 'engine_tuk' },
  { id: 'truck',    name: 'نقل',         engine: 'engine_truck', idle: 'engine_truck' },
  { id: 'bus',      name: 'باص',         engine: 'engine_bus', idle: 'engine_bus' },
  { id: 'moto',     name: 'موتوسيكل',    engine: 'engine_moto', idle: 'engine_moto' }
];

// the traffic that passes him: ordinary cars, then the loud ones
const TRAFFIC = [
  { name: 'passby1', gain: 0.55, rate: [0.9, 1.05] },
  { name: 'passby2', gain: 0.55, rate: [0.9, 1.05] },
  { name: 'passby3', gain: 0.55, rate: [0.9, 1.05] },
  { name: 'passby4', gain: 0.55, rate: [0.9, 1.05] },
  { name: 'moto',     gain: 0.50, rate: [0.95, 1.1] },
  { name: 'truck',    gain: 0.62, rate: [0.85, 1.0] },
  { name: 'bus',      gain: 0.60, rate: [0.85, 1.0] }
];

const ROADS = {
  city: {
    name: 'مدينة',
    sections: [
      { id: 'downtown', len: 380 },
      { id: 'underpass', len: 120 },
      { id: 'residential', len: 300 },
      { id: 'junction', len: 150 }
    ]
  },
  highway: {
    name: 'طريق سريع',
    sections: [
      { id: 'open', len: 450 },
      { id: 'station', len: 110 },
      { id: 'open', len: 340 }
    ]
  },
  mountain: {
    name: 'طريق جبلي',
    sections: [
      { id: 'mountain', len: 320 },
      { id: 'tunnel', len: 430 },
      { id: 'valley', len: 950 },
      { id: 'tunnel2', len: 400 },
      { id: 'mountain', len: 300 }
    ]
  }
};

/* gain of every ambience layer inside a section; `reverb` is the wet send,
   `passby` the seconds between passing cars, `horn` the chance a pass-by
   also sounds its horn, `surface` switches the tyre recording. */
const SECTIONS = {
  downtown:    { city_day: .90, highway: .05, birds: .00, crickets: .00, tunnel: .00, reverb: .06, passby: [3, 7],   horn: .40 },
  residential: { city_day: .45, highway: .00, birds: .30, crickets: .50, tunnel: .00, reverb: .00, passby: [7, 15],  horn: .12 },
  junction:    { city_day: .80, highway: .05, birds: .00, crickets: .15, tunnel: .00, reverb: .05, passby: [4, 9],   horn: .55 },
  underpass:   { city_day: .35, highway: .00, birds: .00, crickets: .00, tunnel: .00, reverb: .50, passby: [5, 11],  horn: .30, reverbKind: 'short' },
  open:        { city_day: .00, highway: .95, birds: .00, crickets: .00, tunnel: .00, reverb: .00, passby: [9, 20],  horn: .10 },
  station:     { city_day: .00, highway: .35, birds: .00, crickets: .00, tunnel: .00, reverb: .10, passby: [6, 13],  horn: .15 },
  mountain:    { city_day: .00, highway: .16, birds: .75, crickets: .65, tunnel: .00, reverb: .07, passby: [16, 34], horn: .05 },
  valley:      { city_day: .00, highway: .10, birds: .90, crickets: .70, tunnel: .00, reverb: .12, passby: [18, 36], horn: .04 },
  tunnel:      { city_day: .00, highway: .04, birds: .00, crickets: .00, tunnel: .85, reverb: .62, passby: [9, 18],  horn: .25, reverbKind: 'long' },
  tunnel2:     { city_day: .00, highway: .04, birds: .00, crickets: .00, tunnel: .55, reverb: .40, passby: [9, 18],  horn: .20, reverbKind: 'short' },
  gravel:      { city_day: .00, highway: .08, birds: .45, crickets: .40, tunnel: .00, reverb: .05, passby: [18, 36], horn: .04, surface: 'gravel' }
};

const SPEECH = {
  start: 'بدأت الرحلة',
  pause: 'توقفت الرحلة',
  resume: 'استأنفنا الرحلة',
  tunnel: 'نفق',
  gravel: 'طريق ترابي'
};

/* ------------------------------------------------------------------ */
/* state                                                               */
/* ------------------------------------------------------------------ */

const save = (() => {
  try { return JSON.parse(localStorage.getItem('cargame.v1')) || {}; } catch (e) { return {}; }
})();

const state = {
  mode: 'menu',
  road: ROADS[save.road] ? save.road : 'city',
  time: save.time === 'night' ? 'night' : 'day',
  speech: save.speech !== false,
  traffic: save.traffic !== false,
  ambience: save.ambience !== false,
  engineOn: true,
  vehicle: GARAGE.some(v => v.id === save.vehicle) ? save.vehicle : 'car',
  speed: 0,
  throttle: 0,
  brake: 0,
  rpm: 900,
  travelled: 0,
  totalKm: Number(save.totalKm) || 0,
  section: null,
  surface: 'asphalt',
  tunnel: false
};

function persist() {
  try {
    localStorage.setItem('cargame.v1', JSON.stringify({
      road: state.road, time: state.time, speech: state.speech, traffic: state.traffic, ambience: state.ambience, vehicle: state.vehicle, totalKm: state.totalKm
    }));
  } catch (e) { /* private mode */ }
}

/* ------------------------------------------------------------------ */
/* dom                                                                 */
/* ------------------------------------------------------------------ */

const $ = id => document.getElementById(id);
const el = {
  menu: $('menu'), game: $('game'), view: $('view'),
  menuKm: $('menuKm'),
  road: $('btnRoad'), time: $('btnTime'), start: $('btnStart'), loading: $('loading'),
  speed: $('btnSpeed'), engineBtn: $('btnEngine'), gas: $('btnGas'), brake: $('btnBrake'),
  garage: $('garage'), speechBtn: $('btnSpeech'), trafficBtn: $('btnTraffic'), ambBtn: $('btnAmbience'), live: $('live')
};

/* ------------------------------------------------------------------ */
/* audio                                                               */
/* ------------------------------------------------------------------ */

const audio = {
  ctx: null, ready: false, buffers: {},
  master: null, world: null, reverbSend: null, convolver: null,
  engineLP: null, idleGain: null, driveGain: null, idleSrc: null, driveSrc: null,
  tyresLP: null, tyresGain: null, tyresSrc: null,
  gravelLP: null, gravelGain: null, gravelSrc: null,
  windLP: null, windGain: null, windSrc: null,
  beds: {},
  ducked: false
};

function makeImpulse(ctx, seconds, decay) {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * seconds);
  const buf = ctx.createBuffer(2, len, rate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay);
    }
    // a couple of early reflections so it reads as a concrete tunnel, not a hall
    [0.021, 0.037, 0.058].forEach((tap, k) => {
      const i = Math.floor(tap * rate * (1 + c * 0.13));
      if (i < len) d[i] += (0.6 - k * 0.15) * (c ? -1 : 1);
    });
  }
  return buf;
}

function makeNoise(ctx, seconds) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;      // brownish, softer than white
    d[i] = last * 3.2;
  }
  // make the ends meet so the loop is seamless
  const fade = Math.floor(ctx.sampleRate * 0.25);
  for (let i = 0; i < fade; i++) {
    const k = i / fade;
    d[i] = d[i] * k + d[len - fade + i] * (1 - k);
  }
  return buf;
}

async function initAudio() {
  if (audio.ctx) { await audio.ctx.resume(); return; }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx({ latencyHint: 'interactive' });
  audio.ctx = ctx;

  const master = ctx.createGain();
  master.gain.value = 1;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.knee.value = 6;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.004;
  limiter.release.value = 0.18;
  master.connect(limiter);
  limiter.connect(ctx.destination);

  const world = ctx.createGain();
  world.gain.value = 1;
  world.connect(master);
  const ambGain = ctx.createGain();          // the place itself, switchable on its own
  ambGain.gain.value = state.ambience ? 1 : 0;
  ambGain.connect(world);
  audio.ambGain = ambGain;

  const convolver = ctx.createConvolver();
  // one convolution only: the two tunnels differ by the impulse loaded into it
  audio.impulses = { long: makeImpulse(ctx, 2.6, 3.2), short: makeImpulse(ctx, 1.4, 4.4) };
  convolver.buffer = audio.impulses.long;
  const reverbSend = ctx.createGain();
  reverbSend.gain.value = 0;
  world.connect(reverbSend);
  reverbSend.connect(convolver);
  convolver.connect(master);

  audio.master = master;
  audio.world = world;
  audio.convolver = convolver;
  audio.reverbSend = reverbSend;
  audio.reverbKind = 'long';

  // engine: idle layer + driving layer through one low-pass
  const engineLP = ctx.createBiquadFilter();
  engineLP.type = 'lowpass';
  engineLP.frequency.value = 16000;          // open: no muffling on the car itself
  const engineShelf = ctx.createBiquadFilter();
  engineShelf.type = 'highshelf';
  engineShelf.frequency.value = 2500;
  engineShelf.gain.value = 5;                // presence and top end
  engineLP.connect(engineShelf);
  engineShelf.connect(world);
  audio.engineShelf = engineShelf;
  const idleGain = ctx.createGain(); idleGain.gain.value = 0; idleGain.connect(engineLP);
  const driveGain = ctx.createGain(); driveGain.gain.value = 0; driveGain.connect(engineLP);
  audio.engineLP = engineLP; audio.idleGain = idleGain; audio.driveGain = driveGain;

  // tyres
  const tyresLP = ctx.createBiquadFilter(); tyresLP.type = 'lowpass'; tyresLP.frequency.value = 700;
  const tyresGain = ctx.createGain(); tyresGain.gain.value = 0;
  tyresLP.connect(tyresGain); tyresGain.connect(world);
  const gravelLP = ctx.createBiquadFilter(); gravelLP.type = 'lowpass'; gravelLP.frequency.value = 2400;
  const gravelGain = ctx.createGain(); gravelGain.gain.value = 0;
  gravelLP.connect(gravelGain); gravelGain.connect(world);
  audio.tyresLP = tyresLP; audio.tyresGain = tyresGain;
  audio.gravelLP = gravelLP; audio.gravelGain = gravelGain;

  // wind: filtered noise, no recording needed
  const windSrc = ctx.createBufferSource();
  windSrc.buffer = makeNoise(ctx, 6);
  windSrc.loop = true;
  const windLP = ctx.createBiquadFilter(); windLP.type = 'lowpass'; windLP.frequency.value = 1100;
  const windGain = ctx.createGain(); windGain.gain.value = 0;
  windSrc.connect(windLP); windLP.connect(windGain); windGain.connect(world);
  windSrc.start();
  audio.windSrc = windSrc; audio.windLP = windLP; audio.windGain = windGain;

  // ambience beds
  ['city_day', 'city_night', 'night_quiet', 'highway', 'birds', 'crickets', 'tunnel'].forEach(name => {
    const g = ctx.createGain();
    g.gain.value = 0;
    g.connect(audio.ambGain || world);
    audio.beds[name] = { gain: g, src: null };
  });

  await loadBuffers();
  startLoops();
  audio.ready = true;
}

async function loadBuffers() {
  const ctx = audio.ctx;
  await Promise.all(ASSETS.map(async name => {
    const res = await fetch('assets/' + name + '.mp3');
    const buf = await res.arrayBuffer();
    audio.buffers[name] = await ctx.decodeAudioData(buf);
  }));
}

function vehicleNow() {
  return GARAGE.find(v => v.id === state.vehicle) || GARAGE[0];
}

function loadVehicleEngine() {
  if (!audio.ctx) return;
  const v = vehicleNow();
  const ctx = audio.ctx;
  const make = (name, dest) => {
    const src = ctx.createBufferSource();
    src.buffer = audio.buffers[name];
    src.loop = true;
    src.connect(dest);
    src.start();
    return src;
  };
  try {
    if (audio.idleSrc) { audio.idleSrc.stop(); audio.idleSrc.disconnect(); }
    if (audio.driveSrc) { audio.driveSrc.stop(); audio.driveSrc.disconnect(); }
  } catch (e) {}
  audio.idleSrc = make(v.idle, audio.idleGain);
  audio.driveSrc = make(v.engine, audio.driveGain);
}

function startLoops() {
  const ctx = audio.ctx;
  const loop = (name, dest) => {
    const src = ctx.createBufferSource();
    src.buffer = audio.buffers[name];
    src.loop = true;
    src.connect(dest);
    src.start();
    return src;
  };
  audio.idleSrc = loop('engine_idle', audio.idleGain);
  audio.driveSrc = loop('engine_drive', audio.driveGain);
  audio.tyresSrc = loop('tyres', audio.tyresLP);
  audio.gravelSrc = loop('gravel', audio.gravelLP);
  Object.keys(audio.beds).forEach(name => {
    audio.beds[name].src = loop(name, audio.beds[name].gain);
  });
}

function playOneShot(name, opts) {
  if (!audio.ready) return;
  const ctx = audio.ctx;
  const o = opts || {};
  const src = ctx.createBufferSource();
  src.buffer = audio.buffers[name];
  if (o.rate) src.playbackRate.value = o.rate;
  const g = ctx.createGain();
  g.gain.value = o.gain == null ? 0.9 : o.gain;
  let node = src;
  if (ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = o.pan || 0;
    node.connect(p); node = p;
  }
  node.connect(g);
  g.connect(audio.world);
  src.start();
}

function ramp(param, value, seconds) {
  const t = audio.ctx.currentTime;
  param.cancelScheduledValues(t);
  param.setTargetAtTime(value, t, Math.max(0.02, (seconds || 0.4) / 3));
}

/* ------------------------------------------------------------------ */
/* speech                                                              */
/* ------------------------------------------------------------------ */

let voicesLoaded = false;
function arabicVoice() {
  if (!('speechSynthesis' in window)) return null;
  const voices = speechSynthesis.getVoices() || [];
  return voices.find(v => /^ar/i.test(v.lang)) || null;
}

function announce(text, force) {
  el.live.textContent = '';
  setTimeout(() => { el.live.textContent = text; }, 30);
  if (!state.speech) return;
  if (!('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ar-SA';
  const v = arabicVoice();
  if (v) u.voice = v;
  u.rate = 1.0;
  u.pitch = 1.0;
  if (!voicesLoaded) { voicesLoaded = true; }
  speechSynthesis.cancel();
  if (audio.ready) {
    ramp(audio.master.gain, 0.28, 0.12);
    audio.ducked = true;
  }
  const unduck = () => {
    if (audio.ready) { ramp(audio.master.gain, 1, 0.25); audio.ducked = false; }
    if (announce.timer) { clearTimeout(announce.timer); announce.timer = null; }
  };
  u.onend = u.onerror = unduck;
  if (announce.timer) clearTimeout(announce.timer);
  // some phones never fire onend: never leave the engine ducked
  announce.timer = setTimeout(unduck, 7000);
  speechSynthesis.speak(u);
}

/* ------------------------------------------------------------------ */
/* game model                                                          */
/* ------------------------------------------------------------------ */

const GEARS = [[0, 26], [20, 48], [42, 80], [70, 114], [104, 152], [138, 190]];

function gearFor(speed) {
  for (let i = 0; i < GEARS.length; i++) {
    if (speed <= GEARS[i][1]) return GEARS[i];
  }
  return GEARS[GEARS.length - 1];
}

function roadLength(road) {
  return ROADS[road].sections.reduce((a, s) => a + s.len, 0);
}

function sectionAt(road, metres) {
  const secs = ROADS[road].sections;
  let m = metres % roadLength(road);
  for (let i = 0; i < secs.length; i++) {
    if (m < secs[i].len) return secs[i];
    m -= secs[i].len;
  }
  return secs[0];
}

function kmText(km) {
  const v = km < 10 ? km.toFixed(2) : km.toFixed(1);
  return v + ' كيلومتر';
}

function applySection(sec, announceChange) {
  const mix = SECTIONS[sec.id] || SECTIONS.downtown;
  const night = state.time === 'night';
  const targets = { city_day: 0, city_night: 0, night_quiet: 0, highway: 0, birds: 0, crickets: 0, tunnel: 0 };

  targets.city_day = night ? 0 : (mix.city_day || 0);
  targets.city_night = night ? (mix.city_day || 0) : 0;
  targets.highway = night ? 0 : (mix.highway || 0);
  targets.night_quiet = night ? (mix.highway || 0) * 0.9 : 0;
  targets.birds = night ? 0 : (mix.birds || 0);
  targets.crickets = night ? Math.max(mix.crickets || 0, mix.birds || 0) : (mix.crickets || 0) * 0.4;
  targets.tunnel = mix.tunnel || 0;

  const scale = { city_day: .5, city_night: .5, night_quiet: .55, highway: .45, birds: .40, crickets: .32, tunnel: .55 };
  if (audio.ready) {
    Object.keys(targets).forEach(k => {
      const bed = audio.beds[k];
      if (bed) ramp(bed.gain.gain, targets[k] * (scale[k] || .5), 1.6);
    });
    const kind = mix.reverbKind === 'short' ? 'short' : 'long';
    if (audio.reverbKind !== kind && audio.convolver && audio.impulses) {
      const wet = mix.reverb || 0;
      audio.reverbKind = kind;
      ramp(audio.reverbSend.gain, 0.02, 0.25);
      setTimeout(() => {
        try { audio.convolver.buffer = audio.impulses[kind]; } catch (e) {}
        ramp(audio.reverbSend.gain, wet, 0.4);
      }, 320);
    } else {
      ramp(audio.reverbSend.gain, mix.reverb || 0, 1.2);
    }
  }
  state.surface = mix.surface === 'gravel' ? 'gravel' : 'asphalt';
  const wasTunnel = state.tunnel;
  state.tunnel = !!mix.tunnel;
  state.section = sec.id;

  if (announceChange && state.tunnel && !wasTunnel) announce(SPEECH.tunnel);
  if (announceChange && !state.tunnel && wasTunnel) { /* leaving: no words */ }
  if (announceChange && sec.id === 'gravel') announce(SPEECH.gravel);
  schedulePassBy();
}

let passByTimer = null;
function schedulePassBy() {
  if (passByTimer) { clearTimeout(passByTimer); passByTimer = null; }
  if (!state.traffic) return;
  const mix = SECTIONS[state.section] || SECTIONS.downtown;
  const [a, b] = mix.passby || [8, 18];
  const delay = (a + Math.random() * (b - a)) * 1000;
  passByTimer = setTimeout(() => {
    if (state.mode === 'driving') {
      const v = TRAFFIC[Math.floor(Math.random() * TRAFFIC.length)];
      const pan = (Math.random() * 2 - 1) * 0.85;
      playOneShot(v.name, { pan, rate: v.rate[0] + Math.random() * (v.rate[1] - v.rate[0]), gain: v.gain + Math.random() * 0.2 });
      if (Math.random() < (mix.horn || 0)) {
        setTimeout(() => {
          if (state.mode === 'driving') {
            playOneShot(Math.random() < 0.6 ? 'horn1' : 'horn2', { pan: pan * 0.9, gain: 0.28 + Math.random() * 0.2 });
          }
        }, 400 + Math.random() * 1400);
      }
      schedulePassBy();
    }
  }, delay);
}

/* ------------------------------------------------------------------ */
/* loop                                                                */
/* ------------------------------------------------------------------ */

let lastT = 0;
let hudTick = 0;
let lastAudio = 0;
let lastDraw = 0;

function tick(t) {
  requestAnimationFrame(tick);
  const now = t / 1000;
  const dt = Math.min(0.05, lastT ? now - lastT : 0.016);
  lastT = now;

  if (state.mode === 'driving') {
    const gasOn = state.engineOn ? state.throttle : 0;
    const accel = gasOn * 15.0 - state.brake * 34.0;
    const drag = 0.00042 * state.speed * state.speed + (gasOn ? 0 : 0.8);
    state.speed = Math.max(0, Math.min(180, state.speed + (accel - drag) * dt));

    const gear = gearFor(state.speed);
    const targetRpm = state.engineOn
      ? 900 + Math.max(0, Math.min(1, (state.speed - gear[0]) / Math.max(1, gear[1] - gear[0]))) * 3900
      : 0;
    state.rpm += (targetRpm - state.rpm) * Math.min(1, dt * 6);

    const metres = state.speed / 3.6 * dt;
    state.travelled += metres;
    state.totalKm += metres / 1000;

    const sec = sectionAt(state.road, state.travelled);
    if (!state.section || sec.id !== state.section || (state.tunnel !== !!SECTIONS[sec.id].tunnel)) {
      applySection(sec, true);
    }

    if (now - lastAudio > 0.1) { lastAudio = now; updateAudio(); }

    hudTick += dt;
    if (hudTick > 0.25) { hudTick = 0; updateHud(); }
  }

  if (now - lastDraw > 0.032) { lastDraw = now; draw(); }
}

function smooth(param, value, tau) {
  // one short target per update instead of rebuilding the timeline every frame
  try { param.setTargetAtTime(value, audio.ctx.currentTime, tau || 0.06); }
  catch (e) { param.value = value; }
}

function updateAudio() {
  if (!audio.ready) return;
  const s = state.speed, rpm = state.rpm;

  const idleMix = Math.max(0, Math.min(1, 1 - (rpm - 1150) / 1500));
  const driveMix = Math.max(0, Math.min(1, (rpm - 950) / 1400));

  const alive = state.engineOn ? 1 : 0;
  smooth(audio.idleGain.gain, alive * (0.55 + idleMix * 0.45), 0.08);
  smooth(audio.driveGain.gain, alive * driveMix * (0.55 + 0.40 * state.throttle), 0.08);
  if (audio.idleSrc) audio.idleSrc.playbackRate.value = 0.96 + (rpm - 900) / 3900 * 0.34;
  if (audio.driveSrc) audio.driveSrc.playbackRate.value = 0.74 + (rpm - 900) / 3900 * 0.62;

  const tyre = 0.05 + (s / 180) * 0.55;
  const gravel = state.surface === 'gravel' ? 1 : 0;
  smooth(audio.tyresGain.gain, tyre * (1 - gravel), 0.1);
  smooth(audio.gravelGain.gain, gravel * (0.10 + (s / 180) * 0.55), 0.1);
  audio.tyresLP.frequency.value = 420 + s * 11;
  audio.gravelLP.frequency.value = 900 + s * 9;

  const wind = Math.max(0, Math.min(1, (s - 40) / 110));
  smooth(audio.windGain.gain, wind * 0.30, 0.15);
  audio.windLP.frequency.value = 700 + wind * 900;

  if (audio.master && !audio.ducked && audio.master.gain.value < 0.99) {
    smooth(audio.master.gain, 1, 0.1);
  }
}

function updateHud() {
  const kmh = Math.round(state.speed);
  el.speed.textContent = 'السرعة: ' + kmh;
  el.speed.setAttribute('aria-label', 'السرعة: ' + kmh + ' كيلومتر في الساعة');
}

/* ------------------------------------------------------------------ */
/* drawing                                                             */
/* ------------------------------------------------------------------ */

const canvas = el.view;
const ctx2d = canvas.getContext('2d');
let dpr = 1;

function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || window.innerWidth;
  const h = canvas.clientHeight || window.innerHeight;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
}

window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 300));

function draw() {
  if (el.game.hidden) return;
  const w = canvas.width / dpr, h = canvas.height / dpr;
  const night = state.time === 'night';
  const g = ctx2d;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);

  const horizon = h * 0.42;

  // sky
  const sky = g.createLinearGradient(0, 0, 0, horizon);
  if (night) { sky.addColorStop(0, '#04060f'); sky.addColorStop(1, '#10203c'); }
  else { sky.addColorStop(0, '#5fa8e8'); sky.addColorStop(1, '#cfe6f7'); }
  g.fillStyle = sky; g.fillRect(0, 0, w, horizon + 2);

  if (night) {
    g.fillStyle = 'rgba(255,255,255,.65)';
    for (let i = 0; i < 60; i++) {
      const x = ((i * 97) % 1000) / 1000 * w;
      const y = ((i * 53) % 400) / 400 * horizon * 0.8;
      g.fillRect(x, y, 1.4, 1.4);
    }
  } else {
    g.fillStyle = 'rgba(255,244,200,.85)';
    g.beginPath(); g.arc(w * 0.78, horizon * 0.42, h * 0.045, 0, 7); g.fill();
  }

  // ground first, then the skyline stands on the horizon line
  const ground = g.createLinearGradient(0, horizon, 0, h);
  const roadKind = state.road;
  if (night) {
    ground.addColorStop(0, roadKind === 'city' ? '#12151c' : '#0b1422');
    ground.addColorStop(1, '#05070c');
  } else if (roadKind === 'city') {
    ground.addColorStop(0, '#4a4e55'); ground.addColorStop(1, '#33363c');
  } else if (roadKind === 'highway') {
    ground.addColorStop(0, '#6b6a4e'); ground.addColorStop(1, '#4a4936');
  } else {
    ground.addColorStop(0, '#43563f'); ground.addColorStop(1, '#2b382a');
  }
  g.fillStyle = ground; g.fillRect(0, horizon, w, h - horizon);

  drawSkyline(g, w, h, horizon, night);

  // road
  const curve = Math.sin(state.travelled / 240) * w * 0.05;
  const roadTopHalf = w * 0.035;
  const roadBotHalf = w * 0.55;
  const cx = w / 2 + curve;

  g.fillStyle = night ? '#1a1d24' : '#3b3f47';
  g.beginPath();
  g.moveTo(w / 2 - roadTopHalf, horizon);
  g.lineTo(w / 2 + roadTopHalf, horizon);
  g.lineTo(cx + roadBotHalf, h);
  g.lineTo(cx - roadBotHalf, h);
  g.closePath(); g.fill();

  // edges
  g.strokeStyle = night ? 'rgba(220,220,230,.35)' : 'rgba(255,255,255,.75)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(w / 2 - roadTopHalf, horizon); g.lineTo(cx - roadBotHalf, h);
  g.moveTo(w / 2 + roadTopHalf, horizon); g.lineTo(cx + roadBotHalf, h);
  g.stroke();

  // centre dashes
  const dashPhase = (state.travelled / 14) % 1;
  g.fillStyle = night ? 'rgba(240,235,200,.55)' : 'rgba(250,245,210,.9)';
  for (let i = 0; i < 16; i++) {
    const p = (i / 16 + dashPhase) % 1;
    const y = horizon + (h - horizon) * Math.pow(p, 2.3);
    const half = roadTopHalf + (roadBotHalf - roadTopHalf) * Math.pow(p, 2.3);
    const dashH = Math.max(2, (h - horizon) * 0.035 * Math.pow(p, 1.6));
    const dashW = Math.max(2, half * 0.035);
    g.fillRect(w / 2 + curve * Math.pow(p, 2.3) - dashW / 2, y, dashW, dashH);
  }

  // tunnel shell: concrete walls, ceiling, lamps, and a dark mouth behind
  if (state.tunnel) {
    const wall = night ? '#1b1d22' : '#33363d';
    const wallDark = night ? '#0e1014' : '#1e2026';
    // concrete everywhere except the road opening itself
    g.fillStyle = wall;
    g.beginPath();
    g.rect(0, 0, w, h);
    g.moveTo(w / 2 - roadTopHalf, horizon);
    g.lineTo(w / 2 + roadTopHalf, horizon);
    g.lineTo(cx + roadBotHalf, h);
    g.lineTo(cx - roadBotHalf, h);
    g.closePath();
    g.fill('evenodd');
    // side walls, a touch lighter, converging with the road
    g.fillStyle = wall;
    g.beginPath();
    g.moveTo(0, h); g.lineTo(w / 2 - roadTopHalf, horizon);
    g.lineTo(w / 2 - roadTopHalf, horizon + 6); g.lineTo(0, h);
    g.closePath(); g.fill();
    // ceiling: the sky is gone once you are inside
    g.fillStyle = wallDark;
    g.fillRect(0, 0, w, horizon + 2);
    const exitGlow = g.createRadialGradient(w / 2, horizon, 2, w / 2, horizon, w * 0.09);
    exitGlow.addColorStop(0, night ? 'rgba(150,180,220,.85)' : 'rgba(235,245,255,.95)');
    exitGlow.addColorStop(1, 'rgba(200,220,255,0)');
    g.fillStyle = exitGlow;
    g.fillRect(w / 2 - w * 0.09, horizon - w * 0.05, w * 0.18, w * 0.1);
    // lamps receding down the tunnel
    for (let i = 0; i < 9; i++) {
      const p = ((i / 9) + (state.travelled / 26) % 1) % 1;
      const y = horizon * 0.55 + (h - horizon * 0.55) * Math.pow(p, 2.1);
      const lampW = 6 + 90 * Math.pow(p, 2.3);
      const glow = g.createRadialGradient(w / 2, y, 1, w / 2, y, lampW);
      glow.addColorStop(0, 'rgba(255,214,140,' + (0.55 * (1 - p * 0.5)) + ')');
      glow.addColorStop(1, 'rgba(255,214,140,0)');
      g.fillStyle = glow;
      g.fillRect(w / 2 - lampW, y - lampW * 0.35, lampW * 2, lampW * 0.7);
    }
    // gentle darkening so the tunnel reads as enclosed
    g.fillStyle = 'rgba(0,0,0,' + (night ? 0.30 : 0.16) + ')';
    g.fillRect(0, 0, w, h);
  }

  // headlights at night
  if (night) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    const beam = g.createRadialGradient(w / 2, h * 0.95, 20, w / 2, h * 0.75, h * 1.0);
    beam.addColorStop(0, 'rgba(255,238,190,.30)');
    beam.addColorStop(0.5, 'rgba(255,238,190,.10)');
    beam.addColorStop(1, 'rgba(255,238,190,0)');
    g.fillStyle = beam;
    g.beginPath(); g.moveTo(w / 2 - 30, h); g.lineTo(w / 2 + 30, h);
    g.lineTo(w * 0.78, horizon + 6); g.lineTo(w * 0.22, horizon + 6); g.closePath(); g.fill();
    g.restore();
  }

  // vignette
  const vig = g.createRadialGradient(w / 2, h * 0.6, h * 0.2, w / 2, h * 0.6, h * 1.05);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,.34)');
  g.fillStyle = vig; g.fillRect(0, 0, w, h);
}

function drawSkyline(g, w, h, horizon, night) {
  const road = state.road;
  const travel = state.travelled;
  if (road === 'city') {
    const base = horizon + 4;
    for (let i = 0; i < 26; i++) {
      const seed = Math.sin((i + Math.floor(travel / 90)) * 12.9898) * 43758.5453;
      const r = seed - Math.floor(seed);
      const bw = w * (0.03 + r * 0.05);
      const bh = h * (0.10 + r * 0.20);
      const x = (i / 26) * w * 1.1 - w * 0.05;
      g.fillStyle = night ? '#0b1424' : '#39485c';
      g.fillRect(x, base - bh, bw, bh);
      if (night) {
        g.fillStyle = 'rgba(255,214,140,.75)';
        for (let wy = base - bh + 8; wy < base - 6; wy += 12) {
          for (let wx = x + 5; wx < x + bw - 5; wx += 11) {
            if (((wx * 13 + wy * 7) | 0) % 5 === 0) g.fillRect(wx, wy, 3, 4);
          }
        }
      }
    }
  } else if (road === 'mountain') {
    g.fillStyle = night ? '#0c1420' : '#5c6b5a';
    g.beginPath();
    g.moveTo(0, horizon + 6);
    for (let i = 0; i <= 8; i++) {
      const x = (i / 8) * w;
      const y = horizon - h * (0.06 + 0.09 * Math.abs(Math.sin(i * 1.7 + travel / 900)));
      g.lineTo(x, y);
    }
    g.lineTo(w, horizon + 6);
    g.closePath(); g.fill();
  } else {
    g.fillStyle = night ? '#0b1220' : '#6d7f5f';
    g.fillRect(0, horizon - 3, w, 6);
    g.strokeStyle = night ? 'rgba(120,140,170,.35)' : 'rgba(40,50,40,.5)';
    g.lineWidth = 2;
    for (let i = 0; i < 10; i++) {
      const x = ((i / 10) * w + (travel * 0.4) % (w / 10));
      g.beginPath(); g.moveTo(x, horizon + 4); g.lineTo(x, horizon - 18); g.stroke();
    }
  }
}

/* ------------------------------------------------------------------ */
/* controls                                                            */
/* ------------------------------------------------------------------ */

function holdButton(btn, onDown, onUp) {
  const down = e => {
    e.preventDefault();
    if (btn.setPointerCapture && e.pointerId != null) { try { btn.setPointerCapture(e.pointerId); } catch (err) {} }
    btn.classList.add('on');
    onDown();
  };
  const up = e => {
    btn.classList.remove('on');
    onUp();
  };
  btn.addEventListener('pointerdown', down);
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('pointerleave', up);
  btn.addEventListener('contextmenu', e => e.preventDefault());
}

function cycleRoad() {
  const order = ['city', 'highway', 'mountain'];
  const next = order[(order.indexOf(state.road) + 1) % order.length];
  state.road = next;
  persist();
  refreshMenuText();
  announce('الطريق: ' + ROADS[next].name);
  if (state.mode === 'driving') {
    state.travelled = 0;
    applySection(sectionAt(state.road, 0), false);
  }
}

function setAmbience(on) {
  state.ambience = !!on;
  persist();
  refreshMenuText();
  if (audio.ready && audio.ambGain) smooth(audio.ambGain.gain, state.ambience ? 1 : 0, 0.12);
  announce(state.ambience ? 'أصوات المحيط: مفعّلة' : 'أصوات المحيط: متوقفة');
}

function setTraffic(on) {
  state.traffic = !!on;
  persist();
  refreshMenuText();
  if (state.traffic) {
    if (state.mode === 'driving') schedulePassBy();
    announce('أصوات السيارات: مفعّلة');
  } else {
    if (passByTimer) { clearTimeout(passByTimer); passByTimer = null; }
    announce('أصوات السيارات: متوقفة');
  }
}

function setEngine(on) {
  if (state.mode !== 'driving') return;
  if (state.engineOn === on) return;
  state.engineOn = on;
  if (audio.ready) {
    playOneShot(on ? 'engine_start' : 'engine_stop', { gain: 0.85 });
    if (!on) {
      ramp(audio.idleGain.gain, 0, 0.35);
      ramp(audio.driveGain.gain, 0, 0.35);
    }
  }
  if (el.engineBtn) {
    const t = on ? 'المحرك: شغال' : 'المحرك: مطفأ';
    el.engineBtn.textContent = t;
    el.engineBtn.setAttribute('aria-label', t);
  }
  announce(on ? 'المحرك: شغال' : 'المحرك: مطفأ');
}

function setVehicle(id) {
  if (!GARAGE.some(v => v.id === id)) return;
  state.vehicle = id;
  persist();
  refreshMenuText();
  if (audio.ready && state.mode === 'driving') loadVehicleEngine();
  announce('الجراش: ' + vehicleNow().name);
}

function cycleTime() {
  state.time = state.time === 'day' ? 'night' : 'day';
  persist();
  refreshMenuText();
  announce('الوقت: ' + (state.time === 'day' ? 'نهار' : 'ليل'));
  if (state.mode === 'driving') applySection(sectionAt(state.road, state.travelled), false);
}

function refreshMenuText() {
  const roadTxt = 'الطريق: ' + ROADS[state.road].name;
  const timeTxt = 'الوقت: ' + (state.time === 'day' ? 'نهار' : 'ليل');
  el.road.textContent = roadTxt; el.road.setAttribute('aria-label', roadTxt);
  el.time.textContent = timeTxt; el.time.setAttribute('aria-label', timeTxt);
  const km = 'المسافة الكلية: ' + kmText(state.totalKm);
  if (el.menuKm) el.menuKm.textContent = km;
  el.speechBtn.textContent = 'النطق الصوتي: ' + (state.speech ? 'مفعّل' : 'متوقف');
  if (el.trafficBtn) {
    const t = 'أصوات السيارات: ' + (state.traffic ? 'مفعّلة' : 'متوقفة');
    el.trafficBtn.textContent = t;
    el.trafficBtn.setAttribute('aria-label', t);
  }
  if (el.garage) {
    el.garage.value = state.vehicle;
    el.garage.setAttribute('aria-label', 'الجراش: ' + vehicleNow().name);
  }
  if (el.ambBtn) {
    const m = 'أصوات المحيط: ' + (state.ambience ? 'مفعّلة' : 'متوقفة');
    el.ambBtn.textContent = m;
    el.ambBtn.setAttribute('aria-label', m);
  }
}

function unlockIOSAudio() {
  try {
    const a = document.createElement('audio');
    a.setAttribute('playsinline', '');
    a.setAttribute('webkit-playsinline', '');
    a.loop = true;
    a.volume = 0.0001;
    a.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAgD4AAAB9AAACABAAZGF0YQAAAAA=';
    const p = a.play();
    if (p && p.catch) p.catch(() => {});
    window.__silentAudio = a;
  } catch (e) {}
}

async function startGame() {
  state.mode = 'driving';
  state.speed = 0; state.rpm = 900; state.travelled = 0;
  state.engineOn = true;
  if (el.engineBtn) { el.engineBtn.textContent = 'المحرك: شغال'; el.engineBtn.setAttribute('aria-label', 'المحرك: شغال'); }
  el.menu.hidden = true; el.game.hidden = false;
  resize();

  try {
    if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
  } catch (e) {}
  if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => {});
  }
  try {
    if ('wakeLock' in navigator) navigator.wakeLock.request('screen').catch(() => {});
  } catch (e) {}
  unlockIOSAudio();

  if (!audio.ready) {
    el.loading.hidden = false;
    try {
      await initAudio();
    } catch (e) {
      el.loading.textContent = 'تعذر تحميل الأصوات. تحقق من الاتصال.';
      state.mode = 'menu';
      return;
    }
    el.loading.hidden = true;
  } else {
    await audio.ctx.resume();
  }

  loadVehicleEngine();
  applySection(sectionAt(state.road, 0), false);
  playOneShot('engine_start', { gain: 0.85 });
  setTimeout(() => {
    if (audio.ready) ramp(audio.idleGain.gain, 0.34, 0.6);
  }, 1400);
  announce(SPEECH.start);
  updateHud();
  persist();
}

function backToStart(announceIt) {
  if (state.mode === 'menu') return;
  state.mode = 'menu';
  state.throttle = 0; state.brake = 0;
  el.gas.classList.remove('on'); el.brake.classList.remove('on');
  if (audio.ready) {
    playOneShot('engine_stop', { gain: 0.8 });
    ramp(audio.world.gain, 0, 0.5);
    ramp(audio.idleGain.gain, 0, 0.4);
    ramp(audio.driveGain.gain, 0, 0.4);
    ramp(audio.tyresGain.gain, 0, 0.3);
    ramp(audio.gravelGain.gain, 0, 0.3);
    ramp(audio.windGain.gain, 0, 0.3);
  }
  if (passByTimer) { clearTimeout(passByTimer); passByTimer = null; }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  el.game.hidden = true; el.menu.hidden = false;
  refreshMenuText();
  persist();
  if (announceIt) announce('المسافة الكلية: ' + kmText(state.totalKm));
}

/* ------------------------------------------------------------------ */
/* wiring                                                              */
/* ------------------------------------------------------------------ */

holdButton(el.gas, () => { if (state.mode === 'driving') state.throttle = 1; }, () => { state.throttle = 0; });
holdButton(el.brake, () => {
  if (state.mode === 'driving') {
    state.brake = 1;
    if (state.speed > 25) playOneShot('brake', { gain: 0.35 });
  }
}, () => { state.brake = 0; });

el.road.addEventListener('click', cycleRoad);
el.time.addEventListener('click', cycleTime);
el.start.addEventListener('click', startGame);
if (el.engineBtn) el.engineBtn.addEventListener('click', () => setEngine(!state.engineOn));
if (el.garage) el.garage.addEventListener('change', () => setVehicle(el.garage.value));
if (el.trafficBtn) el.trafficBtn.addEventListener('click', () => setTraffic(!state.traffic));
if (el.ambBtn) el.ambBtn.addEventListener('click', () => setAmbience(!state.ambience));
el.speechBtn.addEventListener('click', () => {
  state.speech = !state.speech;
  persist();
  refreshMenuText();
  if (!state.speech && 'speechSynthesis' in window) speechSynthesis.cancel();
  announce(state.speech ? 'النطق الصوتي: مفعّل' : 'النطق الصوتي: متوقف');
});
el.speed.addEventListener('click', () => {
  const kmh = Math.round(state.speed);
  announce('السرعة: ' + kmh + ' كيلومتر في الساعة. المسافة الكلية: ' + kmText(state.totalKm));
});

document.addEventListener('keydown', e => {
  if (e.repeat) return;
  const k = e.key;
  if (k === 'ArrowUp' || k === 'w' || k === 'W') { state.throttle = 1; el.gas.classList.add('on'); e.preventDefault(); }
  else if (k === 'ArrowDown' || k === 's' || k === 'S') { state.brake = 1; el.brake.classList.add('on'); e.preventDefault(); }
  else if (k === 'Enter') { if (state.mode === 'menu') startGame(); }
  else if (k === 'Escape') { if (state.mode === 'driving') backToStart(true); }
  else if (k === 'n' || k === 'N') cycleTime();
  else if (k === '1' || k === '2' || k === '3') {
    const order = ['city', 'highway', 'mountain'];
    state.road = order[Number(k) - 1];
    persist(); refreshMenuText(); announce('الطريق: ' + ROADS[state.road].name);
  }
});
document.addEventListener('keyup', e => {
  const k = e.key;
  if (k === 'ArrowUp' || k === 'w' || k === 'W') { state.throttle = 0; el.gas.classList.remove('on'); }
  if (k === 'ArrowDown' || k === 's' || k === 'S') { state.brake = 0; el.brake.classList.remove('on'); }
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
  if (document.hidden) {
    persist();
    if (state.mode === 'driving') backToStart(false);   // coming back lands on the start screen
  }
});
window.addEventListener('pagehide', persist);

if ('speechSynthesis' in window) {
  speechSynthesis.onvoiceschanged = () => { voicesLoaded = true; };
}

if (location.hash === '#test') { window.__game = { state: state, audio: audio, SECTIONS: SECTIONS, ROADS: ROADS, startGame: startGame }; }

refreshMenuText();
resize();
requestAnimationFrame(tick);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
  });
}
