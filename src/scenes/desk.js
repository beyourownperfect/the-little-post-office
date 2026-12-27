import {
  T,
  rnd,
  canvas,
  tex,
  lin,
  std,
  V,
  inkPhoto,
  pageMaps,
  envPaper,
  lining,
  address,
  samplePhoto,
  printOf,
  printBack,
  gifts,
  decor,
} from './objects.js';
import { STAMPS } from './stamps.js';
import { Sound } from './sound.js';
import { compileScene } from './compile.js';
import { createLife } from './life.js';

const PAPERS = [
  ['parch.webp', 'parch_n.jpg'],
  ['crinkle.webp', 'crinkle_n.jpg'],
  ['burnt.webp', 'burnt_n.jpg'],
];
const GIFTS = ['photo', 'flower', 'band', 'feather', 'monkey', 'tape'];
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches,
  coarse = matchMedia('(pointer:coarse)').matches,
  PI = Math.PI;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)),
  lerp = (a, b, t) => a + (b - a) * t,
  smooth = (a, b, x) => {
    x = clamp((x - a) / (b - a));
    return x * x * (3 - 2 * x);
  };

/** Turns a photo of handwriting into dark strokes on white, sized for the desk's paper. Slow (about half a second). */
export const extractInk = inkPhoto;

