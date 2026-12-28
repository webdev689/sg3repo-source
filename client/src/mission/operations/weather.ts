import { airOf, deposits } from './biosphere.ts';
import { SKY_WORLDS } from '../../platform/skyCatalog.ts';
import { cl, sm, tau } from '../field/kit.ts';
import { Brush, TONE } from '../ordnance/kit.ts';
import type { Camera, FieldG, G, Point } from '../render/g.ts';
import { tone } from './ecology.ts';
import { normal, ribbon } from '../scene/ribbon.ts';
import { boltAt, flash, galeRate, stormWave, weatherAt } from './front.ts';
import { random } from './land.ts';
import { cast } from './provinces.ts';
import type { Operation } from './layout.ts';

const climates = { rain: 1, snow: 2, dust: 3, ash: 4, shards: 5, gale: 1 } as const;

type WeatherRegion = Pick<Operation, 'province' | 'seed'> & { missionSeed?: number; shape?: string };
export function forecast(op: WeatherRegion, cam: Camera, time: number, setting = -1) {
  const p = op.province,
    sky = SKY_WORLDS.find((w) => w.id === p.id)!,
    dust = deposits[p.id]!;
  const gale = p.climate === 'gale',
    rain = gale || p.climate === 'rain',
    snow = p.climate === 'snow';
  const seed = op.missionSeed ?? op.seed;
  const wave = stormWave(seed, time);
  const front = setting >= 0 ? cl(setting) : weatherAt(wave, cam.x, cam.z);
  const visibility = Math.round(
    (p.terrain === 'ocean' ? 1130 : 1520) - (snow ? 1300 : p.terrain === 'ocean' ? 815 : rain ? 1080 : 1150) * front,
  );
  const thick = snow ? 0xc9dae4 : gale ? 0x5d688c : rain ? 0x80989b : p.climate === 'dust' ? 0xc18d56 : 0x9c746c;
  // Suspended grains scatter more at the horizon. Preserve the chart palette in clear weather.
  const haze = tone(p.haze, tone(cast(p, thick, 'haze'), dust.grain, dust.veil * 0.22), front);
  const clouds = gale ? 0x171a33 : rain ? 0x25363f : snow ? 0x818d9c : 0x634340;
  const zenith = tone(p.sky, tone(clouds, p.sky, 0.27), front);
  const sheet = rain ? flash(seed, gale ? time * galeRate : time) : undefined;
  const origin = sheet && sheet.light > 0 ? boltAt(seed, sheet.count, cam) : undefined;
  const weather = {
    wave,
    climate: climates[p.climate],
    patina: dust.patina,
    residue: 0,
    fixed: setting >= 0,
    lightning: sheet?.light ?? 0,
    ...(origin && { bolt: [origin.x, origin.z] as const }),
  };
  return {
    // The storm washes soot from the horizon. Keep both the planet's own weather and
    // the distance at which its terrain and opponents are visible.
    haze: cam.soot ? tone(haze, 0xb06a47, cam.soot * (0.23 - 0.16 * front)) : haze,
    zenith: cam.soot ? tone(zenith, 0x373039, cam.soot * (0.18 - 0.08 * front)) : zenith,
    visibility,
    front,
    moons: sky.moons,
    water: op.shape === 'Lava branches' && p.terrain !== 'cinder' ? 0xe74919 : p.water,
    weather,
  };
}

/** Moving bands have a known history at every point in the world (filmAt in materials.ts).
 * Only a manually held front is spatially uniform and needs a water balance on the CPU.
 * Use the mission clock, so pausing, skipping frames and changing cameras all agree. */
export function surfaceWeather() {
  let last = -Infinity,
    film = 0,
    planet = '',
    mission = -1;
  return function weatherHere(op: WeatherRegion, cam: Camera, time: number, setting = -1) {
    const air = forecast(op, cam, time, setting);
    const id = op.province.id,
      seed = op.missionSeed ?? op.seed;
    if (time < last || planet !== id || mission !== seed || !air.weather.fixed || air.weather.climate !== 1) {
      film = 0;
    }
    if (air.weather.fixed && air.weather.climate === 1) {
      const seconds = (28 + 24 * deposits[id]!.veil) / airOf[id]![1];
      film = Math.max(air.front, film - Math.max(0, time - last) / seconds);
      air.weather.residue = film;
    }
    last = time;
    planet = id;
    mission = seed;
    return air;
  };
}

/** Residual rain at the observer for foreground equipment. The shader evaluates the
 * same samples in world space, so crossing the edge of a shower leaves wet ground behind. */
