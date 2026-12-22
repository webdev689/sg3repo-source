// The whole arm turns about the transponder. The free hand only reaches
// for the glass when the full wrist map is active.
import { draw, type Pen } from '../crew/pen.ts';
import { ramp, sat } from '../crew/timing.ts';
import { wristClock } from '../crew/wristPose.ts';
import { ARMORY, getTone, live, page, prepare, requested } from './sheets.ts';
import { fitWrist, mount } from './wristMount.ts';

const ink = '#080f14';
const amber = '#ffb454',
  cyan = '#73fae5';
const origin = 320;
const layer = page(origin + 212, 160);
const strap = page(36, 40);
const plate = page(28, 26);
const display = page(plate.canvas.width, plate.canvas.height);

// Leave the edges in whole pixels when the arm rotates. Each inset describes
// the top and matching bottom scanline of the rounded rectangle.
function bezel(g: Pen, color: string, x: number, y: number, w: number, h: number, insets: number[]) {
  g.fillStyle = color;
  for (let i = 0; i < h; i++) {
    const inset = insets[Math.min(i, h - 1 - i)] ?? 0;
    g.fillRect(x + inset, y + i, w - 2 * inset, 1);
  }
}

// A continuous webbing band. Light catches the far edge and the near end
// rolls into shadow. The entire strap is clipped to the forearm silhouette.
// prettier-ignore
function band(g: Pen) {
  const [r,,p] = draw(g);
  p('#27140e70', 8,0, 27,0, 29,13, 29,28, 27,40, 6,40, 8,28);
  p(ink, 9,0, 25,0, 26,9, 26,29, 24,39, 8,39, 10,28);
  p('#46483b', 10,0, 24,0, 25,9, 25,29, 23,39, 9,39, 11,28);
  r('#7b7a58',11,3,13,6);
  r('#414536',11,5,13);
  r('#aaa173',12,6,11);
  r('#747555',12,7,11);
  r('#282f29',10,8,15,3);
  r('#4b4d3b',11,28,14,4);
  r('#373a2d',10,32,14,4);
  r('#111a19',10,35,14,3);
  for(const x of [12,21]) {
    r('#beb58b',x,4,2);
    r('#92855a',x,32,2);
    r('#696447',x,34,2);
  }
  r(ink,15,33,4,2);
  r('#494d3a',15,35,4);
  bezel(g,'#130e1366',5,10,26,23,[5,3,2,1,1]);
  bezel(g,'#0a0c1099',6,11,24,21,[4,2,1,1]);
}
band(strap);

// Rounded gunmetal case with a recessed lens. Keep the emitter at twelve
// o'clock and the amber crown at three so the glass stays unobstructed.
// prettier-ignore
function chassis(g: Pen) {
  const [r] = draw(g);
  const outer = [4,2,1,1];
  const round = [3,1,1];
  // Integral lugs, case back and crown.
  r(ink,6,2,16,22);
  r('#566058',7,2,14);
  r('#303a39',7,22,14);
  r('#161e1f',9,23,10);
  r(ink,24,9,3,7);
  r('#91401c',25,10,2,5);
  r(amber,25,10,1,4);
  r('#ffe69d',25,10);
  bezel(g,ink,3,2,22,22,outer);
  bezel(g,'#303c40',4,5,20,18,round);
  r('#596461',8,22,10);
  r('#232e31',16,22,4);
  bezel(g,'#080e12',3,2,22,20,outer);
  bezel(g,'#7c8a85',4,3,20,18,round);
  bezel(g,'#3c494c',5,4,18,17,[2,1]);
  bezel(g,'#1f2a2e',5,8,18,12,[2,1]);
  r('#d0d6bc',7,3,4);
  r('#a6b39f',5,4,2);
  r('#9ba598',5,5,1,1);
  r('#646e65',4,9,1,4);
  r('#677773',21,18,1,1);
  r('#536660',19,19,2,1);
  r('#53605d',7,20,13);
  r('#363e3e',14,20,4);
  // Rubber gasket and smoked teal glass.
  bezel(g,ink,6,5,16,15,[2,1]);
  bezel(g,'#0c2229',7,6,14,13,[2,1]);
  bezel(g,'#19434a',7,6,14,8,[2,1]);
  bezel(g,'#0c2e37',7,9,14,9,[2,1]);
  r('#2b595c',9,6,10);
  r('#1b474e',9,18,10);
  r(ink,11,3,6,2);
  r('#1a494b',12,3,4);
}
chassis(plate);

// prettier-ignore
function dial(g: Pen, time: number, on: number, touch: number) {
  if (on <= 0) return;
  const [r] = draw(g);
  g.save();
  g.globalAlpha = on;
  r('#21515a',8,12,12);
  r('#21515a',14,7,1,11);
  for (const dx of [-1,1]) {
    r('#498b8b',14+dx*5,12);
    r('#498b8b',14,12+dx*5);
    for (const dy of [-1,1]) r('#549994',14+dx*4,12+dy*3);
  }
  r('#55adb530',8+Math.floor(time*8)%12,9,1,7);
  r(cyan,12,3,4);
  r('#e1fff2',12,3,2);
  if(touch>0) {
    g.globalAlpha=touch*.44*on;
    bezel(g,'#c4fff1',7,6,14,13,[2,1]);
  }
  g.restore();
}

