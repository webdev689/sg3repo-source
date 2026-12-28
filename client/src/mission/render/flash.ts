import type { Camera, Colour, FlashKind, Point } from './g.ts';
import { AT } from './frameUniform.ts';
import { rgb } from './geometry.ts';

const gain = { player: 1, muzzle: 1, blast: 1.15, lattice: 1.08 } as const;

// Weight by the projected area of the sphere, with a floor for a lamp whose spill reaches the eye.
// A flash wholly behind the viewer cannot erase the one lighting the wall ahead.
function weight(eye: Camera, forward: Point, x: number, y: number, z: number, energy: number, r: number) {
  const dx = x - eye.x,
    dy = y - eye.y,
    dz = z - eye.z;
  const depth = dx * forward[0] + dy * forward[1] + dz * forward[2];
  if (r <= 0 || depth <= -r || energy <= 0 || !Number.isFinite(r + energy)) return 0;
  const d2 = dx * dx + dy * dy + dz * dz;
  const area = (r * r) / (r * r + d2);
  const facing = Math.max(0, depth);
  return energy * area * Math.min(1, 1 + depth / r) * (0.36 + (0.64 * (facing * facing + r * r)) / (d2 + r * r));
}

const slots = [
  [AT.flashPoint, AT.flashTint, AT.flashRange],
  [AT.secondPoint, AT.secondTint, AT.secondRange],
  [AT.thirdPoint, AT.thirdTint, AT.thirdRange],
] as const;

class Source {
  score = 0;
  x = 0;
  y = 0;
  z = 0;
  power = 0;
  reach = 0;
  colour: Colour = 0;
  kind: FlashKind = 'muzzle';
}

/** A bounded selection in world space. Move references within a three-place queue, never blend positions. */
export class Flash {
  private readonly sources = slots.map(() => new Source());
  private count = 0;
  /** The strongest source alone can displace foliage. */
  blast = false;
  /** Light on the weapon at the eye, excluding its baked firing cel. Read after end, cleared at begin. */
  readonly spill: [number, number, number] = [0, 0, 0];

  begin(frame: Float32Array) {
    frame[AT.flashRange] = frame[AT.secondRange] = frame[AT.thirdRange] = 0;
    this.count = 0;
    this.blast = false;
    this.spill.fill(0);
  }

  offer(
    eye: Camera,
    forward: Point,
    x: number,
    y: number,
    z: number,
    colour: Colour,
    power: number,
    reach: number,
    kind: FlashKind,
  ) {
    const score = weight(eye, forward, x, y, z, power, reach) * gain[kind];
    if (!(score > 0)) return;
    const list = this.sources;
    let insert = 0;
    let end = Math.min(this.count, list.length - 1);
    // A beam and its muzzle can submit the very same origin. Keep only the stronger offer there.
    for (let i = 0; i < this.count; i++) {
      const old = list[i]!;
      if (x === old.x && z === old.z && y === old.y) {
        if (
          score < old.score ||
          (score === old.score && (kind < old.kind || (kind === old.kind && String(colour) <= String(old.colour))))
        )
          return;
        end = i;
        break;
      }
      if (
        score < old.score ||
        (score === old.score && (x > old.x || (x === old.x && (z > old.z || (z === old.z && y > old.y)))))
      )
        insert++;
    }
    if (insert > end) return;
    const light = list[end]!;
    for (let i = end; i > insert; i--) list[i] = list[i - 1]!;
    list[insert] = light;
    this.count = Math.max(this.count, end + 1);
    light.score = score;
    light.x = x;
    light.y = y;
    light.z = z;
    light.colour = colour;
    light.power = power;
    light.reach = reach;
    light.kind = kind;
  }

  finish(frame: Float32Array, eye: Camera, forward: Point) {
    const cap = Math.min(slots.length, 1 + frame[AT.visualTier]!);
    const p = AT.flashPoint,
      t = AT.flashTint,
      reach = frame[AT.flashRange]!;
    let fixture = -1;
    // In a quiet room the last authored fixture still wins. Under fire it competes for one place.
    if (reach > 0) {
      const score = weight(
        eye,
        forward,
        frame[p]!,
        frame[p + 1]!,
        frame[p + 2]!,
        Math.max(frame[t]!, frame[t + 1]!, frame[t + 2]!),
        reach,
      );
      if (score > 0 || !this.count) {
        fixture = 0;
        while (fixture < this.count && this.sources[fixture]!.score > score) fixture++;
      }
    }
    const n = Math.min(cap, this.count + Number(fixture >= 0));
    // Copy the fixture out before overwriting the primary slot.
    if (fixture > 0 && fixture < n) {
      const [point, tint, range] = slots[fixture]!;
      frame.copyWithin(point, p, p + 3);
      frame.copyWithin(tint, t, t + 3);
      frame[range] = reach;
    }
    let next = 0;
    for (let i = 0; i < n; i++) {
      const [point, tint, range] = slots[i]!;
      if (i !== fixture) {
        const light = this.sources[next++]!;
        frame[point] = light.x;
        frame[point + 1] = light.y;
        frame[point + 2] = light.z;
        frame[range] = light.reach;
        const colour = rgb(light.colour);
        for (let j = 0; j < 3; j++) frame[tint + j] = colour[j]! * light.power;
        if (!i) this.blast = light.kind === 'blast';
        if (light.kind === 'player') continue;
      }
      const d2 = (frame[point]! - eye.x) ** 2 + (frame[point + 1]! - eye.y) ** 2 + (frame[point + 2]! - eye.z) ** 2;
      const r = frame[range]!;
      if (d2 >= r * r) continue;
      const q = (1 - d2 / (r * r)) ** 2;
      for (let j = 0; j < 3; j++) this.spill[j] = Math.min(1, this.spill[j]! + q * frame[tint + j]!);
    }
  }
}

// The same falloff on walls, on a vehicle's paint and at the centre of a smoke card.
// Axis is a linear facing response. A flat cutout has no preferred side.
export const LOCAL_LIGHT = /* wgsl */ `
fn beamAt(world:vec3f,axis:vec4f,point:vec3f,tint:vec3f,reach:f32)->vec3f{
  let d=(point-world)/reach;
  let q=saturate(1.-dot(d,d));
  return tint*(q*q*saturate(axis.w+dot(d,axis.xyz)));
}
fn localLight(world:vec3f,axis:vec4f)->vec3f{
  var light=beamAt(world,axis,frame.flashPoint,frame.flashTint,frame.flashRange);
  if(frame.secondRange>0.){
    light+=beamAt(world,axis,frame.secondPoint,frame.secondTint,frame.secondRange);
    if(frame.thirdRange>0.){light+=beamAt(world,axis,frame.thirdPoint,frame.thirdTint,frame.thirdRange);}
  }
  // Roll off strong overlapping flashes together so a warm blast retains its colour.
  let peak=max(light.x,max(light.y,light.z));
  return light/(1.+.45*max(0.,peak-.94));
}
`;
