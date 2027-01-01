// Cut for the Commander rig. The jacket is in torso rows, the sleeves and trousers in joint space.
import { courtCut } from '../../../../shared/crew/look.ts';
import { colour, palette } from '../../platform/cloth.ts';
import type { Garment } from './attire.ts';

const { abs, round } = Math;
const web = palette('080a0e 11151d 191f28 252b32 373e47 555d61 757c7b 9da2a0');
const tape = palette('564d3f 7d7963 beba9b e4dcb9 fff1c7 fff9e4');
const ember = palette('1a0f12 411b15 712415 983619 bf4d1c da682c ed8840 f7a759 ffc984');
const claret = palette('120b13 260f19 411522 5e1c2b 812539 9b3042 b44148 df6a58 f59a72');
const gold = palette('331b18 6d381e 925429 be8544 e1ac57 f4d87c fff1cc');
const ink = palette('060912 0a111e 111d2e 18283c 20354a 2a455d 35516b 57738b 95adc0');
const frost = palette('182c3c 354957 516572 748b92 9caeb1 bfd0ce e3e7df fffff2');
const signal = palette('0f272e 175359 277a79 48aa9d 93eddf d9fff1');
const sand = palette('211814 3b281f 523c2e 74553b 976f4a b6905d d0ac73 e5c78d f5da99');
const scarf = palette('0a1c22 0d3137 124950 166062 287873 48968b 71c1ae a3d9b9');
const leather = palette('100b0d 211713 37201b 523226 774c32 996840 bc915c ddb375');

/** Pressure suit. Two black shoulder straps feed into the belt. Reflective tape circles each limb. */
const breach: Garment = {
  suit: ember,
  legs: ember,
  boots: web,
  hem: 43,
  padded: true,
  jacket(x, y, front, tone, fold) {
    const edge = abs(x);
    if (y < 27) return colour(web, tone - 1);
    if (y > 41) return colour(ember, tone + fold - (edge < 2 ? 1.5 : 0));
    if (y >= 38) {
      if (front && edge <= 1 && y === 39) return colour(tape, tone - 2);
      return colour(web, tone - (y === 38 || y === 41 ? 3 : edge === 4 ? 0 : 1.6));
    }
    // A wrapped, load-bearing yoke with silver clasps.
    const strap = edge - (y < 32 ? 5 : 4);
    if (strap >= 0 && strap <= 1) {
      if (y === 31) return colour(tape, tone - 1.1);
      return colour(web, tone - (strap ? 2.8 : 1));
    }
    if (!front && edge < 4 && y >= 29 && y <= 36) {
      if (y === 29 || y === 36 || edge === 3) return colour(web, tone - 2.9);
      if (y === 31 || y === 32) return colour(tape, tone - 1.2);
      return colour(web, tone - (y === 34 && edge < 2 ? 0.65 : 1.9));
    }
    if (front && x === 0) return colour(web, tone - 2.6);
    if (front && y >= 29 && y < 33 && x <= -1 && x >= -3) return colour(web, tone - (y === 29 ? 0.6 : 2.9));
    if (y === 34 || y === 35) return colour(tape, tone - (y === 34 ? 0.9 : 2));
    return colour(ember, tone + fold + (front && x === 1 ? 0.65 : 0));
  },
  trousers(_side, j, u, out, front, low, tone) {
    if (low && front > 0.34 && j <= 4 && abs(u) < 0.82) return colour(web, tone - (j === 1 ? 0.6 : 2));
    if (low && j === 6) return colour(tape, tone - 1.1);
    if (!low && j > 2 && j < 9 && out > 0.32) return colour(web, tone - (j === 4 ? 0.4 : 1.8));
    return colour(ember, tone - (low ? 0.9 : 0.2));
  },
  sleeve: (_side, j, _u, tone) =>
    j <= 1 ? colour(web, tone - 1) : j === 4 || j === 5 ? colour(tape, tone - 1) : colour(ember, tone),
  forearm: (_side, j, _u, tone) =>
    j >= 7 || j < 2 ? colour(web, tone - 1.2) : j === 5 ? colour(tape, tone - 1) : colour(ember, tone),
};

/** High claret collar, ivory sash and a loop of cord on the right. Split tails are lined in gold. */
const guard: Garment = {
  suit: claret,
  legs: web,
  boots: web,
  hem: 49,
  lining: gold,
  boards: true,
  jacket(x, y, front, tone, fold) {
    const edge = abs(x);
    if (y < 28 && edge < 5) return colour(y === 27 ? gold : web, tone - 1);
    if (y >= 38 && y <= 41) {
      if (y === 38 || y === 41) return colour(web, tone - 2.8);
      return colour(front && edge < 2 ? gold : tape, tone - (y === 40 ? 2 : 0.35));
    }
    if (y > 41) {
      if (!front && edge === 0) return colour(web, tone - 1.3);
      if (!front && edge === 3 && y === 43) return colour(gold, tone + 0.45);
      if (front && edge > 3 && y === 43 + round((edge - 4) / 2)) return colour(web, tone - 1.4);
      return colour(claret, tone + fold - 0.3);
    }
    if (front) {
      // Ivory baldric with a narrow gold edge. The cord crosses only one shoulder.
      const sash = x + 5 - round((y - 27) * 0.88);
      if (abs(sash) <= 1) return colour(sash === 1 ? gold : tape, tone - (sash === -1 ? 1 : 0.25));
      if (x >= 2 && x <= 6 && y === 32 - round((x - 3) ** 2 * 0.5)) return colour(gold, tone + (x & 1 ? 0.7 : -0.4));
      if (edge === 2 && y >= 29 && y % 3 === 0) return colour(gold, tone + 0.7);
      if (y === 29 && x > 2 && x < 6) return colour(x === 4 ? claret : tape, tone);
    } else {
      if (y === 30 - round(edge * 0.5)) return colour(gold, tone - 1.6);
      if (edge === 0) return colour(claret, tone - 2);
    }
    return colour(claret, tone + fold);
  },
  trousers: (_side, _j, _u, out, _front, _low, tone) =>
    out > 0.95 ? colour(gold, tone - 1.3) : colour(web, tone - 0.9),
  sleeve: (_side, j, _u, tone) => (j === 1 ? colour(gold, tone - 1) : colour(claret, tone - 0.1)),
  forearm: (_side, j, _u, tone) =>
    j === 6 || j === 8 ? colour(gold, tone) : colour(j > 5 ? web : claret, tone - 0.65),
};

