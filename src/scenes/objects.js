// The objects: textures drawn on canvas, and the little gifts.
import * as T from 'three';
import { canvas } from './canvas.js';
import { STAMPS } from './stamps.js';
const rnd = (
  (s) => () =>
    (s = (s * 16807) % 2147483647) / 2147483647
)(77);
const tex = (c, srgb = true) => {
  const t = new T.CanvasTexture(c);
  if (srgb) t.encoding = T.sRGBEncoding;
  t.anisotropy = 8;
  return t;
};
const LETTER = [
  'Dear Amma,',
  '',
  'The rain finally stopped this',
  'morning and the whole lane',
  'smelled of wet earth. I thought',
  'of you, and the tea you make',
  'when it pours.',
  '',
  'I found your recipe inside an',
  'old book. I tried it. Not the',
  'same, but close enough to make',
  'me sit down.',
  '',
  'I will be home in January.',
  '',
  'With love',
];
function inkSample(name) {
  return canvas(PGW, PGH, (g, w, h) => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#33190c';
    g.shadowColor = '#6b3a1a66';
    g.shadowBlur = 2;
    g.font = `${w * 0.052}px 'Nothing You Could Do',cursive`;
    LETTER.forEach((l, i) => {
      g.save();
      g.translate(w * 0.12 + Math.sin(i * 2.1) * 3, h * 0.115 + i * h * 0.0505);
      g.rotate(Math.sin(i * 1.7) * 0.006);
      g.globalAlpha = 0.82 + 0.14 * Math.sin(i * 3.3);
      g.fillText(i ? l : `Dear ${name},`, 0, 0);
      g.restore();
    });
  });
}
// A photo of a handwritten page. The paper is lifted out and only the pen strokes, in their own shape and colour, are kept.
// Faint writing is strengthened patch by patch so it stays readable on old paper; nothing is redrawn.
const PGW = 1400,
  PGH = 2144;
