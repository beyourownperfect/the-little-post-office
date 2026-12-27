// Five small stamps after Indian folk painting: bold ink outlines, flat bright colour, every gap filled with pattern.
import { canvas } from './canvas.js';
/** Five stamps, in the order of INDIAN_STAMP_IDS in domain/envelope.ts. Each draws a fresh 512 by 624 canvas. */
export const STAMPS = (() => {
  const PI = Math.PI,
    INKY = '#2a1420',
    R = (
      (s) => () =>
        (s = (s * 16807) % 2147483647) / 2147483647
    )(41);
  const mk = (draw) => () =>
    canvas(512, 624, (g, W, H) => {
      g.scale(2, 2);
      g.lineJoin = g.lineCap = 'round';
      const k = {
        g,
        p(d, f, s = INKY, w = 2.2) {
          const q = new Path2D(d);
          if (f) {
            g.fillStyle = f;
            g.fill(q);
          }
          if (s) {
            g.strokeStyle = s;
            g.lineWidth = w;
            g.stroke(q);
          }
          return q;
        },
        c(x, y, r, f, s, w = 1.6) {
          g.beginPath();
          g.arc(x, y, r, 0, 7);
          if (f) {
            g.fillStyle = f;
            g.fill();
          }
          if (s) {
            g.strokeStyle = s;
            g.lineWidth = w;
            g.stroke();
          }
        },
        petal(x, y, l, w, a, f, s = INKY, lw = 1.8) {
          g.save();
          g.translate(x, y);
          g.rotate(a);
          const q = new Path2D(
            `M0 0C${-w} ${-l * 0.35} ${-w * 0.8} ${-l * 0.75} 0 ${-l}C${w * 0.8} ${-l * 0.75} ${w} ${-l * 0.35} 0 0Z`,
          );
          g.fillStyle = f;
          g.fill(q);
          if (s) {
            g.strokeStyle = s;
            g.lineWidth = lw;
            g.stroke(q);
          }
          g.restore();
        },
        flower(x, y, r, a, b, n = 8) {
          for (let i = 0; i < n; i++) k.petal(x, y, r, r * 0.42, (i * 2 * PI) / n, a, INKY, 1.2);
          k.c(x, y, r * 0.3, b, INKY, 1.2);
        },
        inside(q, f) {
          g.save();
          g.clip(q);
          f();
          g.restore();
        },
        at(x, y, a, sx, sy, f) {
          g.save();
          g.translate(x, y);
          g.rotate(a);
          g.scale(sx, sy);
          f();
          g.restore();
        },
      };
      g.fillStyle = '#fff4dc';
      g.fillRect(0, 0, 256, 312);
      draw(k);
      // ink that has soaked unevenly into paper
      for (let i = 0; i < 900; i++) {
        g.fillStyle = R() < 0.5 ? '#fff3' : '#3a1a1014';
        g.fillRect(20 + R() * 216, 20 + R() * 272, 0.6 + R() * 2.4, 0.7);
      }
      g.fillStyle = '#000';
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i <= 9; i++)
        for (const y of [-1, 313]) {
          g.beginPath();
          g.arc(i * 28.44, y, 8.2, 0, 7);
          g.fill();
        }
      for (let i = 1; i < 11; i++)
        for (const x of [-1, 257]) {
          g.beginPath();
          g.arc(x, i * 28.36, 8.2, 0, 7);
          g.fill();
        }
    });
  // the painted frame: a band of petals or triangles between two ink lines, and the word below
  function frame(k, o) {
    const { g } = k,
      x0 = 20,
      y0 = 20,
      w = 216,
      h = 272;
    g.fillStyle = o.band;
    g.fillRect(x0, y0, w, h);
    g.fillStyle = o.ground;
    g.fillRect(38, 38, 180, 204);
    const bit = (x, y, a, i) =>
      k.at(x, y, a, 1, 1, () => {
        if (o.edge == 'petal') {
          k.petal(0, 7, 14, 6, 0, i % 2 ? o.a : o.b, INKY, 1.1);
          k.c(0, 5.4, 1.7, '#fff4dc');
        } else {
          k.p('M-7.5 7L0 -6L7.5 7Z', i % 2 ? o.a : o.b, INKY, 1.1);
          k.c(0, 3, 1.7, '#fff4dc');
        }
      });
    for (let i = 0; i < 12; i++) {
      bit(47 + i * 14.7, 29, 0, i);
    }
    for (let i = 0; i < 14; i++) {
      bit(29, 47 + i * 14.4, -PI / 2, i);
      bit(227, 47 + i * 14.4, PI / 2, i);
    }
    for (const x of [29, 227]) k.flower(x, 29, 8, o.a, o.b, 6);
    g.strokeStyle = INKY;
    g.lineWidth = 2;
    g.strokeRect(x0, y0, w, h);
    g.strokeRect(38, 38, 180, 204);
    g.lineWidth = 1;
    g.strokeRect(41.5, 41.5, 173, 197);
    g.fillStyle = o.word;
    g.font = "31px 'Rozha One',serif";
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    g.fillText(o.text, 33, 277);
    g.textAlign = 'right';
    g.font = "29px 'Rozha One',serif";
    g.fillText('₹5', 223, 277);
  }
  const PINK = '#e0337a',
    RED = '#cf2b2b',
    ORANGE = '#f07a1c',
    YEL = '#fbbf24',
    GREEN = '#1f8a4c',
    TEAL = '#0f8f97',
    BLUE = '#1d4fa8',
    CREAM = '#fff1cf',
    PURP = '#7a2f86';
  return [
    // peacock, for friendship
    mk((k) => {
      const { g } = k;
      frame(k, {
        band: YEL,
        ground: '#ffe9b0',
        a: RED,
        b: GREEN,
        edge: 'petal',
        word: '#a11d33',
        text: 'मित्रता',
      });
      for (let i = 0; i < 11; i++) {
        const a = (i - 5) * 0.262;
        k.petal(134, 196, 130 - Math.abs(i - 5) * 9, 19, a, i % 2 ? GREEN : TEAL);
        k.at(134, 196, a, 1, 1, () => {
          const y = -104 + Math.abs(i - 5) * 9;
          g.strokeStyle = '#d9f2b0';
          g.lineWidth = 1;
          for (let j = 0; j < 7 - Math.abs(i - 5) * 0.7; j++) {
            g.beginPath();
            g.moveTo(0, -26 - j * 9);
            g.lineTo(-7, -33 - j * 9);
            g.moveTo(0, -26 - j * 9);
            g.lineTo(7, -33 - j * 9);
            g.stroke();
          }
          k.c(0, y, 10, YEL, INKY, 1.4);
          k.c(0, y, 6.6, ORANGE);
          k.c(0, y + 1, 4, BLUE, INKY, 1);
        });
      }
      const b = k.p(
        'M136 226C106 226 92 200 102 172C108 154 108 140 102 128C96 114 104 100 117 100C132 100 137 114 132 130C127 148 164 156 168 190C170 214 156 226 136 226Z',
        BLUE,
      );
      k.inside(b, () => {
        g.strokeStyle = '#8fd0ef';
        g.lineWidth = 1.4;
        for (let r = 0; r < 9; r++)
          for (let c = 0; c < 9; c++) {
            g.beginPath();
            g.arc(92 + c * 10 + (r % 2) * 5, 150 + r * 9, 5, 0, PI);
            g.stroke();
          }
      });
      k.petal(150, 212, 44, 15, -0.75, PINK);
      k.petal(148, 211, 29, 8, -0.75, YEL, INKY, 1.2);
      k.p('M102 111L86 117L103 122Z', ORANGE);
      k.c(112, 113, 5, CREAM, INKY);
      k.c(111, 113, 2, INKY);
      for (const [x, y] of [
        [104, 80],
        [115, 76],
        [127, 79],
      ]) {
        k.p(`M117 101L${x} ${y}`, 0, INKY, 1.6);
        k.c(x, y, 4, PINK, INKY, 1.2);
      }
      for (let i = 0; i < 4; i++)
        k.p(`M${101 + i} ${134 + i * 4}Q117 ${142 + i * 4} ${131 - i} ${134 + i * 4}`, 0, YEL, 1.6);
      k.p('M126 226V237M144 226V237', 0, ORANGE, 3);
      for (const x of [56, 76, 186, 203]) k.flower(x, 224, 10, PINK, YEL, 6);
    }),
    // elephant, for respect
    mk((k) => {
      const { g } = k;
      frame(k, { band: PINK, ground: '#ffd36b', a: YEL, b: BLUE, edge: 'tri', word: '#fff1cf', text: 'आदर' });
      for (let i = 0; i < 16; i++) k.petal(128, 130, 100, 7, (i * PI) / 8 + 0.2, '#ffc13d', null);
      k.p('M196 158Q210 172 203 192', 0, INKY, 3);
      k.c(203, 194, 3.5, RED, INKY, 1);
      for (const x of [112, 166]) k.p(`M${x} 176H${x + 20}V226H${x}Z`, '#5b6fa8');
      k.p('M90 172H110V228H90ZM180 172H200V228H180Z', '#7b90c9');
      k.p('M88 186C78 146 100 122 142 122C184 122 204 146 200 186C176 198 112 198 88 186Z', '#7b90c9');
      const s = k.p('M112 124C132 117 162 117 180 127L184 188C160 197 126 197 106 189Z', RED);
      k.inside(s, () => {
        for (let y = 136; y < 190; y += 17)
          for (let x = 110; x < 190; x += 16) k.flower(x + (y % 2) * 8, y, 6.5, YEL, GREEN, 6);
        g.strokeStyle = YEL;
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(100, 186);
        g.quadraticCurveTo(145, 201, 190, 184);
        g.stroke();
      });
      for (let i = 0; i < 8; i++) {
        const x = 110 + i * 10.4,
          y = 191 + Math.sin((i / 7) * PI) * 4.5;
        k.p(`M${x} ${y}V${y + 7}`, 0, INKY, 1.4);
        k.c(x, y + 8, 3, i % 2 ? GREEN : ORANGE, INKY, 1);
      }
      k.p(
        'M94 116C70 108 50 124 52 148C53 170 46 186 52 202C56 213 70 211 69 201C68 193 62 196 62 200C58 188 70 178 72 166C92 172 108 156 106 138C105 126 102 120 94 116Z',
        '#7b90c9',
      );
      k.p('M98 126C122 124 126 154 108 170C98 162 92 144 98 126Z', '#e88aa8');
      k.p('M71 164Q58 178 48 172Q60 170 64 158Z', CREAM, INKY, 1.6);
      k.p('M94 116C80 110 66 114 60 124Q74 138 92 132Z', GREEN);
      k.c(76, 122, 4, YEL, INKY, 1);
      k.p('M68 142Q75 136 82 142Q75 148 68 142Z', CREAM, INKY, 1.4);
      k.c(75, 142, 2.4, INKY);
      for (let i = 0; i < 4; i++) k.p(`M${53 - i * 0.7} ${168 + i * 8}H${65 - i}`, 0, YEL, 1.6);
      k.p('M145 122V72', 0, INKY, 4);
      k.p('M145 122V72', 0, YEL, 1.8);
      const u = k.p(
        'M106 82C112 50 178 50 184 82Q174 76 165 83Q155 76 145 83Q135 76 125 83Q116 76 106 82Z',
        PURP,
      );
      k.inside(u, () => {
        for (const x of [125, 145, 165]) k.petal(x, 84, 32, 5, (x - 145) * 0.012, YEL, INKY, 1);
      });
      k.c(145, 55, 4.5, ORANGE, INKY, 1.4);
      for (let i = 0; i < 5; i++) k.c(106 + i * 19.5, 88, 2.8, RED, INKY, 1);
      k.p('M42 230H214', 0, INKY, 2);
      for (let i = 0; i < 14; i++) k.petal(48 + i * 12.4, 239, 8, 4, 0, i % 2 ? GREEN : RED, INKY, 1);
    }),
    // lotus, for love
    mk((k) => {
      const { g } = k;
      frame(k, {
        band: TEAL,
        ground: '#143a7a',
        a: PINK,
        b: YEL,
        edge: 'petal',
        word: '#fff1cf',
        text: 'प्रेम',
      });
      k.c(128, 118, 60, '#f7a823', INKY, 2);
      k.c(128, 118, 52, '#ffd766', INKY, 1.2);
      for (let i = 0; i < 28; i++)
        k.petal(
          128 + 53 * Math.sin((i * PI) / 14),
          118 - 53 * Math.cos((i * PI) / 14),
          13,
          4.5,
          (i * PI) / 14,
          RED,
          INKY,
          1,
        );
      for (let r = 0; r < 4; r++) {
        g.strokeStyle = ['#5cc3d6', '#9fe0e4'][r % 2];
        g.lineWidth = 2;
        g.beginPath();
        for (let x = 42; x <= 214; x += 2)
          g[x > 42 ? 'lineTo' : 'moveTo'](x, 202 + r * 10 + 3 * Math.sin(x * 0.21 + r));
        g.stroke();
      }
      for (const s of [-1, 1])
        k.at(128 + s * 56, 200, 0, s, 1, () => {
          const q = k.p('M-24 4C-20 -16 24 -18 30 2C22 16 -16 18 -24 4Z', GREEN);
          k.inside(q, () => {
            g.strokeStyle = '#bfe68a';
            g.lineWidth = 1.3;
            for (let i = 0; i < 8; i++) {
              g.beginPath();
              g.moveTo(2, 2);
              g.lineTo(2 + 40 * Math.cos((i * PI) / 4), 2 + 26 * Math.sin((i * PI) / 4));
              g.stroke();
            }
          });
        });
      for (const [n, l, w, c, sp] of [
        [8, 84, 20, '#c81f63', 0.36],
        [7, 92, 20, '#ec5a96', 0.3],
        [5, 88, 19, '#f98fb8', 0.27],
        [3, 76, 17, '#ffc3d6', 0.24],
      ])
        for (let i = 0; i < n; i++) {
          const j = i % 2 ? n - 1 - (i >> 1) : i >> 1,
            a = (j - (n - 1) / 2) * sp;
          k.petal(128, 196, l, w, a, c);
          k.at(128, 196, a, 1, 1, () => {
            g.strokeStyle = '#ffffff88';
            g.lineWidth = 1.1;
            for (const x of [-3.5, 0, 3.5]) {
              g.beginPath();
              g.moveTo(x * 0.5, -l * 0.42);
              g.lineTo(x, -l * 0.76);
              g.stroke();
            }
          });
        }
      k.p('M96 194Q128 214 160 194Q150 210 128 211Q106 210 96 194Z', GREEN);
      for (const [x, y] of [
        [56, 60],
        [200, 60],
        [52, 110],
        [204, 110],
        [56, 158],
        [200, 158],
      ])
        k.flower(x, y, 8, CREAM, ORANGE, 6);
    }),
    // two fish, for affection
    mk((k) => {
      const { g } = k;
      frame(k, {
        band: '#2b5fb5',
        ground: '#d8f0e4',
        a: ORANGE,
        b: YEL,
        edge: 'tri',
        word: '#fff1cf',
        text: 'स्नेह',
      });
      g.strokeStyle = '#4ea7ad';
      g.lineWidth = 1.5;
      for (let r = 0; r < 12; r++)
        for (let c = 0; c < 10; c++) {
          g.beginPath();
          g.arc(46 + c * 18 + (r % 2) * 9, 54 + r * 16, 7, PI, 0);
          g.stroke();
        }
      const fish = (a, b, c) => {
        k.p('M34 -8L72 -34Q62 0 72 34L34 8Z', b);
        for (let i = -3; i < 4; i++) k.p(`M42 ${i * 2}L66 ${i * 8}`, 0, CREAM, 1.4);
        k.p('M-18 -27Q6 -52 28 -20Z', c);
        k.p('M-10 27Q4 44 20 22Z', c);
        const q = k.p('M-72 2C-52 -40 14 -40 46 0C14 40 -52 40 -72 2Z', a);
        k.inside(q, () => {
          for (let r = 0; r < 9; r++)
            for (let i = 0; i < 9; i++) {
              g.beginPath();
              g.arc(-26 + i * 10, -36 + r * 9 + (i % 2) * 4.5, 6, -PI / 2, PI / 2);
              g.strokeStyle = INKY;
              g.lineWidth = 1.3;
              g.stroke();
              k.c(-24 + i * 10, -36 + r * 9 + (i % 2) * 4.5, 1.5, YEL);
            }
          g.fillStyle = b;
          g.beginPath();
          g.ellipse(-62, 0, 32, 44, 0, 0, 7);
          g.fill();
          g.strokeStyle = INKY;
          g.lineWidth = 2;
          g.stroke();
          g.strokeStyle = CREAM;
          g.lineWidth = 2;
          g.beginPath();
          g.ellipse(-62, 0, 27, 40, 0, -1.2, 1.2);
          g.stroke();
        });
        k.p('M-72 2C-52 -40 14 -40 46 0C14 40 -52 40 -72 2Z', 0, INKY, 2.6);
        k.c(-51, -6, 7.5, CREAM, INKY, 2);
        k.c(-52, -6, 3.4, INKY);
        k.p('M-70 5Q-62 9 -57 6', 0, INKY, 1.8);
      };
      k.at(128, 92, -0.13, 0.98, 0.98, () => fish(RED, PINK, YEL));
      k.at(128, 188, -0.13, -0.98, 0.98, () => fish(TEAL, BLUE, ORANGE));
      k.flower(128, 140, 15, PINK, YEL, 8);
      for (const [x, y] of [
        [58, 140],
        [198, 140],
      ])
        k.flower(x, y, 10, ORANGE, CREAM, 6);
      for (const x of [84, 172]) k.petal(x, 148, 17, 5, x < 128 ? -1.57 + 3.14 : -1.57, GREEN, INKY, 1.2);
    }),
    // a parrot with a letter, for the letter itself
    mk((k) => {
      const { g } = k;
      frame(k, {
        band: '#c2261f',
        ground: '#fff0c4',
        a: GREEN,
        b: YEL,
        edge: 'petal',
        word: '#ffe08a',
        text: 'चिट्ठी',
      });
      for (let y = 54, r = 0; y < 240; y += 22, r++)
        for (let x = 54 + (r % 2) * 13; x < 212; x += 26) {
          k.c(x, y, 1.9, ORANGE);
          for (let i = 0; i < 4; i++)
            k.c(x + 4.6 * Math.cos((i * PI) / 2), y + 4.6 * Math.sin((i * PI) / 2), 1.1, PINK);
        }
      k.p('M42 212C84 194 128 222 214 190', 0, INKY, 9);
      k.p('M42 212C84 194 128 222 214 190', 0, '#9a5a24', 5.5);
      for (const [x, y, a, l] of [
        [64, 204, -2.5, 30],
        [78, 206, 2.7, 28],
        [190, 199, -0.5, 38],
        [202, 194, 0.7, 40],
        [176, 204, 2.7, 30],
        [204, 196, 2.4, 32],
        [56, 206, -0.5, 32],
      ]) {
        k.petal(x, y, l, 9, a, GREEN);
        k.at(x, y, a, 1, 1, () => k.p(`M0 -4V${-l * 0.8}`, 0, '#c9ec8c', 1.2));
      }
      k.p('M150 150L198 228L184 232L172 226L162 233L132 180Z', BLUE);
      k.p('M152 172L180 226M146 180L168 228', 0, '#9fd6f2', 1.6);
      const b = k.p(
        'M92 84C96 58 134 56 140 84C166 104 176 140 158 172C146 196 112 196 98 168C88 146 102 124 98 108C94 100 90 94 92 84Z',
        '#3fae49',
      );
      k.inside(b, () => {
        g.strokeStyle = '#d7f28c';
        g.lineWidth = 1.3;
        for (let r = 0; r < 9; r++)
          for (let c = 0; c < 6; c++) {
            g.beginPath();
            g.arc(92 + c * 10 + (r % 2) * 5, 122 + r * 9, 4.6, 0, PI);
            g.stroke();
          }
      });
      const w = k.p('M136 110C168 122 178 158 160 194C140 184 122 152 136 110Z', '#157a44');
      k.inside(w, () => {
        for (let i = 0; i < 5; i++)
          k.p(
            `M${134 + i * 3} ${126 + i * 13}Q${152 + i * 2} ${132 + i * 13} ${174} ${122 + i * 13}`,
            0,
            i % 2 ? YEL : '#a9e07a',
            2.4,
          );
      });
      k.p('M136 110C168 122 178 158 160 194C140 184 122 152 136 110Z', 0);
      k.p('M97 106Q118 118 142 98L144 105Q120 127 98 114Z', PINK, INKY, 1.6);
      k.p('M94 78C76 74 70 92 82 106C84 98 90 97 96 97Z', RED);
      k.c(112, 82, 7.5, CREAM, INKY);
      k.c(111, 82, 3.2, INKY);
      k.p('M112 192V204M126 194V207', 0, ORANGE, 3.4);
      k.at(70, 122, -0.16, 1, 1, () => {
        k.p('M-24 -16H24V16H-24Z', CREAM);
        k.p('M-24 -16L0 4L24 -16', 0, INKY, 1.8);
        k.c(0, 4, 5, RED, INKY, 1.4);
        for (let i = 0; i < 6; i++) k.p(`M${-24 + i * 9} 16l4 0`, 0, i % 2 ? BLUE : RED, 3);
      });
      k.p('M80 104L74 108', 0, INKY, 2);
      k.flower(196, 66, 13, PINK, YEL, 8);
      k.flower(62, 66, 10, ORANGE, CREAM, 6);
      k.flower(200, 100, 8, BLUE, YEL, 6);
    }),
  ];
})();
