import { canvas, type Kit, pair } from './shiftKit.ts';
import type { ExpeditionPlan } from './expeditionPlan.ts';
import { random } from './land.ts';
import { black, dark, iron, steel } from '../wreck/kit.ts';

// Only the sediment and etched marks are opaque. Clear glass stays free of a second depth surface.
export const frozen = ({ site, variant, province }: ExpeditionPlan) =>
  site === 'wreck' ? province.climate === 'snow' : site === 'cave' && variant === 1;
export const wet = ({ site, province }: ExpeditionPlan) =>
  site === 'wreck' && (province.climate === 'rain' || province.climate === 'gale');
export function glazing(plan: ExpeditionPlan) {
  const { site, variant, province } = plan;
  const climate = site === 'wreck' ? province.climate : '';
  return canvas('pane/' + site + variant + climate, 768, 256, (c) => {
    const r = random(721 + variant * 17);
    const frost = frozen(plan);
    const col = frost ? '#b9deef' : climate === 'dust' ? '#b18961' : climate === 'ash' ? '#766559' : '#8fa3ae';
    if (wet(plan)) {
      for (let i = 0; i < 100; i++) {
        const x = Math.floor(r() * 767),
          y = Math.floor(r() ** 3 * 228);
        const length = Math.floor(r() ** 2 * 18) + 1;
        c.fillStyle = '#d2e8f645';
        c.fillRect(x, y, 1, length);
        c.fillStyle = '#d6f0ff80';
        c.fillRect(x, y + length, 2, 2);
      }
    }
    for (let i = 0; i < 1150; i++) {
      const upper = i % 2 === 0,
        x = Math.floor(768 * r());
      const y = Math.floor((0.3 + r()) * r() ** 5 * (frost ? 37 : 18));
      c.fillStyle = i % 5 ? (frost ? '#93acc5ad' : '#213e4e82') : col;
      c.fillRect(x, upper ? y : 254 - y, 1 + Math.floor(3 * r()), 1 + Math.floor(2 * r()));
    }
    for (let i = 0; i < 23; i++) {
      const x = Math.floor(768 * r()),
        y = Math.floor(254 * r());
      c.fillStyle = '#d3e8e579';
      for (let a = 0; a < r() * 8; a++) c.fillRect(x + a, y - Math.floor(a * 0.4), 1, 1);
    }
    // A tiny ceramic frit at the seal, with a gap in the centre pane.
    for (let i = 0; i < 90; i++) {
      c.fillStyle = i % 6 ? '#34434c' : '#b8c4cc';
      c.fillRect(26 + 8 * i, 240, i % 6 === 0 ? 4 : 2, 2);
    }
  });
}

// Receding slices of the same mineral. Each face breaks at its own shoulder, taper and tip.
function deposit(k: Kit, x: number, y: number, z: number, length: number, width: number, lean: number, ice: boolean) {
  const { g, p } = k;
  const side = (i: number, t: number, radius: number) => {
    const a = (i * Math.PI) / 3;
    return p(x + t * lean + radius * Math.cos(a), y + t * length, z + radius * Math.sin(a));
  };
  const colours = ice
    ? ['#326b87', '#a3e4eb', '#599fc1', '#34667c', '#264656', '#78d4de']
    : ['#612e2e', '#43242a', '#331f28', '#211822', '#432226', '#672e27'];
  const neck = ice ? 0.52 : 0.91;
  const tip = side(0, 1, 0);
  for (let i = 0; i < 6; i++) {
    const a = side(i, neck, width * 0.69),
      b = side(i + 1, neck, width * 0.69);
    g.quad(side(i, 0, width), side(i + 1, 0, width), b, a, colours[i]!);
    g.tri(a, b, tip, ice ? (i === 1 ? '#cef0ee' : '#6dbbcd') : i === 1 ? '#ffb256' : '#ca5336');
  }
}

