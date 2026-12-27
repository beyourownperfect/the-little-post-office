import { T, rnd, canvas, tex, std, up, V, box, P2, HAND, decor } from './objects.js';
import { Sound } from './sound.js';
import { compileScene } from './compile.js';
import { createLife } from './life.js';

const PI = Math.PI,
  calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)),
  lerp = (a, b, t) => a + (b - a) * t,
  mod = (a, n) => ((a % n) + n) % n;
// ---- the tunes. The paper strip is torn into pieces (w = beats in each); e = where the bird's path crosses each tear, from the left end to the right end.
// Each piece also fits the other way up. A search confirmed only one arrangement joins the whole path.
const TUNES = [
  {
    n: [0, 2, 4, 3, 1, 3, 5, 4, 0, 2, 4, 3, 3, 4, 2, 0],
    w: [4, 3, 3, 3, 3],
    e: [1, 1, 4, 2, 4, 0],
    mix: [
      [2, 1],
      [4, 0],
      [0, 1],
      [3, 0],
      [1, 1],
    ],
    words: [
      'Write',
      'to',
      'me',
      'soon,',
      'tell',
      'me',
      'it',
      'all.',
      'I’ll',
      'keep',
      'your',
      'words',
      'safe',
      'as',
      'a',
      'song.',
    ],
  },
  {
    n: [2, 4, 5, 3, 4, 6, 7, 5, 5, 3, 2, 4, 1, 3, 2, 0],
    w: [3, 2, 2, 3, 2, 2, 2],
    e: [3, 3, 6, 6, 2, 2, 0, 0],
    mix: [
      [4, 1],
      [2, 0],
      [6, 1],
      [0, 1],
      [5, 0],
      [3, 1],
      [1, 0],
    ],
    words: [
      'You',
      'are',
      'the',
      'lamp',
      'left',
      'on',
      'for',
      'me.',
      'I',
      'am',
      'the',
      'road',
      'that',
      'finds',
      'its',
      'way.',
    ],
  },
];
/** The music box: join a torn strip of paper so the bird can reach the letter. See musicBox.d.ts for the options. */
export function createMusicBox(host, opts, on) {
  const life = createLife(host),
    cv = life.canvas,
    R = life.renderer();
  cv.tabIndex = 0;
  cv.setAttribute('role', 'application');
  cv.setAttribute(
    'aria-label',
    'A music box above a torn paper strip. Left and right arrows choose a piece, Enter turns it around, Shift with an arrow moves it.',
  );
  let insets = { top: 64, bottom: 150 },
    ready = false;
  R.outputEncoding = T.sRGBEncoding;
  R.toneMapping = T.ACESFilmicToneMapping;
  R.shadowMap.enabled = true;
  R.shadowMap.type = T.PCFSoftShadowMap;
  R.shadowMap.autoUpdate = false;
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(24, 1, 0.5, 80);
  scene.background = new T.Color('#1a0f08');
  const key = new T.DirectionalLight('#ffd3a0', 1.35),
    moon = new T.DirectionalLight('#9db7e0', 0.3),
    fire = new T.PointLight('#ff8a3a', 1, 16, 2);
  key.position.set(4.4, 4.6, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4.5, bottom: -5, near: 1, far: 20 });
  key.shadow.radius = 5;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.012;
  moon.position.set(-6, 2, 5);
  fire.position.set(4.2, 3.4, 3);
  scene.add(new T.HemisphereLight('#ffe9cc', '#3a2012', 0.45), key, moon, fire);
  {
    const pm = life.keep(new T.PMREMGenerator(R)),
      t = new T.CanvasTexture(
        canvas(512, 256, (g, w, h) => {
          const s = g.createLinearGradient(0, 0, 0, h);
          s.addColorStop(0, '#5b4030');
          s.addColorStop(0.5, '#2b1a10');
          s.addColorStop(1, '#160c06');
          g.fillStyle = s;
          g.fillRect(0, 0, w, h);
          const L = (x, y, r, c) => {
            const q = g.createRadialGradient(x, y, 0, x, y, r);
            q.addColorStop(0, c);
            q.addColorStop(1, '#0000');
            g.fillStyle = q;
            g.fillRect(x - r, y - r, 2 * r, 2 * r);
          };
          L(350, 60, 90, '#fff0cc');
          L(120, 80, 60, '#c4d6ff');
          L(420, 120, 80, '#ff9a4a');
          L(230, 40, 50, '#ffdca0');
        }),
      );
    t.mapping = T.EquirectangularReflectionMapping;
    scene.environment = pm.fromEquirectangular(t).texture;
  }
  const brass = std({ color: '#d6a044', metalness: 1, roughness: 0.3, envMapIntensity: 1.5 }),
    steel = std({ color: '#b9bcc4', metalness: 1, roughness: 0.32, envMapIntensity: 1.5 });
  // ---- sizes: drum lies along the page, its top turns towards the comb on the left
  const DR = 1.12,
    DZ = 0.3,
    DY = 0.95,
    PIT = 0.285,
    ST = PI / 8,
    TC = -1.01,
    WX = 0.92,
    WY = -1.24,
    DX = -0.86,
    K = 0.76,
    RY0 = 0.72,
    YS = -2.02,
    SH = 1.86,
    SW = 4.6,
    CAP = 0.4,
    BW = (SW - 2 * CAP) / 16,
    PX = 350,
    RP = 0.215,
    rowY = (r) => DY + (r - 3.5) * PIT;
  const rig = new T.Group(),
    drum = new T.Group(),
    teeth = [],
    pins = [];
  let fixed, wheel, line, ring, D, dust, flyer, table;
  let lv = 0,
    put = [],
    p = -1.6,
    vel = 0,
    auto = null,
    held = null,
    won = false,
    hs = { key: '', n: 0 },
    time = 0,
    sel = -1,
    sung = 0,
    mark = null,
    P = [],
    order = [],
    reach = 0,
    fly = 0,
    flyTo = 0,
    tried = false,
    ripple = 0,
    lastTick = 0;
  const load = life.load;
  let parchment;
  (async () => {
    const [w, wn, pa] = await Promise.all([
      load('wood.webp', 1),
      load('wood_n.jpg'),
      load('parch.webp', 1),
      document.fonts.load("40px 'Nothing You Could Do'").catch(() => 0),
      document.fonts.load('500 40px Fraunces').catch(() => 0),
      document.fonts.load("31px 'Rozha One'", 'प्रेम').catch(() => 0),
    ]);
    if (life.dead) return;
    parchment = pa.image;
    const wt = (x, y) => {
      const a = w.clone(),
        b = wn.clone();
      for (const t of [a, b]) {
        t.wrapS = t.wrapT = T.MirroredRepeatWrapping;
        t.repeat.set(x, y);
        t.needsUpdate = true;
      }
      return { map: a, normalMap: b };
    };
    const desk = new T.Mesh(
      new T.PlaneGeometry(34, 26),
      std({ ...wt(3.4, 2.6), normalScale: new T.Vector2(0.7, 0.7), roughness: 0.62, envMapIntensity: 0.5 }),
    );
    desk.receiveShadow = true;
    desk.position.z = -0.02;
    scene.add(desk);
    // the case
    const oak = std({ ...wt(0.5, 0.16), color: '#c98f66', roughness: 0.42, envMapIntensity: 0.8 }),
      oak2 = std({ ...wt(0.16, 0.5), color: '#c98f66', roughness: 0.42, envMapIntensity: 0.8 }),
      B = (a, b, c, x, y, z, m = oak) => {
        const q = box(a, b, c, m);
        q.position.set(x, y, z);
        rig.add(q);
        return q;
      };
    B(3.9, 0.17, 0.8, 0, 2.32, 0.4);
    B(0.15, 4.4, 0.8, -1.875, 0.2, 0.4, oak2);
    B(0.15, 4.4, 0.8, 1.875, 0.2, 0.4, oak2);
    B(
      3.6,
      1.66,
      0.74,
      0,
      -1.24,
      0.37,
      std({ ...wt(0.5, 0.24), color: '#a9714c', roughness: 0.45, envMapIntensity: 0.8 }),
    );
    const vel1 = std({ color: '#1d2c44', roughness: 1 });
    const fl = B(3.6, 2.7, 0.02, 0, 0.92, 0.02, vel1);
    fl.castShadow = false;
    for (const [a, b, x, y] of [
      [3.62, 0.03, 0, -2.03],
      [3.62, 0.03, 0, -0.44],
    ])
      B(a, b, 0.02, x, y, 0.745, brass);
    // drum
    const drumT = tex(
      canvas(2048, 512, (g, W, H) => {
        const s = g.createLinearGradient(0, 0, 0, H);
        s.addColorStop(0, '#b98a3c');
        s.addColorStop(0.5, '#d8ad5c');
        s.addColorStop(1, '#b98a3c');
        g.fillStyle = s;
        g.fillRect(0, 0, W, H);
        for (let i = 0; i < 1500; i++) {
          g.fillStyle = rnd() < 0.5 ? '#5a34100f' : '#fff0c016';
          g.fillRect(rnd() * W, rnd() * H, 60 + rnd() * 300, 1);
        }
        for (let b = 0; b < 16; b++) {
          if (b % 4 == 0) {
            g.fillStyle = '#5a3410';
            g.fillRect(b * 128 - 3, 0, 6, H);
            g.fillStyle = '#ffe9b0';
            g.fillRect(b * 128 + 3, 0, 2, H);
          } else {
            g.fillStyle = '#5a341030';
            g.fillRect(b * 128 - 1, 0, 2, H);
          }
          for (let r = 0; r < 8; r++) {
            const x = b * 128 + 64,
              y = H / 2 - (((r - 3.5) * PIT) / 2.42) * H;
            g.fillStyle = '#ffedb8';
            g.beginPath();
            g.arc(x + 1.5, y + 2, 12, 0, 7);
            g.fill();
            g.fillStyle = '#4a2a0c';
            g.beginPath();
            g.arc(x, y, 11, 0, 7);
            g.fill();
            g.fillStyle = '#1c0e04';
            g.beginPath();
            g.arc(x - 1.5, y - 2, 8.5, 0, 7);
            g.fill();
          }
        }
      }),
    );
    const body = new T.Mesh(
      new T.CylinderGeometry(DR, DR, 2.42, 72, 1, true),
      std({ map: drumT, metalness: 0.55, roughness: 0.4, envMapIntensity: 1.1 }),
    );
    body.castShadow = body.receiveShadow = true;
    drum.add(body);
    drum.body = body;
    for (const s of [-1, 1]) {
      const c = new T.Mesh(new T.CylinderGeometry(DR + 0.045, DR + 0.045, 0.07, 72), brass);
      c.position.y = s * 1.235;
      c.castShadow = true;
      drum.add(c);
    }
    drum.position.set(0, DY, DZ);
    rig.add(drum);
    fixed = new T.InstancedMesh(new T.CylinderGeometry(0.022, 0.045, 0.15, 10), steel, 16);
    fixed.castShadow = true;
    fixed.frustumCulled = false;
    drum.add(fixed);
    // comb
    B(0.2, 2.42, 0.12, -1.72, DY, 0.88, steel);
    for (const y of [-0.9, 0, 0.9]) {
      const q = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.04, 16), brass);
      q.rotation.x = PI / 2;
      q.position.set(-1.72, DY + y, 0.95);
      rig.add(q);
    }
    for (let r = 0; r < 8; r++) {
      const g = new T.Group(),
        L = 0.6,
        q = box(L, 0.2 - 0.006 * r, 0.035, steel);
      q.position.x = L / 2;
      g.add(q);
      g.position.set(-1.62, rowY(r), 0.925);
      g.a = 0;
      g.v = 0;
      teeth.push(g);
      rig.add(g);
    }
    // crank wheel
    wheel = new T.Group();
    {
      const k = new T.CylinderGeometry(0.6, 0.62, 0.1, 120, 1),
        q = k.attributes.position;
      for (let i = 0; i < q.count; i++) {
        const x = q.getX(i),
          z = q.getZ(i),
          r = Math.hypot(x, z);
        if (r > 0.4) {
          const f = 1 + 0.022 * Math.cos(Math.atan2(z, x) * 30);
          q.setX(i, x * f);
          q.setZ(i, z * f);
        }
      }
      k.computeVertexNormals();
      const m = new T.Mesh(
        k,
        std({ color: '#d6a044', metalness: 0.9, roughness: 0.34, envMapIntensity: 1.4 }),
      );
      m.rotation.x = PI / 2;
      m.castShadow = m.receiveShadow = true;
      wheel.add(m);
      const dk = std({ color: '#7d5018', metalness: 1, roughness: 0.4 });
      for (const r of [0.5, 0.3]) {
        const t = new T.Mesh(new T.TorusGeometry(r, 0.012, 8, 64), dk);
        t.position.z = 0.052;
        wheel.add(t);
      }
      for (let i = 0; i < 6; i++) {
        const t = new T.Mesh(new T.CircleGeometry(0.055, 20), dk);
        t.position.set(0.4 * Math.cos((i * PI) / 3 + 0.52), 0.4 * Math.sin((i * PI) / 3 + 0.52), 0.052);
        wheel.add(t);
      }
      const kn = new T.Mesh(
        new T.LatheGeometry(
          [
            [0, 0],
            [0.09, 0],
            [0.07, 0.1],
            [0.13, 0.2],
            [0.15, 0.3],
            [0.11, 0.4],
            [0, 0.43],
          ].map((a) => new T.Vector2(...a)),
          28,
        ),
        std({ color: '#7a1f28', roughness: 0.28 }),
      );
      kn.rotation.x = PI / 2;
      kn.position.set(0, 0.42, 0.05);
      kn.castShadow = true;
      wheel.add(kn);
    }
    wheel.position.set(WX, WY, 0.8);
    rig.add(wheel);
    {
      const a = new T.Mesh(new T.RingGeometry(0.7, 0.73, 64, 1, PI * 0.62, PI * 0.62), brass);
      a.position.set(WX, WY, 0.746);
      rig.add(a);
      const h = new T.Mesh(new T.CircleGeometry(0.055, 3), brass);
      h.position.set(WX - 0.33, WY + 0.64, 0.747);
      h.rotation.z = 0.42 - 0.5;
      rig.add(h);
    }
    // dish for the loose pins
    {
      const a = new T.Mesh(new T.CircleGeometry(0.62, 48), vel1);
      a.scale.set(1.28, 0.86, 1);
      a.position.set(DX, WY, 0.746);
      a.receiveShadow = true;
      const b = new T.Mesh(new T.TorusGeometry(0.62, 0.035, 10, 64), brass);
      b.scale.set(1.28, 0.86, 1);
      b.position.set(DX, WY, 0.755);
      b.castShadow = true;
      rig.add(a, b);
      table = new T.Mesh(
        new T.CircleGeometry(0.47, 56),
        std({
          roughness: 0.8,
          map: tex(
            canvas(512, 512, (g, w) => {
              g.fillStyle = '#ead6ac';
              g.fillRect(0, 0, w, w);
              g.drawImage(parchment, 0, 0, w, w);
              g.strokeStyle = '#a4622f';
              g.lineWidth = 7;
              for (const q of [238, 222]) {
                g.beginPath();
                g.arc(256, 256, q, 0, 7);
                g.stroke();
              }
              for (let i = 0; i < 12; i++) {
                g.save();
                g.translate(256, 256);
                g.rotate((i * PI) / 6);
                P2(
                  g,
                  'M0 -206C14 -190 14 -174 0 -160C-14 -174 -14 -190 0 -206Z',
                  i % 2 ? '#c22434' : '#4d7a4a',
                );
                g.restore();
              }
              bird(g, 256, 262, 2.5);
            }),
          ),
        }),
      );
      table.position.set(DX, WY, 0.752);
      table.receiveShadow = true;
      rig.add(table);
    }
    rig.scale.setScalar(K);
    rig.position.y = RY0;
    scene.add(rig);
    // the holder under the box: a tray with the two ends of the paper fixed in it
    const H = (a, b, c, x, y, z, m) => {
      const q = box(a, b, c, m);
      q.position.set(x, y, z);
      scene.add(q);
    };
    {
      const m = new T.Mesh(new T.PlaneGeometry(SW + 0.02, SH + 0.12), vel1);
      m.position.set(0, YS, 0.004);
      m.receiveShadow = true;
      scene.add(m);
      for (const y of [-1, 1]) H(SW + 0.06, 0.05, 0.09, 0, YS + y * (SH / 2 + 0.075), 0.045, brass);
    }
    for (const e of [0, 1]) {
      const m = new T.Mesh(
        new T.PlaneGeometry(CAP, SH),
        std({ roughness: 0.92, alphaTest: 0.5, color: '#ece0cb' }),
      );
      m.position.set((e ? 1 : -1) * (SW / 2 - CAP / 2), YS, 0.014);
      m.receiveShadow = true;
      scene.add(m);
      pins.push(m);
    }
    line = new T.Mesh(
      new T.PlaneGeometry(0.022, SH * 0.94),
      new T.MeshBasicMaterial({ color: '#b01f2a', transparent: true, opacity: 0.75 }),
    );
    scene.add(line);
    flyer = new T.Mesh(
      new T.PlaneGeometry(0.56, 0.56),
      std({
        roughness: 0.8,
        transparent: true,
        alphaTest: 0.3,
        map: tex(
          canvas(256, 256, (g) => {
            g.lineJoin = 'round';
            g.save();
            g.translate(132, 128);
            g.scale(1.9, 1.9);
            const d = new Path2D(BIRD);
            g.strokeStyle = '#fffaf0';
            g.lineWidth = 13;
            g.stroke(d);
            g.restore();
            bird(g, 132, 128, 1.9);
          }),
        ),
      }),
    );
    flyer.castShadow = true;
    scene.add(flyer);
    ring = new T.Mesh(new T.TorusGeometry(0.13, 0.02, 8, 40), new T.MeshBasicMaterial({ color: '#fff0a8' }));
    ring.visible = false;
    scene.add(ring);
    D = decor(brass);
    scene.add(D.L, D.R, D.LX, D.RX);
    {
      const gl = tex(
          canvas(32, 32, (g) => {
            const q = g.createRadialGradient(16, 16, 0, 16, 16, 16);
            q.addColorStop(0, '#fff3cfff');
            q.addColorStop(1, '#ffd68a00');
            g.fillStyle = q;
            g.fillRect(0, 0, 32, 32);
          }),
        ),
        n = 36,
        a = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) {
        a[k * 3] = (rnd() - 0.5) * 11;
        a[k * 3 + 1] = (rnd() - 0.5) * 9;
        a[k * 3 + 2] = 1.6 + rnd() * 2.4;
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(a, 3));
      dust = new T.Points(
        g,
        new T.PointsMaterial({
          map: gl,
          color: '#ffe9c4',
          size: 0.05,
          transparent: true,
          opacity: 0.5,
          depthWrite: false,
          blending: T.AdditiveBlending,
        }),
      );
      scene.add(dust);
    }
    size();
    begin(opts.level ?? 0);
    await compileScene(R, scene, cam);
    if (life.dead) return;
    R.compile(scene, cam);
    R.shadowMap.needsUpdate = true;
    ready = true;
    Sound.prepare(true);
    on.ready();
    life.run(loop);
  })().catch((e) => {
    if (!life.dead) on.error(e);
  });
  // ---- the paper. One line runs through every note; each piece carries its share of it
  const BIRD =
    'M34 -2C24 -14 10 -13 2 -7C-8 -28 -28 -36 -46 -36C-34 -26 -24 -14 -18 1C-28 7 -40 11 -52 13C-42 17 -32 17 -24 16C-30 22 -36 26 -42 30C-26 30 -14 24 -4 14C-3 28 4 42 16 52C14 38 15 24 18 11C26 8 32 4 34 -2L43 -4Z';
  function bird(g, x, y, s, back, down) {
    g.save();
    g.translate(x, y);
    g.scale(back ? -s : s, down ? -s : s);
    P2(g, BIRD, '#31406e');
    g.restore();
  }
  // height of the whole, mended path at beat x (a curve that never overshoots its notes)
  function pathOf(t) {
    const X = [],
      Y = [],
      m = [];
    let c = 0;
    const cuts = [0, ...t.w.map((w) => (c += w))];
    for (let b = 0; b <= 16; b++) {
      const k = cuts.indexOf(b);
      if (k >= 0) {
        X.push(b);
        Y.push(t.e[k]);
      }
      if (b < 16) {
        X.push(b + 0.5);
        Y.push(t.n[b]);
      }
    }
    const n = X.length,
      d = X.slice(1).map((x, i) => (Y[i + 1] - Y[i]) / (x - X[i]));
    for (let i = 0; i < n; i++)
      m[i] =
        i == 0
          ? d[0]
          : i == n - 1
            ? d[n - 2]
            : d[i - 1] * d[i] <= 0
              ? 0
              : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
    return (x) => {
      let i = 0;
      while (i < n - 2 && x > X[i + 1]) i++;
      const h = X[i + 1] - X[i],
        u = clamp((x - X[i]) / h),
        v = 1 - u;
      return (
        Y[i] * v * v * (1 + 2 * u) +
        m[i] * h * u * v * v +
        Y[i + 1] * u * u * (3 - 2 * u) -
        m[i + 1] * h * u * u * v
      );
    };
  }
  const py = (r) => (SH * PX) / 2 - (r - 3.5) * RP * PX;
  function sheetOf(w, seed, ends) {
    // torn paper w pixels wide; ends = which sides are torn
    return canvas(w, Math.round(SH * PX), (g, W, H) => {
      let q = seed * 7919 + 13;
      const rr = () => (q = (q * 16807) % 2147483647) / 2147483647;
      g.beginPath();
      g.moveTo(3, 4);
      for (let x = 16; x < W - 8; x += 14) g.lineTo(x, 3 + rr() * 5);
      g.lineTo(W - 3, 4);
      for (let y = 16; y < H - 8; y += 13) g.lineTo(W - 1 - (ends & 2 ? rr() * 6 : 0), y);
      g.lineTo(W - 3, H - 4);
      for (let x = W - 16; x > 8; x -= 14) g.lineTo(x, H - 3 - rr() * 5);
      g.lineTo(3, H - 4);
      for (let y = H - 16; y > 8; y -= 13) g.lineTo(1 + (ends & 1 ? rr() * 6 : 0), y);
      g.closePath();
      g.fillStyle = '#e6cf9e';
      g.fill();
      g.globalCompositeOperation = 'source-atop';
      const o = (seed * 137) % 400;
      g.drawImage(
        parchment,
        parchment.width * 0.12 + o * 0.3,
        parchment.height * 0.12 + o * 0.4,
        W * 0.8,
        H * 0.8,
        0,
        0,
        W,
        H,
      );
      g.strokeStyle = '#fff3d0aa';
      g.lineWidth = 5;
      g.stroke();
      g.globalCompositeOperation = 'source-over';
    });
  }
  function draw(q) {
    const g = q.c.getContext('2d'),
      W = q.c.width,
      H = q.c.height;
    g.clearRect(0, 0, W, H);
    g.drawImage(q.paper, 0, 0);
    g.save();
    g.globalCompositeOperation = 'source-atop';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const p = new Path2D();
    for (let i = -1; i <= q.w * 14 + 1; i++) {
      const b = clamp(i / 14, 0, q.w);
      p.lineTo(i < 0 ? -4 : i > q.w * 14 ? W + 4 : (b * W) / q.w, py(q.f(q.s + b)));
    }
    g.strokeStyle = '#fff0c866';
    g.lineWidth = 20;
    g.stroke(p);
    g.strokeStyle = q.lit ? '#b01f2a' : '#31406e';
    g.lineWidth = 10;
    g.stroke(p);
    q.n.forEach((v, b) => {
      const x = ((b + 0.5) * W) / q.w;
      g.fillStyle = q.lit ? '#b01f2a' : '#31406e';
      g.beginPath();
      g.arc(x, py(v), 16, 0, 7);
      g.fill();
      if (q.s + b < sung) {
        g.fillStyle = '#3a1a10';
        g.font = '30px ' + HAND;
        g.textAlign = 'center';
        g.fillText(TUNES[lv].words[q.s + b], x, H - 22, W / q.w - 6);
      }
    });
    g.restore();
    q.m.material.map.needsUpdate = true;
  }
  function build() {
    for (const q of P) {
      scene.remove(q.m);
      q.m.geometry.dispose();
      q.m.material.map.dispose();
      q.m.material.dispose();
    }
    const t = TUNES[lv],
      f = pathOf(t);
    let s = 0;
    P = t.w.map((w, i) => {
      const W = Math.round(w * BW * PX),
        q = {
          i,
          w,
          s,
          f,
          n: t.n.slice(s, s + w),
          e: [t.e[i], t.e[i + 1]],
          turn: 0,
          a: 0,
          av: 0,
          x: 0,
          y: 0,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          lit: false,
          paper: sheetOf(W, i + 3 + lv * 11, 3),
        };
      s += w;
      q.c = canvas(W, q.paper.height, () => {});
      q.m = new T.Mesh(
        new T.PlaneGeometry(w * BW, SH),
        std({ roughness: 0.92, alphaTest: 0.5, map: tex(q.c), color: '#ece0cb' }),
      );
      q.m.castShadow = q.m.receiveShadow = true;
      scene.add(q.m);
      return q;
    });
    order = t.mix.map(([i, u]) => {
      P[i].turn = u;
      P[i].a = u * PI;
      return P[i];
    });
    lay();
    P.forEach((q, i) => {
      q.x = q.tx;
      q.y = 0;
      q.z = 1.1 + 0.16 * order.indexOf(q);
    });
    pins.forEach((m, e) => {
      const W = Math.round(CAP * PX),
        c = sheetOf(W, 40 + e, e ? 1 : 2),
        g = c.getContext('2d'),
        y = py(t.e[e * t.w.length]);
      g.strokeStyle = '#b01f2a';
      g.lineWidth = 8;
      g.lineCap = 'round';
      g.beginPath();
      if (e) {
        g.strokeStyle = g.fillStyle = '#31406e';
        g.moveTo(-4, y);
        g.lineTo(26, y);
        g.stroke();
        g.save();
        g.translate(W / 2 + 10, clamp(y, 60, SH * PX - 60));
        g.scale(1.25, 1.25);
        g.fillStyle = '#fffaf0';
        g.strokeStyle = '#33190f';
        g.lineWidth = 4;
        g.fillRect(-40, -28, 80, 56);
        g.strokeRect(-40, -28, 80, 56);
        g.beginPath();
        g.moveTo(-40, -28);
        g.lineTo(0, 5);
        g.lineTo(40, -28);
        g.stroke();
        g.fillStyle = '#c22434';
        g.beginPath();
        g.arc(0, 6, 9, 0, 7);
        g.fill();
        g.restore();
      } else {
        g.moveTo(24, y);
        g.lineTo(W + 4, y);
        g.stroke();
        g.fillStyle = '#b01f2a';
        g.beginPath();
        g.arc(24, y, 14, 0, 7);
        g.fill();
      }
      m.material.map?.dispose();
      m.material.map = tex(c);
      m.material.needsUpdate = true;
    });
    check();
    P.forEach(draw);
  }
  // ---- the order of the pieces
  const ends = (q) => (q.turn ? [7 - q.e[1], 7 - q.e[0]] : q.e),
    notes = (q) =>
      q.turn
        ? q.n
            .slice()
            .reverse()
            .map((v) => 7 - v)
        : q.n;
  const colX = (b) => -SW / 2 + CAP + b * BW,
    rowS = (r) => YS + (r - 3.5) * RP;
  function lay() {
    let b = 0;
    for (const q of order) {
      q.b = b;
      q.tx = colX(b + q.w / 2);
      b += q.w;
    }
    const n = order.flatMap(notes);
    n.forEach((v, b) => {
      if (put[b] != v) {
        put[b] = v;
        pop[b] = 0;
      }
    });
  }
  function yAt(b) {
    if (b <= 0) return TUNES[lv].e[0];
    if (b >= 16) return TUNES[lv].e[TUNES[lv].w.length];
    const q = order.find((q) => b < q.b + q.w),
      u = b - q.b;
    return q.turn ? 7 - q.f(q.s + q.w - u) : q.f(q.s + u);
  }
  // how far the path runs unbroken from the left; that part is red, and the bird waits at its end
  function check() {
    const t = TUNES[lv],
      N = t.w.length,
      was = reach;
    let h = t.e[0],
      k = 0;
    while (k < N && ends(order[k])[0] == h) {
      h = ends(order[k])[1];
      k++;
    }
    reach = k;
    const all = k == N && h == t.e[N];
    order.forEach((q, i) => {
      const l = i < k;
      if (q.lit != l) {
        q.lit = l;
        draw(q);
      }
    });
    flyTo = k < N ? (k ? order[k].b : 0) : 16;
    if (k > was) Sound.play('tooth1', 0.3, 1.3);
    still = 0;
    return all;
  }
  function settle() {
    if (check() && !won) win();
  }
  function turnOver(q, loud = true) {
    q.turn ^= 1;
    q.vz = 2.6;
    lay();
    if (loud) {
      Sound.play('photoflip', 0.6);
      Sound.play('wood', 0.3, 1.4, 0, 0.26);
      buzz(8);
    }
    moved();
    settle();
  }
  function moveTo(q, k) {
    const j = order.indexOf(q);
    if (k == j) return false;
    order.splice(j, 1);
    order.splice(k, 0, q);
    lay();
    Sound.play('photo', 0.35);
    return true;
  }
  function moved() {
    if (mark || !tried) say('');
    mark = null;
    tried = true;
  }
  const pop = new Float32Array(16).fill(1);
  // ---- play
  function begin(n) {
    lv = n;
    won = false;
    auto = null;
    held = null;
    hs = { key: '', n: 0 };
    sel = -1;
    sung = 0;
    mark = null;
    tried = false;
    vel = 0;
    reach = 0;
    fly = 0;
    p = -3;
    auto = { to: -1.6, v: 3, mute: 1 };
    put = [];
    build();
    on.solved(false);
    say('The bird’s path is torn. Join it up so the bird reaches the letter.');
  }
  let sayT = 0;
  function say(t, s = 99) {
    on.say(t, !!t);
    sayT = time + s;
  }
  const touch = () => {
    },
    buzz = (n) => {
      try {
        navigator.vibrate?.(n);
      } catch {}
    };
  function pluck(b, dir, sp) {
    b = mod(b, 16);
    const r = put[b];
    if (r != null) {
      const t = teeth[r];
      t.v += 5;
      t.hot = 1;
      Sound.play('n' + r, clamp(0.32 + sp * 0.05, 0.3, 0.72), 1, -0.25 + b * 0.02);
      buzz(5);
      ripple = 1;
      if (won) {
        if (b % 4 == 0) Sound.play('n' + [0, 3, 4, 2][(b / 4) | 0], 0.3, 0.5, 0, 0.01);
        if (sung == b) {
          sung++;
          draw(order.find((q) => b < q.b + q.w));
        }
      }
    } else Sound.play('tooth2', 0.09, 0.8);
  }
  function win() {
    won = true;
    auto = null;
    vel = 0;
    mark = null;
    say('The path is whole. Listen.');
    on.solved(true);
    life.later(() => {
      Sound.play('bell', 0.3);
      Sound.play('drop3', 0.25, 1.2, 0, 0.1);
    }, 500);
    life.later(() => {
      if (won) perform(1.95);
    }, 1300);
  }
  // spin quietly to just before the first bar, then turn at an even pace
  function perform(v) {
    let s = Math.ceil((p + 0.55) / 16) * 16 - 0.55;
    if (s - p > 10) s -= 16;
    auto = {
      to: s,
      v: 14,
      mute: 1,
      then() {
        auto = {
          to: s + 16.2,
          v,
          then() {
            if (won) over();
            else say('Some of it is still out of order. Join the path and it will sing.', 7);
          },
        };
      },
    };
    touch();
  }
  function over() {
    say(TUNES[lv].words.join(' '));
    on.finished();
  }
  // ---- hints: where, which piece, which way up, then do it. Pieces are numbered in their right order, so order[k] should be piece k
  const firstWrong = () => order.findIndex((q, k) => q.i != k || q.turn);
  function hint() {
    if (won || held) return;
    Sound.wake();
    const k = firstWrong();
    if (k < 0) return;
    const q = P[k],
      key = lv + ':' + k;
    if (hs.key != key) hs = { key, n: 0 };
    hs.n++;
    Sound.play('drop' + (1 + (hs.n % 3)), 0.25);
    const b = q.s;
    if (hs.n == 1) {
      mark = { b, r: q.e[0] };
      say(
        reach > k
          ? 'The ends meet here, but this piece leads nowhere later. Another one fits too.'
          : k
            ? 'The path is right up to this ring. Which end of which piece starts at the same height?'
            : 'Start at the left. Which end of which piece starts at the same height as the ring?',
      );
    } else if (hs.n == 2) {
      mark = { b, r: q.e[0], q };
      say('Try the piece that is lifting up.');
    } else if (hs.n == 3) {
      mark = { b, r: q.e[0], q };
      say(
        q.turn
          ? q.i == order.indexOf(q)
            ? 'It is in the right place, but it needs turning. Tap it.'
            : 'It goes at the ring, turned the other way up.'
          : 'It goes at the ring, the way up it is now.',
      );
    } else {
      put1(k);
      say('');
    }
  }
  function put1(k) {
    const q = P[k];
    mark = null;
    tried = true;
    moveTo(q, k);
    if (q.turn) {
      q.turn = 0;
      lay();
      Sound.play('photoflip', 0.5);
    }
    q.vz = 3;
    Sound.play('wood', 0.35, 1.4, 0, 0.2);
    settle();
  }
  let solving = false;
  function solve() {
    if (won || solving) return;
    Sound.wake();
    solving = true;
    say('');
    const l = lv,
      go = () => {
        const k = firstWrong();
        if (won || lv != l || k < 0) {
          solving = false;
          return;
        }
        put1(k);
        life.later(go, 480);
      };
    go();
  }
  // ---- hands
  const ray = new T.Raycaster(),
    mp = new T.Vector2(),
    pl = new T.Plane(V(0, 0, 1), 0),
    hit = V(0, 0, 0);
  function aim(e, lift = 0) {
    const r = cv.getBoundingClientRect();
    mp.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - lift - r.top) / r.height) * 2);
    ray.setFromCamera(mp, cam);
  }
  function flatAt(z) {
    pl.constant = -z;
    ray.ray.intersectPlane(pl, hit);
    return [hit.x, hit.y];
  }
  function drumAt() {
    drum.updateWorldMatrix(true, true);
    const h = ray.intersectObject(drum.body)[0];
    return h && h.point.x > -1.05;
  }
  const rigAt = () => {
    const [x, y] = flatAt(0.85 * K);
    return [x / K, (y - RY0) / K];
  };
  function pieceAt() {
    const [x, y] = flatAt(0.03);
    if (Math.abs(y - YS) > SH / 2 + 0.08) return null;
    return order.find((q) => Math.abs(x - q.tx) <= (q.w * BW) / 2);
  }
  life.on(cv, 'pointerdown', (e) => {
    Sound.wake();
    if (held || !P.length || solving) return;
    aim(e);
    touch();
    const h = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 };
    const [wx, wy] = rigAt(),
      q = won ? null : pieceAt();
    if (q) {
      const [x, y] = flatAt(0.03);
      h.q = q;
      h.dx = q.x - x;
      h.dy = YS + q.y - y;
      h.px = q.x;
      h.py = q.y;
      held = h;
      Sound.play('photo', 0.3);
    } else if (drumAt()) {
      h.drum = 1;
      h.last = e.clientX;
      held = h;
    } else if (Math.hypot(wx - WX, wy - WY) < 0.8) {
      h.crank = Math.atan2(wy - WY, wx - WX);
      held = h;
    }
    if (!held) return;
    if (!h.q) {
      auto = null;
      vel = 0;
      if (won) on.say('', false);
    }
    try {
      cv.setPointerCapture(e.pointerId);
    } catch {}
    cv.classList.add('held');
  });
  life.on(cv, 'pointermove', (e) => {
    const h = held;
    if (!h || e.pointerId != h.id) return;
    h.far = Math.max(h.far, Math.hypot(e.clientX - h.x, e.clientY - h.y));
    if (h.q) {
      if (h.far <= 6) return;
      h.go = 1;
      aim(e);
      const [x, y] = flatAt(0.03),
        q = h.q,
        m = SW / 2 - CAP - (q.w * BW) / 2;
      h.px = clamp(x + h.dx, -m, m);
      h.py = clamp(y + h.dy - YS, -0.9, 1.5);
      const j = order.indexOf(q),
        half = (q.w * BW) / 2;
      let k = 0;
      order.forEach((o, i) => {
        if (o != q && o.tx < h.px + (i < j ? -half : half)) k++;
      }); // a neighbour makes room once the edge passes its middle
      if (moveTo(q, k)) {
        moved();
        check();
      }
      return;
    }
    if (h.drum) {
      const d = (e.clientX - h.last) / (life.size()[0] / span().w);
      h.last = e.clientX;
      if (h.far > 6) turn(-d / (DR * K * ST));
      return;
    }
    aim(e);
    const [x, y] = rigAt();
    if (Math.hypot(x - WX, y - WY) < 0.1) return;
    let a = Math.atan2(y - WY, x - WX),
      d = a - h.crank;
    if (d > PI) d -= 2 * PI;
    if (d < -PI) d += 2 * PI;
    h.crank = a;
    turn((-d * 2) / PI);
  });
  let want = 0;
  function turn(d) {
    want += d;
  }
  const end = (e) => {
    const h = held;
    if (!h || (e && e.pointerId != h.id)) return;
    held = null;
    cv.classList.remove('held');
    if (h.q) {
      const q = h.q;
      if (!h.go) turnOver(q);
      else {
        Sound.play('wood', 0.4, 1.4);
        Sound.play('n' + notes(q)[0], 0.2, 1, 0, 0.05);
        buzz(10);
        settle();
      }
      return;
    }
    if (h.drum) vel = clamp(spd, -9, 9);
    else if (h.crank != null) vel = clamp(spd, -6, 6);
  };
  life.on(cv, 'pointerup', end);
  life.on(cv, 'pointercancel', end);
  life.on(cv, 'keydown', (e) => {
    const k = e.key;
    if (won || solving || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', ' '].includes(k))
      return;
    e.preventDefault();
    Sound.wake();
    const d = k == 'ArrowRight' ? 1 : -1,
      n = order.length;
    let i = order.findIndex((q) => q.i == sel);
    if (i < 0) {
      i = 0;
      sel = order[0].i;
      mark = { q: order[0] };
    } else if (k == 'ArrowLeft' || k == 'ArrowRight') {
      if (e.shiftKey) {
        const q = order[i],
          to = clamp(i + d, 0, n - 1);
        if (moveTo(q, to)) {
          moved();
          settle();
        }
        i = to;
      } else i = mod(i + d, n);
      sel = order[i].i;
    } else turnOver(order[i]);
    if (won) return;
    const q = order[i];
    mark = { q };
    say(
      `Piece ${i + 1} of ${n}. Starts at height ${ends(q)[0] + 1}, ends at height ${ends(q)[1] + 1}. ${reach} joined.`,
    );
  });
  // ---- time
  let spd = 0;
  const span = () => {
    const tan = Math.tan((cam.fov * PI) / 360);
    return { w: 2 * tan * cam.aspect * (cam.position.z - 1.2) };
  };
  function size() {
    const [w, h] = life.size();
    R.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    still = 0;
    const wide = w / h > 1.15,
      c = key.shadow.camera,
      x = wide ? 7.2 : 4;
    c.left = -x;
    c.right = x;
    c.updateProjectionMatrix();
    const at = (g, x, y, v = true) => {
      g.position.set(x, y, 0);
      g.visible = v;
    };
    if (D) {
      at(D.L, -5.35, 3.75, wide);
      at(D.R, 5.1, 3.85, wide);
      at(D.LX, -4.95, 3.0, wide);
      at(D.RX, 4.95, 3.3, wide);
    }
    const { top, bottom: bot } = insets,
      use = (h - top - bot) / h,
      tan = Math.tan((cam.fov * PI) / 360),
      d = Math.max(5.62 / (2 * tan * use), 4.78 / (2 * tan * cam.aspect)) + 0.5,
      full = 2 * tan * d,
      cy = -0.22 - ((bot - top) / 2 / h) * full;
    cam.position.set(0, cy - d * 0.17, d * 0.985);
    cam.lookAt(0, cy, 0.1);
    cam.updateMatrixWorld();
  }
  life.onResize(() => ready && size());
  function advance(dt) {
    time += dt;
    if (sayT && time > sayT) {
      sayT = 0;
      if (!won) on.say('', false);
    }
    const was = p;
    let mute = false;
    if (auto) {
      const a = auto,
        x = a.to - p,
        s = Math.sign(x) * Math.min(Math.abs(x), a.v * dt * (a.mute ? clamp(Math.abs(x) * 1.4, 0.12, 1) : 1));
      p += s;
      mute = a.mute;
      if (Math.abs(a.to - p) < 0.004) {
        p = a.to;
        auto = null;
        a.then?.();
      }
      want = 0;
    } else if (held && (held.drum || held.crank != null)) {
      const s = want * (1 - Math.exp(-dt * 22));
      want -= s;
      p += s;
    } else {
      p += vel * dt + want * 0.5;
      want *= 0.5;
      vel *= Math.exp(-dt * 2.4);
      if (Math.abs(vel) < 0.05) vel = 0;
    }
    spd = lerp(spd, (p - was) / Math.max(dt, 0.001), 1 - Math.exp(-dt * 14));
    if (Math.abs(spd) < 0.002) spd = 0;
    if (!mute && p != was) {
      const f = p > was;
      for (let b = f ? Math.floor(was) + 1 : Math.ceil(was) - 1; f ? b <= p : b >= p; b += f ? 1 : -1)
        pluck(b, f ? 1 : -1, Math.abs(spd));
    }
    const tk = Math.floor(p * 3);
    if (tk != lastTick) {
      lastTick = tk;
      Sound.play('tooth' + ((Math.random() * 6) | 0), mute ? 0.05 : 0.07, 1.15, 0.4);
    }
    const n = Math.max(1, Math.ceil(dt / 0.008)),
      h = dt / n;
    for (const t of teeth) {
      for (let j = 0; j < n; j++) {
        t.v += (-5200 * t.a - 7 * t.v) * h;
        t.a += t.v * h;
      }
      t.hot = (t.hot || 0) * Math.exp(-dt * 5);
    }
    for (const q of P) {
      const drag = held?.q == q,
        g = drag && held.go,
        up = mark?.q == q ? 0.22 : 0,
        tx = g ? held.px : q.tx,
        ty = g ? held.py : 0,
        tz = (drag ? 0.42 : 0) + up,
        ta = q.turn * PI;
      for (let j = 0; j < n; j++) {
        q.vx += ((tx - q.x) * (g ? 620 : 210) - (g ? 46 : 21) * q.vx) * h;
        q.x += q.vx * h;
        q.vy += ((ty - q.y) * (g ? 620 : 210) - (g ? 46 : 21) * q.vy) * h;
        q.y += q.vy * h;
        q.vz += ((tz - q.z) * 170 - 17 * q.vz) * h;
        q.z += q.vz * h;
        if (q.z < 0) {
          q.z = 0;
          q.vz *= -0.25;
        }
        q.av += ((ta - q.a) * 150 - 17 * q.av) * h;
        q.a += q.av * h;
      }
    }
    for (let b = 0; b < 16; b++) pop[b] = Math.min(1, pop[b] + dt * 4);
    fly += clamp(
      (won && auto && !auto.mute ? clamp(p + 0.5, 0, 16) : flyTo) - fly,
      -dt * 22,
      dt * (won ? 22 : 7),
    );
    ripple *= Math.exp(-dt * 6);
  }
  function pose() {
    drum.rotation.y = TC - (p + 0.5) * ST;
    wheel.rotation.z = (-p * PI) / 2;
    teeth.forEach((t, r) => {
      t.rotation.y = calm ? 0 : -t.a * 0.9;
      t.position.z = 0.925 + (calm ? 0 : t.a * 0.15);
    });
    P.forEach((q, i) => {
      const lift = Math.abs(Math.sin(q.a)) * 0.12;
      q.m.position.set(q.x, YS + q.y, 0.016 + order.indexOf(q) * 0.0004 + q.z + lift);
      q.m.rotation.set(
        0,
        calm ? 0 : clamp(q.vx * 0.05, -0.25, 0.25) * Math.min(1, q.z * 4),
        q.a + (calm ? 0 : Math.sin(time * 2.2 + i) * 0.02 * Math.min(1, q.z * 4)),
      );
    });
    const m4 = new T.Matrix4(),
      q0 = new T.Quaternion();
    for (let b = 0; b < 16; b++) {
      const a = (b + 0.5) * ST,
        n = V(Math.sin(a), 0, Math.cos(a)),
        k = Math.max(0.01, pop[b] * (1 + 0.5 * Math.sin(pop[b] * PI)));
      q0.setFromUnitVectors(up, n);
      const o = DR + 0.06 * k - 0.01;
      m4.compose(V(n.x * o, rowY(put[b]) - DY, n.z * o), q0, V(1, k, 1));
      fixed.setMatrixAt(b, m4);
    }
    fixed.count = 16;
    fixed.instanceMatrix.needsUpdate = true;
    table.rotation.z = -p * ST * 0.5;
    {
      const y = yAt(fly),
        y2 = yAt(Math.min(16, fly + 0.15)),
        y1 = yAt(Math.max(0, fly - 0.15)),
        mv = Math.abs(fly - flyTo) > 0.05 || won,
        bob = calm ? 0 : Math.sin(time * 2.6) * 0.02;
      flyer.position.set(colX(fly) - (fly <= 0 ? 0.1 : 0.06), rowS(y) + 0.2 + bob, 0.62);
      flyer.rotation.z = lerp(
        flyer.rotation.z,
        mv && fly > 0 && fly < 16 ? clamp(Math.atan2((y2 - y1) * RP, 0.3 * BW), -0.7, 0.7) : 0,
        0.2,
      );
      flyer.scale.set(1, mv && !calm ? 1 + 0.18 * Math.sin(time * 16) : 1, 1);
    }
    const m = mod(p, 16) + 0.5,
      live = (auto && !auto.mute) || held?.drum || held?.crank != null || Math.abs(vel) > 0.1;
    line.position.set(colX(Math.min(m, 16)), YS, 0.03);
    line.visible = m < 16.1 && !!live && !won;
    line.material.opacity = 0.45 + 0.4 * ripple;
    ring.visible = mark?.r != null;
    if (ring.visible) {
      ring.position.set(colX(mark.b), rowS(mark.r), 0.5);
      ring.scale.setScalar(1 + (calm ? 0 : 0.12 * Math.sin(time * 5)));
    }
    const f = Math.sin(time * 7.3) + Math.sin(time * 11.9 + 2) + Math.sin(time * 3.1);
    fire.intensity = 1.25 + f * 0.1;
    if (D.RX.visible) {
      const [a, b] = D.RX.flame;
      a.scale.set(0.24 + f * 0.012, 0.42 + f * 0.03, 1);
      b.material.opacity = 0.8 + f * 0.07;
    }
    if (!calm) {
      const a = dust.geometry.attributes.position;
      for (let k = 0; k < a.count; k++) {
        let y = a.getY(k) + (won ? 0.004 : -0.0011) * (1 + (k % 3) * 0.5);
        if (y < -4.8) y = 4.8;
        if (y > 4.8) y = -4.8;
        a.setXY(k, a.getX(k) + 0.0016 * Math.sin(time * 0.6 + k), y);
      }
      a.needsUpdate = true;
    }
  }
  // draw at full speed only while something moves
  function moving() {
    return (
      held ||
      auto ||
      vel ||
      spd ||
      mark ||
      Math.abs(want) > 0.001 ||
      teeth.some((t) => Math.abs(t.a) + Math.abs(t.v) * 0.02 > 0.002) ||
      Math.abs(fly - flyTo) > 0.01 ||
      pop.some((x) => x < 1) ||
      P.some(
        (q) =>
          Math.abs(q.tx - q.x) +
            Math.abs(q.y) +
            Math.abs(q.z) +
            Math.abs(q.turn * PI - q.a) +
            (Math.abs(q.vx) + Math.abs(q.vz) + Math.abs(q.av)) * 0.1 >
          0.004,
      )
    );
  }
  let still = 0,
    tick = 0,
    drawn = 0,
    slow = 0,
    pr = 0;
  function loop(t) {
    const gap = t - tick;
    tick = t;
    const go = moving();
    still = go ? 0 : still + 1;
    if (still > 3) {
      if (t - drawn < (calm ? 200 : 64)) return;
      if (calm) {
        advance((t - drawn) / 1000);
        drawn = t;
        return;
      }
    }
    if (go && gap < 200) {
      slow = slow * 0.96 + (gap > 26 ? 0.04 : 0);
      if (slow > 0.55 && pr < 3 && time > 3) {
        pr++;
        slow = 0;
        R.setPixelRatio(Math.min(R.getPixelRatio(), [1.5, 1.15, 0.9][pr - 1]));
        R.setSize(...life.size(), false);
        if (pr == 2) {
          key.shadow.mapSize.set(1024, 1024);
          key.shadow.map?.dispose();
          key.shadow.map = null;
        }
      }
    }
    advance(Math.min(go ? 0.05 : 0.2, (t - drawn) / 1000));
    drawn = t;
    pose();
    R.shadowMap.needsUpdate = still < 4;
    R.render(scene, cam);
  }

  return {
    play() {
      if (!ready || won) return;
      Sound.wake();
      say('');
      perform(2.3);
    },
    hint() {
      if (ready) hint();
    },
    solve() {
      if (ready) solve();
    },
    setInsets(top, bottom) {
      insets = { top, bottom };
      if (ready) size();
    },
    dispose: life.end,
  };
}
