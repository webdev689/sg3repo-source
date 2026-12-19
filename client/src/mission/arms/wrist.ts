// Field transponder. Keep both hands on the real armory atlas, including the steel
// finger joints. Each source cell registers to a wrist socket or fingertip, never
// a bounding box. The long, unclipped grenade masters carry the forearms off screen.
import { draw, type Pen } from '../crew/pen.ts';
import { ramp, sat } from '../crew/timing.ts';
import { wristClock } from '../crew/wristPose.ts';
import { getTone, live, page, prepare, requested } from './sheets.ts';

const metal = '#3c4749',
  black = '#060d14',
  shadow = '#1d262b',
  trim = '#738181',
  chip = '#abb3a7';
const amber = '#e6a34c',
  cyan = '#7be7dd',
  dim = '#245964';
const layer = page(424, 160);
const plate = page(56, 38);
const display = page(56, 38);

function chassis(g: Pen) {
  const [r, l, p] = draw(g);
  // Slotted paracord, steel loops and a compressed gasket.
  for (const x of [9, 37]) {
    r(black, x, 3, 10, 32);
    r(metal, x + 1, 3, 8, 31);
    for (let j = 1; j < 15; j++) {
      r(j % 2 ? shadow : '#364040', x + 2, 2 + j * 2, 6, 2);
      r('#606457', x + 1, 2 + j * 2);
    }
    for (const y of [4, 29]) {
      r(black, x - 1, y, 12, 5);
      r(trim, x, y, 10);
      r(metal, x, y + 3, 10);
    }
  }
  p(black, 5, 9, 13, 4, 45, 4, 52, 9, 52, 26, 47, 32, 11, 32, 5, 27);
  p(metal, 6, 11, 13, 6, 45, 6, 51, 11, 51, 26, 46, 30, 10, 30, 6, 26);
  p('#152027', 6, 13, 13, 9, 45, 9, 51, 12, 51, 26, 46, 30, 10, 30, 6, 26);
  l(trim, 7, 25, 11, 29);
  l(trim, 11, 29, 18, 29);
  r(shadow, 18, 27, 20, 4);
  // Low-profile screen with a hood, a separate lens and corner bolts.
  p('#636e6d', 6, 9, 11, 5, 44, 5, 50, 10, 50, 23, 45, 27, 11, 27, 6, 23);
  p('#36424a', 6, 15, 12, 10, 41, 8, 50, 10, 50, 23, 45, 27, 11, 27, 6, 23);
  p(black, 10, 10, 13, 7, 42, 7, 46, 10, 46, 23, 43, 25, 13, 25, 10, 22);
  l(chip, 7, 9, 11, 5);
  r(trim, 12, 5, 30);
  r(chip, 13, 5, 6);
  l(trim, 45, 25, 49, 22);
  r('#101b22', 20, 2, 16, 5);
  r(trim, 21, 2, 14);
  r('#39434a', 21, 3, 14, 3);
  r('#071217', 22, 3, 12, 3);
  for (const x of [8, 47]) {
    for (const y of [10, 21]) {
      r(shadow, x - 1, y - 1, 3, 3);
      r(black, x, y, 2, 2);
      r(chip, x - 1, y - 1, 2);
      r(trim, x, y);
    }
  }
  for (const m of [2, 6, 10, 14]) {
    r(metal, 12 + m, 26, 2);
    r(trim, 27 + m, 27, 2);
    r('#47534b', 18 + m, 28, 2);
    r(black, 18 + m, 29, 2);
  }
  // A small knurled manual crown and the raised selector strip.
  r(black, 3, 14, 4, 7);
  r(metal, 4, 15, 3, 5);
  for (const y of [15, 17, 19]) r(trim, 4, y, 2);
  r(black, 49, 13, 4, 7);
  r('#955827', 50, 14, 2, 5);
  r(amber, 50, 14, 1, 4);
  for (const [x, y] of [
    [9, 13],
    [12, 6],
    [7, 22],
    [38, 5],
    [15, 27],
    [19, 6],
    [14, 29],
    [42, 25],
    [44, 7],
    [47, 24],
    [37, 30],
  ] as const) {
    r(shadow, x, y);
    r(trim, x + 1, y);
  }
  r('#0a2027', 13, 9, 30, 14);
  r('#103039', 14, 10, 28, 11);
  r('#0e252e', 14, 17, 28, 5);
}
chassis(plate);