function ledge(k: Kit, v: number, half: number, r: () => number) {
  const { bar, block } = k;
  for (const s of pair) {
    for (let i = 0; i < 6; i++) {
      const u = s * (half * (0.97 - 0.067 * i) + r() * 0.22),
        z = -0.63 - r() * 1.48;
      const h = (1 - i / 7) * (0.35 + r() * 2.27);
      if (v === 0) deposit(k, u, 0.21, z, h + 0.9, 0.32 + r() * 0.18, s * 0.054, false);
      else if (v === 1) deposit(k, u, 6.46, z, -h - 1.24, 0.22 + r() * 0.22, s * 0.31, true);
      else {
        const bend = u - s * (0.11 + r() * 0.76);
        const y = 4.89 - h;
        bar([u, 6.6, z], [bend, y, z + 0.16], 0.19 - i * 0.022, '#312e23', 5);
        for (const sign of pair) {
          const x = bend + sign * (0.15 + r() * 0.49);
          bar([bend, y, z + 0.16], [x, y - 0.54, z + 0.4], 0.086, '#544932', 5);
          bar([x, y - 0.54, z + 0.4], [x + 0.13, y - 1.73, z + 0.26], 0.035, '#2f3822');
          block(x, y - 0.58, z + 0.42, 0.13, 0.19, 0.16, i % 3 ? '#9abc59' : '#c7ed9c');
        }
      }
    }
  }
}

function wreckage(k: Kit, plan: ExpeditionPlan, half: number, s: number) {
  const variant = frozen(plan) ? 1 : wet(plan) ? 2 : 0;
  const { block, bar } = k;
  const x = (u: number) => s * (half - u);
  // Port and starboard are different. Hinges with sheared hydraulic rods on the broken side.
  for (let i = 0; i < 3; i++) {
    const y = 1.01 + i * 0.24;
    block(x(1.05), y, -1.23, 3.24, 0.149, 0.5, iron, 0, s * 0.16);
    block(x(1.05), y + 0.08, -1.21, 3.24, 0.026, 0.5, variant === 1 ? '#c4e3ee' : steel, 0, s * 0.16);
  }
  bar([x(0.74), 0.73, -1.67], [x(0.25), 4.21, -1.04], 0.18, dark, 6);
  bar([x(0.25), 4.21, -1.04], [x(1.31), 5.85, -0.61], 0.087, steel, 6);
  block(x(0.25), 4.21, -1.04, 0.58, 0.33, 0.39, black);
  if (variant === 2) {
    // Survey stakes in the floodwater.
    for (let j = 0; j < 2; j++) {
      const u = -x(1.32 * j + 0.73),
        high = 2.81 - j * 0.81;
      bar([u, 0.23, -2.12], [u, high, -2.12], 0.095, '#583f33', 6);
      for (let n = 0; n < 4; n++) block(u, high - 0.22 * n, -2.12, 0.21, 0.094, 0.21, n === 0 ? '#ff9f5d' : '#c2b79b');
      bar([u, high - 0.42, -2.14], [u - s * 0.45, high - 0.11, -1.99], 0.037, dark);
    }
  } else {
    // Rim of a torn cooling fin, with a separate depth plane against the mountain.
    for (let j = 0; j < 3; j++) {
      const u = -x(j * 0.64 + 0.09),
        z = -2.31 + j * 0.28;
      bar([u, 0.37, z], [u - 0.34 * s, 2.67 - 0.43 * j, z], 0.174, variant ? '#8eacbe' : dark, 5);
      block(u - 0.34 * s, 2.67 - 0.43 * j, z, 0.31, 0.06, 0.47, variant ? '#edfafa' : '#ffa257');
    }
  }
}