export function filmAtEye(air: Pick<NonNullable<Camera['atmosphere']>, 'front' | 'weather'>, cam: Camera) {
  if (!air.weather) return 0;
  const { wave, fixed, climate, residue } = air.weather;
  if (climate !== 1) return 0;
  if (fixed) return Math.max(air.front, residue ?? 0);
  if (air.front >= 0.81 || cam.visualTier === 0) return air.front;
  const [u, v, phase] = wave;
  const past = (seconds: number) => weatherAt([u, v, phase - seconds * 0.055], cam.x, cam.z);
  const film = Math.max(air.front, past(9) - 0.19);
  return cam.visualTier === 1 || film >= 0.53 ? film : Math.max(film, past(22) - 0.47);
}

/** A stroke of lightning in the middle of a storm planet's flash. It stands out past the fighting, by the eye's part of
 *  the land, and stays where it struck. */
function stroke(g: G, seed: number, t: number, light: number) {
  const { x, z, height, next: r } = boltAt(seed, flash(seed, t * galeRate).count, g.cam);
  let from: Point = [x, g.cam.y + height, z];
  const bolt = (p: Point, q: Point, wide: number) =>
    ribbon(g, p, q, normal(g, p, q), -wide * light, wide * light, '#e6ecff');
  const steps = 11,
    drop = (from[1] + 8) / steps;
  for (let i = 0; i < steps; i++) {
    const to: Point = [from[0] + (r() - 0.5) * 34, from[1] - drop, from[2] + (r() - 0.5) * 34];
    bolt(from, to, 0.8);
    if (i > 2 && r() < 0.34) {
      const tip: Point = [to[0] + (r() - 0.5) * 90, to[1] - drop * 1.4, to[2] + (r() - 0.5) * 90];
      bolt(to, tip, 0.4);
    }
    from = to;
  }
}

type FieldWeather = WeatherRegion & Partial<Pick<Operation, 'height' | 'land'>>;
type WeatherPen = G & Pick<FieldG, 'strikes'>;

// The front lifts fine material just above the ground. Over damp, sheltered land the
// rain leaves a slower vapour behind. Keep these wisps in world space and fade at
// the wrap seam. They use the existing depth-tested particles, without a fog pass.
function skimming(g: WeatherPen, op: FieldWeather, t: number, air: ReturnType<typeof forecast>) {
  const c = g.cam;
  if (!g.strikes || c.steadyLeaves || !op.height || !op.land || c.y - op.height(c.x, c.z) > 68) return;
  const wet = air.weather.climate === 1;
  const tint = wet
    ? TONE.vapor
    : air.weather.climate === 2
      ? TONE.white
      : air.weather.climate === 3
        ? TONE.sand
        : TONE.smoke;
  const pen = new Brush(g.strikes),
    r = random(op.seed + 173);
  const [u, v] = air.weather.wave;
  const wake = wet && !air.weather.fixed ? stormWave(op.missionSeed ?? op.seed, t - 17) : undefined;
  const along = (wet ? 0.83 : 5.2) * (t + 0.53 * Math.sin(t * 0.74));
  const wrap = (x: number) => x - 132 * Math.floor(x / 132) - 66;
  const count = c.economy ? 24 : 56;
  for (let i = 0; i < count; i++) {
    const dx = wrap(132 * r() + along * u - c.x),
      dz = wrap(132 * r() + along * v - c.z),
      size = r(),
      d = Math.hypot(dx, dz);
    if (d < 3 || d > 66) continue;
    const x = c.x + dx,
      z = c.z + dz;
    const front = air.weather.fixed ? air.front : weatherAt(air.weather.wave, x, z);
    const moisture = wake ? Math.max(front, 0.69 * weatherAt(wake, x, z)) : front;
    if (moisture < 0.18) continue;
    const y = op.height(x, z);
    if (y < 0 || pen.depth([x, y, z]) < 0.5) continue;
    const grade = Math.abs(op.height(x + 3 * u, z + 3 * v) - y);
    const cover = wet ? (op.land.habitat?.(x, z) ?? 0.45) : 0.82;
    const strength = sm((moisture - 0.18) / 0.65) * sm((66 - d) / 18) * sm((d - 3) / 6) * sm(1 - grade / 1.3);
    const tall = (wet ? 1.2 : 0.45) + size * 0.79;
    pen.haze([x, y + tall * 0.57, z], 3.4 + size * 5, tall, tint, 0.31 * cover * strength, i + 389);
  }
}

