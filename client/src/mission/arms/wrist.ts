// The wrist map's hands: the left arm comes up with the watch, and a finger of the right taps its glass. The needle and
// the light that carries the map are drawn live over the pictures.
import { draw, type Pen } from '../crew/pen.ts';
import { drawHands, showing } from './hands.ts';
import { getTone, live, page, prepare } from './sheets.ts';

const amber = '#ffb454',
  cyan = '#73fae5';
/** A texel is three across here, so the whole watch shows under the map's panel. */
const SCALE = 3;
/** Where the glass stands, in the reference's picture. */
const GLASS = 384;
/** How long after the arm sets out the finger does, to wake the map: seconds. */
const WAKES = 0.26;
/** The needle and the light, in texels, round the middle of the glass. */
const lights = page(176, 112),
  [midX, midY] = [88, 72];

// Draw the heading once at the final pixel angle. A second rotation in
// the tiny lens can separate the tip from the rest of the needle.
function needle(g: Pen, angle: number) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  for (let j = -4; j <= 4; j++) {
    for (let i = -4; i <= 4; i++) {
      const forward = i * s - j * c;
      const side = Math.abs(i * c + j * s);
      if (forward < -2.8 || forward + side * 1.88 > 4.6 || forward < 0.1 - side * 0.84) continue;
      g.fillStyle = forward > 2.8 ? amber : forward > 0.75 ? '#c5fff4' : cyan;
      g.fillRect(i, j, 1, 1);
    }
  }
}

/** The light that carries the map up out of the glass. */
function projection(g: Pen, angle: number) {
  g.rotate(angle);
  g.translate(0, -4);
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
}

/** The arm `progress` of the way up. `tap` counts the seconds since the player last touched the map, below 0 if they
 *  have not. `armOnly` leaves out the finger and the light, for a look at the watch alone. */
export function wristView(
  ctx: OffscreenCanvasRenderingContext2D,
  tone: unknown,
  yaw: number,
  progress: number,
  time: number,
  tap: number,
  closing: boolean,
  steady: boolean,
  armOnly = false,
) {
  const n = getTone(tone);
  void prepare(n);
  if (live?.tone !== n || !live.hands) return;
  const { hands } = live,
    { glass, skin } = hands.table.arm;
  const up = skin.length - 1,
    i = steady ? up : showing(hands, 'arm', progress * 1000);
  if (i < 0) return;
  // The watch is held to one place once it is up, and comes up to it from below.
  const [x, y, turn] = glass[i]!,
    [homeX, homeY] = glass[up]!,
    left = GLASS - SCALE * homeX,
    top = GLASS - SCALE * homeY;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (steady) ctx.globalAlpha *= progress;
  drawHands(ctx, hands, 'arm', i, left, top, SCALE);
  if (i === up) {
    const { width, height } = lights.canvas;
    lights.clearRect(0, 0, width, height);
    lights.save();
    lights.translate(midX, midY);
    needle(lights, yaw + turn);
    if (!armOnly) projection(lights, turn);
    lights.restore();
    const [lx, ly] = [left + SCALE * (x - midX), top + SCALE * (y - midY)];
    ctx.drawImage(lights.canvas, lx, ly, SCALE * width, SCALE * height);
    const touched = tap >= 0 ? tap : closing ? -1 : time - WAKES;
    if (!armOnly && !steady) drawHands(ctx, hands, 'tap', showing(hands, 'tap', touched * 1000), left, top, SCALE);
  }
  ctx.restore();
}
