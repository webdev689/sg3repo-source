// What people left on the walls of the long walk, each painted once on a canvas the renderer cuts out by its alpha:
// the search team's sprayed marks, hands, scratches, the ward's cross and tag board, and standing water.
import { bone, brass, verdigris } from './insignia.ts';
import { black, cold, dark, edge, iron, seed, steel, tint } from './kit.ts';
import { tiles } from './skins.ts';

type Paint = (x: number, y: number, w: number, h: number, c: string) => void;

function painted(key: string, w: number, h: number, draw: (rect: Paint, random: () => number) => void) {
  const saved = tiles.get(key);
  if (saved) return saved;
  const sheet = new OffscreenCanvas(w, h);
  const ctx = sheet.getContext('2d')!;
  draw(
    (x, y, wide, high, c) => {
      ctx.fillStyle = c;
      ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(wide)), Math.max(1, Math.round(high)));
    },
    seed([...key].reduce((n, c) => n * 31 + c.charCodeAt(0), 7)),
  );
  tiles.set(key, sheet);
  return sheet;
}

// One pass of a stroke, `t` wide, dropping `gap` of its dabs.
function stroke(
  rect: Paint,
  random: () => number,
  [x, y, u, v]: readonly [number, number, number, number],
  t: number,
  colors: readonly string[],
  gap = 0,
) {
  const n = Math.ceil(Math.max(1, Math.abs(u - x), Math.abs(v - y)));
  for (let i = 0; i <= n; i++) {
    if (random() < gap) continue;
    const wide = t * (0.82 + random() * 0.36);
    rect(
      x + ((u - x) * i) / n - wide / 2,
      y + ((v - y) * i) / n - wide / 2,
      wide,
      wide,
      colors[Math.floor(random() * colors.length)]!,
    );
  }
}

const spray = ['#e8743c', '#f08a4b', '#d96531'];
const zero = [
  [16, 14, 32, 14],
  [36, 18, 36, 58],
  [32, 63, 16, 63],
  [12, 58, 12, 18],
] as const;
const four = [
  [58, 14, 52, 42],
  [50, 44, 78, 44],
  [70, 26, 70, 64],
] as const;

/** Search Four's sprayed number. `state` 0 is whole, 1 was wiped by a hand, 2 stops partway through. */
export const squadMark = (state: 0 | 1 | 2) =>
  painted('walk-squad-' + state, 96, 96, (rect, random) => {
    const lines = state === 2 ? zero.slice(0, 3) : [...zero, ...four];
    // Overspray first, so the strokes keep a clean edge over it.
    for (let i = 0; i < 190; i++) {
      const [x, y, u, v] = lines[Math.floor(random() * lines.length)]!;
      const f = random();
      rect(x + (u - x) * f + random() * 14 - 7, y + (v - y) * f + random() * 14 - 7, 1, 1, '#a9512f');
    }
    for (const line of lines) stroke(rect, random, line, 7, spray, 0.03);
    for (let i = 0; i < (state === 2 ? 3 : 5); i++) {
      const [x, , u] = lines[i % lines.length]!;
      const run = 8 + random() * 19;
      rect(Math.min(x, u) + random() * 10, 62, 2, run, spray[2]!);
    }
    if (state === 1)
      for (let j = 0; j < 5; j++) stroke(rect, random, [26 + j * 6, 26, 62 + j * 5, 88 - j * 3], 3, spray, 0.42);
    // The hand holding the can went down the wall with it.
    if (state === 2) stroke(rect, random, [14, 62, 23, 95], 5, spray, 0.18);
  });

/** The arrow sprayed beside the number, pointing to the right. */
export const squadArrow = () =>
  painted('walk-arrow', 64, 48, (rect, random) => {
    stroke(rect, random, [6, 25, 54, 23], 6, spray, 0.05);
    stroke(rect, random, [40, 9, 56, 23], 6, spray, 0.05);
    stroke(rect, random, [56, 24, 41, 40], 6, spray, 0.05);
    for (let i = 0; i < 60; i++) rect(random() * 62, 8 + random() * 34, 1, 1, '#a9512f');
  });

/** A right hand in dried blood, its fingers up, dragged a little as it left. */
export const hand = (id: number) =>
  painted('walk-hand-' + (id % 3), 40, 56, (rect, random) => {
    const ink = ['#5b1a24', '#48151f', '#6d222b'];
    for (let y = 0; y < 15; y++)
      for (let x = 0; x < 17; x++) if (random() > 0.17) rect(11 + x, 24 + y, 1, 1, ink[x % 3]!);
    for (const [i, top] of [9, 4, 3, 7].entries())
      for (let y = top; y < 24; y++)
        if ((y - top) % 8 !== 6 && random() > 0.12) rect(11 + i * 4.5, y, 3, 1, ink[(y + i) % 3]!);
    stroke(rect, random, [29, 34, 37, 22], 4, ink, 0.2);
    for (let i = 0; i < 6 + id; i++)
      stroke(rect, random, [12 + random() * 15, 38, 9 + random() * 20, 45 + random() * 10], 1, ink, 0.4);
  });

/** Four claws through paint to bright metal. */
export const gouge = (id: number) =>
  painted('walk-gouge-' + (id % 3), 96, 96, (rect, random) => {
    for (let j = 0; j < 4; j++) {
      const lean = 18 + id * 6;
      let x = 12 + j * 19 + random() * 5,
        y = 3 + random() * 12;
      const foot = 72 + random() * 20;
      while (y < foot) {
        const wide = 5.5 * Math.sin((Math.PI * (y + 6)) / 100) + 1;
        rect(x - wide / 2 - 1, y, wide + 3, 2, black);
        rect(x - wide / 2, y, wide * 0.55, 2, random() > 0.3 ? steel : edge);
        if (random() > 0.88) rect(x + wide, y, 4, 1, iron);
        x += lean / 90 + random() - 0.5;
        y += 1;
      }
    }
  });