/** The writing desk. Packs a letter (mode 'pack') or opens one (mode 'open'). See desk.d.ts for the options. */
export function createDesk(host, opts, on) {
  const life = createLife(host),
    cv = life.canvas,
    R = life.renderer();
  let insets = { top: 64, bottom: 118 };
  R.outputEncoding = T.sRGBEncoding;
  R.toneMapping = T.ACESFilmicToneMapping;
  R.toneMappingExposure = 1.0;
  R.shadowMap.enabled = true;
  R.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(26, 1, 0.5, 60);
  scene.background = new T.Color('#1a0f08');
  // ---- light: a fire to the right, a cool window to the left
  const amb = new T.HemisphereLight('#ffe9cc', '#3a2012', 0.42),
    key = new T.DirectionalLight('#ffd3a0', 1.35),
    win = new T.DirectionalLight('#9db7e0', 0.28),
    fire = new T.PointLight('#ff8a3a', 1, 16, 2);
  key.position.set(4.4, 4.6, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -4.5, right: 4.5, top: 4.5, bottom: -5.5, near: 1, far: 20 });
  key.shadow.radius = 5;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.012;
  win.position.set(-6, 2, 5);
  fire.position.set(4.2, 3.4, 2.6);
  scene.add(amb, key, win, fire);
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
  const brass = std({ color: '#d6a044', metalness: 1, roughness: 0.3, envMapIntensity: 1.5 });
  // ---- soft sheets: a page is a strip whose direction turns as you walk along it, so it bends like paper and never hinges like a door
  class Sheet {
    constructor(w, h, nu, nv, front, back) {
      this.w = w;
      this.h = h;
      this.nu = nu;
      this.nv = nv;
      const g = (this.g = new T.PlaneGeometry(w, h, nu, nv));
      this.f = new T.Mesh(g, front);
      this.b = new T.Mesh(g, back);
      this.f.castShadow = true;
      this.f.receiveShadow = this.b.receiveShadow = true;
      front.side = T.FrontSide;
      front.shadowSide = T.DoubleSide;
      back.side = T.BackSide;
      this.o = new T.Group();
      this.o.add(this.f, this.b);
      this.p = g.attributes.position;
    }
    done() {
      this.p.needsUpdate = true;
      this.g.computeVertexNormals();
    }
  }
  const PW = 2.7,
    PH = 4.14,
    TH = PH / 3;
  const load = life.load;
  let still = 0;
  const NUDGE = 10.45,
    S = {}; // springs: x value, t target, v speed
  const spring = (n, x, k = 120, c = 15) => (S[n] = { x, t: x, v: 0, k, c });
  spring('fb', 0, 95, 12);
  spring('ft', 0, 95, 12);
  spring('tuck', 0, 90, 14);
  spring('flap', 1, 85, 10);
  spring('env', 1, 55, 11);
  spring('clamp', 0, 220, 22);
  spring('clampOn', 0, 75, 10);
  spring('flip', 0, 60, 10);
  spring('post', 0, 34, 10);
  spring('row', 0, 60, 11);
  spring('drop', 0, 95, 9);
  spring('tray', 0, 60, 11);
  spring('wax', 0, 160, 16);
  spring('sq', 0, 240, 9);
  spring('seal', 0, 110, 14);
  spring('sealOn', 0, 60, 11);
  spring('spoon', 0, 60, 11);
  spring('pour', 0, 120, 18);
  spring('bulk', 0, 40, 12);
  spring('heat', 0, 3, 3.5);
  spring('bobz', 0, 130, 6);
  spring('tilt', 0, 110, 6);
  spring('cx', 0, 26, 10);
  spring('cy', -0.3, 26, 10);
  spring('ch', 6.2, 26, 10);
  spring('cw', 3.9, 26, 10);
  let tapAt = -1e4,
    flipT = 0,
    paused = false,
    mine = !!opts.photo,
    press = 0,
    mode = 'pack',
    i = 0,
    held = null,
    lock = 0,
    idle = 0,
    cracked = false,
    stamp = null,
    dir = 1,
    lag = 0,
    pressed = 0,
    done = false,
    time = 0,
    paperN = opts.paper ?? 0,
    inkC = opts.ink,
    drops = 0,
    ready = false;
  const papers = [];
  const set = (o) => {
    for (const k in o) {
      S[k].x = S[k].t = o[k];
      S[k].v = 0;
    }
  };
  const PACK = [
    {
      k: 'fb',
      to: 1,
      v: [0, 1],
      d: 2.4,
      get h() {
        return mine
          ? (coarse ? 'Double-tap' : 'Double-click') +
              ' the letter to read it, drag in a keepsake, or fold the page up'
          : 'Tap the photo to add your own, drag in a keepsake, or fold the page up';
      },
      s: 'fold1',
    },
    { k: 'ft', to: 1, v: [0, -1], d: 2.4, h: 'Now bring the top down over it', s: 'fold2' },
    { k: 'press', h: 'Run your finger along the fold to press it flat' },
    { k: 'tuck', to: 1, v: [0, -1], d: 2.8, h: 'Slide the letter into the envelope', s: 'slide' },
    { k: 'flap', to: 0, v: [0, -1], d: 2.1, h: 'Close the flap', s: 'flap' },
    { k: 'wax', h: 'Press and hold to pour the wax' },
    { k: 'seal', to: 1, v: [0, -1], d: 1.3, h: 'Bring the brass seal down into it', s: 'waxpress' },
    { k: 'clamp', to: 1, turn: 1, h: 'Turn the brass clamp until it bites', s: 'clampset' },
    { k: 'flip', to: 1, side: 1, d: 2.2, h: 'Turn the envelope over', s: 'turn' },
    { k: 'stamp', h: 'Choose a stamp, and put it wherever you like', s: 'stamp' },
    { k: 'post', to: 1, v: [0, 1], d: 2.4, h: 'Push it away from you to finish', s: 'whoosh' },
  ];
  const OPEN = [
    { k: 'flip', to: 0, side: 1, d: 2.2, h: 'It is for you. Turn it over', s: 'turn' },
    { k: 'clamp', to: 0, turn: -1, h: 'Turn the clamp the other way to loosen it', s: 'clampfree' },
    { k: 'flap', to: 1, v: [0, 1], d: 2.4, crack: 1, h: 'Lift the flap until the wax gives', s: 'flap' },
    { k: 'tuck', to: 0, v: [0, 1], d: 2.8, h: 'Draw the letter out', s: 'slide' },
    { k: 'ft', to: 0, v: [0, 1], d: 2.4, h: 'Something is in there. Unfold the top', s: 'unfold' },
    { k: 'fb', to: 0, v: [0, -1], d: 2.4, h: 'And the bottom', s: 'fold1' },
  ];
  const step = () => (mode == 'pack' ? PACK : OPEN)[i];
  const P = new T.Group(),
    L = new T.Group(),
    E = new T.Group();
  scene.add(P);
  P.add(L, E);
  let addr,
    page,
    flap,
    pocket,
    waxU,
    waxD,
    waxN,
    sealT,
    spoon,
    stream,
    clampG,
    knob,
    G,
    photo,
    blank,
    tray,
    stampM,
    sheet,
    D,
    dust;
  const items = [];
  const paperOf = (n) =>
    (papers[n] ??= Promise.all([load(PAPERS[n][0], 1), load(PAPERS[n][1])])
      .then(([p, normal]) => ({ img: p.image, n: normal }))
      .catch((e) => {
        papers[n] = undefined;
        throw e;
      }));
  let paper = null;
  (async () => {
    const [w, wn, cn, firstPaper] = await Promise.all([
      load('wood.webp', 1),
      load('wood_n.jpg'),
      load('crinkle_n.jpg'),
      paperOf(paperN),
      document.fonts.load("40px 'Nothing You Could Do'").catch(() => 0),
      document.fonts.load('500 40px Fraunces').catch(() => 0),
      document.fonts.load("31px 'Rozha One'", 'मित्रता ₹5').catch(() => 0),
    ]);
    if (life.dead) return;
    paper = firstPaper;
    for (const t of [w, wn]) {
      t.wrapS = t.wrapT = T.MirroredRepeatWrapping;
      t.repeat.set(3.4, 2.6);
    }
    const desk = new T.Mesh(
      new T.PlaneGeometry(34, 26),
      std({
        map: w,
        normalMap: wn,
        normalScale: new T.Vector2(0.7, 0.7),
        roughness: 0.62,
        envMapIntensity: 0.5,
      }),
    );
    desk.receiveShadow = true;
    desk.position.z = -0.02;
    scene.add(desk);
    // page
    const mf = std({
        color: '#ece0cb',
        roughness: 0.93,
        alphaTest: 0.5,
        normalScale: new T.Vector2(1.9, 1.9),
        envMapIntensity: 0.25,
      }),
      mb = mf.clone();
    page = new Sheet(PW, PH, 16, 96, mf, mb);
    L.add(page.o);
    page.f.customDepthMaterial = new T.MeshDepthMaterial({
      depthPacking: T.RGBADepthPacking,
      alphaTest: 0.5,
    });
    drawPage();
    // envelope
    const cream = tex(envPaper('#ead7ae')),
      liner = tex(lining()),
      nrm = cn,
      ep = (o) =>
        std({
          roughness: 0.9,
          normalMap: nrm,
          normalScale: new T.Vector2(0.28, 0.28),
          envMapIntensity: 0.3,
          ...o,
        });
    const inner = new T.Mesh(new T.PlaneGeometry(3, 1.9), ep({ map: liner }));
    inner.position.z = 0.012;
    inner.receiveShadow = true;
    E.add(inner);
    addr = new T.Mesh(new T.PlaneGeometry(3, 1.9), ep({ map: tex(address(opts.to ?? '')) }));
    addr.rotation.y = PI;
    addr.position.z = -0.004;
    addr.castShadow = addr.receiveShadow = true;
    E.add(addr);
    {
      const nu = 36,
        nv = 8,
        g = new T.PlaneGeometry(3, 1.9, nu, nv),
        p = g.attributes.position,
        uv = g.attributes.uv;
      const top = (x) => {
        const a = Math.abs(x);
        return -0.12 + Math.max(0, Math.sqrt(a * a + 0.02) - 0.14) * 0.95;
      };
      for (let r = 0; r <= nv; r++)
        for (let c = 0; c <= nu; c++) {
          const q = r * (nu + 1) + c,
            x = p.getX(q),
            t = 1 - r / nv,
            y = lerp(-0.95, Math.min(0.95, top(x)), t);
          p.setXYZ(q, x, y, 0.02 + 0.12 * (1 - Math.pow(Math.abs(x / 1.5), 10)) * smooth(0, 0.12, t));
          uv.setXY(q, x / 3 + 0.5, (y + 0.95) / 1.9);
        }
      g.computeVertexNormals();
      pocket = new T.Mesh(
        g,
        ep({
          map: tex(
            canvas(768, 512, (q, w, h) => {
              q.drawImage(cream.image, 0, 0, w, h);
              q.lineCap = 'round';
              for (const [o, c] of [
                [2, '#fff3d088'],
                [0, '#a07c4a'],
              ]) {
                q.strokeStyle = c;
                q.lineWidth = 2.4;
                q.beginPath();
                for (const s of [-1, 1]) {
                  q.moveTo(w / 2 + s * 374, h - 5 + o);
                  q.lineTo(w / 2 + s * 50, h * 0.527 + o);
                }
                q.stroke();
              }
            }),
          ),
          side: T.DoubleSide,
        }),
      );
      pocket.castShadow = pocket.receiveShadow = true;
      E.add(pocket);
      pocket.rest = Float32Array.from(p.array);
      pocket.lift = Float32Array.from({ length: p.count }, (_, q) => {
        const t = 1 - ((q / (nu + 1)) | 0) / nv;
        return t * (1 - Math.pow(Math.abs(pocket.rest[q * 3] / 1.5), 6));
      });
    }
    flap = new Sheet(3, 1.2, 24, 34, ep({ map: liner }), ep({ map: cream, color: '#efdfc4' }));
    E.add(flap.o);
    const waxM = new T.MeshPhysicalMaterial({
      color: lin('#a01420'),
      roughness: 0.34,
      clearcoat: 0.8,
      clearcoatRoughness: 0.25,
      envMapIntensity: 0.9,
      emissive: lin('#ff3a10'),
      emissiveIntensity: 0,
      bumpMap: tex(
        canvas(256, 256, (g, w) => {
          g.fillStyle = '#777';
          g.fillRect(0, 0, w, w);
          g.translate(128, 128);
          g.strokeStyle = '#fff';
          g.lineCap = 'round';
          g.save();
          g.rotate(0.62);
          g.fillStyle = '#ddd';
          g.beginPath();
          g.moveTo(0, 34);
          g.bezierCurveTo(-34, 8, -26, -48, 6, -72);
          g.bezierCurveTo(28, -40, 30, 6, 0, 34);
          g.fill();
          g.strokeStyle = '#555';
          g.lineWidth = 4;
          g.beginPath();
          g.moveTo(0, 40);
          g.quadraticCurveTo(-4, -10, 5, -58);
          for (const y of [-34, -16, 2]) {
            g.moveTo(0, y + 12);
            g.lineTo(-19, y - 3);
            g.moveTo(0, y + 12);
            g.lineTo(20, y - 3);
          }
          g.stroke();
          g.strokeStyle = '#fff';
          g.lineWidth = 7;
          g.beginPath();
          g.moveTo(0, 34);
          g.lineTo(-3, 68);
          g.stroke();
          g.restore();
          g.lineWidth = 5;
          g.beginPath();
          g.arc(0, 0, 80, 0, 7);
          g.stroke();
        }),
        false,
      ),
      bumpScale: 0,
    });
    const disc = (up) => {
      const nr = 16,
        na = 64,
        v = [],
        uv = [],
        ix = [];
      for (let r = 0; r <= nr; r++)
        for (let a = 0; a <= na; a++) {
          v.push(0, 0, 0);
          uv.push(0, 0);
        }
      for (let r = 0; r < nr; r++)
        for (let a = 0; a < na; a++) {
          const A = ((a + 0.5) / na) * 2 * PI,
            q = (r + 0.5) / nr,
            y = q * Math.sin(A),
            x = q * Math.cos(A),
            zig = 0.09 * Math.sin(x * 9 + 1) + 0.05 * Math.sin(x * 21);
          if (y > zig != up) continue;
          const o = r * (na + 1) + a;
          ix.push(o, o + na + 1, o + 1, o + 1, o + na + 1, o + na + 2);
        }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.setIndex(ix);
      const m = new T.Mesh(g, waxM);
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      m.nr = nr;
      m.na = na;
      return m;
    };
    waxU = disc(true);
    waxD = disc(false);
    {
      const a = waxU.geometry,
        b = waxD.geometry;
      waxN = new T.BufferGeometry();
      waxN.setAttribute('position', a.attributes.position);
      waxN.setIndex([...a.index.array, ...b.index.array]);
      waxN.computeVertexNormals();
      for (const g of [a, b]) g.setAttribute('normal', waxN.attributes.normal);
    }
    E.add(waxU, waxD);
    // brass seal with a turned wooden handle, and a little melting spoon
    {
      sealT = new T.Group();
      const lat = (a, m) => {
        const q = new T.Mesh(
          new T.LatheGeometry(
            a.map((p) => new T.Vector2(p[0], p[1])),
            40,
          ),
          m,
        );
        q.rotation.x = PI / 2;
        q.castShadow = true;
        sealT.add(q);
      };
      lat(
        [
          [0, 0],
          [0.29, 0],
          [0.31, 0.03],
          [0.31, 0.13],
          [0.2, 0.2],
          [0.13, 0.28],
          [0.13, 0.36],
          [0, 0.36],
        ],
        brass,
      );
      lat(
        [
          [0.13, 0.36],
          [0.17, 0.42],
          [0.12, 0.55],
          [0.17, 0.8],
          [0.25, 1.05],
          [0.24, 1.25],
          [0.13, 1.38],
          [0, 1.4],
        ],
        std({ color: '#5a1a16', roughness: 0.32 }),
      );
      E.add(sealT);
      spoon = new T.Group();
      const cop = std({ color: '#c8743c', metalness: 1, roughness: 0.32, side: T.DoubleSide });
      const bowl = new T.Mesh(new T.SphereGeometry(0.27, 28, 14, 0, 2 * PI, PI / 2, PI / 2), cop);
      bowl.rotation.x = PI / 2;
      bowl.castShadow = true;
      const pool = new T.Mesh(
        new T.CircleGeometry(0.24, 28),
        std({ color: '#b3131c', roughness: 0.15, emissive: '#ff2a08', emissiveIntensity: 0.25 }),
      );
      pool.position.z = -0.03;
      const hd = new T.Mesh(
        new T.CylinderGeometry(0.045, 0.06, 1.5, 12),
        std({ color: '#4a2614', roughness: 0.5 }),
      );
      hd.rotation.z = PI / 2;
      hd.position.set(1, 0, 0.02);
      hd.castShadow = true;
      spoon.add(bowl, pool, hd);
      E.add(spoon);
      stream = new T.Mesh(new T.CylinderGeometry(0.03, 0.045, 1, 10), waxM);
      stream.rotation.x = PI / 2;
      E.add(stream);
    }
    {
      clampG = new T.Group();
      const et = tex(
        canvas(1296, 128, (g, w, h) => {
          const q = g.createLinearGradient(0, 0, 0, h);
          q.addColorStop(0, '#c08a38');
          q.addColorStop(0.4, '#e0b45c');
          q.addColorStop(1, '#8d5d20');
          g.fillStyle = q;
          g.fillRect(0, 0, w, h);
          for (let k = 0; k < 900; k++) {
            g.fillStyle = `rgba(${rnd() < 0.5 ? '60,32,8' : '255,226,150'},${rnd() * 0.1})`;
            g.fillRect(rnd() * w, rnd() * h, 40 + rnd() * 160, 1);
          }
          for (const [o, c] of [
            [1.5, '#ffe6a0aa'],
            [0, '#4d2c0cdd'],
          ]) {
            g.strokeStyle = c;
            g.lineWidth = 2.4;
            g.strokeRect(26, 20 + o, w - 52, h - 40);
            for (const s of [-1, 1])
              for (let k = 0; k < 9; k++) {
                const x = w / 2 + s * (190 + k * 44),
                  y = h / 2 + o;
                g.beginPath();
                g.moveTo(x - s * 22, y);
                g.quadraticCurveTo(x, y - 26, x + s * 22, y);
                g.quadraticCurveTo(x, y + 26, x - s * 22, y);
                g.stroke();
                g.beginPath();
                g.arc(x + s * 22, y, 2.5, 0, 7);
                g.stroke();
              }
          }
        }),
      );
      et.repeat.set(1 / 3.34, 1 / 0.42);
      et.offset.set(0.5, 0.5);
      const bm = std({ map: et, metalness: 0.85, roughness: 0.36, envMapIntensity: 1.7 });
      const s = new T.Shape(),
        W = 1.62,
        h = 0.16,
        r = 0.09;
      s.moveTo(-W + r, -h);
      s.lineTo(W - r, -h);
      s.absarc(W - r, -h + r, r, -PI / 2, 0);
      s.lineTo(W, h - r);
      s.absarc(W - r, h - r, r, 0, PI / 2);
      s.lineTo(-W + r, h);
      s.absarc(-W + r, h - r, r, PI / 2, PI);
      s.lineTo(-W, -h + r);
      s.absarc(-W + r, -h + r, r, PI, 1.5 * PI);
      const bar = new T.Mesh(
        new T.ExtrudeGeometry(s, {
          depth: 0.05,
          bevelEnabled: true,
          bevelSize: 0.025,
          bevelThickness: 0.025,
          bevelSegments: 4,
        }),
        bm,
      );
      bar.castShadow = bar.receiveShadow = true;
      clampG.add(bar);
      knob = new T.Group();
      const kn = new T.CylinderGeometry(0.34, 0.36, 0.16, 96, 1),
        kp = kn.attributes.position;
      for (let q = 0; q < kp.count; q++) {
        const x = kp.getX(q),
          z = kp.getZ(q),
          rr = Math.hypot(x, z);
        if (rr > 0.2) {
          const k = 1 + 0.035 * Math.cos(Math.atan2(z, x) * 24);
          kp.setX(q, x * k);
          kp.setZ(q, z * k);
        }
      }
      kn.computeVertexNormals();
      const kk = new T.Mesh(kn, brass);
      kk.rotation.x = PI / 2;
      kk.castShadow = true;
      const wing = new T.Mesh(
        new T.LatheGeometry(
          Array.from(
            { length: 13 },
            (_, k) =>
              new T.Vector2(
                0.075 *
                  Math.sqrt(Math.max(0, 1 - Math.pow(k / 6 - 1, 4))) *
                  (1 + 0.5 * Math.pow(k / 6 - 1, 2)),
                (k / 6 - 1) * 0.29,
              ),
          ),
          16,
        ),
        brass,
      );
      wing.position.z = 0.15;
      wing.castShadow = true;
      const pt = new T.Mesh(new T.SphereGeometry(0.03, 10, 8), std({ color: '#8e1b22', roughness: 0.3 }));
      pt.position.set(0, 0.25, 0.085);
      const rm = std({ color: '#8a5a20', metalness: 1, roughness: 0.4, envMapIntensity: 1.3 });
      for (const q of [0.27, 0.2]) {
        const m = new T.Mesh(new T.TorusGeometry(q, 0.012, 8, 48), rm);
        m.position.z = 0.08;
        knob.add(m);
      }
      knob.add(kk, wing, pt);
      knob.position.z = 0.15;
      clampG.add(knob);
      E.add(clampG);
    }
    const sg = new T.PlaneGeometry(0.56, 0.683),
      sm = STAMPS.map((f) =>
        std({
          color: '#ddd3c6',
          map: tex(f()),
          roughness: 0.8,
          alphaTest: 0.5,
          side: T.DoubleSide,
          envMapIntensity: 0.4,
        }),
      );
    stampM = new T.Mesh(sg, sm[0]);
    stampM.receiveShadow = true;
    E.add(stampM);
    sheet = sm.map((m, k) => {
      const q = new T.Mesh(sg, m);
      q.castShadow = q.receiveShadow = true;
      scene.add(q);
      return Object.assign(q, {
        hx: (k - 2) * 0.69,
        hr: [0.07, -0.05, 0.03, -0.07, 0.05][k],
        px: 0,
        py: -6,
        pz: 0.03,
        pr: 0,
      });
    });
    // tray of small things
    tray = new T.Group();
    {
      const m = std({ color: '#6d3d1e', roughness: 0.55 }),
        bx = (w, h, d, x, y, z, mm = m) => {
          const q = new T.Mesh(new T.BoxGeometry(w, h, d), mm);
          q.position.set(x, y, z);
          q.castShadow = q.receiveShadow = true;
          tray.add(q);
        };
      bx(3.74, 1.06, 0.03, 0, 0, 0.0, std({ color: '#1d2c44', roughness: 1 }));
      bx(3.86, 0.08, 0.17, 0, 0.55, 0.07);
      bx(3.86, 0.08, 0.17, 0, -0.55, 0.07);
      bx(0.08, 1.1, 0.17, -1.9, 0, 0.07);
      bx(0.08, 1.1, 0.17, 1.9, 0, 0.07);
    }
    L.add(tray);
    blank = samplePhoto();
    G = gifts();
    const pg = new Sheet(
      0.86,
      1.0,
      8,
      8,
      std({
        map: tex(opts.photo ? printOf(opts.photo) : printOf(blank, 'tap to add yours')),
        roughness: 0.45,
      }),
      std({ roughness: 0.9 }),
    );
    {
      const t = tex(printBack(opts.photoBack ?? ''));
      t.wrapS = T.RepeatWrapping;
      t.repeat.x = -1;
      t.offset.x = 1;
      pg.b.material.map = t;
      for (let q = 0; q < pg.p.count; q++) {
        const x = pg.p.getX(q),
          y = pg.p.getY(q);
        pg.p.setZ(q, 0.03 + 0.05 * x * x + 0.03 * y * y + 0.02 * x * y);
      }
      pg.done();
    }
    photo = pg;
    G.photo = pg.o;
    const snds = {
      photo: 'photo',
      flower: 'pine',
      band: 'orange',
      feather: 'pine',
      monkey: 'photoflip',
      tape: 'wood',
    };
    GIFTS.forEach((n, k) => {
      const o = G[n],
        w = new T.Group();
      w.add(o);
      L.add(w);
      const sc = { photo: 0.62, flower: 0.8, band: 0.86, feather: 0.8, monkey: 0.66, tape: 0.62 }[n];
      items.push({
        n,
        w,
        o,
        hx: -1.55 + k * 0.62,
        hy: 0,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        tx: 0,
        ty: 0,
        rot: [0.1, -0.15, 0.3, -0.2, 0.1, -0.08][k],
        r: 0,
        vr: 0,
        j: 0,
        vj: 0,
        on: false,
        s: sc,
        ss: sc,
        turn: 0,
        tt: 0,
        snd: snds[n],
      });
    });
    // the desk itself, and dust turning in the lamplight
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
        p = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) {
        p[k * 3] = (rnd() - 0.5) * 12;
        p[k * 3 + 1] = (rnd() - 0.5) * 9;
        p[k * 3 + 2] = 0.8 + rnd() * 3;
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(p, 3));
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
    start();
    scene.traverse((o) => {
      for (const m of [].concat(o.material || []))
        for (const k of ['map', 'normalMap', 'bumpMap']) if (m[k]) R.initTexture(m[k]);
    });
    await compileScene(R, scene, cam);
    if (life.dead) return;
    R.compile(scene, cam);
    R.shadowMap.needsUpdate = true;
    ready = true;
    Sound.prepare();
    on.ready();
    life.run(loop);
    // the other two papers are only needed by someone choosing one
    if (opts.mode == 'pack') for (const n of [0, 1, 2]) paperOf(n).catch(() => {});
  })().catch((e) => {
    if (!life.dead) on.error(e);
  });
  function drawPage() {
    const [a, b] = pageMaps(paper.img, inkC),
      f = page.f.material,
      k = page.b.material;
    f.map?.dispose();
    k.map?.dispose();
    f.map = tex(a);
    k.map = tex(b);
    f.normalMap = k.normalMap = paper.n;
    f.needsUpdate = k.needsUpdate = true;
    page.f.customDepthMaterial.map = f.map;
    page.f.customDepthMaterial.needsUpdate = true;
    still = 0;
  }
  async function setPaper(n) {
    if (n == paperN && paper) return;
    paperN = n;
    const p = await paperOf(n);
    if (life.dead || paperN != n) return;
    paper = p;
    drawPage();
    Sound.play('fold2', 0.6);
    S.fb.v += 2.2;
    S.ft.v += 1.7;
    S.bobz.v += 1;
    idle = 0;
  }
  function setPhoto(img, back) {
    mine = !!img;
    const f = photo.f.material,
      b = photo.b.material;
    f.map?.dispose();
    f.map = tex(img ? printOf(img) : printOf(blank, 'tap to add yours'));
    f.needsUpdate = true;
    const old = b.map;
    b.map = tex(printBack(back ?? ''));
    b.map.wrapS = T.RepeatWrapping;
    b.map.repeat.x = -1;
    b.map.offset.x = 1;
    b.needsUpdate = true;
    old?.dispose();
    const o = items[0];
    if (img && !o.on) {
      o.on = true;
      o.tx = -0.35;
      o.ty = 0;
      o.vj += 7;
      Sound.play('photo', 0.7);
    } else if (!img) o.on = false;
    idle = 0;
    still = 0;
    say(true);
  }
  function setAddress(name) {
    const m = addr.material;
    m.map?.dispose();
    m.map = tex(address(name));
    m.needsUpdate = true;
    still = 0;
  }
  // ---- shaping the paper every frame
  const fold = (f) => (f > 1 ? 2 - f : f < 0 ? -f * 0.6 : f);
  let pageKey = '',
    flapKey = '';
  function shapePage() {
    const key = [S.fb.x, S.fb.v, S.ft.x, S.ft.v, S.bulk.x, press, lag, held?.s.k == 'ft' ? 1 : 0]
      .map((n) => n.toFixed(4))
      .join();
    if (key == pageKey) return;
    pageKey = key;
    const p = page.p,
      nu = page.nu,
      nv = page.nv,
      half = TH / 2,
      ds = PH / nv,
      mid = nv / 2,
      fb = fold(S.fb.x),
      ft = fold(S.ft.x),
      kb = clamp(-S.fb.v * 0.1, -0.7, 0.7),
      kt = clamp(-S.ft.v * 0.1, -0.7, 0.7);
    for (let c = 0; c <= nu; c++) {
      const u = c / nu - 0.5,
        x = u * PW,
        pr = smooth(-0.12, 0.12, press * 1.3 - 0.15 - (u + 0.5));
      for (const d of [-1, 1]) {
        const f0 = d < 0 ? fb : ft,
          kk = d < 0 ? kb : kt,
          mv = Math.sin(PI * clamp(f0)),
          f = clamp(f0 + (d < 0 || held?.s.k == 'ft' ? lag : 0) * u * mv * 0.34, 0, 1.02);
        const A = PI * f * lerp(0.94, 0.997, pr),
          w0 = (d < 0 ? 0.07 : 0.15) + S.bulk.x * 0.5,
          w = lerp(w0 + 0.16, w0, pr) + 0.62 * mv,
          cu = kk + 0.55 * mv * (1 - f0 * 0.4),
          a = half - w * 0.35;
        let y = 0,
          z = 0;
        for (let q = 1; q <= mid; q++) {
          const s = q * ds,
            ph = A * smooth(a, a + w, s) - cu * Math.pow(clamp((s - half) / TH), 1.4);
          y += Math.cos(ph) * ds;
          z += Math.sin(ph) * ds;
          const r = mid - d * q;
          p.setXYZ(
            r * (nu + 1) + c,
            x,
            d * y,
            Math.max(0, z) +
              0.012 * Math.sin(u * 7 + s * 3) * (1 - clamp(f0 * 4)) +
              0.03 * Math.pow(Math.abs(u) * 2, 4) * (1 - clamp(f0 * 3)),
          );
        }
      }
      p.setXYZ(mid * (nu + 1) + c, x, 0, 0);
    }
    page.done();
  }
  const GAPE = 0.34;
  let gapeKey = -1;
  function shapePocket() {
    const u = clamp(S.tuck.x),
      g = S.env.x < 0.5 ? smooth(0, 0.12, u) * (1 - smooth(0.8, 1, u)) + 0.12 * smooth(0.7, 1, u) : 0;
    pocket.gape = g;
    if (Math.abs(g - gapeKey) < 1e-4) return;
    gapeKey = g;
    const p = pocket.geometry.attributes.position;
    for (let q = 0; q < p.count; q++) p.setZ(q, pocket.rest[q * 3 + 2] + GAPE * g * pocket.lift[q]);
    p.needsUpdate = true;
    pocket.geometry.computeVertexNormals();
  }
  let tipPos = V(0, 0, 0),
    tipAng = 0;
  function shapeFlap() {
    const key = S.flap.x.toFixed(4) + S.flap.v.toFixed(3);
    if (key == flapKey) return;
    flapKey = key;
    const p = flap.p,
      nu = flap.nu,
      nv = flap.nv,
      f = fold(S.flap.x),
      mv = Math.sin(PI * clamp(f)),
      A = PI * (1 - f) * 0.992,
      w = 0.23 + 0.38 * mv,
      cu = clamp(S.flap.v * 0.12, -0.8, 0.8) + 0.35 * mv,
      ds = flap.h / nv;
    let y = 0,
      z = 0;
    for (let r = 0; r <= nv; r++) {
      const s = r * ds,
        t = s / flap.h,
        ph = A * smooth(0, w, s) + cu * Math.pow(t, 1.5) * (f > 0.5 ? -1 : 1) * 0.6;
      if (r) {
        y += Math.cos(ph) * ds;
        z += Math.sin(ph) * ds;
      }
      const hw =
        1.5 * Math.min(1, Math.pow(clamp((1 - t) / 0.87), 0.8)) +
        0.13 * Math.sqrt(clamp(t * 3) * clamp((1 - t) * 9));
      for (let c = 0; c <= nu; c++) {
        const u = c / nu - 0.5,
          R0 = nv - r;
        p.setXYZ(
          R0 * (nu + 1) + c,
          u * 2 * Math.min(hw, 1.5),
          0.95 + y,
          Math.max(0.016, lerp(0.07, 0.018, f) + z),
        );
      }
      if (Math.abs(s - 1.02) < ds * 0.6) {
        tipPos.set(0, 0.95 + y, 0.05 + z);
        tipAng = ph;
      }
    }
    flap.done();
  }
  let waxKey = '';
  function shapeWax() {
    const r0 = 0.13 + 0.3 * S.wax.x,
      p = pressed,
      sq = S.sq.x,
      key = [r0, p, sq].map((n) => n.toFixed(3)).join();
    if (key == waxKey) return;
    waxKey = key;
    for (const m of [waxU, waxD]) {
      const q = m.geometry.attributes.position,
        uv = m.geometry.attributes.uv;
      for (let r = 0; r <= m.nr; r++)
        for (let a = 0; a <= m.na; a++) {
          const A = (a / m.na) * 2 * PI,
            t = r / m.nr,
            edge =
              1 +
              (0.09 * Math.sin(A * 3 + 1) + 0.06 * Math.sin(A * 5 + 2) + 0.03 * Math.sin(A * 9)) *
                smooth(0.5, 1, t),
            R1 = (r0 * (1 + 0.2 * p) + sq * 0.05) * edge,
            dome = 0.17 * S.wax.x * Math.sqrt(1 - t * t * 0.97) * (1 + sq * 0.35) + 0.012,
            inR = 0.3 / (r0 * 1.2),
            flat = t < inR ? 0.055 : 0.055 + 0.075 * Math.sin(PI * clamp((t - inR) / (1 - inR))) * 1.1,
            h = lerp(dome, flat * (1 - smooth(0.93, 1, t) * 0.8), p),
            o = r * (m.na + 1) + a;
          q.setXYZ(o, t * R1 * Math.cos(A), t * R1 * Math.sin(A), h);
          uv.setXY(o, 0.5 + (t * R1 * Math.cos(A)) / 0.66, 0.5 + (t * R1 * Math.sin(A)) / 0.66);
        }
      q.needsUpdate = uv.needsUpdate = true;
    }
    waxN.computeVertexNormals();
    {
      const n = waxN.attributes.normal,
        k = waxU.na;
      for (let r = 0; r <= waxU.nr; r++) {
        const a = r * (k + 1),
          b = a + k,
          x = n.getX(a) + n.getX(b),
          y = n.getY(a) + n.getY(b),
          z = n.getZ(a) + n.getZ(b),
          l = Math.hypot(x, y, z) || 1;
        for (const q of [a, b]) n.setXYZ(q, x / l, y / l, z / l);
      }
      for (let q = 0; q <= k; q++) n.setXYZ(q, 0, 0, 1);
      n.needsUpdate = true;
    }
    waxU.material.bumpScale = p * 0.035;
  }
  // ---- flow
  function start(keep) {
    const m = (mode = opts.mode);
    i = 0;
    lock = 0;
    idle = 0;
    cracked = false;
    held = null;
    done = false;
    S.heat.x = 0;
    if (m == 'pack') {
      press = 0;
      pressed = 0;
      stamp = null;
      if (!keep) place(opts.items ?? []);
      set({
        fb: 0,
        ft: 0,
        tuck: 0,
        flap: 1,
        env: 1,
        clamp: 0,
        clampOn: 0,
        flip: 0,
        post: 0,
        row: 0,
        drop: 0,
        tray: 0,
        wax: 0,
        sq: 0,
        seal: 0,
        sealOn: 0,
        spoon: 0,
        pour: 0,
        bulk: 0,
      });
      for (const o of items) {
        if (!o.on) {
          o.x = o.hx;
          o.y = -3.02;
          o.s = o.ss;
          o.r = o.rot;
        }
        o.turn = o.tt = 0;
        o.lift = 0;
      }
    } else {
      press = 1;
      pressed = 1;
      stamp = { n: 0, x: 0.98, y: 0.45, r: -0.07, ...opts.stamp };
      if (!keep) place(opts.items ?? []);
      dir = 1;
      set({
        fb: 1,
        ft: 1,
        tuck: 1,
        flap: 0,
        env: 0,
        clamp: 1,
        clampOn: 1,
        flip: 1,
        post: 0,
        tray: 1,
        wax: 0.8,
        sq: 0,
        seal: 0,
        sealOn: 0,
        spoon: 0,
        pour: 0,
        bulk: 0,
      });
      S.drop.x = 1;
      S.drop.t = 0;
      S.drop.v = 0;
      for (const o of items) {
        o.s = o.on ? 1 : o.ss;
        o.tt = o.turn = 0;
      }
      life.later(
        () => {
          Sound.play('land', 0.9);
          S.bobz.v = 2.2;
          S.tilt.v = 0.5;
          puff(20);
        },
        calm ? 0 : 330,
      );
    }
    const v = view();
    set({ cx: v[0], cy: v[1], ch: v[2], cw: v[3] });
    tools();
    say(true);
  }
  function place(list) {
    for (const o of items) {
      const p = list.find((q) => q.id == o.n);
      o.on = !!p;
      if (p) {
        o.x = o.tx = clamp(p.x, -0.95, 0.95);
        o.y = o.ty = clamp(p.y, -0.3, 0.3);
        o.r = o.rot = p.r;
        o.s = 1;
      }
    }
  }
  function view() {
    const s = step()?.k;
    if (mode == 'pack') {
      if (s == 'ft') return [0, 1.05, 4.6, 3.4];
      if (s == 'press') return [0, 0.55, 3.4, 3.3];
      if (s == 'fb') return [0, -0.42, 6.3, 4.05];
      if (s == 'tuck') return [0, -0.55, 5, 3.6];
      if (s == 'flap') return [0, -1.55, 4, 3.7];
    } else {
      if (!s) return [0, 0.6, 4.35, 2.95];
      if (s == 'ft' || s == 'fb') return [0, 0.6, 4.6, 3.2];
      if (s == 'tuck') return [0, -0.55, 5, 3.6];
      if (s == 'flap') return [0, -1.45, 3.9, 3.6];
    }
    return s == 'stamp' ? [0, -2.25, 3.9, 3.7] : [0, -1.85, 3.5, 3.7];
  }
  const tools = () =>
    on.step({
      key: step()?.k ?? null,
      index: Math.min(i, (mode == 'pack' ? PACK : OPEN).length),
      total: (mode == 'pack' ? PACK : OPEN).length,
      done,
    });
  let told = '',
    shown = false;
  const tell = (text, visible) => {
      if (text == told && visible == shown) return;
      told = text;
      shown = visible;
      on.say(text, visible);
    },
    hush = () => tell(told, false);
  function say(now) {
    const s = step();
    tell(
      s
        ? s.h
        : done
          ? (coarse ? 'Double-tap' : 'Double-click') +
            ' the letter' +
            (mine ? ' or photo' : '') +
            ' to see it up close'
          : '',
      !!(now && (s || done)),
    );
  }
  const changed = () =>
    on.change?.({
      items: items
        .filter((o) => o.on)
        .map((o) => ({ id: o.n, x: +o.tx.toFixed(3), y: +o.ty.toFixed(3), r: +o.rot.toFixed(3) })),
      stamp,
    });
  const buzz = (n) => {
      try {
        navigator.vibrate?.(n);
      } catch {}
    },
    puff = (n) => buzz(n);
  const NOTE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  function reward() {
    // each finished step: its own sound, then a soft water drop a note higher than the last, and a wobble
    const n = NOTE[Math.min(i, 10)];
    Sound.play('drop' + (1 + (drops++ % 3)), 0.26, Math.pow(2, (n - 9) / 12), 0, 0.09);
    S.bobz.v += 0.9;
    S.tilt.v += (i % 2 ? 1 : -1) * 0.32;
    puff(14);
  }
  function next() {
    const s = step();
    if (!s) return;
    reward();
    idle = 0;
    lock = time + 0.28;
    if (s.k == 'post') {
      lock = time + 9;
      i = 99;
      hush();
      tools();
      life.later(() => on.posted?.(), calm ? 200 : 1150);
      return;
    }
    i++;
    const n = step()?.k;
    if (s.k == 'fb' && mode == 'pack') S.tray.t = 1;
    if (n == 'wax') S.spoon.t = 1;
    if (n == 'seal') {
      S.spoon.t = 0;
      S.sealOn.t = 1;
    }
    if (n == 'clamp' && mode == 'pack') {
      life.later(
        () => {
          if (step()?.k == 'clamp') S.clampOn.t = 1;
        },
        calm ? 0 : 620,
      );
      life.later(() => Sound.play('metal', 0.5), 860);
    }
    if (s.k == 'clamp' && mode == 'open') S.clampOn.t = 0;
    if (!n) {
      done = true;
      Sound.play('unfold', 0.5, 1, 0, 0.1);
      items
        .filter((o) => o.on)
        .forEach((o, k) =>
          life.later(
            () => {
              o.vj += 7;
              o.vz += 1.8;
              o.vr += (k % 2 ? 1 : -1) * 2;
              Sound.play(o.snd, 0.55, 1, o.x * 0.4);
            },
            260 + k * 210,
          ),
        );
      on.done?.();
    }
    tools();
    say(false);
    if (done) life.later(() => say(true), 900);
  }
  function finish() {
    const s = step();
    if (!s) return;
    if (s.to != null) {
      S[s.k].t = s.to;
    }
    if (s.crack) crack();
    if (s.k == 'press') press = 1;
    if (s.s) Sound.play(s.s, s.k == 'clamp' ? 0.8 : 0.75);
    if (s.k == 'fb' || s.k == 'ft') Sound.play('pat', 0.45, 1, 0, 0.16);
    if (s.k == 'press') Sound.play('pat', 0.7, 0.85);
    if (s.k == 'wax') Sound.play('plop', 0.4, 0.8);
    if (s.k == 'seal') {
      pressed = 1;
      S.sq.v = 9;
      S.heat.t = 0;
      S.seal.t = 1;
      life.later(
        () => {
          Sound.play('waxlift', 0.6);
          S.sealOn.t = 0;
          S.seal.t = 0;
          S.sq.v = -7;
        },
        calm ? 0 : 520,
      );
    }
    next();
  }
  function crack() {
    if (cracked) return;
    cracked = true;
    Sound.play('waxcrack', 0.95);
    S.bobz.v += 2;
    S.tilt.v -= 0.7;
    puff([12, 18, 26]);
  }
  // ---- hands
  const ray = new T.Raycaster(),
    pl = new T.Plane(V(0, 0, 1), 0),
    mp = new T.Vector2(),
    hit = V(0, 0, 0);
  function world(e, z = 0.1) {
    const r = cv.getBoundingClientRect();
    mp.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    ray.setFromCamera(mp, cam);
    pl.constant = -z;
    ray.ray.intersectPlane(pl, hit);
    return [hit.x, hit.y];
  }
  const itemAt = (x, y) => {
    if (!((mode == 'pack' && i == 0) || done)) return null;
    y -= 0.6;
    let b = null,
      m = 0.42;
    for (const o of items) {
      if (done && !o.on) continue;
      const d = Math.hypot(o.x - x, o.y - y) * (o.on ? 0.85 : 1);
      if (d < m) {
        m = d;
        b = o;
      }
    }
    return b;
  };
  life.on(cv, 'pointerdown', (e) => {
    Sound.wake();
    on.touch?.();
    if (held || !ready || paused) return;
    const [x, y] = world(e),
      it = itemAt(x, y);
    idle = 0;
    if (it) {
      const [gx, gy] = world(e, 0.35);
      held = {
        id: e.pointerId,
        it,
        s: {},
        x0: gx,
        y0: gy,
        dx: it.x - gx,
        dy: it.y + 0.6 - gy,
        t: time,
        far: 0,
      };
      it.tx = it.x;
      it.ty = it.y;
      Sound.play(it.snd, 0.5, 1.05, x * 0.3);
      puff(8);
    } else {
      const s = step();
      if (!s || time < lock) return;
      held = {
        id: e.pointerId,
        s,
        x0: x,
        y0: y,
        lx: x,
        ly: y,
        t0: S[s.k]?.t ?? 0,
        sp: 0,
        acc: 0,
        a: null,
        tick: Math.round(S.clamp.t * 18),
        pl: clamp((x + 1.25) / 2.5),
      };
      lag = clamp(x / 1.35, -1, 1) * (s.k == 'fb' || s.k == 'ft' ? 1 : 0);
      if (s.k == 'wax') {
        held.snd = Sound.hold('waxbed', 0.75);
        S.pour.t = 1;
        S.heat.t = 1;
        S.heat.x = Math.max(S.heat.x, 0.6);
      }
      if (s.k == 'stamp') {
        let b = 0;
        sheet.forEach((q, k) => {
          if (Math.hypot(q.px - x, q.py - y) < Math.hypot(sheet[b].px - x, sheet[b].py - y)) b = k;
        });
        if (Math.hypot(sheet[b].px - x, sheet[b].py - y) > 0.6) {
          held = null;
          say(true);
          return;
        }
        held.n = b;
        Sound.play('photo', 0.5);
        puff(8);
      }
    }
    try {
      cv.setPointerCapture(e.pointerId);
    } catch {}
    cv.classList.add('held');
    hush();
  });
  life.on(cv, 'pointermove', (e) => {
    if (!held || e.pointerId != held.id) return;
    idle = 0;
    const h = held,
      s = h.s;
    if (h.it) {
      const [x, y] = world(e, 0.35),
        o = h.it;
      h.far = Math.max(h.far, Math.hypot(x - h.x0, y - h.y0));
      o.tx = x + h.dx;
      o.ty = y + h.dy - 0.6;
      return;
    }
    const [x, y] = world(e),
      d = Math.hypot(x - h.lx, y - h.ly);
    h.lx = x;
    h.ly = y;
    h.sp = d;
    h.acc += d;
    const paper = ['fb', 'ft', 'press', 'tuck', 'flap', 'flip', 'post'].includes(s.k);
    if (paper && h.acc > 0.055) {
      h.acc = 0;
      Sound.grain(
        s.k == 'press' ? (Math.random() < 0.6 ? 'rub' : 'paperbed') : 'paperbed',
        clamp(0.1 + d * 2.1, 0, 0.62),
        s.k == 'flip' ? 0.8 : s.k == 'tuck' ? 0.9 : 1,
        clamp(x * 0.35, -0.6, 0.6),
      );
    }
    if (s.k == 'wax') return;
    if (s.k == 'stamp') {
      h.on = true;
      return;
    }
    if (s.k == 'press') {
      const q = clamp((x + 1.25) / 2.5);
      if (h.pl == null) h.pl = q;
      const go = Math.abs(q - h.pl);
      h.pl = q;
      press = clamp(press + go * 1.12);
      if (press >= 0.93) {
        finish();
        end();
      }
      return;
    }
    if (s.turn) {
      const a = Math.atan2(y - (-1.9 + 0.45), x);
      if (h.a != null) {
        let q = a - h.a;
        if (q > PI) q -= 2 * PI;
        if (q < -PI) q += 2 * PI;
        S.clamp.t = clamp(S.clamp.t - q / 6.6);
        const n = Math.round(S.clamp.t * 18);
        if (n != h.tick) {
          h.tick = n;
          Sound.play('tooth' + ((Math.random() * 6) | 0), 0.34 + 0.3 * S.clamp.t, 1.06 - 0.2 * S.clamp.t);
          S.bobz.v += 0.14;
          puff(7);
          if (s.to && S.clamp.t > 0.72 && !h.sq) {
            h.sq = 1;
            Sound.play('squeak', 0.32);
          }
        }
      }
      h.a = a;
      if (Math.abs(S.clamp.t - s.to) < 0.01) {
        finish();
        end();
      }
      return;
    }
    let m = s.side ? Math.abs(x - h.x0) / s.d : ((x - h.x0) * s.v[0] + (y - h.y0) * s.v[1]) / s.d;
    if (s.side && Math.abs(x - h.x0) < 0.3) dir = (x > h.x0 ? 1 : -1) * (s.to ? 1 : -1);
    m = clamp(m);
    if (s.crack && !cracked) {
      if (m > 0.34) crack();
      else m *= 0.2;
    }
    S[s.k].t = lerp(h.t0, s.to, m * 0.97);
  });
  function end(ev) {
    if (!held) return;
    const h = held,
      s = h.s;
    held = null;
    h.snd?.stop();
    cv.classList.remove('held');
    idle = 0;
    if (h.it) {
      const o = h.it;
      if (h.far < 0.08) {
        if (o.n == 'photo' && mode == 'pack' && !mine) {
          o.vj += 6;
          on.pickPhoto?.();
        } else if (o.n == 'photo' && o.on) {
          photoTap(o, ev?.timeStamp ?? performance.now());
        } else if (!o.on && mode == 'pack') {
          o.on = true;
          const k = items.filter((q) => q.on).length;
          o.tx = [-0.6, 0.6, 0, -0.3, 0.3, 0][k - 1];
          o.ty = [0.05, 0.12, -0.1, -0.2, 0.2, 0.1][k - 1];
          o.vj += 6;
          Sound.play(o.snd, 0.6);
          changed();
        } else {
          o.vj += 8;
          o.vr += (Math.random() - 0.5) * 6;
          Sound.play(o.snd, 0.6, 1 + Math.random() * 0.15);
        }
        return;
      }
      Sound.play(o.snd, 0.6, 0.95, o.x * 0.3);
      Sound.play('pat', 0.25);
      puff(10);
      if (mode == 'pack') {
        const was = o.on;
        o.on = Math.abs(o.tx) < 1.5 && o.ty > -2.2 && o.ty < 2.2;
        // the sender's photo is part of the letter, so it cannot be dropped back into the tray by accident; and the sample print never goes in
        if (o.n == 'photo') {
          if (mine && !o.on) {
            o.on = true;
            o.tx = -0.35;
            o.ty = 0;
            on.photoStays?.();
          } else if (!mine && o.on) {
            o.on = false;
            on.pickPhoto?.();
          }
        }
        if (o.on) {
          o.tx = clamp(o.tx, -0.95, 0.95);
          o.ty = clamp(o.ty, -0.3, 0.3);
        }
        if (o.on && !was)
          Sound.play('drop' + (1 + (drops++ % 3)), 0.2, 1 + items.filter((q) => q.on).length * 0.12, 0, 0.08);
        changed();
      } else {
        const c = cam.aspect > 1.15 ? 2 : S.cw.x / 2 + 0.2;
        o.tx = clamp(o.tx, -c, c);
        o.ty = clamp(o.ty, -2.4, 1.62);
      }
      o.vj += 5;
      return;
    }
    if (!step()) return;
    S.pour.t = 0;
    if (s.k == 'wax') {
      if (S.wax.t > 0.42) finish();
      else say(true);
      return;
    }
    if (s.k == 'stamp') {
      const lx = h.lx,
        ly = h.ly + 1.9;
      if (h.on && Math.abs(lx) < 1.3 && Math.abs(ly) < 0.75) {
        stamp = {
          n: h.n,
          x: clamp(lx, -1.18, 1.18),
          y: clamp(ly, -0.57, 0.57),
          r: clamp(-(h.vx || 0) * 2, -0.24, 0.24) || 0.05,
        };
        changed();
        finish();
      } else say(true);
      return;
    }
    if (s.k == 'press') {
      say(true);
      return;
    }
    if (s.turn) {
      if (Math.abs(S.clamp.t - s.to) < 0.12) finish();
      else say(true);
      return;
    }
    if (S[s.k] && step() === s) {
      const m = Math.abs(S[s.k].t - h.t0);
      if (m > 0.42) finish();
      else {
        S[s.k].t = h.t0;
        Sound.grain('paperbed', 0.25);
      }
    }
  }
  life.on(cv, 'pointerup', end);
  life.on(cv, 'pointercancel', end);
  // ---- time
  // Everything decorative lives outside the working area (x -2.2 to 2.2 beside it, y 2.75 above it) and never moves with the camera
  function arrange() {
    if (!D) return;
    const wide = cam.aspect > 1.15,
      at = (g, x, y, s, v = true) => {
        g.position.set(x, y, 0);
        g.scale.setScalar(s);
        g.visible = v;
      };
    at(D.L, wide ? -5.05 : -2.25, wide ? 3.55 : 4.42, wide ? 1 : 0.72);
    at(D.R, wide ? 4.75 : 2.3, wide ? 3.7 : 4.32, wide ? 1 : 0.76);
    at(D.LX, -4.75, 3.35, 1, wide);
    at(D.RX, 4.8, 3.55, 1, wide);
  }
  function size() {
    const [w, h] = life.size();
    R.setSize(w, h, false);
    cam.aspect = w / h;
    {
      const c = key.shadow.camera,
        x = w / h > 1.25 ? 7.2 : 4;
      c.left = -x;
      c.right = x;
      c.updateProjectionMatrix();
      still = 0;
    }
    arrange();
    cam.updateProjectionMatrix();
  }
  life.onResize(() => ready && size());
  function advance(dt) {
    time += dt;
    idle += dt;
    const s = step();
    if (held?.s.k == 'wax') {
      S.wax.t = clamp(S.wax.t + dt / 1.7);
      held.snd.set(0.85 + S.wax.t * 0.5);
      if (Math.random() < dt * 9) S.sq.v += (Math.random() - 0.4) * 3;
    }
    for (const k in S) {
      const q = S[k],
        n = Math.max(1, Math.ceil(dt / 0.008)),
        h = dt / n,
        fast = held && held.s.k == k,
        K = fast ? q.k * 3.4 : q.k,
        C = fast ? q.c * 2.3 : calm ? 2 * Math.sqrt(q.k) : q.c;
      let off = 0;
      if (
        !calm &&
        !held &&
        s &&
        s.k == k &&
        s.to != null &&
        !s.crack &&
        !s.turn &&
        idle > 2.6 &&
        idle < NUDGE &&
        k != 'seal' &&
        k != 'post'
      )
        off = (s.to > q.t ? 1 : -1) * 0.055 * Math.max(0, Math.sin((idle - 2.6) * 2.4));
      for (let j = 0; j < n; j++) {
        q.v += (K * (q.t + off - q.x) - C * q.v) * h;
        q.x += q.v * h;
      }
    }
    if (!held && idle > (i == 0 && mode == 'pack' ? 1.2 : 2.4) && (s || done))
      tell(told, !(done && idle > 9));
    const folded = S.fb.t == 1 && S.ft.t == 1 && S.fb.x > 0.96 && S.ft.x > 0.96;
    S.env.t =
      mode == 'pack'
        ? s && ['fb', 'ft', 'press'].includes(s.k)
          ? 1
          : 0
        : !s || s.k == 'ft' || s.k == 'fb'
          ? 1
          : 0;
    S.bulk.t = items.some((o) => o.on) && !folded ? 0.3 : 0;
    if (mode == 'open' && S.fb.t == 0) S.bulk.t = 0;
    S.row.t = s?.k == 'stamp' ? 1 : 0;
    const v = view();
    S.cx.t = v[0];
    S.cy.t = v[1];
    S.ch.t = v[2];
    S.cw.t = v[3];
    for (const o of items) {
      const free = held?.it === o;
      if (!free && !o.on && mode == 'pack') {
        o.tx = o.hx;
        o.ty = -3.02 - 4 * S.tray.x;
      }
      const n = Math.max(1, Math.ceil(dt / 0.01)),
        h = dt / n,
        big = o.on || free ? 1 : o.ss;
      for (let j = 0; j < n; j++) {
        const K = free ? 420 : 130,
          C = free ? 30 : 14;
        o.vx += (K * (o.tx - o.x) - C * o.vx) * h;
        o.vy += (K * (o.ty - o.y) - C * o.vy) * h;
        o.x += o.vx * h;
        o.y += o.vy * h;
        o.vz += (150 * ((free ? 0.42 : 0) - o.z) - 11 * o.vz) * h;
        o.z = Math.max(-0.02, o.z + o.vz * h);
        o.vr += (70 * (o.rot - o.r) - 5.5 * o.vr) * h;
        o.r += o.vr * h;
        o.vj += (-260 * o.j - 9 * o.vj) * h;
        o.j += o.vj * h;
      }
      o.s += (big - o.s) * (1 - Math.exp(-dt * 10));
      o.turn += (o.tt - o.turn) * (1 - Math.exp(-dt * 9));
    }
    if (held?.s.k == 'stamp') {
      held.vx = (held.vx || 0) * 0.86 + (held.lx - (held.px ?? held.lx)) * 0.6;
      held.px = held.lx;
    }
  }
  function pose() {
    shapePage();
    shapeFlap();
    shapePocket();
    shapeWax();
    const s = step(),
      hid = S.fb.x > 0.93 && S.ft.x > 0.93;
    const tk = clamp(S.tuck.x),
      near = (1 - clamp(S.env.x)) * (mode == 'open' || hid ? 1 : 0);
    L.position.set(
      0,
      0.6 - 2.5 * S.tuck.x + 0.62 * near * (1 - S.tuck.x),
      lerp(0.02, 0.066, near) - 0.03 * smooth(0.8, 1, tk),
    );
    L.scale.set(1 - 0.03 * near, 1, lerp(1, 0.2, near));
    L.visible = !(S.tuck.x > 0.97 && S.flap.x < 0.06);
    for (const o of items) {
      o.w.visible = (mode == 'pack' ? o.on || S.tray.x < 0.98 : o.on) && !(hid && o.on);
      const hv = clamp(o.z / 0.42);
      o.w.position.set(o.x, o.y, 0.02 + o.z + 0.32 * Math.sin(PI * o.turn) + 0.16 * o.turn);
      o.w.rotation.set(
        clamp(-o.vy * 0.05, -0.5, 0.5),
        clamp(o.vx * 0.05, -0.5, 0.5) + PI * o.turn * (o.n == 'photo'),
        o.r,
      );
      const q = o.s * (1 + 0.05 * hv);
      o.w.scale.set(
        q * (1 + o.j * 0.35),
        q * (1 - o.j * 0.35),
        q * (o.on ? 1 - 0.55 * smooth(0.3, 0.9, S.fb.x) : 1),
      );
    }
    tray.position.set(0, -3.02 - 4 * S.tray.x, 0.0);
    tray.visible = mode == 'pack' && S.tray.x < 0.98;
    const ey = -1.9 - 5.2 * S.env.x;
    E.position.set(0, ey, 0);
    E.visible = S.env.x < 0.97;
    const wv = S.wax.x > 0.015,
      wy = -0.2;
    waxD.visible = wv;
    waxU.visible = wv;
    const zt = 0.222,
      gp = pocket.gape * GAPE;
    waxD.position.set(0, wy, zt + gp * 0.9);
    waxD.rotation.x = Math.atan(gp / 0.83);
    if (cracked || S.flap.x > 0.03) {
      const a = tipAng - PI;
      waxU.position.set(0, tipPos.y + 0.13 * Math.cos(tipAng) - 0, tipPos.z);
      waxU.rotation.x = a;
      waxU.position.y = tipPos.y;
      waxU.position.z = tipPos.z + 0.012;
      const c = Math.cos(a),
        q = Math.sin(a),
        dy = wy - (0.95 - 1.02 + 0.12);
      waxU.position.y += dy * c;
      waxU.position.z += dy * q;
      waxU.visible = wv && S.flap.x < 0.6;
    } else {
      waxU.position.set(0, wy, zt);
      waxU.rotation.x = 0;
    }
    waxU.material.emissiveIntensity = 0.2 * S.heat.x;
    {
      const on = S.sealOn.x,
        p = clamp(S.seal.x);
      sealT.visible = on > 0.02;
      const a = 1 - p;
      sealT.position.set(
        1.05 * a * a + 2.6 * (1 - on),
        wy + 1.15 * a + 1.6 * (1 - on),
        zt + 0.055 + 1.5 * a + 0.9 * (1 - on) * (1 + p),
      );
      sealT.rotation.set(-0.42 * a, 0.5 * a + 0.4 * (1 - on), 0);
      pressed = Math.max(pressed, s?.k == 'seal' ? smooth(0.86, 1, S.seal.x) : 0);
    }
    {
      const on = S.spoon.x,
        p = S.pour.x;
      spoon.visible = on > 0.02;
      spoon.position.set(
        0.34 + 2.6 * (1 - on),
        wy + 0.02 + 0.03 * Math.sin(time * 2),
        1.25 + 0.04 * Math.sin(time * 1.6),
      );
      spoon.rotation.set(0, -0.62 * p, -0.25);
      stream.visible = p > 0.08 && on > 0.5;
      const th = clamp(p) * (1 + 0.2 * Math.sin(time * 31));
      stream.scale.set(th, 1.02, th);
      stream.position.set(0.02 + 0.012 * Math.sin(time * 19), wy + 0.02, 0.72);
    }
    {
      const on = S.clampOn.x,
        q = S.clamp.x;
      clampG.visible = on > 0.02;
      clampG.position.set(0, 0.45 + 2.6 * (1 - on), lerp(0.47, 0.235, q) + 0.9 * (1 - on));
      clampG.rotation.set(0, 0, 0.05 * (1 - on));
      knob.rotation.z = -q * 6.6;
      knob.position.z = lerp(0.2, 0.13, q);
    }
    stampM.visible = !!stamp;
    if (stamp) {
      stampM.material = sheet[stamp.n].material;
      stampM.position.set(-stamp.x, stamp.y, -0.012);
      stampM.rotation.set(0, PI, -stamp.r);
    }
    const st = s?.k == 'stamp',
      row = S.row.x;
    sheet.forEach((q, k) => {
      q.visible = row > 0.02 && !(stamp && stamp.n == k);
      if (!q.visible) {
        q.px = q.hx;
        q.py = -6;
        return;
      }
      const h = st && held?.n == k && held.on,
        e = calm ? 1 : h ? 0.45 : 0.22,
        hop =
          st && !held ? 0.07 * Math.max(0, Math.sin(idle * 2.4 - k * 0.45)) * (idle > 1 && idle < NUDGE) : 0;
      q.px += ((h ? held.lx : q.hx) - q.px) * e;
      q.py += ((h ? held.ly : -3.45 - 2.4 * (1 - row)) - q.py) * e;
      q.pz += ((h ? 0.55 : 0.03 + hop) - q.pz) * e;
      q.pr += ((h ? clamp(-(held.vx || 0) * 3, -0.4, 0.4) : q.hr) - q.pr) * e;
      q.position.set(q.px, q.py, q.pz);
      q.rotation.set(h ? 0.18 : 0, 0, q.pr);
    });
    const fl = S.flip.x,
      arc = Math.sin(PI * clamp(fl));
    P.rotation.set(
      -0.35 * clamp(S.post.x) + S.tilt.x * 0.1,
      fl * PI * dir,
      S.tilt.x * 0.16 * (E.visible && S.env.x < 0.1 ? 1 : 0.25) + 0.12 * S.post.x,
    );
    P.position.set(
      0,
      7.6 * S.post.x * S.post.x,
      1.55 * arc +
        0.05 * clamp(fl) +
        Math.max(0, S.bobz.x * 0.35) +
        1.2 * Math.sin(PI * clamp(S.post.x)) +
        6 * S.drop.x,
    );
    // room
    const n = Math.sin(time * 7.3) + Math.sin(time * 11.9 + 2) + Math.sin(time * 3.1),
      A = Sound.amb;
    fire.intensity = (A == 'fire' ? 1.5 : 0.95) + n * (A == 'fire' ? 0.13 : 0.05);
    win.intensity = A == 'rain' || A == 'ocean' ? 0.5 : 0.26;
    if (D.RX.visible) {
      const [a, b] = D.RX.flame;
      a.scale.set(0.24 + n * 0.012, 0.42 + n * 0.03, 1);
      b.material.opacity = 0.8 + n * 0.07;
    }
    if (!calm) {
      const p = dust.geometry.attributes.position;
      for (let k = 0; k < p.count; k++) {
        let y = p.getY(k) - 0.0011 * (1 + (k % 3) * 0.5),
          x = p.getX(k) + 0.0016 * Math.sin(time * 0.6 + k);
        if (y < -4.8) y = 4.8;
        p.setXY(k, x, y);
      }
      p.needsUpdate = true;
    }
    // camera: keep the working area between the two rows of controls
    const H = life.size()[1],
      { top, bottom: bot } = insets,
      use = (H - top - bot) / H,
      tan = Math.tan((cam.fov * PI) / 360),
      ds = Math.max(S.ch.x / (2 * tan * use), S.cw.x / (2 * tan * cam.aspect)),
      full = 2 * tan * ds,
      cy = S.cy.x - ((bot - top) / 2 / H) * full;
    cam.position.set(S.cx.x, cy - ds * 0.36, ds * 0.93);
    cam.lookAt(S.cx.x, cy, 0);
    cam.updateMatrixWorld();
  }
  let slow = 0,
    pr = 0; // Draw at full speed only while something moves. At rest only the light and dust change, so a few frames a second are enough and shadows are kept.
  function moving() {
    if (held || idle < 0.2 || S.spoon.t || S.pour.x > 0.01) return true;
    for (const k in S) {
      const q = S[k];
      if (Math.abs(q.v) > 0.004 || (k != 'heat' && Math.abs(q.t - q.x) > 0.002)) return true;
    }
    for (const o of items)
      if (
        (o.on || o.w.visible) &&
        Math.abs(o.vx) +
          Math.abs(o.vy) +
          Math.abs(o.vz) +
          Math.abs(o.vr) +
          Math.abs(o.vj) +
          Math.abs(o.tt - o.turn) >
          0.01
      )
        return true;
    return step()?.k == 'stamp' && idle < NUDGE + 0.5;
  }
  let drawn = 0,
    tick = 0;
  R.shadowMap.autoUpdate = false;
  function loop(t) {
    const gap = t - tick;
    tick = t;
    if (paused) return;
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
    const dt = Math.min(go ? 0.05 : 0.2, (t - drawn) / 1000);
    drawn = t;
    advance(dt);
    pose();
    R.shadowMap.needsUpdate = still < 4;
    R.render(scene, cam);
  }
  // ---- looking closer
  // the picture: one tap turns it over once the desk is open, two taps bring it up large
  function photoTap(o, t) {
    life.cancel(flipT);
    if (t - tapAt < 420) {
      tapAt = -1e4;
      on.openPhoto?.();
      return;
    }
    tapAt = t;
    flipT = life.later(() => {
      if (paused) return;
      if (done) {
        o.tt = o.tt ? 0 : 1;
        Sound.play('photoflip', 0.7);
        puff(10);
      } else {
        o.vj += 8;
        Sound.play(o.snd, 0.6);
      }
    }, 330);
  }
  {
    let d = null,
      last = null;
    life.on(cv, 'pointerdown', (e) => {
      d = ready ? [e.clientX, e.clientY, e.timeStamp, world(e), !!held?.it] : null;
    });
    life.on(cv, 'pointerup', (e) => {
      if (!d) return;
      const [x, y, t, [wx, wy], it] = d,
        tap =
          Math.hypot(e.clientX - x, e.clientY - y) < 9 &&
          e.timeStamp - t < 350 &&
          !it &&
          Math.abs(wx) < 1.4 &&
          Math.abs(wy - 0.6) < 2.15 &&
          ((mode == 'pack' && i == 0) || done);
      d = null;
      if (!tap) {
        last = null;
        return;
      }
      if (last && e.timeStamp - last[2] < 420 && Math.hypot(x - last[0], y - last[1]) < 34) {
        last = null;
        on.openLetter?.();
      } else last = [x, y, e.timeStamp];
    });
  }

  return {
    /** Does the current step without dragging. */
    doStep() {
      Sound.wake();
      const s = step();
      if (!s || !ready || held || time < lock) return;
      if (s.k == 'wax') {
        S.wax.t = 0.8;
        S.heat.x = 0.8;
        S.heat.t = 1;
      }
      if (s.k == 'stamp') {
        stamp = { n: opts.stamp?.n ?? 0, x: 0.98, y: 0.45, r: -0.07 };
        changed();
      }
      if (s.crack) crack();
      finish();
      life.later(() => say(true), 500);
    },
    restart() {
      start(true);
    },
    setPaper: (n) => setPaper(n).catch(() => {}),
    setPhoto(img, back) {
      if (ready) setPhoto(img, back);
      else {
        opts.photo = img;
        opts.photoBack = back;
        mine = !!img;
      }
    },
    setAddress(name) {
      opts.to = name;
      if (ready) setAddress(name);
    },
    /** Which stamp doStep() uses. */
    preferStamp(n) {
      opts.stamp = { ...opts.stamp, n };
    },
    /** Puts a keepsake in or takes it out, for people who do not drag. */
    toggleItem(id, on_) {
      const o = items.find((q) => q.n == id);
      if (!o || o.on == on_ || mode != 'pack' || i > 0) return;
      o.on = on_;
      if (on_) {
        const k = items.filter((q) => q.on).length;
        o.tx = [-0.6, 0.6, 0, -0.3, 0.3, 0][k - 1];
        o.ty = [0.05, 0.12, -0.1, -0.2, 0.2, 0.1][k - 1];
        o.vj += 6;
      }
      idle = 0;
      Sound.play(o.snd, 0.6);
      changed();
    },
    /** The page as it lies on the desk, or any other page's ink on the same paper. */
    paperPage: (ink) => (ink ? pageMaps(paper.img, ink)[0] : page.f.material.map.image),
    /** Stops drawing while something covers the desk. */
    pause(v) {
      paused = v;
      still = 0;
      idle = 0;
    },
    setInsets(top, bottom) {
      insets = { top, bottom };
      still = 0;
    },
    dispose: life.end,
  };
}