function dial(g: Pen, time: number, yaw: number, on: number, touch: number) {
  const [r, l] = draw(g);
  g.save();
  g.globalAlpha = on;
  for (let i = -3; i <= 3; i++) {
    r(dim, 28 + i * 4, 11, 1, 10);
    r('#508d8f', 28 + i * 4, 11);
  }
  for (const y of [13, 17, 20]) r(dim, 15, y, 26);
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    ir = Math.round;
  const point = (a: number, d: number) => [28 + ir(a * c + d * s), 16 + ir(a * s - d * c)] as const;
  for (const [a, d] of [
    [-3, 4],
    [3, 4],
    [5, 0],
    [3, -4],
    [-3, -4],
    [-5, 0],
  ] as const)
    r('#49a9ac', 28 + a, 16 - d);
  l(cyan, ...point(-2, -2), ...point(0, 4));
  l(cyan, ...point(0, 4), ...point(2, -2));
  r('#d6fff1', 28, 16);
  r(amber, ...point(0, 4), 2, 2);
  r('#377883', 15 + (Math.floor(time * 13) % 25), 11, 1, 10);
  r(cyan, 23, 4, 10);
  r('#edfff4', 25, 4, 5);
  for (let i = 0; i < 3; i++) r(i === 2 ? amber : cyan, 16 + i * 2, 19 - i, 1, 2 + i);
  if (touch > 0) {
    g.globalAlpha = touch * 0.44 * on;
    r('#c4fff1', 14, 10, 28, 12);
  }
  g.restore();
}

function projection(g: Pen, x: number, y: number, a: number, light: number) {
  if (light <= 0) return;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.globalAlpha = light;
  const grad = g.createLinearGradient(0, -3, 0, -30);
  grad.addColorStop(0, '#7bf7ef88');
  grad.addColorStop(1, '#1ccaca00');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(-5, -12);
  g.lineTo(-76, -33);
  g.lineTo(76, -33);
  g.lineTo(5, -12);
  g.fill();
  const [r, l] = draw(g);
  l('#65cfcd88', -5, -12, -48, -28);
  l('#65cfcd88', 5, -12, 48, -28);
  r('#9affecd6', -5, -12, 10);
  r('#e8fff6', -3, -12, 6);
  g.restore();
}

export function wristView(
  ctx: Pen,
  tone: unknown,
  yaw: number,
  progress: number,
  time: number,
  tap: number,
  closing: boolean,
  steady: boolean,
  below: number,
) {
  const n = getTone(tone);
  if (requested?.tone !== n) void prepare(n);
  if (live?.tone !== n || !live.fragHands) return;
  const hands = live.fragHands;
  const g = layer;
  const k = sat(progress),
    clock = wristClock(k, time, tap, closing);
  const rise = steady ? 1 : ramp(k, 0, 0.74);
  const tapWeight = steady ? 0 : clock.reach;
  const press = steady ? 0 : clock.press;
  const light = ramp(k, 0.74, 0.92);
  const rest = steady ? 0 : Math.sin(time * 2.7) * 0.52;
  const drop = below / 3;
  const x = 212 - Math.round((1 - rise) * 42),
    y = 65 + Math.round((1 - rise) * (62 + drop) + rest + press);
  const rotation = -0.1 - 0.21 * (1 - rise) + 0.022 * rest;
  g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  g.save();
  g.translate(x, y);
  g.rotate(rotation);
  // Pull the fingers in over the last part of the lift. Position the housing
  // a finger-width back from the wrist over the forearm.
  const frame = rise < 0.32 ? 5 : rise < 0.67 ? 4 : 3;
  g.save();
  g.translate(8, 4);
  g.rotate(0.31 - 0.18 * (1 - rise));
  g.scale(1.28, 1.28);
  g.drawImage(hands[frame]!, frame === 3 ? -181 : -184, -64);
  g.restore();
  // Paint dial marks on a pixel grid before rotating the housing and display together.
  display.drawImage(plate.canvas, 0, 0);
  dial(display, time, yaw, light, press);
  g.drawImage(display.canvas, -28, -16);
  g.restore();
  projection(g, x, y, rotation, light);
  if (tapWeight > 0) {
    g.save();
    g.translate(
      x + 6 + Math.round((1 - tapWeight) * 104),
      y + Math.round((1 - tapWeight) * (55 + drop) - 7 * (1 - press)),
    );
    g.rotate(-0.34 - 0.02 * press);
    g.scale(-1.24, 1.24);
    // The index is the contact, keeping the thumb clear of the glass.
    g.drawImage(hands[0]!, -208, -24);
    g.restore();
  }
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (steady) ctx.globalAlpha *= k;
  ctx.drawImage(g.canvas, 384 - 212 * 3, 192, g.canvas.width * 3, g.canvas.height * 3);
  ctx.restore();
}