// Draw the heading once at the final pixel angle. A second rotation in
// the tiny lens can separate the tip from the rest of the needle.
function needle(g: Pen, x: number, y: number, angle: number, light: number) {
  if (light <= 0) return;
  const c = Math.cos(angle),
    s = Math.sin(angle);
  g.save();
  g.globalAlpha = light;
  for (let j = -4; j <= 4; j++) {
    for (let i = -4; i <= 4; i++) {
      const forward = i * s - j * c;
      const side = Math.abs(i * c + j * s);
      if (forward < -2.8 || forward + side * 1.88 > 4.6 || forward < 0.1 - side * 0.84) continue;
      g.fillStyle = forward > 2.8 ? amber : forward > 0.75 ? '#c5fff4' : cyan;
      g.fillRect(x + i, y + j, 1, 1);
    }
  }
  g.restore();
}

function projection(g: Pen, x: number, y: number, a: number, light: number) {
  if (light <= 0) return;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.translate(0, -10);
  g.globalAlpha = light;
  const grad = g.createLinearGradient(0, 9, 0, -18);
  grad.addColorStop(0, '#7bf7ef88');
  grad.addColorStop(1, '#1ccaca00');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(-2, 0);
  g.lineTo(-76, -21);
  g.lineTo(76, -21);
  g.lineTo(2, 0);
  g.fill();
  const [r, l] = draw(g);
  l('#65cfcd88', -2, 0, -48, -16);
  l('#65cfcd88', 2, 0, 48, -16);
  r('#9affecd6', -2, 0, 4);
  r('#e8fff6', -1, 0, 2);
  g.restore();
}

// The forearm, hand and strap share one sprite. Switching skin tones
// supplies a new source and cache entry.
const arms = new WeakMap<OffscreenCanvas, OffscreenCanvas>();
function wristArm(source: OffscreenCanvas, tone: number) {
  const cached = arms.get(source);
  if (cached) return cached;
  const sprite = page(mount.width, mount.height);
  const target = sprite.createImageData(mount.width, mount.height);
  const forearm = source.getContext('2d')!.getImageData(0, 0, source.width, source.height);
  fitWrist(forearm, target, tone === 6 ? undefined : ARMORY.beacon.colors[tone]!);
  sprite.putImageData(target, 0, 0);
  sprite.globalCompositeOperation = 'source-atop';
  sprite.drawImage(strap.canvas, mount.x - strap.canvas.width / 2, mount.y - strap.canvas.height / 2);
  arms.set(source, sprite.canvas);
  return sprite.canvas;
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
  spriteOnly = false,
) {
  const n = getTone(tone);
  if (requested?.tone !== n) void prepare(n);
  if (live?.tone !== n || !live.fragHands) return;
  const hands = live.fragHands;
  const g = layer;
  const k = sat(progress),
    clock = wristClock(k, time, tap, closing);
  const rise = steady ? 1 : ramp(k, 0, spriteOnly ? 1 : 0.74);
  const tapWeight = steady || spriteOnly ? 0 : clock.reach;
  const press = steady || spriteOnly ? 0 : clock.press;
  const light = ramp(k, 0.74, 0.92);
  const rest = steady ? 0 : Math.sin(time * 2.7) * 0.52;
  const drop = below / 3;
  const x = origin - Math.round((1 - rise) * 42),
    y = (spriteOnly ? 63 : 64) + Math.round((1 - rise) * (80 + drop) + rest + press);
  // Held up, the arm breathes by whole pixels alone: a turn under a pixel at the elbow only moves its pixels about.
  const rotation = -0.28 - 0.18 * (1 - rise);
  g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  g.save();
  g.translate(x, y);
  g.rotate(rotation);
  g.drawImage(wristArm(hands[1]!, n), -mount.x, -mount.y);
  display.drawImage(plate.canvas, 0, 0);
  const tapped = ramp(tapWeight, 0.955, 1);
  dial(display, time, light, tapped);
  g.drawImage(display.canvas, -display.canvas.width / 2, -display.canvas.height / 2);
  g.restore();
  needle(g, x, y - 1, yaw + rotation, light * (1 - tapped * 0.44));
  if (!spriteOnly) projection(g, x, y, rotation, light);
  if (tapWeight > 0) {
    g.save();
    g.translate(
      x + 1 + Math.round((1 - tapWeight) * 104),
      y - 3 + Math.round((1 - tapWeight) * (55 + drop) - 7 * (1 - press)),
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
  ctx.drawImage(g.canvas, 384 - origin * 3, 192, g.canvas.width * 3, g.canvas.height * 3);
  ctx.restore();
}
