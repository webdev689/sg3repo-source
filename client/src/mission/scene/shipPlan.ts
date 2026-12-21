// Wrist cartography. The geometry follows the same cuts in the hull as the
// room. A fixed, local metre scale keeps a tight passage legible on a phone.
import { runs } from '../passages.ts';
import { ctx } from './frame.ts';
import { bays } from './guidance.ts';

type Point = [number, number];
type Projection = (n: number) => number;
type Block = (x: number, z: number, w: number, d: number, fill: string, stroke?: string) => void;

// The passage overview would put Hale and the pilot under the same icon.
// Show the whole compartment, with a second scale centred on the pilot.
export function compartment(player: { x: number; z: number }, zoom: boolean) {
  const scale = zoom ? 34 : 22;
  const cx = zoom ? player.x : 0,
    cz = zoom ? player.z : 430;
  const gutter = zoom ? 84 : 0;
  const across = (x: number) => 264 + gutter / 2 + (x - cx) * scale;
  const down = (z: number) => 188 + (z - cz) * scale;
  return { scale, cx, cz, across, down, gutter };
}

export function view(x: number, z: number, zoom: boolean, yard: boolean, drill: boolean) {
  const bay = bays.find((b) => z >= b.far - 5 && z <= b.near + 5);
  const intake = z >= 284 && z <= 304;
  const vault = z < -51.8;
  const inFlight = !yard && !drill && !vault && !bay && !intake;
  const scale = zoom ? 13 : yard ? 3.72 : vault ? 5.3 : inFlight ? 5.1 : 6.52;
  // In a connector the pilot sees substantially more of the deck ahead.
  // Either zoom level always keeps the pilot inside the clip rectangle.
  const preferred = yard ? -114.8 : drill ? -6 : vault ? -66.7 : (bay?.station ?? (intake ? 294 : z - 10));
  const cx = zoom || inFlight ? x : 0;
  const cz = zoom ? z : Math.max(z - 84 / scale, Math.min(preferred, z + 84 / scale));
  const gutter = zoom ? 84 : 0;
  const across = (u: number) => 264 + gutter / 2 + (u - cx) * scale;
  const down = (v: number) => 188 + (v - cz) * scale;
  return { scale, cx, cz, across, down, gutter };
}

/** Follow the visible path to its first crossing of a map edge. A distant
 *  station's raw bearing could otherwise point through the side of a wall. */
export function pin(project: ReturnType<typeof view>, start: Point, path: Point[]) {
  const { gutter, across, down } = project;
  const left = 73 + gutter,
    right = 453,
    top = 89,
    bottom = 282;
  let x = across(start[0]),
    y = down(start[1]);
  for (const [u, v] of path) {
    const xx = across(u),
      yy = down(v);
    const t = Math.min(
      xx < left ? (left - x) / (xx - x) : xx > right ? (right - x) / (xx - x) : 1,
      yy < top ? (top - y) / (yy - y) : yy > bottom ? (bottom - y) / (yy - y) : 1,
    );
    if (t < 1) return { x: x + t * (xx - x), y: y + t * (yy - y), angle: Math.atan2(yy - y, xx - x) };
    x = xx;
    y = yy;
  }
  return { x, y, angle: undefined };
}

function corridors(across: Projection, down: Projection) {
  for (const run of runs) {
    if (down(run[0]!.z) < 74 || down(run.at(-1)!.z) > 296) continue;
    ctx.beginPath();
    for (const p of run) ctx.lineTo(across(p.x - p.r), down(p.z));
    for (let i = run.length - 1; i >= 0; i--) {
      const p = run[i]!;
      ctx.lineTo(across(p.x + p.r), down(p.z));
    }
    ctx.closePath();
    ctx.fillStyle = '#196877ae';
    ctx.fill();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = '#6ce0de';
    ctx.stroke();
    for (let i = 1; i < run.length; i++) {
      const a = run[i - 1]!,
        b = run[i]!;
      if (a.y === b.y || down(a.z) < 74 || down(b.z) > 296) continue;
      const incline = Math.sign(b.y - a.y);
      // Paired white arrowheads sit on the sides of a rising deck. Leave
      // the centre clear for the active route and the location arrow.
      ctx.lineWidth = 1.15;
      ctx.strokeStyle = '#abfcff';
      ctx.beginPath();
      for (const offset of [-1, 1]) {
        const x = across((a.x + b.x) / 2 + offset * (a.r + b.r) * 0.33);
        const y = down((a.z + b.z) / 2);
        ctx.moveTo(x - 2.4, y + 2 * incline);
        ctx.lineTo(x, y - 2 * incline);
        ctx.lineTo(x + 2.4, y + 2 * incline);
      }
      ctx.stroke();
    }
  }
}

export function shipPlan(block: Block, across: Projection, down: Projection, drill: boolean) {
  const deck = (x: number, z: number, a: number, b: number) => block(x, z, a, b, '#1658688f', '#62efea');
  if (drill) {
    deck(0, -6.275, 5.4, 21.25);
    return;
  }
  corridors(across, down);
  deck(0, 430.175, 5.4, 8.35);
  deck(0, 293, 5.4, 18);
  for (const bay of bays) {
    const mid = (bay.far + bay.near) / 2;
    deck(0, mid, 5.4, bay.near - bay.far + 2);
    deck(0, mid, 58, bay.near - bay.far);
    block(0, mid, 5.3, bay.near - bay.far + 0.5, '#1c596b');
  }
  deck(0, -50.2, 5.4, 4.4);
  deck(0, -66.1, 14.9, 27.4);
  deck(0, -82.8, 4.26, 6);
}
