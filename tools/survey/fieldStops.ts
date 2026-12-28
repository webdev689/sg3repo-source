import { naturalView, obstruction } from './naturalViews.ts';
// Ground-level starting points are found on the finished survey. Keep the floor, pitch
// and field of view in world units, even when a map is much wider than an ordinary mission.
import { footing } from '../../client/src/mission/operations/footing.ts';
import { interchange, drivingLine } from '../../client/src/mission/operations/interchange.ts';
import { highway } from '../../client/src/mission/operations/highways.ts';
import { distance, type XZ } from '../../client/src/mission/operations/land.ts';
import type { Station } from '../../client/src/mission/operations/layout.ts';
import type { Region } from '../../client/src/mission/operations/regions.ts';
import { EYE_FOV } from '../../client/src/mission/render/geometry.ts';
import type { Camera } from '../../client/src/mission/render/g.ts';

import { standingEye as eye } from './eye.ts';
const bearing = (a: XZ, b: XZ) => Math.atan2(b.x - a.x, a.z - b.z);
export const walkingViews = ['verge', 'junction', 'trailhead', 'upland', 'lowland', 'drain', 'bearing', 'approach'];
export function pointOnFoot(at: XZ, to: XZ, op: Region): Camera {
  const y = op.height(at.x, at.z);
  const grade = (op.height(to.x, to.z) - y) / Math.max(1, distance(at, to));
  return {
    x: at.x,
    y: y + eye,
    z: at.z,
    yaw: bearing(at, to),
    pitch: Math.atan(Math.min(0.17, Math.max(-0.2, grade))) - 0.045,
    fov: EYE_FOV,
  };
}

// Prefer stretches with a long open sightline and a readable skyline on either side.
// Avoid the end of a spur, the back of a billboard, and the blind side of a sharp bend.
function vista(op: Region, at: XZ, to: XZ) {
  const yaw = bearing(at, to),
    x = Math.sin(yaw),
    z = -Math.cos(yaw);
  const base = op.height(at.x, at.z);
  if (base < 1 || distance(at, to) < 5) return -Infinity;
  const land = (run: number, across: number) => op.height(at.x + x * run - z * across, at.z + z * run + x * across);
  let score = 0;
  for (const span of [12, 35, 80, 165, 300, 550]) {
    const centre = land(span, 0) - base;
    const relief = Math.max(land(span, -span * 0.52), land(span, span * 0.52)) - base;
    score += Math.min(0.55, Math.max(0, relief / span)) * 28;
    score += Math.max(-0.4, Math.min(0.28, -centre / span)) * 24;
    if (span <= 80 && centre > 1.3 + span * 0.22) score -= 70;
  }
  return score;
}

function pullout(op: Region) {
  const line = highway(op).line;
  const ramp = interchange(op);
  let best = -Infinity,
    cam: Camera | undefined;
  for (let i = 17; i < line.length - 17; i += 5) {
    const p = line[i]!;
    if (p.bridge || Math.abs(op.height(p.x, p.z) - p.y) > 0.65 || ramp?.line.some((q) => distance(q, p) < 15)) continue;
    for (const dir of [1, -1]) {
      const next = line[i + dir * 6]!,
        target = line[i + dir * 16]!;
      const yaw = bearing(p, next);
      const at = { x: p.x + Math.cos(yaw) * 3.8, z: p.z + Math.sin(yaw) * 3.8 };
      if (op.height(at.x, at.z) < 1 || Math.abs(op.height(at.x, at.z) - p.y) > 1) continue;
      const score = vista(op, at, target) - Math.abs(next.y - p.y) * 2;
      if (score <= best) continue;
      best = score;
      cam = pointOnFoot(at, target, op);
    }
  }
  return cam ?? pointOnFoot(line[0]!, line[Math.min(8, line.length - 1)]!, op);
}

