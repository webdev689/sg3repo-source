// The hand sheet uses the rifle's pixel scale. Project actual rim points, including
// the column lean, the 49 steering positions, suspension, head turn and screen shape.
import { bank, compose, move, tilt, turn } from '../../client/src/mission/field/pantherRig.ts';
import { basis, project } from '../../client/src/mission/render/geometry.ts';
import type { Camera } from '../../client/src/mission/render/g.ts';
import { COLUMN, wheelTurn, wheelLean } from '../../client/src/mission/vehicles/cabin.ts';
import type { VehicleState } from '../../client/src/rules/vehicles.ts';
export type Wheel = Pick<VehicleState, 'x' | 'y' | 'z' | 'yaw' | 'pitch' | 'roll' | 'steer'>;
export function grips(cam: Camera, car: Wheel, w: number, h: number) {
  const body = compose(turn(car.yaw), compose(tilt(car.pitch), bank(car.roll)));
  const at = move(body, COLUMN, [car.x, car.y, car.z]);
  const rim = compose(body, compose(wheelTurn(car.steer), wheelLean()));
  const eye = basis(cam);
  const center = project(cam, eye, ...at, w, h);
  return [-1, 1].map((side) => {
    const grip = move(rim, [0.207 * side, 0.089, 0], at);
    const p = project(cam, eye, ...grip, w, h);
    const angle = Math.atan2((p.y - center.y) * side, (p.x - center.x) * side);
    return { ...p, side, angle };
  });
}
// Dorsal knuckles and a folded thumb, seen against the inside of the rim.
// The wrist continues towards the player's lap instead of orbiting the column.
const colour = ['#281e20', '#56342d', '#824c37', '#ab6747', '#ce8656', '#ecaa70', '#ffc58b'];
const pixels = [
  '       00000',
  '     003555400',
  '   004566554430',
  '  0355654455420',
  '  045443223310',
  ' 03554443210   00',
  ' 04555544320  0450',
  ' 03554444431004660',
  ' 02445554432035540',
  '  0355554433455430',
  '  0245554444444310',
  '  013444444344320',
  '   02444443244320',
  '   01344432343210',
  '    024333233320',
  '    013333233210',
  '     0233223210',
  '     0123332210',
  '      12223210',
];
let hand: OffscreenCanvas | undefined;
function knuckles() {
  if (hand) return hand;
  hand = new OffscreenCanvas(18, 19);
  const g = hand.getContext('2d')!;
  pixels.forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (c === ' ') return;
      g.fillStyle = colour[Number(c)]!;
      g.fillRect(x, y, 1, 1);
    }),
  );
  return hand;
}
// Build the wrist at integer texels once. Drawing the rows independently at
// fractional display scales left hairline gaps and repeated hundreds of canvas calls per frame.
let forearm: OffscreenCanvas | undefined;
function wrist() {
  if (forearm) return forearm;
  forearm = new OffscreenCanvas(96, 135);
  const g = forearm.getContext('2d')!;
  for (let j = 0; j < forearm.height; j++) {
    const r = Math.min(11, 5 + Math.floor(j / 5));
    const mid = 12 + Math.round(j * 0.45 + Math.min(j * 0.32, 8));
    const band = (start: number, count: number, tone: number) => {
      g.fillStyle = colour[tone]!;
      g.fillRect(mid + start, j, count, 1);
    };
    band(-r, 2 * r + 1, 0);
    band(1 - r, 2 * r - 1, 2);
    band(2 - r, 2 * r - 4, 3);
    band(2 - r, r - 1, 4);
    if (j >= 6 && j <= 23) band(3 - r, j < 11 ? 1 : 2, 5);
    if (j >= 10 && j < 18) band(1, 1, 2);
  }
  return forearm;
}
export function wheelHands(ctx: OffscreenCanvasRenderingContext2D, cam: Camera, car: Wheel, w: number, h: number) {
  for (const { side, x, y, angle, k, depth } of grips(cam, car, w, h)) {
    const pixel = k * 0.0063;
    if (depth < 0.14 || x < -pixel * 26 || x > w + pixel * 26 || y > h + pixel * 14) continue;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(pixel, pixel);
    const roll = angle * 0.65;
    const offset = -side;
    const cx = offset * Math.cos(roll) - 6 * Math.sin(roll),
      cy = 6 * Math.cos(roll) + offset * Math.sin(roll);
    ctx.save();
    ctx.translate(Math.round(cx), Math.round(cy));
    ctx.scale(side, 1);
    ctx.drawImage(wrist(), -12, 0);
    ctx.restore();
    ctx.rotate(roll);
    ctx.scale(-side, 1);
    ctx.drawImage(knuckles(), -9, -9);
    ctx.restore();
  }
}
