// The vault (`vault.js`): the Bulwark's reveal and its camera, its meter with the three damage channels, and the
// title card of its reveal.
// The vault reveal and the three damage channels share the mission clock.
// All dimensions are in the 768 x 432 reference viewport.
// On a screen of another shape the meter sits by the top, the card by the foot, and the shroud covers it whole.
import { uiPaint } from '../../platform/uiMotion.ts';
import { fieldMotion } from '../hudMotion.ts';
import type { Camera } from '../render/g.ts';
import { EYE_FOV } from '../render/geometry.ts';
import type { Host, Player } from '../run.ts';
import { fade, gold, rect, still, text, white } from './draw.ts';
import { braced, bulwarkHealth } from './bulwark.ts';
import { activeVolley, objective } from './lockHud.ts';
import { creature } from './creature.ts';
import { Hostiles } from './elsewhere.ts';
import { drawFieldArms } from './fieldArms.ts';
import { ctx, edge, g, prefs, run } from './frame.ts';
import { angle, atan2, clamp, cos, ease, hypot, max, min, mix, pi, sin, vitalEcho } from './shared.ts';
import { hashFloat } from './smoke.ts';
import { weaponState } from './weapon.ts';

const round = Math.round,
  floor = Math.floor;
const ramp = (t: number, start: number, end: number) => ease((t - start) / (end - start));
const hit = (t: number, at: number, dur: number) => (t < at ? 0 : 1 - ease((t - at) / dur));
const goldLight = '#fff1bb',
  black = '#070912';
function camera(p: Player, t: number, steady: boolean): Camera {
  const facing = run.entry || p;
  if (t < 0.34) {
    const a = steady ? 0 : ramp(t, 0, 0.35);
    return {
      ...p,
      yaw: facing.yaw + a * angle(p.yaw - facing.yaw),
      pitch: mix(facing.pitch, p.pitch, a),
      fov: EYE_FOV - 0.08 * a,
    };
  }
  if (t >= 3.64) return { ...p, fov: EYE_FOV };
  // Cut on the first note to a low angle just inside the pressure ring.
  // The center of the shot stays on the skull while the wrists rise.
  const slide = steady ? 0.46 : ramp(t, 0.3, 3.56),
    pull = steady ? 0 : ramp(t, 1, 1.91);
  const d = steady ? 6.62 : 5.56 + 1.0 * pull + 0.21 * ramp(t, 2.73, 3.49);
  const x = steady ? 0 : mix(-0.67, 0.42, slide);
  const y = steady ? 1.36 : 1.16 - 0.29 * pull;
  const h = steady ? 1.91 : mix(1.37, 1.94, ramp(t, 0.97, 1.52)) - 0.17 * ramp(t, 2.21, 2.9);
  const thud = steady ? 0 : 0.009 * hit(t, 1.65, 0.21) + 0.013 * hit(t, 2.75, 0.22);
  return {
    x,
    y,
    z: -70 + d,
    yaw: atan2(-x, d) + thud * sin(119 * t),
    pitch: atan2(h - y, hypot(d, x)) + thud * cos(88 * t),
    fov: steady ? 0.89 : 0.831 + 0.066 * pull - 0.022 * ramp(t, 1.94, 2.74),
  };
}