function junction(op: Region) {
  const legs = highway(op).legs;
  const ramp = interchange(op);
  let cam: Camera | undefined,
    best = -Infinity;
  for (const leg of legs) {
    for (const reverse of [false, true]) {
      const road = leg.road,
        node = reverse ? road.to : road.from;
      const joined = op.roads.filter((r) => !r.street && (r.to === node || r.from === node));
      const target = op.nodes[node]!;
      if (!target || joined.length < 2) continue;
      const start = reverse ? road.line.length - 1 : 0;
      const p = road.line[start + (reverse ? -1 : 1) * Math.min(14, road.line.length - 1)]!;
      if (p.bridge || Math.abs(op.height(p.x, p.z) - p.y) > 0.8 || ramp?.line.some((q) => distance(q, p) < 7)) continue;
      const score = joined.length * 90 + vista(op, p, target);
      if (score > best) {
        best = score;
        cam = pointOnFoot(p, target, op);
      }
    }
  }
  return cam ?? pullout(op);
}

function backcountry(op: Region) {
  let cam: Camera | undefined,
    best = -Infinity;
  for (const line of op.trails) {
    for (let i = 3; i < line.length - 3; i += 3) {
      const at = line[i]!,
        road = op.roadDistance(at.x, at.z);
      if (road < 16) continue;
      for (const dir of [1, -1]) {
        const to = line[i + 3 * dir]!;
        const score = vista(op, at, to) + 0.48 * Math.min(110, road);
        if (score > best) {
          best = score;
          cam = pointOnFoot(at, to, op);
        }
      }
    }
  }
  return cam ?? pullout(op);
}

function village(op: Region) {
  const town = op.landmarks.find((h) => h.kind === 'village' || h.kind === 'overrun');
  if (!town) return junction(op);
  const { access } = town;
  const ratio = Math.min(0.5, 15 / Math.max(1, distance(access, town)));
  const at = { x: access.x + (town.x - access.x) * ratio, z: access.z + (town.z - access.z) * ratio };
  return pointOnFoot(at, town, op);
}

// Survey a few thousand points only when a natural view is requested. Leave a clear
// patch underfoot and enough open ground to start walking in the direction of the view.
function openLand(op: Region, high: boolean) {
  const steep = footing(op),
    side = op.radius / 2 + 1;
  const candidates: { cam: Camera; score: number }[] = [];
  const bottom = Math.max(0, op.low),
    span = Math.max(1, op.high - bottom);
  for (let j = 12; j < side - 12; j += 8)
    for (let i = 12; i < side - 12; i += 8) {
      const k = j * side + i,
        y = op.heights[k]!;
      if (y < 1.25 || op.reserved[k] || op.lanes[k]! < 37) continue;
      const x = i * 4 - op.radius,
        z = j * 4 - op.radius;
      const level = (y - bottom) / span;
      if ((high ? level < 0.35 : level > 0.52) || steep(x, z)) continue;
      if (
        op.sites.some((p) => distance({ x, z }, p) < 96) ||
        op.landmarks.some((p) => distance({ x, z }, p) < p.radius + 32)
      )
        continue;
      const ring = [op.height(x - 4, z), op.height(x + 4, z), op.height(x, z - 4), op.height(x, z + 4)];
      if (ring.some((v) => Math.abs(v - y) > 1.9)) continue;
      for (let n = 0; n < 8; n++) {
        const angle = (n * Math.PI) / 4,
          dx = Math.sin(angle),
          dz = -Math.cos(angle);
        const ahead = (m: number) => op.height(x + dx * m, z + dz * m);
        if (Math.max(Math.abs(x + dx * 220), Math.abs(z + dz * 220)) > op.radius - 16) continue;
        const near = ahead(12);
        if (near < 0.5 || Math.abs(near - y) > 4 || steep(x + dx * 6, z + dz * 6)) continue;
        const fore = ahead(40),
          mid = ahead(120),
          far = ahead(300);
        if (fore - y > 4 || mid - y > 14) continue;
        // On a wet world favour the near bank. On dry worlds look out of a
        // basin toward the high ground rather than straight into a cliff.
        const profile = high
          ? (y - fore) * 0.6 + (y - mid) * 0.5 + Math.min(40, far - mid) * 0.35
          : Math.min(95, far - y) * 0.5 + (fore <= 0 || mid <= 0 ? 78 : 0);
        const score =
          profile + (high ? level : 1 - level) * 65 - Math.abs(near - y) * 3 + Math.min(15, op.lanes[k]! * 0.16);
        if (candidates.length === 24 && score <= candidates[23]!.score) continue;
        const pitch = high ? Math.max(-0.36, Math.atan((mid - y) / 155)) : -0.025;
        candidates.push({ cam: { x, y: y + eye, z, yaw: angle, pitch, fov: EYE_FOV }, score });
        candidates.sort((a, b) => b.score - a.score);
        if (candidates.length > 24) candidates.pop();
      }
    }
  let best = -Infinity,
    choice: Camera | undefined;
  for (const { cam, score } of candidates) {
    if (score <= best) break;
    const to = { x: cam.x + 64 * Math.sin(cam.yaw), z: cam.z - 64 * Math.cos(cam.yaw) };
    const value = score - obstruction(op, cam, to, Math.tan(cam.pitch));
    if (value > best) {
      best = value;
      choice = cam;
    }
  }
  return choice ?? backcountry(op);
}

