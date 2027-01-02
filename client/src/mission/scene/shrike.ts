// The room owns altitude, yaw, release and impact. Only the cel and its socket
// face the lens. A projectile can cross the view while its shooter is behind us.
import { facing, sideFrom } from '../field/fronts.ts';
import { lerpPoint } from '../field/kit.ts';
import { scarred } from '../hostiles/blood.ts';
import { shrikeFrame, shrikeLock as lock } from '../hostiles/shrikeArt.ts';
import { shrikeBeats } from '../hostiles/shrikeFlight.ts';
import type { G, Point } from '../render/g.ts';
import type { Went } from '../render/strikeLayer.ts';
import type { Host } from '../run.ts';
import { prefs, run } from './frame.ts';
import { laid, shrikeBase, shrikeBody, shrikeFloor, sloping } from './level.ts';
import { ahead, aimLine, clearance, delta, normal, ribbon, type AimInk } from './ribbon.ts';
import { clamp, cos, ease, hypot, max, min, sin } from './shared.ts';
import { surfaceFor } from './trauma.ts';

type Flight = NonNullable<Host['shrike']>;
type Pose = Parameters<typeof shrikeFrame>[2];
const warning: AimInk = { width: 0.012, least: 0.0009, seeking: '#d0414b', edge: '#ea552f', core: '#ffd997' };
const { core, span } = shrikeBody;
const unit = span / 160;
const tall = 112 * unit;
const foot = 0.5 - core / tall;

function pose(e: Host, f: Flight): [Pose, number] {
  if (f.phase === 'death' || f.phase === 'fire' || f.phase === 'charge') return [f.phase, f.progress];
  if (f.phase === 'stun') return ['hurt', f.progress];
  if (e.hurt > 0) return ['hurt', clamp(1 - e.hurt / 0.16)];
  const wingbeat = shrikeBeats(e.t, e.id) % 1;
  return [f.phase === 'cruise' ? 'fly' : 'idle', wingbeat];
}

/** The shot travels on the room's centreline. The offset painted eye has no bearing on the launch point. */
function shot(g: G, f: Flight, origin: Point, steady: boolean) {
  const u = clamp(f.progress);
  if (f.phase === 'charge') {
    const ray = ahead(g, origin, f.aim);
    if (ray) aimLine(g, ray[0], ray[1], warning, u >= lock, ray[2], steady ? 0 : u * 1.4);
    return;
  }
  const length = hypot(...delta(origin, f.aim));
  if (length < 0.001) return;
  const head = lerpPoint(origin, f.aim, u),
    tail = lerpPoint(origin, f.aim, max(0, u - 0.78 / length));
  const ray = ahead(g, tail, head);
  if (ray && u > 0) {
    const [a, b] = ray;
    const n = normal(g, a, b);
    ribbon(g, a, b, n, -0.046, -0.018, '#ec442a');
    ribbon(g, a, b, n, -0.018, 0.018, '#fff1b5');
    ribbon(g, a, b, n, 0.018, 0.046, '#ec442a');
  }
  if (clearance(g, head) <= 0) return;
  g.glow(...head, 0.49, '#f6532d', steady ? 0.42 : 0.94);
  if (!steady) {
    g.glow(...head, 0.19, '#ffe992', 0.85);
    g.light(...head, '#ff632d', 0.55, 2.2, 'lattice');
  }
}

export function drawShrike(g: G, e: Host, steady: boolean, visible: boolean, damage?: Went) {
  const f = e.shrike;
  if (!f || e.t < 0 || damage?.[2] === 0) return;
  const { x, z } = e;
  const base = shrikeBase(e);
  const center = base + core;
  if (e.hp > 0 && (f.phase === 'charge' || f.phase === 'fire')) shot(g, f, [x, center, z], steady);
  if (!visible) return;

  const dir = facing(sin(f.yaw), cos(f.yaw), sideFrom(g.cam, x, z));
  const [clip, u] = pose(e, f);
  const cel = shrikeFrame(e.id, f.morph, clip, u, dir, g);
  const resting = clip === 'death' && u >= 1 && !e.ordeal?.up;
  const floor = shrikeFloor(e, run.ramps);
  const height = max(0, base - floor);
  const radius = min(0.85, 0.4 + 0.085 * height);
  g.contact(x, floor + 0.019, z, radius, 0.64 * radius, 0.62 / (1 + height), undefined, sloping(x, z, floor));
  const sink = resting ? (e.sunk ?? 0) * shrikeBody.high : 0;
  const bottom = center - tall / 2 - sink;
  const bed = resting ? laid(x, z, floor + 0.04) : undefined;
  const hurt = prefs.blood !== false && e.hp > 0 && surfaceFor(run.fx)?.wounds.get(e.id);
  const picture = hurt ? scarred(g, cel.picture, hurt.sites, run.t, tall, foot) : cel.picture;
  const heat = clip === 'charge' ? ease(u) : clip === 'fire' ? clamp(1 - u * 4) : 0;
  g.cast(cel.picture, x, bottom, z, span, tall);
  g.sprite(
    picture,
    x,
    bottom,
    z,
    span,
    tall,
    bed && { ...bed, y: bed.y - sink },
    false,
    damage,
    clip === 'death' || steady ? 0 : 0.1 + heat * 0.65 + clamp(e.hurt / 0.16) * 0.16,
  );

  // The charge shines from the exposed eye. Back views show the seams only.
  if (heat <= 0 || (dir >= 3 && dir <= 5)) return;
  const [a, b] = cel.core;
  const side = (a + 0.5 - 80) * unit;
  const socket: Point = [x + cos(g.cam.yaw) * side, center + (56 - b - 0.5) * unit, z + sin(g.cam.yaw) * side];
  if (clearance(g, socket) <= 0) return;
  const bright = clip === 'fire' || u >= lock;
  g.glow(...socket, 0.38 + 0.32 * heat, bright ? '#ff9f37' : '#e8343d', heat * (steady ? 0.48 : 0.85));
  if (bright && !steady) g.glow(...socket, 0.26, '#fff4ba', heat);
}