/** A light mantle folds over an inky coat. A broken ring and a single falling thread mark its spine. */
const reach: Garment = {
  suit: ink,
  legs: web,
  boots: ink,
  hem: 54,
  lining: signal,
  mantle: true,
  jacket(x, y, front, tone, fold) {
    const edge = abs(x);
    const tip = front ? 32 - round(edge * 0.6) : 30 + round(edge * 0.3);
    if (y < 27 && edge < 4) return colour(ink, tone - 1.9);
    if (y <= tip) {
      if (front && edge === 0) return colour(signal, tone - 0.6);
      if (y === tip) return colour(ink, tone - 2);
      return colour(frost, tone + fold - (y === tip - 1 ? 1.4 : 0));
    }
    if (!front && y < 40) {
      const ring = abs(y - 34) + edge;
      if ((ring === 3 && y !== 37) || (edge === 0 && y >= 34)) return colour(signal, tone - 0.8);
      if (edge === 4 || edge === 0) return colour(ink, tone - 2);
    }
    if (y === 40 || y === 41) return colour(web, tone - 2.4);
    if (front && edge === 1 && y < 40) return colour(frost, tone - 1.3);
    if (y >= 42 && !front) {
      if (edge === 0) return colour(ink, tone - 2);
      if (edge === 1 && y <= 48) return colour(signal, tone - (y % 3 === 0 ? 2.3 : 1.4));
      if (edge === 6) return colour(frost, tone - 1.8);
    }
    return colour(ink, tone + fold - 0.45);
  },
  trousers: (_side, j, _u, _out, front, low, tone) => colour(low && front > 0.33 && j < 4 ? ink : web, tone - 1.1),
  sleeve: (_side, j, _u, tone) =>
    j < 4 ? colour(frost, tone) : j === 5 ? colour(signal, tone - 1.3) : colour(ink, tone - 1),
  forearm: (_side, j, u, tone) =>
    j === 7 || (j < 7 && abs(u) < 0.15) ? colour(signal, tone - 1.6) : colour(ink, tone - 0.55),
};

/** Dust wrap over a short field jacket. The strap and flap pocket meet at the left hip. */
const scout: Garment = {
  suit: sand,
  legs: leather,
  boots: leather,
  hem: 46,
  jacket(x, y, front, tone, fold) {
    const edge = abs(x);
    const wrap = (front ? 32 : 30) - round(abs(x + (front ? 2 : -1)) * 0.58);
    if (y <= wrap) {
      if (y === wrap) return colour(scarf, tone - 2);
      return colour(scarf, tone + fold - ((wrap - y) % 3 === 0 ? 1.5 : 0.1));
    }
    if (!front && x >= 2 && x <= 4 && y < 38 - x) return colour(scarf, tone - (x === 2 ? 2 : 0));
    if (x <= -2 && x >= -7 && y >= 37 && y <= 44) {
      if (y === 39 && x === -4) return colour(gold, tone);
      return colour(leather, tone - (y === 40 || y === 44 || x === -7 ? 2.2 : y === 38 ? -0.3 : 0.8));
    }
    if (y === 39 || y === 40) return colour(leather, tone - 1.6);
    const strap = x - 6 + round((y - 26) * 0.93);
    if (abs(strap) <= 1 && y < 40) return colour(leather, tone - (strap === -1 ? 1.9 : y === 34 ? -1 : 0.35));
    if (front && x >= 2 && x <= 5 && y >= 32 && y < 37)
      return colour(sand, tone - (y === 33 || y === 36 ? 2 : y === 32 ? -0.8 : 0.5));
    if (front && x === 0) return colour(leather, tone - 1);
    if (!front && y >= 32 && y <= 36 && edge === 5) return colour(sand, tone - 1.9);
    return colour(sand, tone + fold);
  },
  trousers(side, j, _u, out, front, low, tone) {
    if (low && j < 5 && front > 0.38) return colour(sand, tone - (j === 4 ? 2.7 : 0.7));
    if (!low && j >= 4 && j < 10 && out > 0.3) return colour(sand, tone - (j === 5 || j === 9 ? 2.8 : 1.3));
    if (!low && j === 6 && side === 1) return colour(leather, tone - 2);
    return colour(leather, tone - 1.2);
  },
  sleeve: (_side, j, _u, tone) =>
    j === 6 || j === 8 ? colour(leather, tone - 1) : colour(sand, tone + (j === 7 ? 1 : 0)),
  forearm: (side, j, u, tone, skin) => {
    if (j < 5) return colour(skin, tone + 2.3);
    if (side === 1 && j === 7 && abs(u) < 0.4) return colour(signal, tone - 1.5);
    return colour(leather, tone - (j === 5 || j === 9 ? 2 : 0.6));
  },
};

export const courtWear: Readonly<Partial<Record<number, Garment>>> = {
  [courtCut.breach]: breach,
  [courtCut.guard]: guard,
  [courtCut.reach]: reach,
  [courtCut.scout]: scout,
};