function reveal(t: number, sleep: boolean) {
  creature('bulwark', 'awaken', t, 0, 0, -70);
  const points = Hostiles.awakenPoints(t);
  const rise = ramp(t, 0.55, 1.5),
    throb = prefs.steady ? 0 : 0.46 * hit(t, 0.42, 0.37) + 0.59 * hit(t, 1.65, 0.42) + 0.34 * hit(t, 2.75, 0.45);
  const life = sleep ? 0 : ramp(t, 0.23, 0.65) * (1 - ramp(t, 3.48, 4.1));
  const ca = cos(g.cam.yaw),
    sa = sin(g.cam.yaw);
  g.cam.vault = [rise, life, throb];
  if (!life) {
    if (sleep) {
      const v = 0.33 + (prefs.steady ? 0 : 0.08 * sin(run.t * 3.2));
      g.glow(0, 1.73, -69.9, 0.92, '#cf351e', v);
    }
    return;
  }
  for (let i = 0; i < 3; i++) {
    const [u, v] = points[i]!,
      x = (u - 0.5) * 4.6 * Hostiles.aspect.bulwark,
      y = (v - Hostiles.foot.bulwark) * 4.6;
    const intensity = life * (0.24 + 0.3 * rise + 0.63 * throb) * ramp(t, 0.24 + 0.13 * i, 0.64 + 0.13 * i);
    g.glow(
      ca * x + 0.06 * sa,
      y,
      -70 + sa * x + 0.06 * ca,
      i === 2 ? 1.29 : 0.96,
      i === 2 ? '#b93623' : '#ff992e',
      intensity * (i === 2 ? 0.22 : 0.77),
    );
  }
  g.light(0.2, 1.4, -69.75, '#f04827', life * (0.087 + throb * 0.56), 6.1);
  for (const side of [-1, 1]) {
    const fire = life * (0.6 + throb);
    g.glow(side * 2.56, 1.27, -71.46, 4.45, '#eb2529', fire);
    g.glow(side * 1.7, 0.22, -70.15, 3.21, '#f26c3b', fire * 0.57);
    for (let i = 0; i < 31; i++) {
      const j = i + 96 * side,
        k = hashFloat(j * 9);
      const f = (k + t * (0.24 + 0.32 * hashFloat(j + 1))) % 1,
        phase = j + f * 3.1;
      const a = side * (1.46 + hashFloat(j + 9) * 2.3 + 0.25 * sin(phase)),
        b = 0.026 + f * (1.34 + hashFloat(j - 1) * 3.38);
      const z = -71.67 + hashFloat(j + 371) * 4.21,
        r = (0.009 + 0.018 * k) * sin(pi * f) * life;
      g.rod(
        [a, b, z],
        [a + 0.01 * cos(phase), b + r * (1 + (i % 3)), z + 0.012],
        r,
        i % 5 === 0 ? '#fff1c8' : i % 2 ? '#f99951' : '#bc483b',
        3,
      );
      if (i % 5 === 0) g.glow(a, b, z, r * 10, '#fb421e', fire * 0.72);
    }
    // Fragments kick outward from the heels as the wrists hit the floor.
    for (let j = 0; j < 24; j++) {
      const q = clamp(t - 2.665 - 0.13 * hashFloat(j)),
        a = hashFloat(j + 13 * side),
        v = hashFloat(j - 41);
      if (q <= 0 || q >= 0.85) continue;
      const x = side * (1.68 + q * (0.65 + v * 2.23)),
        y = max(0.028, 0.15 + q * (1.22 + 3.9 * a) - q * q * 8.2),
        z = -69.66 + (v - 0.4) * q * 2.71;
      const w = (0.023 + 0.031 * a) * (1 - ramp(q, 0.53, 0.85));
      g.box(x, y, z, w * 1.6, w, 0.89 * w, j % 3 ? '#61524c' : '#af3346', j + q * 6, q * 12);
    }
  }
}