function inkPhoto(img) {
  const k0 = Math.min(1, 1800 / Math.max(img.width, img.height)),
    w = Math.max(8, Math.round(img.width * k0)),
    h = Math.max(8, Math.round(img.height * k0)),
    n = w * h;
  const src = canvas(w, h, (g) => {
      g.fillStyle = '#fff';
      g.fillRect(0, 0, w, h);
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, 0, 0, w, h);
    }),
    g = src.getContext('2d'),
    A = g.getImageData(0, 0, w, h),
    a = A.data;
  // the bare paper around each stroke: bright end of every small tile, then smoothed
  const c = Math.max(8, Math.round(Math.max(w, h) / 75)),
    tw = Math.ceil(w / c),
    th = Math.ceil(h / c),
    bg = [0, 1, 2].map(() => new Float32Array(tw * th)),
    hist = new Uint16Array(256);
  const pass = (f, op, r = 1) => {
    const o = new Float32Array(f.length);
    for (let y = 0; y < th; y++)
      for (let x = 0; x < tw; x++) {
        let v = op == 'max' ? -1 : 0,
          m = 0;
        for (let j = -r; j <= r; j++)
          for (let i = -r; i <= r; i++) {
            const X = x + i,
              Y = y + j;
            if (X < 0 || Y < 0 || X >= tw || Y >= th) continue;
            const q = f[Y * tw + X];
            if (op == 'max') v = Math.max(v, q);
            else {
              v += q;
              m++;
            }
          }
        o[y * tw + x] = op == 'max' ? v : v / m;
      }
    return o;
  };
  for (let ch = 0; ch < 3; ch++) {
    for (let y = 0; y < th; y++)
      for (let x = 0; x < tw; x++) {
        hist.fill(0);
        let m = 0;
        for (let j = y * c; j < Math.min(h, (y + 1) * c); j += 2)
          for (let i = x * c; i < Math.min(w, (x + 1) * c); i += 2) {
            hist[a[(j * w + i) * 4 + ch]]++;
            m++;
          }
        let s = 0,
          v = 255;
        const t = m * 0.2;
        for (; v > 0 && s < t; v--) s += hist[v];
        bg[ch][y * tw + x] = v + 1;
      }
  }
  const raw = new Float32Array(tw * th);
  for (let k = 0; k < tw * th; k++) raw[k] = bg[0][k] * 0.3 + bg[1][k] * 0.59 + bg[2][k] * 0.11 + 4;
  // the table around the sheet: grow inwards from the border and stop where brightness jumps up
  const table = new Uint8Array(tw * th),
    seen = new Uint8Array(tw * th);
  for (let s = 0; s < tw * th; s++) {
    const sx = s % tw,
      sy = (s / tw) | 0;
    if (seen[s] || (sx && sy && sx < tw - 1 && sy < th - 1)) continue;
    const R = [s];
    seen[s] = 1;
    let ji = 0,
      jn = 0;
    for (let b = 0; b < R.length; b++) {
      const q = R[b],
        x = q % tw,
        y = (q / tw) | 0;
      for (const [i, j] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const X = x + i,
          Y = y + j;
        if (X < 0 || Y < 0 || X >= tw || Y >= th) continue;
        const z = Y * tw + X;
        if (Math.abs(Math.log(raw[z] / raw[q])) < 0.22) {
          if (!seen[z]) {
            seen[z] = 1;
            R.push(z);
          }
        } else {
          jn++;
          ji += raw[z] / raw[q];
        }
      }
    }
    if (jn > 2 && ji / jn > 1.45 && R.length < tw * th * 0.6) for (const q of R) table[q] = 1;
  }
  const near = new Uint8Array(tw * th);
  for (let y = 0; y < th; y++)
    for (let x = 0; x < tw; x++)
      for (let j = -1; j < 2; j++)
        for (let i = -1; i < 2; i++) {
          const X = x + i,
            Y = y + j;
          if (X >= 0 && Y >= 0 && X < tw && Y < th && table[Y * tw + X]) near[y * tw + x] = 1;
        }
  for (let ch = 0; ch < 3; ch++) bg[ch] = pass(pass(pass(bg[ch], 'max'), 'avg'), 'avg');
  const at = (f, x, y) => {
    const u = Math.max(0, Math.min(tw - 1.001, x / c - 0.5)),
      v = Math.max(0, Math.min(th - 1.001, y / c - 0.5)),
      i = u | 0,
      j = v | 0,
      p = u - i,
      q = v - j,
      k = j * tw + i,
      r = i + 1 < tw ? 1 : 0,
      d = j + 1 < th ? tw : 0;
    return (f[k] * (1 - p) + f[k + r] * p) * (1 - q) + (f[k + d] * (1 - p) + f[k + d + r] * p) * q;
  };
  // darkness of each point against its paper
  const D = new Float32Array(n),
    lum = new Float32Array(tw * th);
  for (let k = 0; k < tw * th; k++) lum[k] = bg[0][k] * 0.3 + bg[1][k] * 0.59 + bg[2][k] * 0.11;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        L = a[i * 4] * 0.3 + a[i * 4 + 1] * 0.59 + a[i * 4 + 2] * 0.11;
      D[i] = Math.max(0, 1 - L / Math.max(24, at(lum, x, y)));
    }
  // grain of the paper, and how dark the pen gets in each neighbourhood
  const H = new Uint32Array(200);
  for (let i = 0; i < n; i += 3) H[Math.min(199, (D[i] * 200) | 0)]++;
  const pct = (f) => {
    let s = 0,
      t = (n / 3) * f,
      v = 0;
    for (; v < 199 && s < t; v++) s += H[v];
    return v / 200;
  };
  const grain = Math.min(0.16, pct(0.6) * 1.15 + 0.022),
    pen = Math.max(grain + 0.07, pct(0.985));
  let loc = new Float32Array(tw * th),
    gr = new Float32Array(tw * th);
  for (let y = 0; y < th; y++)
    for (let x = 0; x < tw; x++) {
      hist.fill(0);
      let m = 0;
      for (let j = y * c; j < Math.min(h, (y + 1) * c); j++)
        for (let i = x * c; i < Math.min(w, (x + 1) * c); i++) {
          hist[Math.min(255, (D[j * w + i] * 255) | 0)]++;
          m++;
        }
      let s = 0,
        v = 255;
      for (; v > 0 && s < m * 0.03; v--) s += hist[v];
      loc[y * tw + x] = v / 255;
      for (s = 0, v = 0; v < 255 && s < m * 0.75; v++) s += hist[v];
      gr[y * tw + x] = Math.min(0.24, (v / 255) * 2.3);
    }
  gr = pass(gr, 'avg', 2);
  loc = pass(pass(loc, 'max', 2), 'avg', 2);
  // the edge of the sheet or the table behind it: long dark shapes hugging the border, never words
  const m = Math.max(1, Math.round(Math.max(w, h) / 600)),
    mw = Math.ceil(w / m),
    mh = Math.ceil(h / m),
    M = new Uint8Array(mw * mh),
    kill = new Uint8Array(mw * mh);
  for (let y = 0; y < mh; y++)
    for (let x = 0; x < mw; x++) {
      let v = 0;
      for (let j = 0; j < m; j++)
        for (let i = 0; i < m; i++) {
          const X = x * m + i,
            Y = y * m + j;
          if (X < w && Y < h) v = Math.max(v, D[Y * w + X]);
        }
      M[y * mw + x] = v > grain + 0.35 * (pen - grain) ? 1 : 0;
    }
  const st = new Int32Array(mw * mh);
  for (let s = 0; s < mw * mh; s++) {
    if (M[s] != 1) continue;
    let e = 0,
      b = 0;
    st[e++] = s;
    M[s] = 2;
    let x0 = mw,
      x1 = 0,
      y0 = mh,
      y1 = 0;
    while (b < e) {
      const q = st[b++],
        x = q % mw,
        y = (q / mw) | 0;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      for (let j = -1; j < 2; j++)
        for (let i = -1; i < 2; i++) {
          const X = x + i,
            Y = y + j;
          if (X >= 0 && Y >= 0 && X < mw && Y < mh && M[Y * mw + X] == 1) {
            M[Y * mw + X] = 2;
            st[e++] = Y * mw + X;
          }
        }
    }
    const W = (x1 - x0 + 1) / mw,
      U = (y1 - y0 + 1) / mh,
      side = x1 < mw * 0.2 || x0 > mw * 0.8,
      cap = y1 < mh * 0.13 || y0 > mh * 0.87,
      touch = x0 < 2 || y0 < 2 || x1 > mw - 3 || y1 > mh - 3;
    if (
      (side && U > 0.13 && U > (W * 1.6 * mw) / mh) ||
      (cap && W > 0.35 && U < 0.07) ||
      (touch && (side || cap) && (W > 0.1 || U > 0.08))
    )
      for (let i = 0; i < e; i++) {
        const q = st[i];
        for (let j = -2; j < 3; j++)
          for (let k = -2; k < 3; k++) {
            const X = (q % mw) + k,
              Y = ((q / mw) | 0) + j;
            if (X >= 0 && Y >= 0 && X < mw && Y < mh) kill[Y * mw + X] = 1;
          }
      }
  }
  {
    const Q = [];
    for (let y = 0; y < mh; y++)
      for (let x = 0; x < mw; x++) {
        const t = Math.min(th - 1, ((y * m) / c) | 0) * tw + Math.min(tw - 1, ((x * m) / c) | 0);
        if (table[t]) {
          kill[y * mw + x] = 1;
          Q.push(y * mw + x);
        }
      }
    while (Q.length) {
      const q = Q.pop(),
        x = q % mw,
        y = (q / mw) | 0;
      for (let j = -1; j < 2; j++)
        for (let i = -1; i < 2; i++) {
          const X = x + i,
            Y = y + j;
          if (X < 0 || Y < 0 || X >= mw || Y >= mh) continue;
          const z = Y * mw + X,
            t = Math.min(th - 1, ((Y * m) / c) | 0) * tw + Math.min(tw - 1, ((X * m) / c) | 0);
          if (!kill[z] && M[z] && near[t]) {
            kill[z] = 1;
            Q.push(z);
          }
        }
    }
    const o = kill.slice();
    for (let y = 1; y < mh - 1; y++)
      for (let x = 1; x < mw - 1; x++)
        if (
          !o[y * mw + x] &&
          (o[y * mw + x - 1] || o[y * mw + x + 1] || o[(y - 1) * mw + x] || o[(y + 1) * mw + x])
        )
          kill[y * mw + x] = 1;
  }
  // lay the ink down
  let bx0 = w,
    bx1 = 0,
    by0 = h,
    by1 = 0;
  const col = new Uint32Array(w),
    row = new Uint32Array(h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        e = Math.min(x, w - x, y, h - y) / (w * 0.012);
      let t = 0;
      if (!kill[((y / m) | 0) * mw + ((x / m) | 0)]) {
        const gg = Math.max(grain, at(gr, x, y)),
          top = Math.max(gg + 0.06, pen * 0.3, at(loc, x, y) * 0.82);
        t = Math.max(0, Math.min(1, (D[i] - gg) / (top - gg)));
        t = Math.pow(t, 0.72) * Math.min(1, e);
      }
      if (t > 0.5) {
        col[x]++;
        row[y]++;
      }
      // keep the pen's own hue, at a depth that reads on parchment
      const p = i * 4,
        q = [0, 1, 2].map((k) => Math.min(1, a[p + k] / Math.max(20, at(bg[k], x, y)))),
        mx = Math.max(...q, 0.01),
        mn = Math.min(...q);
      for (let ch = 0; ch < 3; ch++) {
        const ink = 0.12 + (0.62 * (q[ch] - mn)) / mx;
        a[p + ch] = 255 * (1 - t * (1 - ink));
      }
    }
  g.putImageData(A, 0, 0);
  // trim empty margins so the writing is as large as the page allows
  const ends = (v, len, min) => {
    let i = 0,
      j = len - 1;
    while (i < j && v[i] < min) i++;
    while (j > i && v[j] < min) j--;
    return [i, j];
  };
  [bx0, bx1] = ends(col, w, Math.max(2, h * 0.004));
  [by0, by1] = ends(row, h, Math.max(2, w * 0.004));
  if (bx1 - bx0 < w * 0.25 || by1 - by0 < h * 0.12) {
    bx0 = by0 = 0;
    bx1 = w;
    by1 = h;
  }
  const px = (bx1 - bx0) * 0.03 + 4,
    py = (by1 - by0) * 0.02 + 4;
  bx0 = Math.max(0, bx0 - px);
  by0 = Math.max(0, by0 - py);
  bx1 = Math.min(w, bx1 + px);
  by1 = Math.min(h, by1 + py);
  return canvas(PGW, PGH, (q, W, Hh) => {
    q.fillStyle = '#fff';
    q.fillRect(0, 0, W, Hh);
    const s = Math.min((W * 0.86) / (bx1 - bx0), (Hh * 0.875) / (by1 - by0)),
      ww = (bx1 - bx0) * s,
      hh = (by1 - by0) * s;
    q.imageSmoothingQuality = 'high';
    q.drawImage(
      src,
      bx0,
      by0,
      bx1 - bx0,
      by1 - by0,
      (W - ww) / 2,
      Math.min((Hh - hh) / 2, Hh * 0.09),
      ww,
      hh,
    );
  });
}
function pageMaps(paper, ink) {
  const f = (gh, W, H) =>
    canvas(W, H, (g, w, h) => {
      g.save();
      if (gh) {
        g.translate(w, 0);
        g.scale(-1, 1);
      }
      g.imageSmoothingQuality = 'high';
      g.drawImage(paper, 0, 0, w, h);
      g.globalCompositeOperation = 'multiply';
      g.globalAlpha = gh ? 0.09 : 1;
      g.drawImage(ink, 0, 0, w, h);
      if (!gh) {
        g.globalAlpha = 0.8;
        g.drawImage(ink, 0, 0, w, h);
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'destination-in';
      g.drawImage(paper, 0, 0, w, h);
      g.restore();
    });
  return [f(0, PGW, PGH), f(1, 768, 1176)];
}
const envPaper = (c) =>
  canvas(768, 512, (g, w, h) => {
    g.fillStyle = c;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) {
      g.strokeStyle = rnd() < 0.5 ? '#6b421c16' : '#fff6e018';
      g.beginPath();
      const x = rnd() * w,
        y = rnd() * h;
      g.moveTo(x, y);
      g.lineTo(x + (rnd() - 0.5) * 22, y + (rnd() - 0.5) * 7);
      g.stroke();
    }
    const r = g.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.62);
    r.addColorStop(0, '#0000');
    r.addColorStop(1, '#7a48203d');
    g.fillStyle = r;
    g.fillRect(0, 0, w, h);
  });
