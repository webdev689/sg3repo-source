// A local frame for the four walls and the kit attached to them. +u is right looking at the wall, +v
// is toward the viewer. No random mirroring here, so lettering, pad numbers and directions stay legible.
import { drawLettering } from '../keel/pixels.ts';
import type { Colour, G, Picture, Point } from '../render/g.ts';
import { black, dark, tint } from '../wreck/kit.ts';
import { skin, tiles } from '../wreck/skins.ts';
import { deck, wall, opening, type Side, type Site } from './expeditionPlan.ts';
import { stone } from './shiftCave.ts';
import { noise, random } from './land.ts';

export const sides: readonly Side[] = ['N', 'E', 'S', 'W'];
export const pair = [-1, 1] as const;
export { deck };
export const inward = wall * 0.5;
export const mouth = opening * 0.5;
export const ice = '#8cf9ef',
  amber = '#ffb04e',
  alarm = '#ff5435';
export const hues = { wreck: '#d68b45', cave: '#7acaca', derelict: '#398cb0' };
export function wallKit(g: G, x: number, z: number, side: Side = 'N', floor = deck) {
  const i = sides.indexOf(side),
    yaw = (-Math.PI * i) / 2;
  const cos = [1, 0, -1, 0][i]!,
    sin = [0, 1, 0, -1][i]!;
  const p = (u: number, y: number, v: number): Point => [x + u * cos - v * sin, y + floor, z + u * sin + v * cos];
  const block = (u: number, y: number, v: number, w: number, h: number, d: number, col: Colour, tilt = 0, lean = 0) =>
    g.box(...p(u, y, v), w, h, d, col, yaw, tilt, lean);
  const bar = (a: Point, b: Point, r: number, col: Colour, n = 4) => g.rod(p(...a), p(...b), r, col, n);
  const panel = (
    c: Picture,
    u: number,
    y: number,
    v: number,
    w: number,
    h: number,
    uv?: readonly [number, number, number, number],
  ) => {
    const a = w / 2,
      b = h / 2;
    g.tile(c, p(u - a, y + b, v), p(u + a, y + b, v), p(u + a, y - b, v), p(u - a, y - b, v), uv);
  };
  const mat = (c: Picture, u: number, y: number, v: number, w: number, d: number) => {
    const a = w / 2,
      b = d / 2;
    g.tile(c, p(u - a, y, v - b), p(u + a, y, v - b), p(u + a, y, v + b), p(u - a, y, v + b));
  };
  return { g, p, block, bar, panel, mat };
}
export type Kit = ReturnType<typeof wallKit>;

// The wreck already holds a cache for authored surfaces. These keys are restricted to the set of room types,
// finishes and signs. No position or mission seed can leave an extra canvas behind.
export function canvas(id: string, w: number, h: number, paint: (b: OffscreenCanvasRenderingContext2D) => void) {
  const key = 'shift/' + id,
    old = tiles.get(key);
  if (old) return old;
  const c = new OffscreenCanvas(w, h),
    b = c.getContext('2d')!;
  b.imageSmoothingEnabled = false;
  paint(b);
  tiles.set(key, c);
  return c;
}
export function enamel(text: string, col: string) {
  return canvas(text + '/' + col, 244, 48, (b) => {
    const r = random(30 + text.length);
    b.fillStyle = black;
    b.fillRect(0, 0, 244, 48);
    b.fillStyle = dark;
    b.fillRect(3, 3, 238, 42);
    b.fillStyle = col;
    b.fillRect(6, 6, 4, 36);
    b.fillRect(234, 6, 4, 36);
    const w = Math.min(206, (text.length * 6 - 1) * 4);
    drawLettering(b, text, col, (244 - w) / 2, 10, w, 28, false);
    for (let i = 0; i < 130; i++) {
      b.fillStyle = i % 4 ? '#04071155' : '#fff9d836';
      b.fillRect(Math.floor(r() * 243), Math.floor(r() * 46), 2, 1);
    }
  });
}

// Each plate carries an independent occlusion pass. Deck panels at the bulkhead receive its shadow,
// and at the floodlights they catch interrupted lines of reflected light.
export function plate(kind: 'deck' | 'wall' | 'roof', variant: number, light: 'edge' | 'dim' | 'pool' | 'ember') {
  return canvas([kind, variant, light].join('/'), 128, 128, (b) => {
    b.drawImage(skin(kind, variant), 0, 0);
    const shadow = light === 'edge' ? '#0308119c' : light === 'dim' ? '#07102139' : '#04142512';
    b.fillStyle = shadow;
    b.fillRect(0, 0, 128, 128);
    if (light === 'pool' || light === 'ember') {
      const amber = light === 'ember',
        r = random(441 + variant);
      b.globalCompositeOperation = 'lighter';
      const v = kind === 'wall' ? 5 : 64;
      const fall = b.createRadialGradient(64, v, 0, 64, v, 91);
      fall.addColorStop(0, amber ? '#ff782747' : '#56d3ee39');
      fall.addColorStop(1, '#00000000');
      b.fillStyle = fall;
      b.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 68; i++) {
        const x = 64 + Math.floor((r() - 0.5) * 80),
          y = Math.floor(r() * 128);
        b.fillStyle = amber ? '#ff74371c' : '#83fffe17';
        b.fillRect(x, y, 1 + Math.floor(r() * 11), 1);
      }
    }
  });
}

