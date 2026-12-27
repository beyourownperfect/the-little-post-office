// Every sound is a real recording. foley.mp3 holds the short ones; MAP says where each starts and how long it is.
const ASSETS = `${import.meta.env.BASE_URL}desk/`;
export const Sound = (() => {
  const MAP = {
    paperbed: [0.03, 4.7771],
    fold1: [4.9571, 1.78],
    fold2: [6.8871, 0.9],
    unfold: [7.9372, 0.95],
    pat: [9.0372, 0.228],
    rub: [9.4152, 1.0],
    slide: [10.5652, 1.1799],
    flap: [11.8951, 0.8],
    waxbed: [12.8451, 7.1081],
    waxpress: [20.1032, 1.325],
    waxlift: [21.5782, 0.4239],
    waxcrack: [22.1521, 0.43],
    tooth0: [22.7321, 0.2],
    tooth1: [23.0821, 0.2],
    tooth2: [23.4321, 0.2],
    tooth3: [23.7821, 0.2],
    tooth4: [24.1321, 0.2],
    tooth5: [24.4821, 0.2],
    squeak: [24.8321, 0.7964],
    clampset: [25.7785, 0.8058],
    clampfree: [26.7343, 0.5337],
    metal: [27.4179, 0.7535],
    turn: [28.3214, 0.8199],
    stamp: [29.2913, 0.5478],
    whoosh: [29.9891, 0.8],
    land: [30.9391, 0.3999],
    photo: [31.489, 0.122],
    photoflip: [31.761, 0.4419],
    cinnamon: [32.3529, 0.2989],
    pine: [32.8018, 0.5789],
    orange: [33.5307, 0.2082],
    wood: [33.889, 0.2885],
    bell: [34.3274, 1.7334],
    drop1: [36.2108, 0.9261],
    drop2: [37.2869, 0.9308],
    drop3: [38.3677, 0.9242],
    plop: [39.4419, 0.279],
  };
  for (let i = 0; i < 8; i++) MAP['n' + i] = [i * 2.4, 2.35, 1]; // the eight teeth of the comb, in notes.mp3
  const LOOP = { fire: 22, river: 24, ocean: 46, rain: 24 },
    VOL = { fire: 0.5, river: 0.34, ocean: 0.42, rain: 0.4 };
  let first = null,
    ac,
    dry,
    room,
    air,
    bed,
    on = true,
    amb = null,
    want = null,
    buf = {},
    tune,
    rawTune = null,
    raw = null;
  const grab = (name) =>
    fetch(ASSETS + name)
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .catch(() => null);
  // fetched once the scene is on screen, so sound never delays the first picture. 'notes' is only for the music box
  function prepare(notes = false) {
    raw ??= grab('foley.mp3').then((b) => (decodeBed(b), b));
    if (notes) rawTune ??= grab('notes.mp3').then((b) => (decodeTune(b), b));
  }
  const decodeBed = (b) => {
    if (!b || !ac || bed) return;
    ac.decodeAudioData(
      b.slice(0),
      (x) => {
        bed = x;
        if (first && performance.now() - first.t < 1200) play(...first.a);
        first = null;
      },
      () => {},
    );
  };
  const decodeTune = (b) => {
    if (b && ac && !tune)
      ac.decodeAudioData(
        b.slice(0),
        (x) => {
          tune = x;
        },
        () => {},
      );
  };
  function wake() {
    if (ac) {
      if (ac.state == 'suspended') ac.resume();
      return;
    }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return;
    }
    dry = ac.createGain();
    air = ac.createGain();
    air.connect(ac.destination);
    const c = ac.createDynamicsCompressor();
    c.threshold.value = -14;
    c.ratio.value = 3;
    dry.connect(c);
    c.connect(ac.destination);
    // a small wooden room, so nothing sounds pasted on
    const n = (ac.sampleRate * 0.55) | 0,
      ir = ac.createBuffer(2, n, ac.sampleRate);
    for (let k = 0; k < 2; k++) {
      const d = ir.getChannelData(k);
      let l = 0;
      for (let i = 0; i < n; i++) {
        l += 0.35 * (Math.random() * 2 - 1 - l);
        d[i] = l * Math.exp((-i / n) * 7);
      }
    }
    const v = ac.createConvolver();
    v.buffer = ir;
    room = ac.createGain();
    room.connect(v);
    v.connect(c);
    levels();
    raw?.then(decodeBed);
    rawTune?.then(decodeTune);
    if (want) ambient(want);
  }
  // silence when the phone is locked or another tab is in front
  document.addEventListener('visibilitychange', () => {
    if (ac) document.hidden ? ac.suspend() : ac.resume();
  });
  // two separate volumes, 0 to 1: 'touch' is everything your hands do, 'air' is the background. 0.7 is the level as mixed
  const vol = { touch: 0.7, air: 0.7 };
  function levels() {
    if (!ac) return;
    const f = (v) => Math.pow(v / 0.7, 1.5),
      t = ac.currentTime;
    dry.gain.setTargetAtTime(f(vol.touch), t, 0.03);
    room.gain.setTargetAtTime(0.5 * f(vol.touch), t, 0.03);
    air.gain.setTargetAtTime(f(vol.air), t, 0.03);
  }
  function volume(k, v) {
    if (v != null) {
      vol[k] = Math.max(0, Math.min(1, v));
      levels();
    }
    return vol[k];
  }
  function play(name, vol = 1, rate = 1, pan = 0, delay = 0) {
    if (ac && !bed) {
      first = { a: [name, vol, rate, pan, delay], t: performance.now() };
      return;
    }
    if (!ac || !bed || !on || !MAP[name]) return;
    const [s, d, n] = MAP[name],
      o = ac.createBufferSource(),
      g = ac.createGain();
    if (n && !tune) return;
    o.buffer = n ? tune : bed;
    o.playbackRate.value = n ? rate : rate * (0.97 + Math.random() * 0.06);
    g.gain.value = vol;
    let e = g;
    if (ac.createStereoPanner) {
      e = ac.createStereoPanner();
      e.pan.value = Math.max(-0.7, Math.min(0.7, pan));
      g.connect(e);
    }
    o.connect(g);
    e.connect(dry);
    e.connect(room);
    o.start(ac.currentTime + delay, s, d);
  }
  // many tiny overlapping slices of rustling paper: how loud and how often is the hand
  function grain(name, vol, rate = 1, pan = 0) {
    if (!ac || !bed || !on) return;
    const [s, d] = MAP[name],
      o = ac.createBufferSource(),
      g = ac.createGain(),
      t = ac.currentTime,
      L = 0.1 + Math.random() * 0.12;
    o.buffer = bed;
    o.playbackRate.value = rate * (0.82 + Math.random() * 0.3);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.03);
    g.gain.linearRampToValueAtTime(0, t + L);
    o.connect(g);
    let e = g;
    if (ac.createStereoPanner) {
      e = ac.createStereoPanner();
      e.pan.value = pan;
      g.connect(e);
    }
    e.connect(dry);
    e.connect(room);
    o.start(t, s + Math.random() * Math.max(0, d - L * 1.3), L * 1.4);
  }
  function hold(name, vol) {
    if (!ac || !bed || !on) return { set() {}, stop() {} };
    const [s, d] = MAP[name],
      o = ac.createBufferSource(),
      g = ac.createGain();
    o.buffer = bed;
    o.loop = true;
    o.loopStart = s + 0.05;
    o.loopEnd = s + d - 0.1;
    g.gain.value = 0;
    g.gain.setTargetAtTime(vol, ac.currentTime, 0.06);
    o.connect(g);
    g.connect(dry);
    g.connect(room);
    o.start(0, s + 0.05);
    return {
      set: (r) => o.playbackRate.setTargetAtTime(r, ac.currentTime, 0.05),
      stop() {
        g.gain.setTargetAtTime(0, ac.currentTime, 0.07);
        o.stop(ac.currentTime + 0.5);
      },
    };
  }
  let token = 0;
  function ambient(name) {
    want = name;
    const my = ++token;
    if (!ac) return;
    if (amb) {
      const a = amb;
      amb = null;
      a.g.gain.setTargetAtTime(0, ac.currentTime, 0.5);
      a.o.stop(ac.currentTime + 2.5);
    }
    if (!name || !on) return;
    (buf[name] ??= fetch(`${ASSETS}${name}.mp3`)
      .then((r) => r.arrayBuffer())
      .then((b) => new Promise((y, n) => ac.decodeAudioData(b, y, n))))
      .then((b) => {
        if (my != token) return;
        const o = ac.createBufferSource(),
          g = ac.createGain();
        o.buffer = b;
        o.loop = true;
        const p = Math.max(0.05, (b.duration - LOOP[name]) / 2);
        o.loopStart = p;
        o.loopEnd = p + LOOP[name];
        g.gain.value = 0;
        g.gain.setTargetAtTime(VOL[name], ac.currentTime, 1.1);
        o.connect(g);
        g.connect(air);
        o.start(0, p);
        amb = { o, g };
      })
      .catch(() => {
        delete buf[name];
      });
  }
  function mute(v) {
    on = !v;
    ambient(want);
  }
  return {
    prepare,
    wake,
    play,
    grain,
    hold,
    ambient,
    mute,
    volume,
    get amb() {
      return want;
    },
    get on() {
      return on;
    },
    get ready() {
      return !!bed;
    },
  };
})();
