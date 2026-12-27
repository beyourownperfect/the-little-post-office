import { Sound } from './sound.js';

const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

// shared geometry + solver. arm: {x,y,l1,l2(signed bend length),}
const W = 350,
  H = 430,
  B = 40,
  R = 9,
  HUB = 13,
  N = 72;
const rad = (a) => (a * Math.PI) / 180;
function pts(A, deg) {
  const c = Math.cos(rad(deg)),
    s = Math.sin(rad(deg));
  const p = [
    [A.x, A.y],
    [A.x + A.l1 * c, A.y + A.l1 * s],
  ];
  if (A.l2) p.push([p[1][0] - A.l2 * s, p[1][1] + A.l2 * c]);
  return p;
}
function sd(p, q, r, s) {
  // segment distance
  const X = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (X(p, q, r) * X(p, q, s) < 0 && X(r, s, p) * X(r, s, q) < 0) return 0;
  const d = (a, b, c) => {
    const vx = b[0] - a[0],
      vy = b[1] - a[1],
      t = Math.max(0, Math.min(1, ((c[0] - a[0]) * vx + (c[1] - a[1]) * vy) / (vx * vx + vy * vy)));
    return Math.hypot(a[0] + vx * t - c[0], a[1] + vy * t - c[1]);
  };
  return Math.min(d(p, q, r), d(p, q, s), d(r, s, p), d(r, s, q));
}
function hitArms(P, Q, g) {
  for (let i = 1; i < P.length; i++)
    for (let j = 1; j < Q.length; j++) if (sd(P[i - 1], P[i], Q[j - 1], Q[j]) < 2 * R + g) return true;
  const hub = (h, S) => {
    for (let j = 1; j < S.length; j++)
      if (sd(S[j - 1], S[j], h, [h[0] + 0.01, h[1]]) < R + HUB + g) return true;
    return false;
  };
  return hub(P[0], Q) || hub(Q[0], P);
}
function inRim(P, g) {
  return P.every(([x, y]) => x >= R + g && x <= W - R - g && y >= R + g && y <= H - R - g);
}
function parked(P, t) {
  for (let i = 1; i < P.length; i++) {
    const [a, b] = [P[i - 1], P[i]];
    for (let k = 0; k <= 12; k++) {
      const x = a[0] + ((b[0] - a[0]) * k) / 12,
        y = a[1] + ((b[1] - a[1]) * k) / 12;
      if (x > B - R + t && x < W - B + R - t && y > B - R + t && y < H - B + R - t) return false;
    }
  }
  return true;
}
function build(A, g = 1.5) {
  const n = A.length,
    st = 360 / N,
    P = A.map((a) => Array.from({ length: N }, (_, k) => pts(a, k * st)));
  const ok = P.map((p) => p.map((q) => inRim(q, g))),
    pk = P.map((p, i) => p.map((q, k) => ok[i][k] && parked(q, 2)));
  const pr = [];
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const T = new Uint8Array(N * N);
      for (let a = 0; a < N; a++)
        if (ok[i][a])
          for (let b = 0; b < N; b++) if (ok[j][b] && !hitArms(P[i][a], P[j][b], g)) T[a * N + b] = 1;
      (pr[i] ??= [])[j] = T;
    }
  const free = (s, i, a) => {
    if (!ok[i][a]) return false;
    for (let j = 0; j < n; j++) {
      if (j == i) continue;
      if (!(i < j ? pr[i][j][a * N + s[j]] : pr[j][i][s[j] * N + a])) return false;
    }
    return true;
  };
  return { n, P, ok, pk, free };
}
function solve(M, s0, cap = 3e5) {
  const enc = (s) => s.reduce((a, b) => a * N + b, 0),
    seen = new Map([[enc(s0), null]]);
  let d = 0,
    front = [s0];
  while (front.length) {
    const nx = [];
    for (const s of front) {
      if (s.every((a, i) => M.pk[i][a])) {
        const path = [];
        let c = s;
        while (c) {
          path.unshift(c);
          c = seen.get(enc(c));
        }
        return { d, path, n: seen.size };
      }
      for (let i = 0; i < M.n; i++)
        for (const dir of [1, -1]) {
          let a = s[i];
          for (let k = 1; k < N; k++) {
            a = (a + dir + N) % N;
            if (!M.free(s, i, a)) break;
            const t = s.slice();
            t[i] = a;
            const e = enc(t);
            if (seen.has(e)) continue;
            seen.set(e, s);
            nx.push(t);
          }
        }
      if (seen.size > cap) return null;
    }
    front = nx;
    d++;
  }
  return { d: -1, n: seen.size };
}

