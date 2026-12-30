// A pilot points the sight. The room lays the gun and predicts impact, including the hull's motion and cover.
import type { Arms, VehicleState } from '../../rules/vehicles.ts';
import { beltLow, loadSeconds, stationGun, type Mount } from '../mount.ts';
import { gold, ink, rect, red, text, white } from './draw.ts';
import { ctx, edge, g, run } from './frame.ts';
import { clamp, cos, hypot, pi, sin } from './shared.ts';
import { REF } from './screen.ts';
import { clearsBrow } from './vehicleOpticsCase.ts';

const mint = '#9bf5c4';
const degree = pi / 180;
const cyan = '#a1f4ff';
const brass = '#ffda93';

export function reticleFor(arms: Arms) {
  if (arms === 'salvo' || arms === 'launcher') return 'arc';
  if (arms === 'siege' || arms === 'cannon') return 'shell';
  if (arms === 'repeater' || arms === 'auto') return 'fork';
  return 'cross';
}

function line(x: number, y: number, a: number, b: number) {
  ctx.moveTo(x, y);
  ctx.lineTo(a, b);
}
function stroke(hue: string, width: number) {
  ctx.strokeStyle = hue;
  ctx.lineWidth = width;
  ctx.stroke();
}
function etched(tone: string, thick = 1.5) {
  stroke('#060f18c9', thick + 2);
  stroke(tone, thick);
}

// Project angular graduations through the current lens, so the spacing changes with magnification and aspect.
function direction(yaw: number, pitch: number) {
  const { cam } = g;
  return g.project(cam.x + sin(yaw) * cos(pitch) * 60, cam.y + sin(pitch) * 60, cam.z - cos(yaw) * cos(pitch) * 60);
}

function graduations(x: number, y: number, tank: boolean, close: number, tone: string, offset: number) {
  const { yaw, pitch } = run.p;
  const start = Math.round(pitch / degree / 5);
  const rail = tank ? 144 : 126;
  ctx.save();
  ctx.globalAlpha = 0.85 * clamp((close - 0.05) / 0.5);
  ctx.beginPath();
  // A fixed index straddles the scales. Taller teeth are ten degrees apart.
  for (const s of [-1, 1]) {
    const a = x + rail * s;
    line(a - s * 5, y - 3, a, y);
    line(a, y, a - s * 5, y + 3);
    if (tank) {
      line(a + s * 14, y - 54, a + s * 14, y - 6);
      line(a + s * 14, y + 54, a + s * 14, y + 6);
    }
  }
  for (let i = start - 3; i <= start + 3; i++) {
    const angle = 5 * i;
    const mark = direction(yaw, angle * degree);
    const tick = mark.y + offset;
    if (Math.abs(tick - y) > 63 || Math.abs(angle) > 90 || mark.depth <= 0) continue;
    for (const s of [-1, 1]) {
      const a = x + (rail + 3) * s;
      line(a, tick, a + s * (angle === 0 ? 19 : i % 2 ? 5 : 10), tick);
      if (angle === 0) line(a + 13 * s, tick - 2, a + 13 * s, tick + 2);
    }
    if (i % 2 === 0) {
      const label = (angle > 0 ? '+' : '') + angle + '°';
      // Separate the zero tooth from the first digit against bright terrain.
      rect(x + rail + 26, tick - 7, label.length * 6 + 6, 14, '#071016bd');
      text(label, x + rail + 29, tick + 3, 10, tone);
    }
  }
  etched(tone, 1.1);
  ctx.restore();
}

