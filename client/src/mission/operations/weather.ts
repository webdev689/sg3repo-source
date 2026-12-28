import { SKY_WORLDS } from '../../platform/skyCatalog.ts';
import { cl, sm } from '../field/kit.ts';
import { Brush, TONE } from '../ordnance/kit.ts';
import type { Camera, FieldG, G, Point } from '../render/g.ts';
import { tone } from './ecology.ts';
import { normal, ribbon } from '../scene/ribbon.ts';
import { boltAt, flash, galeRate, sheetLight, stormWave, weatherAt } from './front.ts';
import { random } from './land.ts';
import { cast } from './provinces.ts';
import type { Operation } from './layout.ts';

const climates = { rain: 1, snow: 2, dust: 3, ash: 4, shards: 5, gale: 1 } as const;

type WeatherRegion = Pick<Operation, 'province' | 'seed'> & { missionSeed?: number; shape?: string };
export function forecast(op: WeatherRegion, cam: Camera, time: number, setting = -1) {
  const p = op.province,
    sky = SKY_WORLDS.find((w) => w.id === p.id)!;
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
  const haze = tone(p.haze, cast(p, thick, 'haze'), front);
  const zenith = tone(p.sky, gale ? 0x171a33 : rain ? 0x25363f : snow ? 0x818d9c : 0x634340, front);
  const weather = {
    wave,
    climate: climates[p.climate],
    fixed: setting >= 0,
    lightning: rain ? sheetLight(seed, gale ? time * galeRate : time) : 0,
  };
  return {
    haze,
    zenith,
    visibility,
    front,
    moons: sky.moons,
    water: op.shape === 'Lava branches' && p.terrain !== 'cinder' ? 0xe74919 : p.water,
    weather,
  };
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

export function drift(g: WeatherPen, op: FieldWeather, t: number, air: ReturnType<typeof forecast>) {
  skimming(g, op, t, air);
  const r = random(op.seed + 710),
    climate = op.province.climate;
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
  const travel = wind * (t + 0.32 * Math.sin(t * 0.81));
  const wrap = (x: number, w: number) => x - w * Math.floor(x / w) - w * 0.5;
  const grain = cast(op.province, rain ? 0xa6b2b5 : snow ? 0xe1e6e4 : dust ? 0xcf9761 : ash ? 0xa68e78 : 0xf68796);
  const c = g.cam,
    side = Math.cos(c.yaw),
    along = Math.sin(c.yaw);
  const count = amount * (c.economy ? 340 : 650);
  for (let k = 0; k < Math.floor(count); k++) {
    const eddy = rain ? 0 : (ash ? 1.16 : 0.53) * Math.sin(t * 1.45 + k * 33.7);
    const dx = wrap(r() * 42 + u * travel - eddy * v - c.x, 42),
      dz = wrap(r() * 42 + v * travel + eddy * u - c.z, 42),
      dy = wrap(r() * 22 - speed * t - c.y + (ash ? eddy * 1.25 : 0), 22);
    const x = c.x + dx,
      y = c.y + dy,
      z = c.z + dz,
      d = Math.hypot(dx, dy, dz);
    // Draw from the same stream even for particles behind the camera.
    const width = rain ? 0.009 : 0.012 + r() * 0.026;
    if (d < 1.7 || d > 21 || dx * along - dz * side < 1) continue;
    const color = ash && k % 4 === 0 ? 0xf7924b : grain;
    // Taper at the wrapping planes and the near field. A gust no longer
    // moves a full-sized streak from the bottom of the frame to the top.
    const fade = sm((d - 1.7) / 2.9) * sm((21 - d) / 5) * sm((11 - Math.abs(dy)) / 2) * sm((count - k) / 12);
    const a: Point = [x, y, z],
      b: Point = [x + side * width * fade, y, z + along * width * fade];
    g.tri(a, b, [x - u * wind * 0.014 * fade, y + (speed * 0.022 + 0.032) * fade, z - v * wind * 0.014 * fade], color);
  }
}