const DRAWING = `<svg class="letter-box" viewBox="-12 -8 374 452" role="group" aria-label="A wooden letter box held shut by three brass arms">
<defs>
<linearGradient id="lb-wd" x2="1" y2="1"><stop stop-color="#93603a"/><stop offset=".5" stop-color="#7a4b2b"/><stop offset="1" stop-color="#56331b"/></linearGradient>
<linearGradient id="lb-gr" x2="1" y2="1"><stop stop-color="#2f6a51"/><stop offset="1" stop-color="#173f2f"/></linearGradient>
<linearGradient id="lb-br" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="350" y2="430"><stop stop-color="#ffe3a0"/><stop offset=".5" stop-color="#d9a545"/><stop offset="1" stop-color="#a87527"/></linearGradient>
<clipPath id="lb-in"><rect x="40" y="40" width="270" height="350" rx="4"/></clipPath><clipPath id="lb-rim"><path clip-rule="evenodd" d="M4 4H346V426H4ZM40 40V390H310V40Z"/></clipPath></defs>
<rect x="0" y="8" width="350" height="430" rx="14" fill="#0007"/><rect width="350" height="430" rx="14" fill="url(#lb-wd)"/>
<g stroke="#0000001f" stroke-width="1.2" fill="none"><path d="M0 14Q120 8 350 13M0 27Q200 34 350 26M0 404Q160 398 350 405M0 418Q160 424 350 417M11 40Q16 200 12 390M27 40Q22 220 28 390M323 40Q329 180 322 390M338 40Q333 250 339 390"/></g>
<path d="M0 0L40 40M350 0L310 40M0 430L40 390M350 430L310 390" stroke="#0004" stroke-width="1.5"/><rect x="1" y="1" width="348" height="428" rx="13" fill="none" stroke="#ffdca83d" stroke-width="2"/>
<g clip-path="url(#lb-in)"><rect x="40" y="40" width="270" height="350" fill="#2a160b"/><rect x="40" y="40" width="270" height="14" fill="#0007"/>
<g id="lb-env"><rect x="58" y="129" width="234" height="164" rx="4" fill="#0006"/><rect x="58" y="124" width="234" height="164" rx="4" fill="#eddcb9"/><path d="M58 286L160 200M292 286L190 200" stroke="#c9b083" stroke-width="1.5"/><path d="M58 126L168 212Q175 217 182 212L292 126Q292 124 288 124H62Q58 124 58 126Z" fill="#f7ead0" stroke="#cdb486"/><circle cx="175" cy="212" r="21" fill="#7d141d"/><circle cx="174" cy="210" r="19" fill="#b32a33"/><path d="M174 199Q184 210 174 221Q164 210 174 199M174 204V224" fill="none" stroke="#ef9390" stroke-width="1.8"/></g></g>
<g clip-path="url(#lb-in)"><g id="lb-lid"><rect x="40" y="40" width="270" height="350" rx="4" fill="url(#lb-gr)"/><rect x="50" y="50" width="250" height="330" rx="3" fill="none" stroke="#d9ab56" stroke-width="1.2" stroke-dasharray="5 4" opacity=".7"/><rect x="41" y="41" width="268" height="348" rx="4" fill="none" stroke="#fff3" stroke-width="1.5"/><g id="lb-flower"></g><text x="175" y="292" text-anchor="middle" fill="#ecd29a" font-family="'Nothing You Could Do',cursive" font-size="27" id="lb-name"></text><g id="lb-lm"></g></g></g>
<g id="lb-marks"></g><g id="lb-arms"></g></svg>`;