function array(k: Kit, variant: number, half: number, s: number) {
  const { bar, block } = k;
  const arm = s * (half - 0.47);
  const paint = variant === 2 ? '#d88452' : '#91b8ce';
  const blackSteel = '#152034';
  bar([arm, 6.83, -1.12], [arm, 4.24, -1.12], 0.127, iron, 6);
  bar([arm, 4.24, -1.12], [arm - s * 2.74, 5.1, -1.12], 0.097, steel, 5);
  block(arm, 4.24, -1.12, 0.43, 0.47, 0.4, dark);
  block(arm, 4.23, -0.894, 0.29, 0.067, 0.061, paint);
  for (let j = 0; j < 3; j++) {
    const x = arm - s * (0.69 + j * 0.79),
      y = 4.92 + 0.246 * j;
    block(x, y, -1.14, 0.734, 0.92, 0.088, blackSteel, 0, -s * 0.3);
    for (let n = -2; n <= 2; n++)
      block(x + s * 0.056 * n, y + 0.181 * n, -1.08, 0.684, 0.014, 0.02, '#4a657c', 0, -s * 0.3);
    block(x + s * 0.33, y - 0.102, -1.08, 0.036, 0.92, 0.023, paint, 0, -s * 0.3);
  }
  // Trussed return of the hull ladder, cut off by the sill.
  for (const j of [0, 0.43]) bar([-arm + s * j, 0.32, -1.36], [-arm + s * (j + 0.68), 2.37, -1.67], 0.07, iron, 5);
  for (let j = 0; j < 4; j++) {
    const x = -arm + s * (0.25 + j * 0.14);
    bar([x, 1.08 + j * 0.42, -1.47 - j * 0.064], [x + s * 0.43, 1.08 + j * 0.42, -1.47 - j * 0.064], 0.048, steel);
  }
}

export function fixtures(k: Kit, plan: ExpeditionPlan, half: number, id: number) {
  const r = random(plan.seed ^ (id * 97));
  const s = r() > 0.5 ? 1 : -1;
  if (plan.site === 'cave') ledge(k, plan.variant, half, r);
  else if (plan.site === 'wreck') wreckage(k, plan, half, s);
  else array(k, plan.variant, half, s);
}

export function driftSpeed(plan: ExpeditionPlan) {
  if (plan.site === 'derelict') return 0.041;
  if (plan.site === 'cave') return plan.variant === 2 ? 0.126 : 0.28;
  return wet(plan) ? 0.72 : frozen(plan) ? 0.19 : plan.province.climate === 'dust' ? 0.12 : 0.28;
}

// Different velocities front to back. An object is fully inside the reveal before it grows
// to size and recedes to nothing before wrapping. No particles follow the viewer.
export function drift(k: Kit, plan: ExpeditionPlan, half: number, id: number, t: number) {
  const r = random(1807 + plan.seed * 17 + id * 137);
  const { site, variant } = plan;
  const orbit = site === 'derelict',
    rises = site === 'wreck' ? plan.province.climate === 'ash' : variant === 0;
  const dust = site === 'wreck' && plan.province.climate === 'dust';
  const rain = wet(plan),
    speed = driftSpeed(plan);
  const coat = site === 'cave' ? '#d5f1a2' : dust ? '#c39871' : '#b5d2df';
  const colour = frozen(plan) ? '#c4efff' : rises ? '#ffb367' : coat;
  for (let i = 0; i < (orbit ? 10 : 25); i++) {
    const z = -0.48 - r() * 1.88;
    const rate = (0.57 + r() * 0.5) / (1 - z);
    const progress = (r() + t * rate * speed) % 1;
    const fade = Math.min(1, Math.min(progress, 1 - progress) * 15);
    // Consume the same samples even at a wrap. Skipping a hidden particle would reseed
    // all those after it and make the debris jump across the window together.
    const scale = r(),
      height = r();
    if (fade <= 0.003) continue;
    const x =
      orbit || dust ? half * (2 * progress - 1) : half * (scale * 1.91 - 0.955) + Math.sin(i + progress * 6) * 0.36;
    const y =
      orbit || dust
        ? 1.08 + scale * 4.55 + 0.29 * Math.sin(4 * progress + i)
        : 0.94 + 4.94 * (rises ? progress : 1 - progress);
    if (orbit) {
      const span = 0.027 + height ** 4 * (variant === 1 ? 0.43 : 0.167),
        w = fade * span,
        a = t * rate;
      k.block(x, y, z, w, w * (i % 3 ? 0.66 : 0.29), w * 0.92, i % 2 ? '#424b59' : steel, a + i * 0.7, a * 0.4);
      if (span > 0.07)
        k.block(x, y, z, w * 1.018, w * 0.27, w * 0.936, variant === 2 ? '#ec934e' : '#b0bccb', a + i * 0.7, a * 0.4);
    } else {
      const w = (0.01 + 0.027 * height) * fade;
      k.block(x, y, z, rain ? w * 0.47 : w, w * (rain ? 7 : 1.42), w, colour, 0, rain ? 0.13 : 0);
    }
  }
}
