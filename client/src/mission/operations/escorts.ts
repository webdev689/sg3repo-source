import { panthers, rgba, tau } from '../field/kit.ts';
import type { Camera, G, Picture } from '../render/g.ts';
import { random } from './land.ts';
import type { Landmark } from './regions.ts';
import { siteKit } from './siteKit.ts';

// A loose wheel and a scorched patch stay fixed when the 24-view Panther changes heading.
export const escorts = [
  [-8.8, 4.6, -0.66],
  [7.8, 22, 0.43],
] as const;
const burnt = new WeakMap<Picture, Picture>();
function shell(source: Picture) {
  const cached = burnt.get(source);
  if (cached) return cached;
  const out = rgba(source.width, source.height),
    ctx = out.getContext('2d')!;
  ctx.drawImage(source, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  const soot = ctx.createLinearGradient(0, 0, 0, out.height);
  soot.addColorStop(0, '#1d1915aa');
  soot.addColorStop(0.52, '#32211c80');
  soot.addColorStop(1, '#130f0eee');
  ctx.fillStyle = soot;
  ctx.fillRect(0, 0, out.width, out.height);
  const r = random(7032);
  for (let j = 0; j < 75; j++) {
    const x = Math.floor(r() * out.width),
      y = Math.floor((0.35 + 0.46 * r()) * out.height);
    ctx.fillStyle = j % 6 ? '#2218157c' : '#984f2890';
    ctx.fillRect(x, y, 1 + Math.floor(8 * r()), 1 + Math.floor(3 * r()));
  }
  burnt.set(source, out);
  return out;
}
// Hold an atlas frame for a small overlap either side of its normal boundary.
// A camera balancing over a wheel no longer alternates two silhouettes on a bend.
export function pantherHeading(angle: number, previous?: number) {
  const turn = (angle * 24) / tau;
  if (previous !== undefined) {
    const delta = turn - previous;
    if (Math.abs(delta - 24 * Math.round(delta / 24)) <= 0.56) return previous;
  }
  return ((Math.round(turn) % 24) + 24) % 24;
}
export function drawEscorts(g: G, cam: Camera, h: Landmark, headings: number[]) {
  if (!panthers.length) return;
  const { p, mirror } = siteKit(g, h.x, h.y, h.z, h.angle, h.seed);
  for (const [i, [u, w, turn]] of escorts.entries()) {
    const [x, y, z] = p(u, -0.68, w);
    const heading = h.angle + Math.PI / 2 + turn * mirror;
    const direction = Math.atan2(cam.z - z, cam.x - x) - heading;
    const idx = pantherHeading(direction, headings[i]);
    headings[i] = idx;
    const frame = panthers[idx];
    if (frame) g.sprite(shell(frame), x, y, z, 6, 4);
  }
}
