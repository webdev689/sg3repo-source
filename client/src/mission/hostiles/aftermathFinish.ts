// A finish starts at the exact hit cell, even halfway through a drag or an outstretched hand.
// Use the kit's body mask and the room's joint tracks. Gear already in flight keeps its own clock.
import type { SoldierState } from '../../rules/enemies.ts';
import type { Falls } from './aftermathLook.ts';
import type { Pose } from './aftermathPack.ts';

interface Point {
  x: number;
  y: number;
}
const square = (x: number) => x * x;
const between = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function distance(x: number, y: number, a: Point, b: Point) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const f = between(((x - a.x) * dx + (y - a.y) * dy) / Math.max(1, dx * dx + dy * dy), 0, 1);
  return square(x - a.x - f * dx) + square(y - a.y - f * dy);
}

// Torso, helmet, wearer's left/right arm and left/right leg. An overlapping chest plate
// takes priority over a limb passing behind it. Only opaque body pixels can detach.
function piece(x: number, y: number, joints: Point[]) {
  let best = distance(x, y, joints[1]!, joints[2]!) / 40,
    id = 0;
  const head = distance(x, y, joints[0]!, joints[0]!) / 52;
  if (head < best) {
    id = 1;
    best = head;
  }
  for (let j = 2; j < 6; j++) {
    const base = joints[j < 4 ? 1 : 2]!,
      middle = joints[2 * j - 1]!,
      end = joints[2 * j]!;
    const score = Math.min(distance(x, y, base, middle), distance(x, y, middle, end)) / (j < 4 ? 12 : 21);
    if (score < best) {
      best = score;
      id = j;
    }
  }
  return id;
}

function rotation(origin: Point, pivot: Point, angle: number) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return {
    x: (x: number, y: number) => pivot.x + c * (x - origin.x) - s * (y - origin.y),
    y: (x: number, y: number) => pivot.y + s * (x - origin.x) + c * (y - origin.y),
    source: (x: number, y: number) => {
      const u = Math.round(origin.x + c * (x - pivot.x) + s * (y - pivot.y));
      const v = Math.round(origin.y - s * (x - pivot.x) + c * (y - pivot.y));
      return u < 0 || u >= 256 || v < 0 || v >= 128 ? -1 : v * 256 + u;
    },
  };
}

function movement(joints: Point[], actor: SoldierState, tick: number, blood: boolean) {
  const side = actor.finishSide === 1 ? 0 : 1;
  const arm = actor.finishZone === 'arm',
    leg = actor.finishZone === 'leg',
    headshot = actor.finishZone === 'head';
  const detached = !blood ? -1 : arm ? 2 + side : leg ? 4 + side : headshot ? 1 : -1;
  const blast = blood && actor.finishZone === 'blast';
  const head = joints[0]!,
    chest = joints[1]!,
    gut = joints[2]!;
  const sign = head.x < gut.x ? -1 : 1;
  const fall = between(tick / 10, 0, 1);
  const hit = fall * fall * (2 - fall);
  const rebound = between((tick - 10) / 4, 0, 1);
  const angle = -Math.atan2((head.y - gut.y) * sign, Math.abs(head.x - gut.x)) * hit;
  const rest = {
    x: gut.x + sign * hit * (4 + Math.max(0, 88 - gut.y) * 0.32),
    y: gut.y + (88 - gut.y) * hit - Math.sin(Math.PI * rebound) * 2,
  };
  const trunk = rotation(gut, rest, angle);
  return Array.from({ length: 6 }, (_, i) => {
    const root = i === 1 ? head : i === 2 || i === 3 ? chest : gut;
    if (blast || i === detached) {
      const air = 8 + 2 * (i % 4);
      const f = between(tick / air, 0, 1),
        bounce = between((tick - air) / 6, 0, 1);
      const sideSign = (i % 2 ? -1 : 1) * (i % 3 ? 1 : -1);
      const centre = i < 2 ? root : joints[i * 2 - 1]!;
      const travel = blast ? 32 + i * 6 : 24;
      const outward = centre.x + sideSign * travel < 18 || centre.x + sideSign * travel > 238 ? -sideSign : sideSign;
      const end = {
        x: centre.x + outward * (f + 0.11 * bounce) * travel,
        y: centre.y + (90 - centre.y) * f - 4 * f * (1 - f) * (blast ? 33 : 17) - 3 * Math.sin(Math.PI * bounce),
      };
      return rotation(centre, end, outward * (f * 4.6 + bounce * 0.56));
    }
    if (i < 2) return trunk;
    const end = joints[i * 2]!;
    // A standing victim's feet must trail the falling hip instead of folding into the chest.
    const trailing = i >= 4 && gut.y < 78 ? sign > 0 : end.x < root.x;
    const target = trailing ? Math.PI : 0;
    const straighten = target - Math.atan2(end.y - root.y, end.x - root.x);
    const slack = Math.atan2(Math.sin(straighten), Math.cos(straighten));
    // Keep each limb attached as its socket follows the falling torso.
    const socket = { x: trunk.x(root.x, root.y), y: trunk.y(root.x, root.y) };
    return rotation(root, socket, slack * hit);
  });
}

/** The finishing shot's fall. Without `blood` the body comes down whole. */
export function interrupt(pack: Falls, p: Pose, actor: SoldierState, out: Uint32Array, blood: boolean) {
  if (p.elapsed === 0 && p.index === p.background) {
    pack.copy(p.index, out);
    return;
  }
  const joints = pack.anchors(p);
  const transforms = movement(joints, actor, p.elapsed, blood);
  const body = new Uint32Array(256 * 128),
    parts = new Uint8Array(256 * 128);
  pack.copy(p.index, body);
  pack.copy(p.background, out);
  pack.body(p.background, (k) => {
    out[k] = 0;
  });
  const bounds = transforms.map(() => ({ left: 256, top: 128, right: 0, bottom: 0 }));
  pack.body(p.index, (k) => {
    const x = k % 256,
      y = k >> 8;
    const i = piece(x, y, joints);
    parts[k] = i + 1;
    const r = transforms[i]!,
      b = bounds[i]!;
    const u = r.x(x, y),
      v = r.y(x, y);
    b.left = Math.min(b.left, Math.floor(u));
    b.top = Math.min(b.top, Math.floor(v));
    b.right = Math.max(b.right, Math.ceil(u));
    b.bottom = Math.max(b.bottom, Math.ceil(v));
  });
  // Inverse nearest sampling keeps one-pixel outlines intact on a turning helmet or boot.
  for (let i = 5; i >= 0; i--) {
    const b = bounds[i]!,
      r = transforms[i]!;
    for (let y = Math.max(0, b.top); y <= Math.min(127, b.bottom); y++)
      for (let x = Math.max(0, b.left); x <= Math.min(255, b.right); x++) {
        const k = r.source(x, y);
        if (parts[k] === i + 1) out[y * 256 + x] = body[k]!;
      }
  }
}
