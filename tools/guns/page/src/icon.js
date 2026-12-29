// The inventory pictures: a gun square from the right, muzzle right, 128 by 56, and 64 by 28 for the small places. A
// gun is a list of parts, back to front, each made of a few shapes. One light falls on every shape, from the upper
// left, worked out from its outline: a worn top edge, flat faces in two or three whole tones, a dark foot. Each part
// keeps its own dark line, so any one can be left out or swapped. A finish has eight shades to a stuff and this
// picture eleven, so each is mixed from its neighbours.
const eleven = (r) =>
  Array.from({ length: 11 }, (_, i) => {
    const t = i * 0.7,
      j = Math.min(6, Math.floor(t));
    return r[j].map((v, c) => Math.round(v + (r[j + 1][c] - v) * (t - j)));
  });
const ROUND = [9.4, 7.6, 6.2, 5, 3.8, 2.6, 1.4];
// coat: the colour and the design, which lies on the picture as it lies on the gun, by the metre.
function easel(coat, step) {
  const kinds = (f) => {
      const [S, P, , V, G, , E, , , B] = f.map(eleven);
      return { S, P, V, G, B, E };
    },
    SETS = coat.steps.map(kinds),
    BARE = kinds(FACTORY.steps[0]),
    W = 128,
    H = 56,
    parts = [];
  const part = (name, draw, own, [dx, dy] = [0, 0]) => {
    const g = new Map(),
      key = (x, y) => (y + dy) * W + x + dx,
      has = (x, y) => g.has(key(x, y));
    const at = (x, y, m, s) => {
      if (x + dx >= 0 && y + dy >= 0 && x + dx < W && y + dy < H) g.set(key(x, y), [m, s]);
    };
    // Darker or lighter than what is there already.
    const tint = (x, y, by) => {
      const q = g.get(key(x, y));
      if (q) q[1] += by;
    };
    // Rows of shades from a corner: a letter chooses the stuff, a dot is empty.
    const rows = (x0, y0, m, list) =>
      list.forEach((r, j) => {
        let x = x0,
          k = m;
        for (const c of r) {
          if ('SPVGBE'.includes(c)) {
            k = c;
            continue;
          }
          if (c !== '.') at(x, y0 + j, k, +c);
          x++;
        }
      });
    // Any outline, by what lies inside it. round: a bar along the bore, lit by its height; else a flat face with its
    // edges worn.
    const cast = (inside, [x0, y0, x1, y1], m, { base = 5, round, wide = x1 - x0, tall = y1 - y0 } = {}) => {
      for (let x = x0; x < x1; x++) {
        const run = [];
        for (let y = y0; y < y1; y++) if (inside(x + 0.5, y + 0.5)) run.push(y);
        for (const y of run) {
          const l = inside(x - 0.5, y + 0.5),
            r = inside(x + 1.5, y + 0.5),
            u = inside(x + 0.5, y - 0.5),
            d = inside(x + 0.5, y + 1.5),
            n = run.length,
            t = (y - run[0]) / Math.max(1, n - 1),
            q = ((x - x0) / wide + (y - y0) / tall) / 2;
          at(
            x,
            y,
            m,
            round
              ? ROUND[Math.round(t * 6)] + base - 5 + (l ? (r ? 0 : -1.2) : 0.8)
              : !u
                ? base + 3.8
                : !d
                  ? base - 3
                  : !l
                    ? base + 2
                    : !r
                      ? base - 2
                      : base + (q < 0.34 ? 1 : q > 0.66 ? -1 : 0),
          );
        }
      }
    };
    const box = (x, y, w, h, m, o = {}) => {
      const c = o.cut || 0;
      cast(
        (a, b) =>
          a > x && a < x + w && b > y && b < y + h && Math.min(a - x, x + w - a) + Math.min(b - y, y + h - b) > c + 0.5,
        [x, y, x + w, y + h],
        m,
        o,
      );
    };
    const poly = (p, m, o) => {
      const X = p.map((q) => q[0]),
        Y = p.map((q) => q[1]);
      cast(
        (x, y) => {
          let in_ = false;
          for (let i = 0, j = p.length - 1; i < p.length; j = i++)
            if (
              p[i][1] > y !== p[j][1] > y &&
              x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]
            )
              in_ = !in_;
          return in_;
        },
        [Math.floor(Math.min(...X)), Math.floor(Math.min(...Y)), Math.ceil(Math.max(...X)), Math.ceil(Math.max(...Y))],
        m,
        o,
      );
    };
    // Cut into a face: a dark slot whose lower lip catches the light; a panel sunk a step; a line pressed in, lit
    // along its lower side unless it slants.
    const slot = (x, y, w, h) => {
      for (let i = 0; i < w; i++) {
        for (let j = 0; j < h; j++) {
          const q = g.get(key(x + i, y + j));
          if (q) q[1] = j ? 0.8 : 0.2;
        }
        tint(x + i, y + h, 1.8);
      }
    };
    const panel = (x, y, w, h) => {
      for (let i = 0; i < w; i++)
        for (let j = 0; j < h; j++)
          tint(x + i, y + j, !j ? -3.6 : !i ? -2.6 : j === h - 1 ? 1.8 : i === w - 1 ? 1 : -1);
    };
    const seam = (x0, y0, x1, y1) => {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let i = 0; i <= n; i++) {
        const x = Math.round(x0 + ((x1 - x0) * i) / n),
          y = Math.round(y0 + ((y1 - y0) * i) / n);
        tint(x, y, -3.4);
        if (y0 === y1) tint(x, y + 1, 1.6);
        else if (x0 === x1) tint(x + 1, y, 1.6);
      }
    };
    // Stood on a face: a round head two or three pixels across, and Dorset's violet let into a dark frame.
    const bolt = (x, y, big) => rows(x, y, 'S', big ? ['.97.', '9752', '7421', '.11.'] : ['96', '41']);
    const inlay = (x, y, w, h) => {
      for (let j = -1; j <= h; j++)
        for (let i = -1; i <= w; i++) {
          const edge = j < 0 || i < 0 || j === h || i === w;
          at(
            x + i,
            y + j,
            'V',
            edge
              ? 0
              : [8.8, 7, 5.2, 3.8][Math.min(3, h > 1 ? Math.round((j * 3) / (h - 1)) : 1)] -
                  (i > w * 0.62 ? 1.4 : 0) +
                  (i === 0 && j === 0 ? 0.8 : 0),
          );
        }
    };
    // A toothed rail from x0 up to x1, its teeth two wide and one high over a lit strip.
    const rail = (x0, x1, y, down) => {
      for (let x = x0; x < x1; x++) {
        const c = (x - x0) % 4;
        at(x, y + (down ? 0 : 1), 'P', down ? 6 : c > 1 && c < 4 ? 5 : 7.4);
        if (c < 2) at(x, y + (down ? 1 : 0), 'P', down ? (c ? 2.4 : 3.6) : c ? 8 : 9.6);
      }
    };
    draw({ at, tint, rows, cast, box, poly, slot, panel, seam, bolt, inlay, rail, has });
    parts.push({ name, g, own });
  };
  // What any gun can carry, placed as the M16 carries it; `at` moves it.
  const muzzle = (b, at) => {
    if (b === 1)
      part(
        'silencer',
        ({ box, tint }) => {
          box(110, 16, 16, 7, 'G', { round: 1, cut: 1 });
          box(111, 16, 2, 7, 'V', { round: 1 });
          for (const x of [114, 123]) for (let y = 16; y < 23; y++) tint(x, y, -3.4);
        },
        0,
        at,
      );
    if (b === 2)
      part(
        'muzzle brake',
        ({ box }) => {
          box(112, 18, 11, 3, 'S', { base: 2.4 });
          box(112, 17, 2, 5, 'V', { round: 1 });
          for (const x of [115, 118, 121]) box(x, 16, 2, 7, 'P', { round: 1, base: 5.6 });
        },
        0,
        at,
      );
  };
  const optics = (s, at) => {
    // Red dot: one milled body clamped to the rail, its hood round the glass, a wheel on its side.
    if (s === 1)
      part(
        'red dot',
        ({ poly, rows, seam, slot }) => {
          poly(
            [
              [45, 12],
              [47, 9],
              [59, 9],
              [60, 12],
            ],
            'P',
          );
          poly(
            [
              [46, 9],
              [47, 6],
              [53, 6],
              [55, 3],
              [59, 3],
              [60, 4],
              [60, 9],
            ],
            'P',
            { base: 5.4 },
          );
          rows(56, 5, 'V', ['83', '74', '62']);
          rows(48, 7, 'S', ['97', '42']);
          rows(51, 7, 'E', ['8']);
          seam(46, 9, 59, 9);
          slot(50, 11, 2, 1);
          slot(55, 11, 2, 1);
        },
        1,
        at,
      );
    // Optic: a short scope, a ringed eyepiece behind, a bell in front, two caps, one broad clamp.
    if (s === 2)
      part(
        'optic',
        ({ box, poly, rows, tint, slot }) => {
          poly(
            [
              [47, 13],
              [49, 10],
              [59, 10],
              [61, 13],
            ],
            'P',
          );
          slot(51, 11, 2, 1);
          slot(56, 11, 2, 1);
          box(46, 4, 14, 6, 'P', { round: 1 });
          box(41, 3, 6, 8, 'G', { round: 1, cut: 1 });
          for (const x of [43, 45]) for (let y = 3; y < 11; y++) tint(x, y, -2.6);
          box(58, 3, 7, 8, 'P', { round: 1, cut: 1 });
          box(60, 3, 1, 8, 'V', { round: 1 });
          for (let y = 4; y < 10; y++) rows(64, y, 'V', [y < 6 ? '8' : y < 8 ? '5' : '3']);
          box(50, 3, 5, 2, 'S', { base: 5.6 });
          rows(51, 5, 'S', ['.97.', '9742', '7421', '.31.']);
        },
        1,
        at,
      );
  };
  const under = (g, at) => {
    if (g === 1)
      part(
        'long grip',
        ({ box, tint }) => {
          box(83, 27, 8, 15, 'G', { base: 5.6 });
          for (let y = 30; y < 41; y += 3)
            for (let x = 84; x < 90; x++) {
              tint(x, y, -3);
              tint(x, y + 1, 1);
            }
          box(82, 24, 10, 3, 'P');
          box(82, 42, 10, 2, 'S');
        },
        0,
        at,
      );
    if (g === 2)
      part(
        'laser',
        ({ box, tint }) => {
          box(81, 16, 13, 7, 'P', { round: 1, cut: 1, base: 6.2 });
          box(85, 15, 3, 9, 'S', { round: 1, base: 5.8 });
          box(92, 16, 3, 7, 'G', { round: 1, base: 5.8 });
          box(95, 17, 1, 5, 'V', { base: 7 });
          for (let y = 16; y < 23; y++) tint(90, y, -3.4);
        },
        0,
        at,
      );
  };
  const shade = (s) => Math.max(0, Math.min(10, Math.round(s)));
  // Laid down part by part, each over its own dark line, for which a gun leaves two pixels free all round. The small
  // picture is not the large one shrunk: each part is drawn again at half the size, two pixels by two to one, that
  // one taking whichever of the four stands out most, and is lined again; inside the gun only below and to the right.
  const px = (small) => {
    const w = small ? W / 2 : W,
      h = small ? H / 2 : H,
      out = Array(w * h).fill(null);
    for (const { g, own } of parts) {
      const o = new Map(),
        put = (k, x, y, m, s) => {
          s = shade(s);
          const [n, up] = own
            ? [0, 0]
            : coat.tone(
                'SP..G'.indexOf(m),
                s < 1 ? 0 : s > 9 ? 14 : 1,
                [0.02, (19 - y) / 220, (x - 51) / 220],
                x,
                y,
                step,
              );
          o.set(k, (own ? BARE : SETS[n])[m][Math.min(10, s + Math.round(up * 0.7))]);
        };
      if (!small) for (const [k, [m, s]] of g) put(k, k % W, (k / W) | 0, m, s);
      else {
        const b = new Map();
        for (const [k, q] of g) {
          const j = ((k / W) >> 1) * w + ((k % W) >> 1);
          b.has(j) ? b.get(j).push(q) : b.set(j, [q]);
        }
        for (const [j, q] of b) {
          if (q.length < 2) continue;
          const V = q.filter((c) => c[0] === 'V'),
            u = V.length * 2 >= q.length ? V : q.filter((c) => c[0] !== 'V'),
            a = u.reduce((t, c) => t + c[1], 0) / u.length,
            e = u.reduce((p, c) => (Math.abs(c[1] - a) > Math.abs(p[1] - a) + 0.01 ? c : p), u[0]);
          put(j, (j % w) * 2, ((j / w) | 0) * 2, e[0], a * 0.55 + e[1] * 0.45);
        }
      }
      for (const k of o.keys())
        for (const d of [1, -1, w, -w]) {
          const x = (k % w) + (d === 1) - (d === -1);
          if (!o.has(k + d) && x >= 0 && x < w && k + d >= 0 && k + d < w * h && !(small && d < 0 && out[k + d]))
            out[k + d] = SETS[0].S[0];
        }
      for (const [k, c] of o) out[k] = c;
    }
    const p = new Uint8ClampedArray(w * h * 4);
    out.forEach((c, i) => {
      if (c) p.set([...c, 255], i * 4);
    });
    return p;
  };
  return { part, muzzle, optics, under, px, parts };
}
// A gun's own picture; or, for one with none, its solid seen square from the right with the chosen parts on, at the
// larger scale unless its barrel is too long for it.
function drawIcon(coat, fit, gun = GUNS.m16, step = 0, small) {
  if (gun.icon?.model) return gun.icon({ coat, step }, fit).px(small);
  if (gun.icon) return gun.icon(easel(coat, step), fit).px(small);
  const B = KIT.barrel[fit.barrel],
    far = (gun.tips.Basic + (B.parts.length ? 0.06 : 0)) * 150 + 43 > 126 ? 1 : 0,
    ids = [...KIT.sight[fit.sight].parts, ...B.parts, ...KIT.grip[fit.grip].parts, KIT.mag[fit.mag].part],
    g = join(ids.map((id) => open(gun.sides[id][far], bought(id)))),
    n = small ? 2 : 1,
    w = 128 / n,
    h = 56 / n,
    px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * n * 192 + x * n;
      if (!g.z[i]) continue;
      const s = g.s[i],
        k = g.k[i],
        m = far ? 104 : 150;
      px.set(
        [
          ...(g.own[i] === 1 ? FACTORY : coat).shade(
            k,
            s,
            [0.02, (24 - y * n) / m, (x * n) / m - 0.286],
            x * n,
            y * n,
            step,
          ),
          k === 5 ? CLEAR[s] : 255,
        ],
        (y * w + x) * 4,
      );
    }
  return px;
}

// The picker uses the compact inventory bake and the factory fitting.
function pickerIcon(id, gun) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 28;

  c.getContext('2d').putImageData(
    new ImageData(
      drawIcon(
        skinned(0, 0, maker(id)),
        { sight: ['oracle', 'solstice'].includes(id) ? 3 : 0, grip: 0, mag: 0, barrel: 0 },
        gun,
        0,
        true,
      ),
      64,
      28,
    ),
    0,
    0,
  );
  return c;
}

function attachmentIcons(get, model, paired) {
  // Each revolver pairs its cylinder with its frame. Show it on that choice.
  const slots = ['sight', 'grip', 'mag', 'barrel'];
  if (paired) slots.push('frame');
  for (const slot of slots) {
    const ids = globalThis.ATTACHMENTS?.byGun[model]?.[slot === 'frame' ? 'mag' : slot];
    Array.from(get('fit-' + slot).children).forEach((button, i) => {
      const id = ids?.[i],
        src = globalThis.ATTACHMENTS?.icons[id];
      button.querySelector('img')?.remove();
      if (src) button.prepend(Object.assign(document.createElement('img'), { alt: '', src, width: 64, height: 28 }));
    });
  }
}