// A broken ore bed, cut in four directions by the wheels of the haulers.
export function shale(variant: number, district: number) {
  const { faces, grain } = stone(district);
  return canvas('shale/' + district + '/' + variant, 128, 128, (b) => {
    const r = random(941 + variant),
      n = noise(9424);
    b.fillStyle = faces[0];
    b.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 2300; i++) {
      const x = Math.floor(r() * 128),
        y = Math.floor(r() * 128),
        p = n(x, y, 22, variant);
      b.fillStyle = tint(p > 0.5 ? faces[2] : faces[1], 0.55 + r() * 0.65);
      b.fillRect(x, y, 2 + Math.floor(6 * r()), 1 + Math.floor(4 * r()));
      if (i % 16 === 0) {
        b.fillStyle = grain;
        b.fillRect(x, y, 3, 1);
      }
    }
  });
}

// The casualty lock is still paging the same fitter when the team arrives.
export function dispatch(portSide: boolean) {
  return canvas(portSide ? 'decks' : 'litters', 240, 108, (b) => {
    b.fillStyle = black;
    b.fillRect(0, 0, 240, 108);
    b.fillStyle = portSide ? '#16414d' : '#5d3126';
    b.fillRect(5, 5, 230, 27);
    drawLettering(b, portSide ? 'DECK TRAFFIC' : 'LITTER CREW', '#fff2c9', 15, 11, 157, 15, false);
    const rows = portSide
      ? [
          ['02.40', 'DECON', 'CLR'],
          ['02.48', 'BURN WARD', 'CLR'],
          ['02.53', 'RETURN', 'HOLD'],
        ]
      : [
          ['02.39', 'PORT', 'SET'],
          ['02.41', 'STBD', 'SET'],
          ['02.56', 'FITTER', 'PAGE'],
        ];
    for (const [i, row] of rows.entries()) {
      const y = 39 + 22 * i;
      b.fillStyle = i % 2 ? '#1e2d39' : '#131e29';
      b.fillRect(5, y - 3, 230, 19);
      for (const [j, entry] of row.entries()) {
        const col = i === 2 ? amber : j === 0 ? '#94b3ca' : j === 1 ? '#eff1d3' : ice;
        drawLettering(b, entry, col, [14, 78, 182][j]!, y, entry.length * 10 - 1, 13, false);
      }
    }
  });
}

// Looking through the salvage gantry. The exposed flank of a hull sees either the impact trench
// or the limb below the drifting vessel. The mountain plates and buckled ribs stand in front of the glass.
export function port(site: Site) {
  return canvas('port/' + site, 448, 160, (b) => {
    const r = random(315),
      n = noise(127),
      space = site === 'derelict';
    const sky = b.createLinearGradient(0, 0, 0, 160);
    for (const [t, c] of (space
      ? [
          [0, '#030712'],
          [0.8, '#1d344c'],
          [1, '#708ba0'],
        ]
      : [
          [0, '#5e4548'],
          [0.38, '#e98049'],
          [0.58, '#ffcb79'],
          [1, '#a54831'],
        ]) as [number, string][])
      sky.addColorStop(t, c);
    b.fillStyle = sky;
    b.fillRect(0, 0, 448, 160);
    if (space) {
      for (let i = 0; i < 420; i++) {
        b.fillStyle = i % 9 ? '#93aecb' : '#fffdc8';
        b.fillRect(Math.floor(r() * 448), Math.floor(r() * 160), i % 18 ? 1 : 2, 1);
      }
      for (let x = 0; x < 448; x++) {
        const y = Math.floor(441 - Math.sqrt(400 ** 2 - (x - 170) ** 2));
        for (let k = 0; k <= 4; k++) {
          b.fillStyle = ['#a0e7ff', '#619bfa', '#4e8af7', '#355bac', '#2b4977'][k]!;
          b.fillRect(x, y - 1 - 2 * k, 1, 2);
        }
        for (let j = y; j < 160; j += 2) {
          const u = j - y,
            t = n(x, u * 4 + x * 0.24, 27, 120) * 0.65 + n(x, u * 2, 9, 441) * 0.35;
          const lit = 0.45 + 0.67 * Math.max(0, 1 - (x + u) * 0.0021);
          b.fillStyle = tint(u < 3 ? '#faffec' : t > 0.54 ? '#c3e2ef' : t > 0.46 ? '#5f91ac' : '#28577e', lit);
          b.fillRect(x, j, 1, 2);
        }
      }
    } else {
      for (let i = 0; i < 350; i++) {
        b.fillStyle = i % 2 ? '#5428351f' : '#ffdd8b1f';
        b.fillRect(Math.floor(r() * 445), Math.floor(r() * 95), 4 + Math.floor(r() * 55), 1 + Math.floor(r() * 5));
      }
      for (let h = 31; h > 0; h--) {
        const w = Math.round(Math.sqrt(31 ** 2 - h ** 2));
        b.fillStyle = '#fff1b8';
        b.fillRect(348 - w, 86 - h, 2 * w, 2);
        b.fillRect(348 - w, 86 + h, 2 * w, 2);
      }
      for (let k = 0; k < 4; k++)
        for (let x = 0; x < 448; x++) {
          const terrain = n(x, k * 9, 41, 145 + k) + n(x, 22, 9, k) * 0.19;
          const y = Math.floor(103 + k * 16 - 44 * terrain);
          b.fillStyle = ['#aa5e4a', '#6c4640', '#44363b', '#2c2932'][k]!;
          b.fillRect(x, y, 1, 160 - y);
          if (k === 2 && x % 7 === 1) {
            b.fillStyle = '#ff8943';
            b.fillRect(x, y + 7, 3, 1);
          }
        }
    }
    for (let i = 0; i < 120; i++) {
      b.fillStyle = '#0d21352b';
      b.fillRect(Math.floor(r() * 448), Math.floor(r() * 160), 1, Math.floor(r() * 70));
    }
  });
}