/** The letter box: three brass arms that block each other hold the lid. See letterBox.d.ts for the options. */
export function createLetterBox(host, opts, on) {
  host.insertAdjacentHTML('beforeend', DRAWING);
  const root = host.lastElementChild,
    $ = (i) => root.querySelector('#lb-' + i),
    gone = new AbortController(),
    timers = new Set();
  const listen = (target, type, f) => target.addEventListener(type, f, { signal: gone.signal }),
    later = (f, ms) => timers.add(setTimeout(f, ms));
  let raf = 0;
  {
    const name = $('name');
    name.textContent = opts.to ?? '';
    if (name.getComputedTextLength?.() > 220) {
      name.setAttribute('textLength', '220');
      name.setAttribute('lengthAdjust', 'spacingAndGlyphs');
    }
  }
  // layouts were found by search: s = start angles, e = the only angles at which nothing covers the lid
  const BOX = [
    {
      A: [
        { x: 268, y: 20, l1: 250, l2: -90 },
        { x: 20, y: 200, l1: 160, l2: 0 },
        { x: 144, y: 410, l1: 180, l2: 0 },
      ],
      s: [110, 355, 235],
      e: [180, 90, 0],
    },
    {
      A: [
        { x: 82, y: 20, l1: 220, l2: 0 },
        { x: 20, y: 350, l1: 180, l2: 0 },
        { x: 330, y: 230, l1: 180, l2: 160 },
      ],
      s: [85, 350, 185],
      e: [0, 270, 90],
    },
  ];
  let B0,
    M,
    ang,
    home,
    vel,
    shiver,
    held = null,
    won = false,
    lid = { x: 0, y: 0 },
    hs = { key: '', n: 0 },
    idle = 0,
    ghost = null,
    auto = null;
  const norm = (a) => ((a % 360) + 360) % 360,
    dif = (a, b) => {
      let d = norm(b - a);
      return d > 180 ? d - 360 : d;
    };
  const ok = (i, a) => {
    const P = pts(B0.A[i], a);
    if (!inRim(P, -0.5)) return false;
    return ang.every((b, j) => j == i || !hitArms(P, pts(B0.A[j], b), 0));
  };
  const blocker = (i, a) => {
    const P = pts(B0.A[i], a);
    return ang.findIndex((b, j) => j != i && hitArms(P, pts(B0.A[j], b), 0));
  };
  // all sounds are recordings, played from foley.mp3 by sound.js
  const wake = () => Sound.wake(),
    pan = (x) => (x / W - 0.5) * 0.9;
  let teeth = 0,
    gl = 0,
    drip = 0;
  const glide = (i, mv) => {
    const x = pan(pts(B0.A[i], ang[i]).at(-1)[0]);
    teeth += mv;
    gl += mv;
    if (gl > 4) {
      gl = 0;
      Sound.grain('slide', Math.min(0.3, 0.07 + mv * 0.02), 0.85, x);
    }
    if (teeth > 11) {
      teeth = 0;
      Sound.play('tooth' + ((Math.random() * 6) | 0), 0.26, 0.95, x);
    }
  };
  const buzz = (n) => {
    try {
      navigator.vibrate?.(n);
    } catch {}
  };
  const d = (P) => 'M' + P.map((p) => p.map((n) => n.toFixed(2)).join(' ')).join('L');
  $('flower').innerHTML =
    Array.from(
      { length: 12 },
      (_, a) =>
        `<path d="M175 185Q160 160 175 136Q190 160 175 185" fill="${a % 2 ? '#d9822b' : '#f0aa3c'}" stroke="#8a4a12" stroke-width=".8" transform="rotate(${a * 30} 175 185)"/>`,
    ).join('') + '<circle cx="175" cy="185" r="13" fill="#a5451a" stroke="#6b2a0e"/>';
  const tips = [
    (p) => `<circle cx="${p[0]}" cy="${p[1]}" r="3.6"/>`,
    (p) => `<rect x="${p[0] - 3.4}" y="${p[1] - 3.4}" width="6.8" height="6.8"/>`,
    (p) => `<path d="M${p[0]} ${p[1] - 5}L${p[0] + 4.6} ${p[1] + 3.4}H${p[0] - 4.6}Z"/>`,
  ];
  function load(n) {
    B0 = BOX[n];
    M = build(B0.A, 0.5);
    ang = B0.s.slice();
    vel = [0, 0, 0];
    shiver = [0, 0, 0];
    home = [0, 0, 0];
    held = null;
    won = false;
    auto = null;
    lid = { x: 0, y: 0, tx: 0, ty: 0 };
    hs = { key: '', n: 0 };
    idle = 0;
    ghost = null;
    root.classList.remove('free');
    $('lid').style.opacity = 1;
    // the clue: scratches worn by each arm swinging home, ending at a felt pad with the same mark as the arm
    const lm = [];
    $('marks').innerHTML = B0.A.map((a, i) => {
      const e = B0.e[i],
        E = pts(a, e),
        t = E.at(-1),
        side = Math.sign(dif(e, B0.s[i])) || 1;
      let g = '';
      for (let r = 0; r < 4; r++) {
        const seg = [];
        for (let k = 0; k <= 26 - r * 5; k++) {
          const q = pts(a, e + side * k * 2.2).at(-1);
          seg.push([q[0] + (r - 1.5) * 2.1, q[1] + (r - 1.5) * 1.6]);
        }
        g += seg
          .slice(1)
          .map(
            (q, k) =>
              `<path d="${d([seg[k], q])}" stroke="#ffe2b0" stroke-width="${r % 2 ? 0.8 : 1.3}" opacity="${(0.62 * (1 - k / seg.length)).toFixed(2)}"/>`,
          )
          .join('');
      }
      lm.push(g);
      return `<g clip-path="url(#lb-rim)">${g}</g><circle cx="${t[0]}" cy="${t[1]}" r="13" fill="#7a1a22"/><circle cx="${t[0]}" cy="${t[1]}" r="13" fill="none" stroke="#4d0d13" stroke-width="1.5"/><g fill="#eab7a6">${tips[i](t)}</g>`;
    }).join('');
    $('lm').innerHTML = lm.join('');
    $('arms').innerHTML =
      '<path id="lb-gh" fill="none" stroke="#ffe9a8" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" opacity="0"/>' +
      B0.A.map(
        (a, i) =>
          `<path class="sh" fill="none" stroke="#0006" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>`,
      ).join('') +
      B0.A.map(
        (a, i) =>
          `<g class="arm" tabindex="0" role="slider" aria-label="${['Bent or long arm, round mark', 'Arm on the left, square mark', 'Arm, triangle mark'][i]}" aria-valuemin="0" aria-valuemax="360"><path class="ring" fill="none" stroke="#fff" stroke-width="25" stroke-linecap="round" stroke-linejoin="round"/><path class="hit" fill="none" stroke="#0000" stroke-width="44" stroke-linecap="round"/><path class="b" fill="none" stroke="#6b4513" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/><path class="g" fill="none" stroke="url(#lb-br)" stroke-width="14.5" stroke-linecap="round" stroke-linejoin="round"/><path class="l" fill="none" stroke="#fff6d2" stroke-width="2" stroke-linecap="round" opacity=".7" transform="translate(-2 -3)"/><g class="t" fill="#5a390f"></g><circle cx="${a.x}" cy="${a.y}" r="13" fill="#6b4513"/><circle cx="${a.x}" cy="${a.y}" r="11.5" fill="url(#lb-br)"/><path class="slot" d="M-7 0H7" stroke="#5a390f" stroke-width="3" stroke-linecap="round"/></g>`,
      ).join('');
    root.querySelectorAll('.arm').forEach((g, i) => {
      g.onkeydown = (e) => {
        const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!k || won || auto) return;
        e.preventDefault();
        wake();
        touch();
        sweep(i, k * 5);
        settle(i);
      };
    });
    on.say('Three brass arms hold the lid. Swing them off it.');
    frame(0, 0);
  }
  function touch() {
    idle = 0;
    ghost = null;
  }
  function sweep(i, delta) {
    const st = Math.sign(delta) * 0.5;
    let left = Math.abs(delta),
      moved = 0;
    while (left > 0) {
      const s = Math.min(0.5, left) * Math.sign(st),
        a = norm(ang[i] + s);
      if (!ok(i, a)) {
        const b = blocker(i, a);
        bump(i, b, left);
        break;
      }
      ang[i] = a;
      moved += s;
      left -= 0.5;
    }
    vel[i] = moved;
    if (moved) {
      home[i] = 0;
      glide(i, moved);
    }
    return moved;
  }
  let lastBump = 0;
  function bump(i, b, force) {
    const t = performance.now();
    if (t - lastBump < 140) return;
    lastBump = t;
    if (b >= 0) {
      shiver[b] = 1;
      Sound.play('metal', Math.min(0.6, 0.2 + force * 0.03), 1 + b * 0.09, pan(B0.A[b].x));
      buzz(12);
    } else {
      Sound.play('wood', 0.45, 0.9, pan(B0.A[i].x));
    }
  }
  function settle(i) {
    const x = dif(ang[i], B0.e[i]);
    if (Math.abs(x) < 8 && !home[i]) {
      sweep(i, x);
      if (Math.abs(dif(ang[i], B0.e[i])) < 0.6) {
        ang[i] = B0.e[i];
        home[i] = 1;
        {
          const n = home.reduce((a, b) => a + b),
            x = pan(B0.A[i].x);
          Sound.play('pat', 0.6, 0.8, x);
          Sound.play('clampset', 0.45, 1.1, x, 0.03);
          Sound.play('drop' + n, 0.3, [0.8, 0.95, 1.12][n - 1], x, 0.16);
        }
        buzz(20);
      }
    }
    if (home.every(Boolean) && !won) win();
  }
  function win() {
    won = true;
    ghost = null;
    root.classList.add('free');
    on.solved();
    on.say('The lid is loose. Slide it off.');
    later(() => {
      Sound.play('clampfree', 0.7);
      Sound.play('bell', 0.4, 0.9, 0, 0.22);
    }, 380);
    lid.ty = -7;
  }
  function off() {
    if (lid.gone) return;
    lid.gone = 1;
    const m = Math.hypot(lid.tx, lid.ty) || 1;
    lid.tx *= 460 / m;
    lid.ty = m < 20 ? -460 : (lid.ty * 460) / m;
    Sound.play('slide', 0.7, 0.75);
    Sound.play('wood', 0.6, 0.7, 0, 0.34);
    Sound.play('drop3', 0.25, 1.25, 0, 0.6);
    on.say('There it is.');
    later(() => on.finished(), calm ? 200 : 1100);
  }
  // hints come from a live solver, so they are right from any position
  function plan() {
    let s = ang.map((a) => Math.round(a / (360 / N)) % N);
    if (!s.every((a, i) => M.free(s, i, a))) {
      const c = [0, 1, -1];
      let f = null;
      for (const x of c)
        for (const y of c)
          for (const z of c) {
            const t = [s[0] + x, s[1] + y, s[2] + z].map((v) => (v + N) % N);
            if (!f && t.every((a, i) => M.free(t, i, a))) f = t;
          }
      if (!f) return null;
      s = f;
    }
    const r = solve(M, s, 4e5);
    if (!r || !r.path || r.path.length < 2) return null;
    const p = r.path,
      i = p[1].findIndex((v, k) => v != p[0][k]);
    let k = 1;
    while (p[k + 1] && p[k + 1].every((v, q) => q == i || v == p[k][q])) k++;
    const to = (p[k][i] * 360) / N;
    let dir = 0;
    for (const w of [1, -1]) {
      let a = s[i],
        good = true;
      while (a != p[k][i]) {
        a = (a + w + N) % N;
        if (!M.free(s, i, a)) {
          good = false;
          break;
        }
      }
      if (good) {
        dir = w;
        break;
      }
    }
    return { i, to, dir, left: r.d, rest: Math.abs(dif(to, B0.e[i])) < 1 };
  }
  function hint() {
    if (won || auto) return;
    wake();
    idle = 0;
    const p = plan();
    if (!p) {
      on.say('Give any loose arm a small swing first.');
      return;
    }
    const key = p.i + ':' + p.to;
    if (hs.key != key) hs = { key, n: 0 };
    hs.n++;
    const name = ['round', 'square', 'triangle'][p.i];
    if (hs.n == 1) {
      shiver[p.i] = 2;
      on.say('');
      Sound.play('drop' + (1 + (drip++ % 3)), 0.3);
    } else if (hs.n == 2) {
      shiver[p.i] = 2;
      on.say(
        p.rest
          ? `The arm with the ${name} mark can go home now. Its scratches show the way.`
          : `The arm with the ${name} mark is not going home yet. It only needs to step out of the way.`,
      );
    } else if (hs.n == 3) {
      ghost = p;
      on.say('Swing it to here.');
    } else run(p);
  }
  function run(p, then) {
    auto = { ...p, then };
    ghost = null;
  }
  function solveAll() {
    const p = plan();
    if (p) run(p, solveAll);
    else if (!won) {
      B0.e.forEach((e, i) => {
        ang[i] = e;
        home[i] = 1;
      });
      win();
    }
  }
  const S = root,
    pos = (e) => {
      const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(S.getScreenCTM().inverse());
      return [q.x, q.y];
    };
  listen(S, 'pointerdown', (e) => {
    wake();
    if (held || auto) return;
    const p = pos(e);
    touch();
    if (won) {
      if (!lid.gone && p[0] > 30 && p[0] < 320 && p[1] > 30 && p[1] < 400)
        held = { id: e.pointerId, lid: 1, p };
    } else {
      let b = -1,
        m = 30;
      ang.forEach((a, i) => {
        const P = pts(B0.A[i], a);
        for (let k = 1; k < P.length; k++) {
          const q = sd(P[k - 1], P[k], p, [p[0] + 0.01, p[1]]);
          if (q < m) {
            m = q;
            b = i;
          }
        }
      });
      if (b < 0) return;
      const A = B0.A[b];
      held = { id: e.pointerId, i: b, a: Math.atan2(p[1] - A.y, p[0] - A.x), want: 0 };
    }
    if (held) {
      try {
        S.setPointerCapture(e.pointerId);
      } catch {}
      S.classList.add('held');
    }
  });
  listen(S, 'pointermove', (e) => {
    if (!held || e.pointerId != held.id) return;
    const p = pos(e);
    idle = 0;
    if (held.lid) {
      Sound.grain('slide', 0.16, 0.7);
      lid.tx = p[0] - held.p[0];
      lid.ty = p[1] - held.p[1] - 7;
      if (Math.hypot(lid.tx, lid.ty) > 120) {
        held = null;
        S.classList.remove('held');
        off();
      }
      return;
    }
    const A = B0.A[held.i];
    if (Math.hypot(p[0] - A.x, p[1] - A.y) < 12) return;
    const a = Math.atan2(p[1] - A.y, p[0] - A.x);
    let x = ((a - held.a) * 180) / Math.PI;
    if (x > 180) x -= 360;
    if (x < -180) x += 360;
    held.a = a;
    held.want += x;
    const mv = sweep(held.i, held.want);
    held.want -= mv;
    held.want = Math.max(-200, Math.min(200, held.want));
    if (Math.abs(dif(ang[held.i], B0.e[held.i])) < 3 && !home[held.i]) settle(held.i);
  });
  const up = (e) => {
    if (!held || e.pointerId != held.id) return;
    const h = held;
    held = null;
    S.classList.remove('held');
    if (h.lid) {
      if (Math.hypot(lid.tx, lid.ty) < 12 || Math.hypot(lid.tx, lid.ty) > 70) off();
      else {
        lid.tx = 0;
        lid.ty = -7;
      }
    } else if (!won) settle(h.i);
  };
  listen(S, 'pointerup', up);
  listen(S, 'pointercancel', up);
  let was = 0;
  function loop(t) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (t - was) / 1000 || 0);
    was = t;
    frame(dt, t / 1000);
  }
  function frame(dt, t) {
    idle += dt;
    if (idle > 30 && !won && !auto && hs.n == 0) {
      hint();
    }
    if (auto) {
      const p = auto,
        x = p.dir > 0 ? norm(p.to - ang[p.i]) : -norm(ang[p.i] - p.to),
        st = Math.sign(x) * Math.min(Math.abs(x), (calm ? 999 : 150) * dt);
      if (Math.abs(x) < 0.6 || Math.abs(x) > 359.4) {
        ang[p.i] = norm(p.to);
        auto = null;
        home[p.i] = 0;
        settle(p.i);
        touch();
        if (!won && p.then) p.then();
      } else if (st && !sweep(p.i, st)) {
        ang[p.i] = norm(p.to);
        auto = null;
        settle(p.i);
        if (!won && p.then) p.then();
      }
    }
    const arms = root.querySelectorAll('.arm'),
      sh = root.querySelectorAll('.sh');
    ang.forEach((a, i) => {
      shiver[i] = Math.max(0, shiver[i] - dt * 1.6);
      const w = calm ? 0 : shiver[i] * 1.3 * Math.sin(t * 48),
        P = pts(B0.A[i], a + w),
        q = d(P),
        g = arms[i],
        up = home[i] ? 3 : 7;
      g.querySelectorAll('.ring,.hit,.b,.g,.l').forEach((e) => e.setAttribute('d', q));
      g.querySelector('.t').innerHTML = tips[i](P.at(-1));
      g.querySelector('.slot').setAttribute(
        'transform',
        `translate(${B0.A[i].x} ${B0.A[i].y}) rotate(${a + 40})`,
      );
      g.querySelector('.b').setAttribute('stroke', shiver[i] > 0.05 ? '#fff0b8' : '#6b4513');
      sh[i].setAttribute('d', q);
      sh[i].setAttribute('transform', `translate(2 ${up})`);
      g.setAttribute('aria-valuenow', Math.round(a));
      g.setAttribute('aria-valuetext', home[i] ? 'resting on its pad' : Math.round(a) + ' degrees');
    });
    const G = $('gh');
    if (ghost) {
      G.setAttribute('d', d(pts(B0.A[ghost.i], ghost.to)));
      G.setAttribute('opacity', 0.38 + 0.18 * Math.sin(t * 4));
    } else G.setAttribute('opacity', 0);
    const f = calm ? 1 : 1 - Math.exp(-dt * (lid.gone ? 5 : 18));
    lid.x += (lid.tx - lid.x) * f;
    lid.y += (lid.ty - lid.y) * f;
    $('lid').setAttribute('transform', `translate(${lid.x.toFixed(1)} ${lid.y.toFixed(1)})`);
  }
  $('lid').tabIndex = -1;
  listen(window, 'keydown', (e) => {
    if (won && !lid.gone && (e.key == 'Enter' || e.key == ' ') && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      off();
    }
  });
  Sound.prepare();
  load(opts.level ?? 0);
  raf = requestAnimationFrame(loop);
  on.ready();
  return {
    hint,
    /** Swings every arm home, one after another, then slides the lid off. */
    solve() {
      wake();
      if (won) off();
      else if (!auto) solveAll();
    },
    dispose() {
      cancelAnimationFrame(raf);
      gone.abort();
      timers.forEach(clearTimeout);
      root.remove();
    },
  };
}