export function drift(
  g: WeatherPen,
  op: FieldWeather,
  t: number,
  air: ReturnType<typeof forecast>,
  covered?: (x: number, y: number, z: number) => boolean,
) {
  skimming(g, op, t, air);
  const r = random(op.seed + 710),
    climate = op.province.climate,
    dusting = deposits[op.province.id]!;
  const gale = climate === 'gale',
    rain = gale || climate === 'rain',
    snow = climate === 'snow',
    dust = climate === 'dust',
    ash = climate === 'ash';
  const amount = air.front,
    { lightning } = air.weather;
  if (gale && lightning > 0.2 && amount > 0.2) stroke(g, op.missionSeed ?? op.seed, t, lightning * amount);
  const [u, v] = air.weather.wave;
  const speed = rain ? 22 : snow ? 3 : dust ? 0.68 : 1.15;
  // Integrate constant drift plus a periodic gust. Multiplying time by the
  // current storm intensity would make old particles jump as the front passes.
  const wind = gale ? 13 : rain ? 4.8 : dust ? 9.5 : ash ? 5.2 : 6;
  const travel = wind * (airOf[op.province.id]?.[1] ?? 1) * (t + 0.32 * Math.sin(t * 0.81));
  const swirl = ash ? 1.48 : dust ? 1.16 : snow ? 0.78 : 0.51;
  const flutter = t * (snow ? 0.86 : dust ? 1.04 : ash ? 1.34 : 1.65);
  const wrap = (x: number, w: number) => x - w * Math.floor(x / w) - w * 0.5;
  const base = cast(op.province, rain ? 0xbed3da : snow ? 0xe1e6e4 : dust ? 0xcf9761 : ash ? 0xa68e78 : 0xf68796);
  const grain = tone(base, dusting.grain, rain ? 0.14 : snow || ash ? 0.25 : dust ? 0.5 : 0.86);
  const c = g.cam,
    side = Math.cos(c.yaw),
    along = Math.sin(c.yaw);
  // Reserve the first particles in the same budget for local airborne material. A tier
  // change only trims the tail of each stream. No replacement particles or extra draws.
  const tier = c.economy ? 0 : (c.visualTier ?? 2);
  const calm = Math.round(74 * dusting.veil);
  const scale = tier === 2 ? 1 : tier === 1 ? 0.69 : 0.38;
  // Trade storm particles for local grains within the previous budget. In very light
  // weather retain a little drizzle before the primary stream overtakes the motes.
  const count = calm + Math.max(amount * 80, amount * 650 - calm) * scale;
  const spray = op.province.terrain === 'ocean';
  for (let k = 0; k < Math.floor(count); k++) {
    // Give nearby flakes the same eddy with a little independent flutter. Phase belongs to the
    // advected 42 m cell, so turning, crossing a wrap or changing front strength cannot reset it.
    const a0 = r(),
      b0 = r(),
      height = r(),
      size = rain ? height : r();
    const mote = k < calm;
    if (mote && k >= calm * scale) continue;
    const eddy = rain && !mote ? 0 : swirl * Math.sin(flutter + tau * (2 * a0 + 3 * b0 + 0.21 * size));
    const carry = mote ? travel * (rain && !gale && !spray ? 0.23 : 0.78) : travel;
    const dx = wrap(a0 * 42 + u * carry - eddy * v - c.x, 42),
      dz = wrap(b0 * 42 + v * carry + eddy * u - c.z, 42);
    if (dx * along - dz * side < 1) continue;
    const fall = mote ? dusting.fall : speed;
    const dy = wrap(height * 22 - fall * t - c.y + eddy * (ash ? 1.25 : dust || mote ? 0.74 : 0.32), 22);
    const square = dx * dx + dy * dy + dz * dz;
    if (square < 1.7 * 1.7 || square > 21 * 21) continue;
    const x = c.x + dx,
      y = c.y + dy,
      z = c.z + dz,
      d = Math.sqrt(square);
    if (covered?.(x, y, z)) continue;
    // A streak tapers to zero along its length. Give its wide end a small angular
    // floor so the forest and bright surf don't swallow the whole drop at 432p.
    const width = mote
      ? 0.016 + size * 0.019
      : rain
        ? (0.009 + d * 0.0021) * (0.77 + size * 0.4)
        : 0.012 + size * 0.026;
    const color = mote || (ash && k % 4 === 0) ? dusting.grain : grain;
    // Taper at the wrapping planes and the near field. A gust no longer
    // moves a full-sized streak from the bottom of the frame to the top.
    const weight = mote ? (spray ? 1 - sm((y - 2) / 14) : 1) : sm((count - k) / 12);
    if (weight <= 0) continue;
    const near = c.sheltered ? 2.7 : 1.7;
    if (d <= near) continue;
    const fade = sm((d - near) / 2.9) * sm((21 - d) / 5) * sm((11 - Math.abs(dy)) / 2) * weight;
    const a: Point = [x, y, z],
      b: Point = [x + side * width * fade, y, z + along * width * fade];
    const streak = fade * (0.68 + 0.32 * size),
      tail = wind * (mote ? 0.003 : 0.014) * streak;
    g.tri(a, b, [x - u * tail, y + (Math.abs(fall) * 0.022 + 0.032) * streak, z - v * tail], color);
  }
}