function pattern(x: number, y: number, style: ReturnType<typeof reticleFor>, settled: boolean, hue: string) {
  const gap = settled ? 4 : 7;
  ctx.beginPath();
  for (const s of [-1, 1]) {
    if (style === 'shell') {
      line(x + s * gap, y, x + s * 20, y);
      for (const n of [15, 20]) line(x + s * n, y - 2, x + s * n, y + 2);
      line(x, y + 3, x + s * 6, y + 10);
    } else if (style === 'arc') {
      line(x + s * gap, y - 4, x + s * (gap + 8), y - 4);
      line(x + s * (gap + 8), y - 4, x + s * (gap + 8), y + 4);
      for (let i = 0; i < 3; i++) line(x + s * 2, y + 13 + i * 5, x + s * (5 + i * 3), y + 13 + i * 5);
    } else {
      line(x + s * gap, y, x + s * 15, y);
      if (style === 'fork') {
        line(x + s * 15, y, x + s * 20, y - 6);
        line(x + s * 15, y, x + s * 20, y + 6);
      } else line(x, y + s * gap, x, y + s * 13);
    }
    if (settled) {
      line(x + 19 * s, y + 9, x + 19 * s, y + 15);
      line(x + 19 * s, y + 15, x + 13 * s, y + 15);
    }
  }
  etched(hue);
  rect(x - 1.5, y - 1.5, 3, 3, ink);
  rect(x - 1, y - 1, 2, 2, hue);
}

function arc(x: number, y: number, r: number, a: number, b: number) {
  ctx.moveTo(x + cos(a) * r, y + sin(a) * r);
  ctx.arc(x, y, r, a, b);
}

/** One horizontal range in metres, measured from the hull, including a short round against cover. */
export function sightRange(car: Pick<VehicleState, 'x' | 'z'>, mount: Pick<Mount, 'target' | 'falls'>) {
  if (!mount.falls) return;
  const range = ([x, , z]: Mount['target']) => hypot(x - car.x, z - car.z);
  const metres = range(mount.falls);
  const aim = range(mount.target);
  return { metres: Math.round(metres), short: aim - metres > Math.max(3, aim * 0.12) };
}

/** Keep the real impact on the glass, even when the gun is far from the reticle. */
export function impactOnGlass(px: number, py: number, depth: number, w: number, h: number, zoom: number) {
  const side = 28 - 10 * zoom;
  return depth > 0 && px > side && px < w - side && py > 43 - zoom * 20 && py < h - 89 + zoom * 55;
}

/** Screen insets are scalar offsets from the 768 × 432 reference. The sight itself stays centred. */
export function impactInView(car: VehicleState, px: number, py: number, depth: number, zoom: number) {
  if (g.cam.gunner === car.id && !clearsBrow(car.frame, px, py, edge.w, zoom)) return false;
  return impactOnGlass(
    px - edge.l,
    py - edge.t,
    depth,
    REF.width + edge.r - edge.l,
    REF.height + edge.b - edge.t,
    zoom,
  );
}

/** A fast traverse can put even the Panther's roof barrels out of view. Keep the cue on the glass. */
export function impactArrow(x: number, y: number, dx: number, dy: number, hue: string) {
  const off = hypot(dx, dy);
  if (off < 0.001) return;
  const u = dx / off,
    v = dy / off;
  // The vehicle's hit notice starts 38 pixels below the dot. Keep a downward cue inside that gap.
  const reach = 53 - 17 * clamp((v - 0.5) * 2);
  ctx.beginPath();
  for (const s of [-1, 1])
    line(x + u * reach, y + v * reach, x + u * (reach - 7) + s * v * 4, y + v * (reach - 7) - s * u * 4);
  etched(hue, 1.7);
}

function impact(x: number, y: number, dx: number, dy: number, hue: string, short: boolean) {
  const off = hypot(dx, dy);
  const a = x + dx,
    b = y + dy;
  // Narrow a close correction around the actual hit, leaving the aiming dot unbroken.
  const radius = short && off <= 6 ? 10 : clamp(off - 4, 2, 9);
  ctx.beginPath();
  for (const s of [-1, 1]) {
    arc(a, b, radius, (s * pi) / 2 - 1.12, (s * pi) / 2 + 1.12);
    // A stop bar stays visible even when the loading message takes priority.
    if (short) line(a + 3 * s, b + 12, a + 9 * s, b + 12);
  }
  if (off > 31) {
    const u = dx / off,
      v = dy / off;
    const length = Math.min(25, (off - 29) / 2);
    line(x + 18 * u, y + 18 * v, x + (18 + length) * u, y + (18 + length) * v);
    line(a - 11 * u, b - 11 * v, a - (11 + length) * u, b - (11 + length) * v);
  }
  etched(hue, 1.7);
}