// the envelope is lined with somebody's handwriting, gold on ink blue
const HAND = "'Nothing You Could Do',cursive",
  INK = '#1f3049',
  GOLD = '#d9b568';
const WORDS = [
  'I kept your letter in the blue book',
  'and read it again when the house was quiet',
  'thank you for asking how I really was',
  'tell me everything, even the small things',
  'you were right about the sea',
  'I am so glad we are friends',
  'write soon, write long, write badly',
  'there is a chair here that is yours',
];
const lining = () =>
  canvas(768, 512, (g, w, h) => {
    g.fillStyle = INK;
    g.fillRect(0, 0, w, h);
    g.fillStyle = GOLD;
    g.font = '27px ' + HAND;
    g.rotate(-0.09);
    for (let r = 0; r < 16; r++) {
      g.globalAlpha = 0.62 + 0.25 * Math.sin(r * 2.3);
      let x = -70 - ((r * 137) % 260);
      for (let k = 0; x < w + 60; k++) {
        const t = WORDS[(r * 3 + k) % 8];
        g.fillText(t, x, 20 + r * 38);
        x += g.measureText(t).width + 34;
      }
    }
  });
// the name in pen, made smaller until it fits beside the stamp's side of the envelope
const address = (name) =>
  canvas(1024, 648, (g, w, h) => {
    g.drawImage(envPaper('#ead7ae'), 0, 0, w, h);
    if (!name) return;
    g.fillStyle = '#33190c';
    let size = 92;
    const font = () => {
      g.font = `${size}px ${HAND}`;
    };
    font();
    while (size > 34 && g.measureText(name).width > 640) {
      size -= 4;
      font();
    }
    const tw = Math.min(700, g.measureText(name).width),
      x = Math.max(90, 512 - tw / 2 - 40);
    g.fillText(name, x, 370, 700);
    g.strokeStyle = '#33190c';
    g.lineWidth = 3;
    g.globalAlpha = 0.55;
    g.beginPath();
    g.moveTo(x - 5, 405);
    g.quadraticCurveTo(x + tw / 2, 392, x + tw + 20, 408);
    g.stroke();
  });