// Lattice capitals. A 2x raster allows chipped facets without blurred type.
const outlines: Record<string, string[]> = {
  B: ['0,0 10,0 13,3 13,8 11,10 13,12 13,17 10,20 0,20', '4,4 8,4 9,5 9,7 8,8 4,8', '4,12 8,12 9,13 9,15 8,16 4,16'],
  U: ['0,0 4,0 4,15 5,16 8,16 9,15 9,0 13,0 13,17 10,20 3,20 0,17'],
  L: ['0,0 4,0 4,16 12,16 12,20 0,20'],
  W: ['0,0 4,0 5,14 8,6 10,6 13,14 14,0 18,0 16,20 12,20 9,14 6,20 2,20'],
  A: ['0,20 4,0 11,0 15,20 10,20 9,16 5,16 4,20', '6,12 7.5,4 9,12'],
  R: ['0,0 10,0 13,3 13,10 10,13 14,20 9,20 6,14 4,14 4,20 0,20', '4,4 8,4 9,5 9,9 8,10 4,10'],
  K: ['0,0 4,0 4,8 6,8 10,0 15,0 9,10 15,20 10,20 6,12 4,12 4,20 0,20'],
};
let logo: OffscreenCanvas | undefined;
function monogram() {
  if (logo) return logo;
  const c = new OffscreenCanvas(260, 52);
  const h = c.getContext('2d', { willReadFrequently: true })!;
  h.setTransform(2, 0, -0.235, 2, 13, 3);
  for (const ch of 'BULWARK') {
    let r = 0;
    h.beginPath();
    for (const loop of outlines[ch]!) {
      loop.split(' ').forEach((s, i) => {
        const [x, y] = s.split(',').map(Number) as [number, number];
        r = max(r, x);
        if (!i) h.moveTo(x, y);
        else h.lineTo(x, y);
      });
      h.closePath();
    }
    h.fill('evenodd');
    h.translate(r + 3, 0);
  }
  h.setTransform(1, 0, 0, 1, 0, 0);
  const w = c.width,
    m = h.getImageData(0, 0, w, c.height).data,
    out = h.createImageData(w, c.height);
  const on = (x: number, y: number) => m[4 * (y * w + x) + 3]! >= 122;
  const ramp = [
    0x070911, 0x191823, 0x35313a, 0x59484a, 0x927260, 0xba9778, 0xd6b892, 0xe8d6ae, 0xf5e7ca, 0xfff5db, 0xfffff2,
  ];
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < w; x++) {
      let l = -1;
      const d = hashFloat(x + 341 * y);
      if (on(x, y)) {
        l = y < 15 ? 9 : y < 25 ? 8 : y < 36 ? 7 : 6;
        if (!on(x - 1, y) || !on(x, y - 1)) l = 10;
        else if (!on(x + 1, y) || !on(x, y + 1)) l = 4;
        else if (!on(x + 2, y + 2)) l = 5;
        else if (!on(x - 2, y - 2)) l = 9;
        else if (d < 0.062) l -= 1 + (d < 0.016 ? 3 : 0);
        else if (d > 0.96) l++;
      } else if (on(x, y - 4) || on(x + 1, y - 3)) l = (x + y) % 7 < 2 ? 2 : 3;
      else if (on(x - 1, y) || on(x + 1, y) || on(x, y + 1) || on(x, y - 5) || on(x - 2, y - 3)) l = 0;
      if (l < 0) continue;
      const a = ramp[min(10, l)]!,
        k = (x + w * y) * 4;
      out.data.set([a >> 16, (a >> 8) & 255, a & 255, 255], k);
    }
  h.putImageData(out, 0, 0);
  return (logo = c);
}
function poly(c: string, ...p: number[]) {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.moveTo(p[0]!, p[1]!);
  for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i]!, p[i + 1]!);
  ctx.closePath();
  ctx.fill();
}
function diamond(x: number, y: number, w: number, h: number, c: string) {
  poly(c, x - w, y, x, y - h, x + w, y, x, y + h);
}
function grad(x: number, y: number, a: number, b: number, stops: [number, string][]) {
  const fill = ctx.createLinearGradient(x, y, a, b);
  stops.forEach(([v, c]) => fill.addColorStop(v, c));
  return fill;
}
function ruby(x: number, y: number, dx: number, dy: number, w: number, ash: boolean) {
  const a = atan2(dy, dx),
    f = -w * sin(a),
    g = w * cos(a),
    X = x + dx,
    Y = y + dy;
  const l = x + dx * 0.39 + f,
    h = y + dy * 0.39 + g,
    r = x + dx * 0.49 - f,
    u = y + dy * 0.49 - g;
  poly(ash ? '#2c2530' : '#842034', x, y, l, h, X, Y, r, u);
  poly(ash ? '#524651' : '#e84440', l, h, X, Y, x + dx * 0.35, y + dy * 0.39);
  poly(ash ? '#31262b' : '#471527', r, u, X, Y, x + dx * 0.35, y + dy * 0.39);
  poly(ash ? '#75625d' : '#ffac73', X, Y, l, h, l - f * 0.32, h - g * 0.28);
}
function header(y: number, size: number, show: boolean) {
  const w = round(size * 5.54),
    h = round(size * 1.11);
  ctx.save();
  ctx.translate(384, y);
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.scale(s, 1);
    const head = w * 0.5 + 9;
    const len = show ? 52 : 83;
    rect(
      head,
      0,
      len,
      1,
      grad(head, 0, head + len, 0, [
        [0, '#e6be83'],
        [1, '#ce685600'],
      ]),
    );
    diamond(head, 0, 3.5, 2, '#ffdb98');
    diamond(head + 9, 0, 1.5, 1.5, '#af7f5e');
    ctx.restore();
  }
  const crest = [-w / 2, -h * 0.46, w, h] as const;
  const draw = (pen: OffscreenCanvasRenderingContext2D) => {
    pen.shadowColor = '#030309';
    pen.shadowBlur = show ? 14 : 6;
    pen.shadowOffsetY = 2;
    pen.drawImage(monogram(), ...crest);
  };
  // It stands still through the fight. As it lands it changes size, and as it fades its shadow shows through it.
  if (show || ctx.globalAlpha < 1) draw(ctx);
  else still('crest', '', crest, 12, draw);
  ctx.restore();
}
// End caps take their color and condition from the physical shoulder on
// the same side. The gem and the fork break together on the lethal shot.
function terminal(ash: boolean, recent: number, pulse: number) {
  ctx.save();
  const v = prefs.steady ? 0 : recent;
  poly(black, -21, -8, 7, -8, 27, -3, 39, -1, 22, 6, 8, 6, 0, 13, -10, 8, -18, 7);
  poly('#775340', -12, -6, 19, -6, 32, -1, 9, 1, 1, 10, -6, 8);
  poly('#171520', -12, -5, 19, -5, 26, -2, 9, 0, 0, 8, -6, 6);
  for (const [x, y, dx, dy, w] of [
    [7, 2, 23, -4, 3.2],
    [0, 0, 21, -13, 4.1],
    [-8, 0, 17, -16, 3],
    [8, 2, 11, 5, 2.1],
  ] as const) {
    ruby(x, y, dx * (ash ? 0.61 : 1), dy * (ash ? 0.52 : 1), w, ash);
  }
  poly('#b49c7a', -10, 6, 0, 10, 9, 5, 26, 3, 12, 7, 0, 13, -11, 7);
  diamond(0, 0, 14, 11, '#100d15');
  diamond(0, 0, 12, 10, ash ? '#675251' : '#d8925c');
  diamond(0, 0, 10, 8, '#31151c');
  if (!ash) {
    const rad = ctx.createRadialGradient(0, 0, 0, 0, 0, 16);
    rad.addColorStop(0, '#ff9812');
    rad.addColorStop(1, '#ff511100');
    rect(-16, -16, 32, 32, rad);
    diamond(0, 0, 8, 7, '#ed4b19');
    diamond(0, 0, 6, 5, '#ffad34');
    diamond(0, 0, 3 + pulse, 4 + pulse, goldLight);
    rect(-0.75, -2, 1.5, 4, '#d56124');
    poly('#fff8d0', -8, 0, 0, -7, 4, -3, 0, -5);
  } else {
    diamond(0, 0, 8, 7, '#0c0c13');
    poly('#968175', -5, -5, 0, -1, 5, -5, 2, 0, 5, 5, 0, 2, -5, 5, -2, 0);
    for (let i = 0; i < 8 && v > 0; i++) {
      const x = (1 - v) * (13 + 29 * hashFloat(i)),
        y = (1 - v) * (-32 + hashFloat(i + 8) * 54) + 6 * (1 - v) ** 2;
      ruby(x, y, 8 * v, (6 - i * 2) * v, 1.45 * v, false);
    }
  }
  ctx.restore();
}
function seal(open: boolean, dead: boolean, pulse: number, crack: number) {
  const alive = open && !dead;
  diamond(0, 1, 19, 14, black);
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.scale(s, 1);
    poly('#dfa976', 0, -12, 17, 0, 0, 12, 12, 0);
    poly('#644639', 0, 12, 17, 0, 16, 3, 0, 13);
    poly('#ab8461', 8, -4, 17, -9, 19, -9, 14, -3);
    poly('#72554b', 9, 4, 17, 9, 19, 9, 14, 3);
    ctx.restore();
  }
  diamond(0, 0, 11, 10, '#251625');
  if (!open) {
    // Solid bar across a bone shackle marks immunity.
    poly('#b39a79', -5, 0, -5, -4, -3, -6, 3, -6, 5, -4, 5, 0, 3, 0, 3, -3, 2, -4, -2, -4, -3, -3, -3, 0);
    rect(-5.5, -1, 11, 6.5, '#ffdf9e');
    rect(-1, 0.5, 2, 3, '#381e24');
  } else {
    if (alive) {
      ctx.shadowColor = '#ff513f';
      ctx.shadowBlur = 12;
      diamond(0, 0, 9, 8, '#d62428');
      diamond(0, 0, 7, 7, '#ff8b2e');
      diamond(0, 0, 4 + pulse, 5 + pulse, '#fff2a5');
      diamond(0, 0, 1.5, 3, '#f52719');
      ctx.shadowBlur = 0;
      // The two halves of the shackle shear toward the broken shoulders.
      if (crack > 0 && !prefs.steady)
        for (const side of [-1, 1]) {
          const f = 1 - crack;
          ctx.save();
          ctx.scale(side, 1);
          ctx.globalAlpha *= crack;
          ctx.translate(3 + 33 * f, 12 * f * f - 10 * f);
          ctx.rotate(f * 1.3);
          poly('#fff3ba', -3, -7, 2, -6, 4, -3, 4, 0, 2, 0, 1, -4, -3, -5);
          rect(-2, -1, 5, 6, '#d28f64');
          ctx.restore();
        }
    } else {
      diamond(0, 0, 7, 7, '#351721');
      diamond(0, 0, 2, 4, black);
    }
  }
}
// Positive X is always outboard. Both halves of the core empty toward
// the center, each shoulder empties toward its corresponding terminal.
function channel(e: Host, part: number, x: number, w: number, reverse: boolean) {
  const full = part === 2 ? bulwarkHealth.core : bulwarkHealth.shoulder,
    armor = (part === 2 && (e.mask & 3) !== 3) || braced(e, run.t);
  const solid = clamp(e.parts[part]! / full);
  const trail = clamp(vitalEcho(e, part, run.t) / full);
  const hot = part === 2;
  ctx.save();
  ctx.translate(x, 0);
  if (reverse) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  rect(0, -4, w, 8, '#281723');
  if (trail > solid) rect(0, -4, w * trail, 8, '#ffda9b');
  if (solid > 0) {
    const f = solid * w;
    const shades = armor
      ? ['#827574', '#615762', '#413d49', '#2b2731']
      : hot
        ? ['#fff29a', '#ff713b', '#e32525', '#760f2f']
        : ['#ffb082', '#fb533e', '#cf2537', '#701932'];
    for (let i = 0; i < 4; i++) rect(0, [-4, -3, 0, 3][i]!, f, [1, 3, 3, 1][i]!, shades[i]!);
    if (armor) {
      for (let j = 3; j < f - 2; j += 8) poly('#0d111c86', j - 3, 4, j + 2, -4, j + 5, -4, j, 4);
    } else {
      for (let i = 0; i < 26; i++) {
        const v = floor(hashFloat(i + 48 * part) * w);
        if (v < f - 2) rect(v, -3 + floor(hashFloat(i + 413) * 5), 1 + (i % 2), 1, i % 3 ? '#65102345' : '#fff3af52');
      }
      if (solid < 1) rect(max(0, f - 1), -4, min(1, f), 8, '#fff4be');
    }
  }
  for (let j = 1; j < 4; j++) rect(round(j * w * 0.25), -4, 1, 2, '#170f16b4');
  ctx.restore();
}
function rail(e: Host, y: number, appear = 1, death = -1) {
  const core = (e.mask & 3) === 3;
  const pulse = prefs.steady ? 0 : 0.55 + 0.54 * sin(run.t * 6);
  const decay = death >= 0 ? ramp(death, 0.23, 1.06) : 0;
  ctx.save();
  ctx.translate(384, y);
  for (const s of [-1, 1]) {
    const j = s === 1 ? 1 : 0;
    ctx.save();
    ctx.scale(s, 1);
    const w = 194;
    if (appear < 1 || decay > 0) {
      ctx.beginPath();
      ctx.rect(0, -32, 236 * appear * (1 - decay), 72);
      ctx.clip();
    }
    poly('#050810', 0, -8, w - 19, -8, w - 15, -11, w + 1, 0, w - 17, 10, w - 21, 8, 0, 8);
    rect(0, -6.5, w, 1, '#b58e65');
    rect(0, 5.5, w, 1, '#6e5343');
    rect(0, 7, w, 1, '#02050b');
    channel(e, 2, 12, 69, false);
    channel(e, j, 86, 99, true);
    poly('#b08965', 78, -7, 83, -7, 91, 6, 86, 6);
    poly('#231924', 80, -6, 82, -6, 89, 6, 87, 6);
    poly('#eed093', 79, -7, 84, -7, 86, -4, 81, -4);
    poly('#c09673', 142, 6, 175, 6, 186, 10, 167, 8, 158, 8);
    rect(22, -8, 31, 1, '#be895e');
    if (core && death < 0 && !prefs.steady) {
      const q = clamp((run.t - e.shattered!) / 0.35);
      if (q < 1) {
        const h = round(13 + q * 69);
        rect(
          13,
          -4,
          69,
          8,
          grad(h - 15, 0, h, 0, [
            [0, '#fff6bb00'],
            [0.88, '#fff6bbcb'],
            [1, '#fff6bb00'],
          ]),
        );
      }
    }
    ctx.translate(w, 0);
    terminal(!e.parts[j], 1 - ramp(run.t - (e.echo?.[j]?.born ?? -5), 0, 0.4), pulse);
    ctx.restore();
  }
  if (appear > 0.06) seal(core, death >= 0, pulse, hit(run.t, e.shattered ?? -10, 0.42));
  ctx.restore();
}
function meter(e: Host, appear = 1, death = -1) {
  ctx.save();
  if (death >= 0) ctx.globalAlpha = 1 - ramp(death, 0.21, 0.91);
  // Keep the veil off the portrait and reserve the right edge for the brood.
  const left = 233 + edge.l,
    right = 616 + edge.r;
  ctx.translate(0, edge.t);
  rect(
    left,
    -edge.t,
    edge.w - left,
    92 + edge.t,
    grad(0, 0, 0, 92, [
      [0, '#030508eb'],
      [0.48, '#07081496'],
      [1, '#100a1200'],
    ]),
  );
  ctx.save();
  ctx.translate((left + right) / 2, run.step === 'boss' || run.step === 'exit' ? 37 : 0);
  ctx.scale(min(1, (right - left) / 470), 1);
  ctx.translate(-384, 0);
  header(15, 18, false);
  rail(e, 35, appear, death);
  if (death < 0) objective(e);
  ctx.restore();
  if (death < 0) {
    ctx.translate(edge.r, 0);
    brood();
  }
  ctx.restore();
}