/** Use the side opposite the projected hit. Keep gun warnings above the side-hit and airtime notices. */
export function gunNotice(warning: string, x: number, y: number, above: boolean, jammed: boolean) {
  const w = warning.length * 6 + 12;
  const top = y + (above ? -39 : 24);
  rect(x - w / 2, top, w, 13, '#071016e6');
  text(warning, x, top + 10, 10, jammed ? '#ffb09a' : gold, 'center', 'Space');
}

export function ballisticSight(car: VehicleState, mount: Mount) {
  const { yaw, pitch } = run.p;
  const { turret, roam, frame } = car;
  const axis = direction(yaw, pitch);
  // The exterior lens is above the gun. Move the scale with the projected sight, leaving impact in the world.
  const look = g.cam.focus ? g.project(...g.cam.focus) : axis;
  const [x, y] = look.depth > 0 ? [look.x, look.y] : [384 + edge.x, 216 + edge.y];
  const tank = frame === 'meerkat';
  const tone = tank ? brass : cyan;
  const spent = mount.rounds?.[0] === 0;
  const jammed = turret.locked || spent;
  const settled = !!roam?.braced && !jammed;
  const arms = stationGun(car);
  const cycle = loadSeconds(arms);
  const loading = cycle > 0 && turret.wait > 0;
  const ready = spent ? 0 : 1 - clamp(cycle ? turret.wait / cycle : turret.heat);
  const style = reticleFor(arms);
  ctx.save();
  if (mount.close > 0.05) graduations(x, y, tank, mount.close, tone, y - axis.y);
  pattern(x, y, style, settled, jammed ? red : settled ? mint : white);
  const result = sightRange(car, mount);
  // The tank's breech slides along a straight scale. The walker's indicator wraps the pilot's sight.
  const bar = (fraction: number, colour: string, width: number) => {
    ctx.beginPath();
    if (tank) line(x - 32, y + 18, x - 32, y + 18 - 36 * fraction);
    else arc(x, y, 31, pi * 0.73, pi * (0.73 + 0.54 * fraction));
    stroke(colour, width);
  };
  if (!spent && (loading || jammed || ready < 0.45)) {
    bar(1, '#071016cc', 5);
    bar(ready, jammed ? red : loading || ready < 0.35 ? gold : tone, 2.5);
  }
  let noticeAbove = true;
  if (result && mount.falls) {
    const hit = g.project(...mount.falls);
    const dx = hit.x - x,
      dy = hit.y - y;
    const off = hypot(dx, dy);
    const hue = jammed ? red : result.short || off > 14 ? gold : mint;
    const visible = impactInView(car, hit.x, hit.y, hit.depth, mount.close ?? 0);
    if (!visible) impactArrow(x, y, dx, dy, hue);
    else if (result.short || off > 6) impact(x, y, dx, dy, hue, result.short);
    // A cue for a point off-screen sits closer to the dot than its true projection.
    const rangeLeft = dx > 17 && (Math.abs(dy) < 22 || (!visible && Math.abs(dy) < off * 0.36));
    noticeAbove = dy >= -12;
    const label = result.metres + ' M';
    const width = label.length * 6 + 9;
    const left = rangeLeft ? x - 41 - width : x + 32;
    rect(left, y - 7, width, 14, '#071016ad');
    text(label, left + 4, y + 3.5, 10, result.short ? gold : white);
  }
  const low = !tank && mount.rounds && beltLow(mount.rounds);
  const warning = spent
    ? 'NO AMMO'
    : turret.locked
      ? 'OVERHEATED'
      : loading
        ? 'LOAD ' + (Math.ceil(turret.wait * 10) / 10).toFixed(1) + ' S'
        : result?.short
          ? 'SHORT'
          : low
            ? 'LOW AMMO'
            : '';
  if (warning) gunNotice(warning, x, y, noticeAbove, jammed);
  ctx.restore();
}