const P2 = (g, d, c) => {
  g.fillStyle = c;
  g.fill(new Path2D(d));
};
// two friends on a bench, watching the light go
const samplePhoto = () =>
  canvas(512, 440, (g, w, h) => {
    const s = g.createLinearGradient(0, 0, 0, h);
    s.addColorStop(0, '#7f97a8');
    s.addColorStop(0.45, '#efc391');
    s.addColorStop(0.72, '#f3a56a');
    g.fillStyle = s;
    g.fillRect(0, 0, w, h);
    const q = g.createRadialGradient(330, 262, 6, 330, 262, 190);
    q.addColorStop(0, '#fff6d8');
    q.addColorStop(0.16, '#ffe6a8');
    q.addColorStop(1, '#ffcf8000');
    g.fillStyle = q;
    g.fillRect(0, 0, w, h);
    P2(g, 'M0 286Q120 262 250 282T512 270V330H0Z', '#a97f78');
    P2(g, 'M0 312Q200 290 512 316V440H0Z', '#6a4f49');
    P2(g, 'M0 352Q240 322 512 356V440H0Z', '#33291f');
    P2(g, 'M66 360Q84 250 70 130L92 130Q96 250 112 360Z', '#2a201a');
    for (let i = 0; i < 150; i++) {
      const a = rnd() * 7,
        r = Math.sqrt(rnd()) * 118;
      g.fillStyle = ['#33331f', '#48431f', '#6a5626'][i % 3];
      g.globalAlpha = 0.85;
      g.beginPath();
      g.ellipse(84 + Math.cos(a) * r * 1.25, 92 + Math.sin(a) * r * 0.75, 15, 9, a, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
    const D = '#241a18';
    g.fillStyle = D;
    g.fillRect(196, 318, 176, 8);
    g.fillRect(196, 292, 176, 7);
    for (const x of [206, 356]) g.fillRect(x, 290, 7, 70);
    for (const [x, l, hair] of [
      [262, 0.1, 1],
      [306, -0.12, 0],
    ]) {
      g.save();
      g.translate(x, 318);
      g.rotate(l);
      P2(g, 'M-23 2Q-26 -48 -8 -56L8 -56Q26 -48 23 2Z', hair ? '#4a2430' : '#22303c');
      g.fillStyle = D;
      g.fillRect(-5, -66, 10, 14);
      g.beginPath();
      g.arc(0, -76, 15, 0, 7);
      g.fill();
      if (hair) P2(g, 'M-15 -80Q-22 -46 -14 -34Q0 -42 13 -36Q20 -56 15 -80Z', D);
      g.restore();
    }
  });
const printOf = (img, note) =>
  canvas(512, 600, (g, w, h) => {
    g.fillStyle = '#f6ecd8';
    g.fillRect(0, 0, w, h);
    const W = 452,
      H = 430,
      k = Math.max(W / img.width, H / img.height),
      a = W / k,
      b = H / k;
    g.drawImage(img, (img.width - a) / 2, (img.height - b) / 2, a, b, 30, 30, W, H);
    g.fillStyle = '#b9803322';
    g.fillRect(30, 30, W, H);
    const q = g.createRadialGradient(256, 240, 150, 256, 240, 380);
    q.addColorStop(0, '#0000');
    q.addColorStop(1, '#3a1d0a66');
    g.fillStyle = q;
    g.fillRect(30, 30, W, H);
    if (note) {
      g.fillStyle = '#5a3a2a';
      g.textAlign = 'center';
      g.font = '52px ' + HAND;
      g.fillText(note, w / 2, 540);
    }
    g.strokeStyle = '#8a5a2a22';
    for (let i = 0; i < 30; i++) {
      g.beginPath();
      g.moveTo(rnd() * w, rnd() * h);
      g.lineTo(rnd() * w, rnd() * h);
      g.stroke();
    }
  });
// whatever the sender wrote about the photo, on the back of the print
const printBack = (text) =>
  canvas(512, 600, (g, w, h) => {
    g.fillStyle = '#eadcbf';
    g.fillRect(0, 0, w, h);
    if (!text) return;
    g.fillStyle = '#33190c';
    g.font = `40px ${HAND}`;
    const lines = [];
    for (const para of text.split('\n')) {
      let line = '';
      for (const word of para.split(' ')) {
        if (line && g.measureText(line + ' ' + word).width > 400) {
          lines.push(line);
          line = word;
        } else line = line ? line + ' ' + word : word;
      }
      lines.push(line);
    }
    lines
      .slice(0, 8)
      .forEach((l, i) => g.fillText(l, 56, Math.max(80, 300 - lines.length * 28) + i * 56, 410));
  });
const lin = (c) => (typeof c == 'string' ? new T.Color(c).convertSRGBToLinear() : c);
const std = (o) => {
  o = { ...o };
  for (const k of ['color', 'emissive']) if (o[k]) o[k] = lin(o[k]);
  return new T.MeshStandardMaterial(o);
};
const up = new T.Vector3(0, 1, 0),
  V = (x, y, z) => new T.Vector3(x, y, z);
// a flat cut-out with a true shadow: a whole flower for two triangles
function flat(w, h, c, o = {}, n = 1) {
  const t = tex(c),
    g = new T.PlaneGeometry(w, h, n, n),
    p = g.attributes.position;
  if (o.bend) {
    for (let i = 0; i < p.count; i++)
      p.setZ(i, o.bend * (p.getX(i) ** 2 / (w * w) + p.getY(i) ** 2 / (h * h)) * 2);
    g.computeVertexNormals();
  }
  const m = new T.Mesh(
    g,
    std({ map: t, roughness: 0.9, alphaTest: 0.45, side: T.DoubleSide, envMapIntensity: 0.3 }),
  );
  m.customDepthMaterial = new T.MeshDepthMaterial({
    depthPacking: T.RGBADepthPacking,
    map: t,
    alphaTest: 0.45,
  });
  m.castShadow = m.receiveShadow = true;
  return m;
}
const grainy = (g, w, h, n, a, b) => {
  for (let i = 0; i < n; i++) {
    g.fillStyle = rnd() < 0.5 ? a : b;
    g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 9, 1);
  }
};
const box = (w, h, d, m) => {
  const q = new T.Mesh(new T.BoxGeometry(w, h, d), m);
  q.castShadow = q.receiveShadow = true;
  return q;
};
const cord = (pts, r, m, n = 24, closed = false) => {
  const q = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts, closed), n, r, 6, closed), m);
  q.castShadow = true;
  return q;
};
function gifts() {
  const G = {};
  // pressed forget-me-nots
  {
    const c = canvas(320, 448, (g, w, h) => {
      g.lineCap = 'round';
      const stem = (x0, y0, x1, y1, x2, y2, l = 5) => {
        g.strokeStyle = '#6f7443';
        g.lineWidth = l;
        g.beginPath();
        g.moveTo(x0, y0);
        g.quadraticCurveTo(x1, y1, x2, y2);
        g.stroke();
      };
      stem(150, 436, 176, 270, 150, 110, 7);
      stem(163, 290, 200, 220, 236, 176);
      stem(164, 250, 110, 200, 82, 162);
      stem(158, 190, 196, 130, 204, 82);
      const leaf = (x, y, a, L) => {
        g.save();
        g.translate(x, y);
        g.rotate(a);
        P2(g, `M0 0Q${L * 0.5} ${-L * 0.3} ${L} 0Q${L * 0.5} ${L * 0.24} 0 0Z`, '#7c8248');
        g.strokeStyle = '#5a6033';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(L * 0.9, 0);
        g.stroke();
        g.restore();
      };
      leaf(158, 350, -0.7, 104);
      leaf(160, 320, -2.5, 96);
      leaf(164, 262, -0.35, 64);
      const fl = (x, y, r, t) => {
        g.save();
        g.translate(x, y);
        g.rotate(t);
        for (let i = 0; i < 5; i++) {
          g.rotate(Math.PI * 0.4);
          const q = g.createRadialGradient(0, -r * 0.55, 1, 0, -r * 0.55, r * 0.62);
          q.addColorStop(0, '#8fa9d6');
          q.addColorStop(1, '#5872ad');
          g.fillStyle = q;
          g.beginPath();
          g.ellipse(0, -r * 0.56, r * 0.43, r * 0.5, 0, 0, 7);
          g.fill();
          g.strokeStyle = '#41568a88';
          g.lineWidth = 1.5;
          g.beginPath();
          g.moveTo(0, -r * 0.2);
          g.lineTo(0, -r * 0.8);
          g.stroke();
        }
        g.fillStyle = '#f4e6b8';
        g.beginPath();
        g.arc(0, 0, r * 0.25, 0, 7);
        g.fill();
        g.fillStyle = '#c98a2b';
        g.beginPath();
        g.arc(0, 0, r * 0.13, 0, 7);
        g.fill();
        g.restore();
      };
      [
        [150, 96, 42, 0],
        [236, 166, 40, 0.5],
        [80, 152, 40, 0.9],
        [206, 74, 33, 0.3],
        [108, 86, 31, 1],
        [194, 132, 32, 0.2],
        [128, 146, 32, 0.6],
        [248, 112, 26, 0.1],
        [70, 102, 25, 0.7],
      ].forEach((a) => fl(...a));
    });
    const m = flat(0.82, 1.14, c, { bend: 0.05 }, 4);
    m.position.z = 0.02;
    G.flower = new T.Group();
    G.flower.add(m);
  }
  // a friendship band, three threads plaited
  {
    const g = new T.Group();
    ['#2f4a78', '#b4545c', '#ecd9ae'].forEach((c, k) => {
      const p = [];
      for (let i = 0; i < 54; i++) {
        const a = (i / 54) * 2 * Math.PI,
          q = a * 9 + k * 2.094,
          r = 0.27 + 0.027 * Math.cos(q);
        p.push(V(r * Math.cos(a), r * Math.sin(a) * 0.92, 0.06 + 0.027 * Math.sin(q)));
      }
      const m = std({ color: c, roughness: 0.85 });
      g.add(
        cord(p, 0.025, m, 108, true),
        cord(
          [V(0.02 * k, -0.25, 0.08), V(0.05 + 0.05 * k, -0.36, 0.07), V(0.02 + 0.09 * k, -0.47, 0.04)],
          0.02,
          m,
          8,
        ),
      );
    });
    const n = new T.Mesh(new T.SphereGeometry(0.062, 12, 10), std({ color: '#b4545c', roughness: 0.85 }));
    n.position.set(0.03, -0.26, 0.09);
    n.castShadow = true;
    g.add(n);
    G.band = g;
  }
  // a peacock feather
  {
    const m = flat(
      0.62,
      1.2,
      canvas(384, 744, (g, w, h) => {
        g.lineCap = 'round';
        const X = (t) => 192 + 34 * Math.sin(t * 2.2) - 14,
          Y = (t) => 728 - t * 560;
        for (let i = 0; i < 190; i++) {
          const t = 0.16 + (0.84 * i) / 190,
            s = i % 2 ? 1 : -1,
            x = X(t),
            y = Y(t),
            L = (34 + 88 * Math.sin(Math.min(1, (t - 0.1) * 1.15) * 2.2)) * (0.85 + rnd() * 0.25);
          g.strokeStyle = ['#2f7d4a', '#6f9a3a', '#1f6f68', '#a08a3c'][i % 4];
          g.lineWidth = 3.6;
          g.beginPath();
          g.moveTo(x, y);
          g.quadraticCurveTo(x + s * L * 0.55, y - L * 0.32, x + s * L, y - L * 0.95);
          g.stroke();
        }
        g.strokeStyle = '#e8dcb0';
        g.lineWidth = 5;
        g.beginPath();
        for (let t = 0; t <= 0.92; t += 0.04) g[t ? 'lineTo' : 'moveTo'](X(t), Y(t));
        g.stroke();
        g.translate(X(1) + 4, Y(1) + 4);
        for (const [a, b, c, y] of [
          [104, 126, '#3c7a3a', 0],
          [90, 110, '#b98a34', 2],
          [76, 94, '#d7b04c', 6],
          [64, 78, '#1d8f8a', 12],
          [48, 56, '#1fb0b4', 18],
        ]) {
          const q = g.createRadialGradient(0, y, 4, 0, y, b);
          q.addColorStop(0, c);
          q.addColorStop(1, c);
          g.fillStyle = c;
          g.beginPath();
          g.ellipse(0, y - 20, a, b, 0, 0, 7);
          g.fill();
          g.strokeStyle = '#0002';
          for (let k = 0; k < 44; k++) {
            const v = (k / 44) * 6.283;
            g.beginPath();
            g.moveTo(a * 0.6 * Math.cos(v), y - 20 + b * 0.6 * Math.sin(v));
            g.lineTo(a * Math.cos(v), y - 20 + b * Math.sin(v));
            g.stroke();
          }
        }
        g.fillStyle = '#1b2a7a';
        g.beginPath();
        g.moveTo(0, 34);
        g.bezierCurveTo(-46, 30, -44, -34, -14, -36);
        g.quadraticCurveTo(0, -34, 0, -16);
        g.quadraticCurveTo(0, -34, 14, -36);
        g.bezierCurveTo(44, -34, 46, 30, 0, 34);
        g.fill();
        g.fillStyle = '#4b4fc0';
        g.beginPath();
        g.ellipse(-15, -14, 9, 13, 0.3, 0, 7);
        g.fill();
      }),
      { bend: 0.07 },
      6,
    );
    m.material.roughness = 0.5;
    m.material.envMapIntensity = 0.9;
    m.position.z = 0.02;
    G.feather = new T.Group();
    G.feather.add(m);
  }
  // a paper monkey, cut out along a white edge, bringing a letter
  {
    const m = flat(
      0.88,
      1.14,
      canvas(440, 570, (g, w, h) => {
        g.lineJoin = g.lineCap = 'round';
        const F = '#a4622f',
          F2 = '#7f4620',
          S = '#f3cfa0',
          I = '#33190f';
        const tail = 'M288 452C372 470 414 408 384 356C364 320 318 332 324 368C328 392 356 392 358 372',
          armL = 'M150 292C96 276 70 228 78 176',
          armR = 'M284 300C326 316 330 352 292 372',
          body =
            'M218 250C296 250 322 336 312 412C304 486 262 514 218 514C174 514 132 486 124 412C114 336 140 250 218 250Z',
          head =
            'M218 58C300 58 326 116 318 168C312 224 270 262 218 262C166 262 124 224 118 168C110 116 136 58 218 58Z',
          legL = 'M156 452C108 458 88 500 112 526C136 544 186 536 190 512Z',
          legR = 'M280 452C328 458 348 500 324 526C300 544 250 536 246 512Z';
        const st = (d, c, l) => {
            g.strokeStyle = c;
            g.lineWidth = l;
            g.stroke(new Path2D(d));
          },
          ci = (x, y, r, f, s, l = 5) => {
            g.beginPath();
            g.arc(x, y, r, 0, 7);
            if (f) {
              g.fillStyle = f;
              g.fill();
            }
            if (s) {
              g.strokeStyle = s;
              g.lineWidth = l;
              g.stroke();
            }
          };
        // white paper edge first
        for (const d of [body, head, legL, legR]) {
          g.fillStyle = '#fffaf0';
          g.fill(new Path2D(d));
          st(d, '#fffaf0', 36);
        }
        st(tail, '#fffaf0', 54);
        st(armL, '#fffaf0', 66);
        st(armR, '#fffaf0', 66);
        for (const x of [104, 332]) ci(x, 152, 52, '#fffaf0');
        ci(78, 168, 42, '#fffaf0');
        g.fillStyle = '#fffaf0';
        g.save();
        g.translate(238, 376);
        g.rotate(-0.12);
        g.fillRect(-84, -58, 168, 116);
        g.restore();
        st(tail, I, 28);
        st(tail, F, 18);
        st(armL, I, 42);
        st(armL, F, 32);
        ci(78, 172, 20, S, I);
        for (const d of [body, legL, legR]) {
          P2(g, d, F);
          st(d, I, 5);
        }
        P2(
          g,
          'M218 292C264 292 278 348 272 408C268 456 244 484 218 484C192 484 168 456 164 408C158 348 172 292 218 292Z',
          S,
        );
        for (const [x, y] of [
          [124, 512],
          [312, 512],
        ])
          for (let i = -1; i < 2; i++) st(`M${x + i * 13} ${y + 2}V${y + 14}`, I, 4);
        for (const x of [108, 328]) {
          ci(x, 152, 34, F, I);
          ci(x, 152, 19, '#eba98d', I, 3);
        }
        P2(g, head, F);
        st(head, I, 5);
        P2(
          g,
          'M218 118C238 84 296 96 294 148C292 172 284 180 286 196C286 232 254 250 218 250C182 250 150 232 150 196C152 180 144 172 142 148C140 96 198 84 218 118Z',
          S,
        );
        st('M196 62C204 40 214 44 216 58M216 58C222 36 238 42 236 62', I, 6);
        for (const x of [184, 252]) {
          ci(x, 152, 15, I);
          ci(x + 5, 147, 5, '#fff');
        }
        st('M168 122Q184 112 198 122M238 122Q252 112 268 122', F2, 6);
        P2(g, 'M206 182Q218 174 230 182Q226 194 218 194Q210 194 206 182Z', I);
        st('M184 208Q218 238 252 208', I, 5);
        for (const x of [164, 272]) ci(x, 192, 13, '#ee9a7e');
        st('M176 268Q218 292 262 268', I, 20);
        st('M176 268Q218 292 262 268', '#c22434', 12);
        ci(220, 284, 11, '#f3b63a', I, 3.5);
        g.save();
        g.translate(238, 376);
        g.rotate(-0.12);
        g.fillStyle = '#fff1cf';
        g.fillRect(-66, -42, 132, 84);
        g.strokeStyle = I;
        g.lineWidth = 5;
        g.strokeRect(-66, -42, 132, 84);
        g.beginPath();
        g.moveTo(-66, -42);
        g.lineTo(0, 10);
        g.lineTo(66, -42);
        g.stroke();
        g.fillStyle = '#c22434';
        g.beginPath();
        g.moveTo(0, 28);
        g.bezierCurveTo(-28, 8, -14, -12, 0, 2);
        g.bezierCurveTo(14, -12, 28, 8, 0, 28);
        g.fill();
        g.restore();
        st(armR, I, 42);
        st(armR, F, 32);
        ci(292, 374, 19, S, I);
        ci(172, 402, 19, S, I);
      }),
      { bend: 0.05 },
      5,
    );
    m.position.z = 0.03;
    m.material.roughness = 0.75;
    G.monkey = new T.Group();
    G.monkey.add(m);
  }
  // a mixtape with a handwritten label
  {
    const g = new T.Group(),
      W = 0.94,
      H = 0.6,
      sh = std({ color: '#2b2a33', roughness: 0.45 }),
      lab = canvas(564, 360, (q, w, h) => {
        q.fillStyle = '#2b2a33';
        q.fillRect(0, 0, w, h);
        q.fillStyle = '#f3e4c2';
        q.beginPath();
        q.roundRect(34, 24, w - 68, 232, 14);
        q.fill();
        for (const [y, c] of [
          [108, '#d8573c'],
          [136, '#e8a13a'],
          [164, '#3f8f86'],
        ]) {
          q.fillStyle = c;
          q.fillRect(34, y, w - 68, 28);
        }
        q.strokeStyle = '#b89a6a';
        q.lineWidth = 2;
        q.beginPath();
        q.moveTo(60, 92);
        q.lineTo(w - 60, 92);
        q.stroke();
        q.fillStyle = q.strokeStyle = '#1d2857';
        q.lineWidth = 1.6;
        q.textAlign = 'center';
        q.font = '58px ' + HAND;
        q.fillText('songs for us', w / 2, 82);
        q.strokeText('songs for us', w / 2, 82);
        q.fillStyle = '#23222a';
        q.beginPath();
        q.roundRect(132, 112, w - 264, 92, 46);
        q.fill();
        q.fillStyle = '#57424a';
        q.fillRect(236, 130, 92, 56);
        for (const x of [182, w - 182]) {
          q.fillStyle = '#f3e4c2';
          q.beginPath();
          q.arc(x, 158, 30, 0, 7);
          q.fill();
          q.fillStyle = '#23222a';
          q.beginPath();
          q.arc(x, 158, 17, 0, 7);
          q.fill();
          q.fillStyle = '#f3e4c2';
          for (let i = 0; i < 6; i++) {
            q.save();
            q.translate(x, 158);
            q.rotate((i * Math.PI) / 3);
            q.fillRect(-3, -19, 6, 9);
            q.restore();
          }
        }
        q.fillStyle = '#1c1b22';
        q.beginPath();
        q.moveTo(120, h);
        q.lineTo(146, 280);
        q.lineTo(w - 146, 280);
        q.lineTo(w - 120, h);
        q.fill();
        q.fillStyle = '#8d8a96';
        for (const [x, y] of [
          [18, 18],
          [w - 18, 18],
          [18, h - 18],
          [w - 18, h - 18],
          [w / 2, 318],
        ]) {
          q.beginPath();
          q.arc(x, y, 7, 0, 7);
          q.fill();
        }
        for (const x of [190, w - 190]) {
          q.fillStyle = '#0d0c10';
          q.beginPath();
          q.arc(x, 326, 11, 0, 7);
          q.fill();
        }
      });
    const b = box(W, H, 0.1, sh),
      t = new T.Mesh(
        new T.PlaneGeometry(W, H),
        std({ map: tex(lab), roughness: 0.42, envMapIntensity: 0.7 }),
      );
    b.position.z = 0.06;
    t.position.z = 0.112;
    t.receiveShadow = true;
    g.add(b, t);
    G.tape = g;
  }
  return G;
}
// what lies about on the desk. Everything here is still, so it costs one shadow and a few draws
const POEM = [
  [
    'This is my letter to the world,',
    'That never wrote to me,',
    'The simple news that Nature told,',
    'With tender majesty.',
    '',
    'Her message is committed',
    'To hands I cannot see;',
    'For love of her, sweet countrymen,',
    'Judge tenderly of me!',
  ],
  [
    'Let me not to the marriage of true minds',
    'Admit impediments. Love is not love',
    'Which alters when it alteration finds,',
    'Or bends with the remover to remove.',
    'O no! it is an ever-fixed mark',
    'That looks on tempests and is never shaken;',
    'It is the star to every wandering bark,',
    'Whose worth\u2019s unknown, although his',
    'height be taken.',
  ],
];
function book(w, h, d, color, title, by) {
  const cl = std({ color, roughness: 0.85 }),
    pg = std({
      roughness: 0.95,
      map: tex(
        canvas(64, 64, (g) => {
          g.fillStyle = '#d9c69a';
          g.fillRect(0, 0, 64, 64);
          for (let y = 0; y < 64; y += 3) {
            g.fillStyle = '#9c825455';
            g.fillRect(0, y, 64, 1);
          }
        }),
      ),
    }),
    top = std({
      roughness: 0.8,
      map: tex(
        canvas(384, 512, (g, W, H) => {
          g.fillStyle = color;
          g.fillRect(0, 0, W, H);
          grainy(g, W, H, 2600, '#0002', '#ffffff12');
          g.strokeStyle = GOLD;
          g.lineWidth = 5;
          g.strokeRect(26, 26, W - 52, H - 52);
          g.lineWidth = 2;
          g.strokeRect(38, 38, W - 76, H - 76);
          g.fillStyle = GOLD;
          g.textAlign = 'center';
          g.font = '500 50px Fraunces,Georgia,serif';
          title.forEach((t, i) => g.fillText(t, W / 2, 190 + i * 58));
          g.font = '34px ' + HAND;
          g.fillText(by, W / 2, H - 100);
          g.fillStyle = '#0003';
          g.fillRect(0, 0, 16, H);
        }),
      ),
    });
  const g = new T.Group(),
    b = box(w - 0.08, h - 0.1, d, pg),
    c = box(w, h, 0.04, [cl, cl, cl, cl, top, cl]),
    k = box(w, h, 0.04, cl),
    s = box(0.05, h, d + 0.06, cl);
  b.position.z = d / 2 + 0.03;
  c.position.z = d + 0.05;
  k.position.z = 0.02;
  s.position.set(-w / 2, 0, d / 2 + 0.03);
  g.add(b, c, k, s);
  return g;
}
function decor(brass) {
  const L = new T.Group(),
    R = new T.Group(),
    LX = new T.Group(),
    RX = new T.Group(),
    put = (g, o, x, y, r = 0, z = 0) => {
      o.position.set(x, y, z);
      o.rotation.z = r;
      g.add(o);
      return o;
    };
  {
    const g = new T.Group(),
      W = 3,
      H = 2.1,
      n = 32,
      geo = new T.PlaneGeometry(W, H, n, 1),
      p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = Math.abs(p.getX(i)) / (W / 2);
      p.setZ(
        i,
        0.07 +
          0.2 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(u, 0.55))), 0.8) +
          0.05 * (1 - u) * (u > 0.02),
      );
    }
    geo.computeVertexNormals();
    const m = new T.Mesh(
      geo,
      std({
        roughness: 0.95,
        envMapIntensity: 0.25,
        map: tex(
          canvas(1024, 716, (q, w, h) => {
            q.fillStyle = '#e6d6b0';
            q.fillRect(0, 0, w, h);
            grainy(q, w, h, 2200, '#8a5a2a18', '#fffbe822');
            const s = q.createLinearGradient(0, 0, w, 0);
            [
              [0, '#8a5a2a55'],
              [0.06, '#0000'],
              [0.42, '#0000'],
              [0.5, '#4a2a1299'],
              [0.58, '#0000'],
              [0.94, '#0000'],
              [1, '#8a5a2a55'],
            ].forEach((a) => s.addColorStop(...a));
            q.fillStyle = s;
            q.fillRect(0, 0, w, h);
            q.fillStyle = '#2f2018';
            POEM.forEach((P, k) => {
              q.font = (k ? '500 20px' : '500 25px') + ' Fraunces,Georgia,serif';
              P.forEach((l, i) => q.fillText(l, k ? 560 : 62, 170 + i * (k ? 46 : 48)));
            });
            q.fillStyle = '#8e2a35';
            q.font = '500 19px Fraunces,Georgia,serif';
            q.fillText('DICKINSON', 62, 104);
            q.fillText('SHAKESPEARE', 560, 104);
            q.fillStyle = '#3a4f8a';
            q.font = '27px ' + HAND;
            q.save();
            q.translate(640, 634);
            q.rotate(-0.05);
            q.fillText('for you, always', 0, 0);
            q.restore();
          }),
        ),
      }),
    );
    m.castShadow = m.receiveShadow = true;
    const c = box(W + 0.12, H + 0.12, 0.05, std({ color: '#5b2430', roughness: 0.85 }));
    c.position.z = 0.03;
    g.add(c, m);
    put(L, g, 0.95, -0.62, 0.16);
  }
  const lav = () =>
    flat(
      0.75,
      1.9,
      canvas(256, 640, (g, w, h) => {
        g.lineCap = 'round';
        for (const [x, b] of [
          [70, -20],
          [128, 8],
          [186, 34],
        ]) {
          g.strokeStyle = '#7d8058';
          g.lineWidth = 5;
          g.beginPath();
          g.moveTo(128, 630);
          g.quadraticCurveTo(128 + b * 0.3, 420, x, 170);
          g.stroke();
          for (let i = 0; i < 46; i++) {
            const t = i / 46,
              y = 36 + t * 190,
              s = 1 - Math.abs(t - 0.5) * 0.7;
            g.fillStyle = ['#75689c', '#8d7fb4', '#5b4f82'][i % 3];
            g.beginPath();
            g.ellipse(x + (i % 2 ? 1 : -1) * (5 + rnd() * 11) * s, y, 7, 12, (i % 2 ? 1 : -1) * 0.5, 0, 7);
            g.fill();
          }
        }
        g.fillStyle = '#cdb488';
        g.fillRect(112, 520, 34, 14);
      }),
    );
  put(L, lav(), 1.75, -1.05, -1.15, 0.36);
  {
    const g = new T.Group(),
      e = (c, a) => std({ color: c, roughness: 0.92, ...a });
    [
      [0, 0, 0.05],
      [0.02, 0.02, -0.04],
      [-0.02, 0.01, 0.03],
    ].forEach(([x, y, r], i) => {
      const b = box(1.45, 0.95, 0.05, e(['#d8c08c', '#e5d2a6', '#cfb583'][i]));
      put(g, b, x, y, r, 0.03 + i * 0.055);
    });
    const t = new T.Mesh(
      new T.PlaneGeometry(1.45, 0.95),
      e('#ffffff', {
        map: tex(
          canvas(512, 336, (q, w, h) => {
            q.drawImage(envPaper('#e8d6ac'), 0, 0, w, h);
            q.fillStyle = '#2f3f66';
            q.font = '46px ' + HAND;
            q.fillText('My dear friend', 90, 196);
            q.drawImage(STAMPS[2](), 404, 26, 76, 92);
            q.strokeStyle = '#3338';
            q.lineWidth = 3;
            for (let i = 0; i < 4; i++) {
              q.beginPath();
              q.moveTo(296, 46 + i * 15);
              q.bezierCurveTo(330, 36 + i * 15, 360, 58 + i * 15, 404, 46 + i * 15);
              q.stroke();
            }
          }),
        ),
      }),
    );
    t.receiveShadow = true;
    put(g, t, -0.02, 0.01, 0.03, 0.17);
    const tw = e('#a98a58');
    g.add(
      cord(
        [
          V(-0.3, -0.52, 0.03),
          V(-0.3, -0.47, 0.18),
          V(-0.29, 0, 0.19),
          V(-0.28, 0.47, 0.18),
          V(-0.28, 0.52, 0.03),
        ],
        0.017,
        tw,
        20,
      ),
      cord(
        [
          V(-0.8, -0.1, 0.03),
          V(-0.74, -0.1, 0.18),
          V(0, -0.08, 0.19),
          V(0.7, -0.06, 0.18),
          V(0.76, -0.06, 0.03),
        ],
        0.017,
        tw,
        20,
      ),
    );
    for (const s of [1, -1])
      g.add(
        cord(
          [V(-0.29, -0.09, 0.21), V(-0.29 + s * 0.2, 0.05, 0.26), V(-0.29 + s * 0.26, -0.12, 0.23)],
          0.015,
          tw,
          14,
          true,
        ),
        cord(
          [V(-0.29, -0.09, 0.21), V(-0.29 + s * 0.1, -0.24, 0.2), V(-0.29 + s * 0.16, -0.36, 0.19)],
          0.014,
          tw,
          8,
        ),
      );
    put(R, g, -0.75, -0.42, -0.2);
  }
  {
    const g = new T.Group(),
      gl = std({ color: '#16233c', roughness: 0.12, metalness: 0.1, envMapIntensity: 2 });
    const lat = (a, m) => {
      const q = new T.Mesh(
        new T.LatheGeometry(
          a.map((p) => new T.Vector2(...p)),
          36,
        ),
        m,
      );
      q.rotation.x = Math.PI / 2;
      q.castShadow = true;
      g.add(q);
    };
    lat(
      [
        [0, 0],
        [0.36, 0],
        [0.4, 0.05],
        [0.4, 0.34],
        [0.33, 0.44],
        [0.2, 0.47],
        [0.2, 0.56],
        [0.235, 0.57],
        [0.235, 0.62],
        [0.16, 0.62],
        [0.16, 0.5],
      ],
      gl,
    );
    const ink = new T.Mesh(
      new T.CircleGeometry(0.17, 24),
      std({ color: '#0b1530', roughness: 0.05, envMapIntensity: 2.5 }),
    );
    ink.position.z = 0.55;
    g.add(ink);
    const r = new T.Mesh(new T.TorusGeometry(0.215, 0.02, 8, 32), brass);
    r.position.z = 0.6;
    g.add(r);
    put(R, g, -0.5, -1.12);
  }
  {
    const g = new T.Group(),
      lat = (a, m) => {
        const q = new T.Mesh(
          new T.LatheGeometry(
            a.map((p) => new T.Vector2(...p)),
            20,
          ),
          m,
        );
        q.castShadow = true;
        g.add(q);
      },
      b = std({ color: '#5b1a26', roughness: 0.22, envMapIntensity: 1.4 });
    lat(
      [
        [0, 1],
        [0.06, 0.98],
        [0.085, 0.9],
        [0.1, 0.3],
        [0.1, -0.2],
      ],
      b,
    );
    lat(
      [
        [0.105, 0.3],
        [0.108, 0.28],
        [0.108, 0.22],
        [0.105, 0.2],
      ],
      brass,
    );
    lat(
      [
        [0.1, -0.2],
        [0.105, -0.22],
        [0.1, -0.27],
        [0.075, -0.29],
        [0.07, -0.55],
        [0.08, -0.6],
      ],
      b,
    );
    lat(
      [
        [0.08, -0.6],
        [0.07, -0.64],
        [0.045, -0.76],
        [0, -0.95],
      ],
      brass,
    );
    put(R, g, -1.35, -1.02, -1.05, 0.1);
  }
  // only where there is room for them
  put(LX, book(1.55, 2.1, 0.3, '#2d4a4a', ['Letters', 'to a friend'], 'keep this one'), 1.0, -4.0, 0.14);
  put(LX, book(1.3, 1.8, 0.22, '#7a4a2a', ['Poems'], 'for quiet hours'), 1.05, -3.95, -0.1, 0.36);
  {
    const g = new T.Group(),
      lat = (a, m) => {
        const q = new T.Mesh(
          new T.LatheGeometry(
            a.map((p) => new T.Vector2(...p)),
            36,
          ),
          m,
        );
        q.rotation.x = Math.PI / 2;
        q.castShadow = q.receiveShadow = true;
        g.add(q);
      };
    lat(
      [
        [0, 0],
        [0.5, 0],
        [0.58, 0.05],
        [0.6, 0.1],
        [0.55, 0.09],
        [0.3, 0.05],
        [0.27, 0.12],
        [0.27, 0.2],
        [0, 0.2],
      ],
      brass,
    );
    lat(
      [
        [0.23, 0.1],
        [0.23, 0.62],
        [0.2, 0.65],
        [0.12, 0.6],
        [0, 0.59],
      ],
      std({ color: '#d9c59c', roughness: 0.7, emissive: '#ff9a40', emissiveIntensity: 0.08 }),
    );
    const s = (c, x, y, z) => {
      const m = new T.Sprite(
        new T.SpriteMaterial({
          map: tex(
            canvas(64, 64, (q) => {
              const r = q.createRadialGradient(32, 32, 0, 32, 32, 32);
              c.forEach((k, i) => r.addColorStop(i / (c.length - 1), k));
              q.fillStyle = r;
              q.fillRect(0, 0, 64, 64);
            }),
          ),
          blending: T.AdditiveBlending,
          depthWrite: false,
          transparent: true,
        }),
      );
      m.scale.set(x, y, 1);
      m.position.set(0, 0.05, z);
      g.add(m);
      return m;
    };
    g.flame = [
      s(['#fff8dc', '#ffcf6a', '#ff8a2000'], 0.24, 0.42, 0.85),
      s(['#ffb04a3c', '#ff902a18', '#ff902a00'], 2.6, 2.6, 0.8),
    ];
    put(RX, g, -1.0, -3.5);
    RX.flame = g.flame;
  }
  put(RX, lav(), -1.5, -4.6, 0.9, 0.05);
  return { L, R, LX, RX };
}

export {
  T,
  rnd,
  canvas,
  tex,
  lin,
  std,
  up,
  V,
  flat,
  box,
  cord,
  P2,
  HAND,
  PGW,
  PGH,
  inkSample,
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
};
