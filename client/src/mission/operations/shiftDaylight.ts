// The glass belongs to a room, even where a sloped gallery crosses its latitude.
// Keep the cast on the same datum as the sill, and clear both slots at frame start.
import type { Camera, FieldG, G } from '../render/g.ts';
import type { ExpeditionPlan, Room } from './expeditionPlan.ts';
import type { Kit } from './shiftKit.ts';
import { sunlight } from './shiftBrush.ts';
import { weather } from './shiftVistas.ts';
import { tone } from './ecology.ts';

const sources = new WeakMap<ExpeditionPlan, Map<number, Float32Array>>();

export function aperture(plan: ExpeditionPlan, room: Room, k: Kit, half: number) {
  return projectLight(plan, room.id, k, half);
}
export function projectLight(plan: ExpeditionPlan, index: number, k: Kit, half: number) {
  let map = sources.get(plan);
  if (!map) {
    map = new Map();
    sources.set(plan, map);
  }
  const old = map.get(index);
  if (old) return old;
  const origin = k.p(0, 0, 0),
    right = k.p(1, 0, 0);
  const dx = right[0] - origin[0],
    dz = right[2] - origin[2];
  const {
    land,
    sky: { sun },
    night,
  } = sunlight(plan);
  const facing = Math.max(0, dz * sun[0] - dx * sun[2]);
  const cross = dx * sun[0] + dz * sun[2];
  const direct = facing * Math.min(1, Math.max(0, sun[1] * 4));
  // When the sun is below the ridge only a short, cool sky reflection remains.
  let strength = (0.19 + 0.22 * direct) * (1 - 0.72 * night);
  let colour = tone(land.haze, 0xffe5bc, direct * 0.45);
  let lateral = cross * (0.25 + direct * 0.62),
    rise = 1.05 - 0.35 * direct;
  if (plan.site === 'derelict') {
    colour = tone(plan.province.haze, plan.province.land[4], 0.33);
    strength = 0.24;
    lateral = dx * 0.33 - dz * 0.4;
    rise = 0.83;
  } else if (plan.site === 'cave') {
    colour = Number.parseInt(weather(plan)[0].slice(1), 16);
    strength = 0.19;
    lateral = -0.18;
    rise = 1.32;
  } else if (facing > 0.25 && sun[1] > 0.075) {
    // Follow the chart's sun exactly when it shines through the opening.
    // Near tangency and below the horizon the wash is diffuse skylight.
    lateral = cross / facing;
    rise = sun[1] / facing;
  }
  const rgb = [16, 8, 0].map((shift) => strength * (0.14 + (0.86 * ((colour >>> shift) & 255)) / 255));
  const open = index < 0 && plan.halls[-1 - index]?.exterior;
  const foot = open
    ? 0
    : half * (index < 0 ? 0.55 : plan.site === 'cave' ? 0.58 : plan.site === 'derelict' ? -0.44 : 0.44);
  const source = new Float32Array([...origin, half, dx, dz, lateral, rise, ...rgb, foot]);
  map.set(index, source);
  return source;
}

// Two minutes in sunlight, then the station crosses the shadow of its host.
// Mirror the continuous falloff in windowLight. Each pane shares one clock.
export function sunPass(t: number) {
  const x = Math.max(0, Math.min(1, (Math.cos((t - 146) * (Math.PI / 90)) - 0.46) / 0.44));
  return 1 - 0.82 * x * x * (3 - 2 * x);
}

export function admit(g: FieldG, cam: Camera, visible: Float32Array[], sun = 1) {
  if (!g.aperture) return;
  let first: Float32Array | undefined, second: Float32Array | undefined;
  let nearest = 32,
    next = 32,
    third = Infinity;
  for (const data of visible) {
    const distance = Math.hypot(cam.x - data[0]!, cam.y - data[1]!, cam.z - data[2]!);
    if (distance < nearest) {
      third = next;
      second = first;
      next = nearest;
      first = data;
      nearest = distance;
    } else if (distance < next) {
      third = next;
      second = data;
      next = distance;
    } else third = Math.min(third, distance);
  }
  // At a junction, both candidates for the last slot fade out at the
  // bisector. Never scale a cached projection in place.
  const soften = (source: Float32Array, range: number) => {
    if (sun === 1 && (third - range >= 2 || third >= 32)) return source;
    const t = third >= 32 ? 1 : Math.min(1, Math.max(0, (third - range) / 2));
    const weight = sun * t * t * (3 - 2 * t);
    const copy = source.slice();
    for (let i = 8; i <= 10; i++) copy[i] = source[i]! * weight;
    return copy;
  };
  if (first) g.aperture(0, soften(first, nearest));
  if (second) g.aperture(1, soften(second, next));
}

// The renderer has a single point light. Select fixtures in world space after applying
// the deck elevation. Blend the two register lamps at the centre to avoid a flash
// when the nearer lamp changes. A visible breach always gets the whole slot.
export function lighting(g: G, cam: Camera, fill: string, lamp?: number) {
  const xx = cam.x + Math.sin(cam.yaw) * 3.4;
  const yy = cam.y + (lamp === undefined ? 0.7 : Math.max(-1.2, Math.sin(cam.pitch) * 3.4));
  const energy = lamp === undefined ? 0.19 : lamp * 0.29;
  const zz = cam.z - Math.cos(cam.yaw) * 3.4;
  let weight = 0,
    total = 0;
  let px = 0,
    py = 0,
    pz = 0,
    power = 0,
    reach = 0;
  let paint = fill;
  const collect: G['light'] = (x, y, z, colour, energy, range) => {
    const span = Math.hypot(x - cam.x, y - cam.y, z - cam.z);
    const amount = Math.max(0, Math.min(1, (range * 1.48 - span) / 4));
    if (amount <= 0 || energy <= 0) return;
    const value = amount * amount * (3 - 2 * amount);
    const score = value / (1 + span * span);
    // The local spill on an isolated switch or the satchel is smaller than
    // the distance to the next room. Only the paired lamps can overlap.
    total += score;
    weight = Math.max(value, weight);
    px += x * score;
    py += y * score;
    pz += z * score;
    reach += range * score;
    power += energy * score;
    paint = typeof colour === 'number' ? '#' + colour.toString(16).padStart(6, '0') : colour;
  };
  const apply = () => {
    if (!total) return g.light(xx, yy, zz, fill, energy, 6.84);
    const mix = (from: number, sum: number) => from + weight * (sum / total - from);
    // A bounded palette keeps this blend out of the per-frame colour cache.
    const colour =
      weight === 1
        ? paint
        : tone(parseInt(fill.slice(1), 16), parseInt(paint.slice(1), 16), Math.round(weight * 32) / 32);
    g.light(mix(xx, px), mix(yy, py), mix(zz, pz), colour, mix(energy, power), mix(6.84, reach));
  };
  return { collect, apply };
}