const views = new WeakMap<Region, Map<string, Camera>>();
export function fieldStop(op: Region, key: string) {
  const map = views.get(op) ?? new Map<string, Camera>();
  views.set(op, map);
  const cached = map.get(key);
  if (cached) return cached;
  const stop = key === 'drain' || key === 'bearing' ? naturalView(op, key === 'drain') : undefined;
  const cam = stop
    ? { ...pointOnFoot(stop.at, stop.to, op), pitch: stop.pitch }
    : key === 'upland' || key === 'lowland'
      ? openLand(op, key === 'upland')
      : key === 'junction'
        ? junction(op)
        : key === 'approach'
          ? village(op)
          : key === 'trailhead'
            ? backcountry(op)
            : pullout(op);
  map.set(key, cam);
  return cam;
}

// Chain legs by actual centreline distance. Looking through the turn smooths the
// bearing at intersections, without swinging the camera off the paved surface.
export function highwayRide(op: Region) {
  const line = drivingLine(op);
  const lateral = interchange(op) ? 0 : 1.65;
  const chain = [0];
  for (let i = 1; i < line.length; i++) chain.push(chain[i - 1]! + distance(line[i - 1]!, line[i]!));
  const length = chain.at(-1)!;
  function station(at: number): Station {
    const s = Math.max(0, Math.min(length, at));
    let a = 0,
      b = chain.length - 1;
    while (b > a + 1) {
      const mid = (a + b) >>> 1;
      if (chain[mid]! < s) a = mid;
      else b = mid;
    }
    const first = line[a]!,
      second = line[b]!,
      t = (s - chain[a]!) / Math.max(0.001, chain[b]! - chain[a]!);
    const mix = (key: 'x' | 'y' | 'z') => first[key] + (second[key] - first[key]) * t;
    return { x: mix('x'), z: mix('z'), y: mix('y'), bridge: first.bridge && second.bridge };
  }
  return {
    seconds: length / 16,
    says: (t: number) => Math.round(t * length) + ' / ' + Math.round(length) + ' m',
    at(t: number): Camera {
      const run = t * length,
        p = station(run),
        a = station(run - 6),
        b = station(run + 13);
      const yaw = bearing(a, b);
      return {
        x: p.x + lateral * Math.cos(yaw),
        z: p.z + lateral * Math.sin(yaw),
        y: p.y + 1.42,
        yaw,
        pitch: Math.atan2(b.y - a.y, distance(a, b)) - 0.055,
        fov: EYE_FOV,
      };
    },
  };
}