// Keep the pod countdown separate from the boss's dodge warning and out
// of the pause target on touch screens. Time each pod independently.
function brood() {
  const pods = run.brood.filter((b) => b.hatched === null && b.cancelled === null && run.t >= b.born);
  const live = run.host.reduce((n, b) => n + Number(!!b.broodId && b.hp > 0), 0);
  if (!pods.length && !live) return;
  ctx.save();
  ctx.translate(624, live && pods.length ? 10 : 21);
  const warn = pods.length > 0,
    y = warn ? 22 : 0,
    h = y + (live ? 21 : 0);
  poly('#090b14e8', 0, 0, 131, 0, 131, h - 6, 125, h, 0, h, 5, h / 2);
  rect(130, 0, 1, h - 6, '#d69962');
  if (warn) {
    ruby(15, 15, 3, -12, 3, false);
    ruby(14, 15, -4, -8, 2.5, false);
    ruby(17, 15, 6, -7, 2, false);
    text(pods.length === 1 ? 'SHOOT POD' : 'SHOOT PODS', 75, 13.6, 10.6, goldLight, 'center', 'Space');
    const w = 110 / pods.length;
    pods.forEach((b, i) => {
      const x = 10 + w * i,
        d = clamp((run.t - b.born) / max(0.01, b.hatch - b.born));
      rect(x, 17, w - 2, 2, '#572234');
      rect(x, 17, (w - 2) * d, 2, '#ed7149');
      rect(x + (w - 2) * d, 17, 1, 2, goldLight);
    });
  }
  if (live) {
    ctx.translate(0, y + 10);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(17, 0);
      ctx.scale(side, 1);
      for (let j = -1; j < 2; j++) poly('#fa906c', 1, 1, 5, 4 * j - 2, 8, 5 * j + 2, 5, 4 * j, 1, 3);
      ctx.restore();
    }
    diamond(17, 0, 4, 6, '#d04339');
    diamond(17, 0, 2, 3, '#fca469');
    text(live === 1 ? 'SKITTERLING' : 'SKITTERLINGS', 30, 3.7, 10.5, white, 'left', 'Space');
    text(String(live), 119, 4.1, 12, gold, 'right', 'Space');
  }
  ctx.restore();
}
function intro(t: number) {
  const steady = prefs.steady;
  const shroud = clamp(ramp(t, 0, 0.34) - ramp(t, 0.34, 0.67) + ramp(t, 3.45, 3.64) - ramp(t, 3.64, 4.04));
  const lead = ramp(t, 1.27, 1.65),
    fold = ramp(t, 3.39, 3.69);
  const alpha = lead * (1 - fold);
  ctx.save();
  ctx.globalAlpha = ramp(t, 0, 0.34) * (1 - ramp(t, 3.6, 4.04));
  rect(
    0,
    0,
    edge.w,
    edge.h,
    grad(0, 0, 0, edge.h, [
      [0, '#060812bb'],
      [0.24, '#070a1000'],
      [0.49, '#0d070d00'],
      [0.63, '#0b020dba'],
      [0.81, '#0b0914e1'],
      [1, '#030407fb'],
    ]),
  );
  ctx.globalAlpha = 1;
  if (t > 1.05 && t < 3.68) {
    const height = steady ? 44 : mix(57, 44, lead) * (1 - fold * 0.62);
    const top = 308 + fold * 24;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(edge.x, edge.b);
    header(top, height, true);
    const cy = 270;

    ctx.save();
    ctx.translate(384, cy);
    ctx.shadowColor = '#040309';
    ctx.shadowBlur = 7;
    ctx.shadowOffsetY = 1.5;
    const label = 'LATTICE  ◆  VAULT WARDEN';
    const width = 229;
    ctx.font = '11.5px Space';
    const pitch = (width - ctx.measureText(label).width) / (label.length - 1);
    let a = -width / 2;
    for (const c of label) {
      const v = ctx.measureText(c).width;
      if (c === '◆') {
        diamond(a + v * 0.5, -1, 4, 4, '#ff8151');
        diamond(a + v * 0.5, -1, 2, 2, '#ffffbd');
      } else text(c, a, 3, 11.5, goldLight, 'left', 'Space');
      a += v + pitch;
    }
    ctx.restore();
    rail(run.host[0]!, 355, ramp(t, 1.63, 2.54));
    ctx.restore();
  }
  const bars = round(24 * ramp(t, 0, 0.37) * (1 - ramp(t, 3.63, 4.08)));
  rect(0, 0, edge.w, bars, '#030408');
  rect(0, edge.h - bars, edge.w, bars, '#030408');
  fade(shroud * (steady ? 0.9 : 0.96), '#05070c');
  if (t >= 3.64) {
    ctx.save();
    ctx.globalAlpha = ramp(t, 3.64, 4.08);
    if (!steady) ctx.translate(0, -12 * (1 - ramp(t, 3.64, 4.08)));
    // Carry the authored reveal into the fight without opening the meter twice.
    fieldMotion.marker('vault');
    meter(run.host[0]!);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = ramp(t, 3.78, 4.09);
    ctx.translate(0, steady ? 0 : round(36 * (1 - ctx.globalAlpha)));
    drawFieldArms(weaponState());
    ctx.restore();
  }
  ctx.restore();
}

// When the wrist unit opens, keep using this frame's boss until the meter is hidden.
function fight(e: Host, shown = true) {
  const alpha = fieldMotion.marker('vault', shown);
  // A live jump window can be shorter than the entrance, especially when lowering the wrist.
  if (shown && activeVolley(e)) return meter(e);
  uiPaint(ctx, alpha, () => meter(e), -4);
}

/** The vault's camera, reveal, title card and meter. */
export const Vault = { camera, reveal, intro, meter, fight };