/** Days or shifts, kept in fives with a blade. The last group stops at two. */
export const tally = () =>
  painted('walk-tally', 96, 56, (rect, random) => {
    for (let k = 0; k < 7; k++) {
      const x = 5 + (k % 4) * 23,
        y = k < 4 ? 5 : 31;
      const n = k === 6 ? 2 : 4;
      for (let i = 0; i < n; i++) {
        stroke(
          rect,
          random,
          [x + i * 4, y + random() * 2, x + i * 4 + random() * 2 - 1, y + 18],
          2,
          [edge, steel],
          0.02,
        );
        rect(x + i * 4 + 1, y + 2, 1, 16, black);
      }
      if (n === 4) stroke(rect, random, [x - 3, y + 14, x + 15, y + 4], 2, [edge, steel], 0);
    }
  });

/** The ward's cross, twice a pilot's height, worn off where the beds rubbed past. */
export const wardCross = () =>
  painted('walk-cross', 128, 128, (rect, random) => {
    const wear = (y: number) => 0.05 + (y > 76 && y < 94 ? 0.6 : 0) + Math.max(0, y - 100) * 0.012;
    for (let y = 0; y < 128; y += 2)
      for (let x = 0; x < 128; x += 2) {
        const ring = Math.hypot(x - 63, y - 63);
        const inside =
          (Math.abs(x - 63) < 17 && Math.abs(y - 63) < 46) || (Math.abs(y - 63) < 17 && Math.abs(x - 63) < 46);
        if (!inside && (ring < 57 || ring > 62)) continue;
        if (random() < wear(y)) continue;
        rect(x, y, 2, 2, tint(inside ? '#aebfb6' : verdigris, 0.82 + random() * 0.2));
      }
    for (let i = 0; i < 9; i++)
      stroke(rect, random, [30 + random() * 70, 20, 28 + random() * 74, 118], 1, [dark, iron], 0.3);
  });

const tagColours = ['#7fae7c', '#d3a24b', '#b9483c', '#31404a'] as const;
/** The colours of the ward's tags: can wait, soon, now, and an empty hook. */
export const tagColour = (i: number) => tagColours[i % 4]!;

/** Rows of hooks, most still holding a tag, sorted as they came in and less carefully toward the end. */
export const tagBoard = () =>
  painted('walk-board', 128, 72, (rect, random) => {
    rect(0, 0, 128, 72, dark);
    rect(2, 2, 124, 68, '#2a3b46');
    for (let i = 0; i < 3; i++) rect(6 + i * 41, 5, 34, 4, tagColours[i]!);
    for (let k = 0; k < 36; k++) {
      const col = k % 12,
        row = Math.floor(k / 12);
      const x = 7 + col * 10 + Math.floor(col / 4),
        y = 15 + row * 18;
      rect(x + 3, y - 2, 1, 3, steel);
      const missing = random() < 0.16 + row * 0.2;
      if (missing) {
        rect(x, y, 7, 11, '#22313b');
        continue;
      }
      const sorted = Math.floor(col / 4);
      const c = random() < row * 0.24 ? 2 : sorted;
      rect(x, y, 7, 11, tagColours[c]!);
      rect(x + 1, y + 2, 5, 1, black);
      rect(x + 1, y + 5, 3 + random() * 2, 1, black);
      if (c === 2 && random() > 0.5) rect(x, y + 8, 7, 1, bone);
    }
    for (let i = 0; i < 60; i++) rect(random() * 126, random() * 70, 1 + random() * 3, 1, i % 3 ? '#1b2931' : edge);
  });

/** Water standing on the plates, its edge ragged and one lamp caught in it. */
export const puddle = (id: number) =>
  painted('walk-puddle-' + (id % 2), 96, 64, (rect, random) => {
    const wobble = Array.from({ length: 24 }, () => 0.78 + random() * 0.22);
    for (let y = 0; y < 64; y++)
      for (let x = 0; x < 96; x++) {
        const a = Math.atan2((y - 32) / 32, (x - 48) / 48) + Math.PI;
        const f = (a / (2 * Math.PI)) * 24,
          i = Math.floor(f) % 24;
        const limit = wobble[i]! + (wobble[(i + 1) % 24]! - wobble[i]!) * (f - Math.floor(f));
        const r = Math.hypot((x - 48) / 48, (y - 32) / 32) / limit;
        if (r > 1) continue;
        rect(x, y, 1, 1, r > 0.93 ? '#0c151d' : r > 0.86 ? '#22323c' : '#16242e');
      }
    for (let i = 0; i < 5; i++)
      rect(30 + id * 9 + random() * 7, 22 + i * 3, 18 - Math.abs(2 - i) * 4, 1, i === 2 ? cold : '#4b6b74');
    for (let i = 0; i < 12; i++) rect(16 + random() * 60, 14 + random() * 36, 2 + random() * 5, 1, '#2b404b');
  });

/** Yellow tape, its printed bars half gone. */
export const tape = () =>
  painted('walk-tape', 128, 12, (rect, random) => {
    rect(0, 0, 128, 12, '#b98f35');
    for (let i = -1; i < 10; i++)
      for (let y = 1; y < 11; y++) if (random() > 0.08) rect(i * 14 + y, y, 6, 1, '#23221f');
    for (let i = 0; i < 40; i++) rect(random() * 128, random() * 12, 1 + random() * 4, 1, i % 2 ? '#8a6b2c' : brass);
  });
