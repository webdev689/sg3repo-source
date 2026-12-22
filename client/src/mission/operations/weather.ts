import { SKY_WORLDS } from '../../platform/skyCatalog.ts';
import { cl, sm, tau } from '../field/kit.ts';
import type { Camera, G, Point } from '../render/g.ts';
import { tone } from './ecology.ts';
import { random } from './land.ts';
import type { Operation } from './layout.ts';

/** The two horizontal components are the prevailing wind. The phase is a function
 * of the mission clock. Keep the field independent of camera location and view. */
export function stormWave(seed: number, time: number): Point {
  const heading = (((seed * 137) % 359) / 359) * tau;
  return [Math.cos(heading), Math.sin(heading), (seed % 289) * 0.133 + time * 0.055];
}

/** Match stormAt in the WebGPU mission shader. A band travels about 16 m/s.
 * The transverse fold breaks its straight edge into separate tongues of cloud. */
export function weatherAt([u, v, phase]: Point, x: number, z: number): number {
  const crosswind = (u * z - v * x) * 0.0083;
  const angle = phase - (u * x + v * z) * 0.0035 + 0.19 * Math.sin(crosswind + phase * 0.5);
  const strength = 0.5 + 0.5 * Math.sin(angle);
  return 0.16 * strength + 0.84 * sm((strength - 0.29) / 0.47);
}

const climates = { rain: 1, snow: 2, dust: 3, ash: 4, shards: 5 } as const;

/** One broad pulse per weather interval. Only rain-bearing clouds can illuminate. */
export function sheetLight(seed: number, time: number) {
  const period = 18.5 + (seed % 11) * 0.89;
  const t = time + (seed % 107) * 0.37;
  return 1 - sm(Math.abs((t % period) - period / 2) / 0.62);
}

type WeatherRegion = Pick<Operation, 'province' | 'seed'> & { missionSeed?: number; shape?: string };
export function forecast(op: WeatherRegion, cam: Camera, time: number, setting = -1) {
  const p = op.province,
    sky = SKY_WORLDS.find((w) => w.id === p.id)!;
  const rain = p.climate === 'rain',
    snow = p.climate === 'snow';
  const seed = op.missionSeed ?? op.seed;
  const wave = stormWave(seed, time);
  const front = setting >= 0 ? cl(setting) : weatherAt(wave, cam.x, cam.z);
  const visibility = Math.round(
    (p.id === 'mire' ? 1130 : 1520) - (snow ? 1300 : p.id === 'mire' ? 815 : rain ? 1080 : 1150) * front,
  );
  const haze = tone(p.haze, snow ? 0xc9dae4 : rain ? 0x80989b : p.climate === 'dust' ? 0xc18d56 : 0x9c746c, front);
  const zenith = tone(p.sky, rain ? 0x25363f : snow ? 0x818d9c : 0x634340, front);
  const weather = {
    wave,
    climate: climates[p.climate],
    fixed: setting >= 0,
    lightning: rain ? sheetLight(seed, time) : 0,
  };
  return {
    haze,
    zenith,
    visibility,
    front,
    moons: sky.moons,
    water: op.shape === 'Lava branches' ? 0xe74919 : p.water,
    weather,
  };
}

export function drift(g: G, op: WeatherRegion, t: number, air: ReturnType<typeof forecast>) {
  const r = random(op.seed + 710),
    climate = op.province.climate;
  const rain = climate === 'rain',
    snow = climate === 'snow',
    dust = climate === 'dust',
    ash = climate === 'ash';
  const amount = air.front;
  const [u, v] = air.weather.wave;
  const speed = rain ? 22 : snow ? 3 : dust ? 0.68 : 1.15;
  // Integrate constant drift plus a periodic gust. Multiplying time by the
  // current storm intensity would make old particles jump as the front passes.
  const wind = rain ? 4.8 : dust ? 9.5 : ash ? 5.2 : 6;
  const travel = wind * (t + 0.32 * Math.sin(t * 0.81));
  const wrap = (x: number, w: number) => x - w * Math.floor(x / w) - w * 0.5;
  const c = g.cam,
    side = Math.cos(c.yaw),
    along = Math.sin(c.yaw);
  for (let k = 0; k < Math.floor(amount * 650); k++) {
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
    const color = rain
      ? 0xa6b2b5
      : snow
        ? 0xe1e6e4
        : dust
          ? 0xcf9761
          : ash
            ? k % 4 === 0
              ? 0xf7924b
              : 0xa68e78
            : 0xf68796;
    // Taper at the wrapping planes and the near field. A gust no longer
    // moves a full-sized streak from the bottom of the frame to the top.
    const fade = sm((d - 1.7) / 2.9) * sm((21 - d) / 5) * sm((11 - Math.abs(dy)) / 2) * sm((amount * 650 - k) / 12);
    const a: Point = [x, y, z],
      b: Point = [x + side * width * fade, y, z + along * width * fade];
    g.tri(a, b, [x - u * wind * 0.014 * fade, y + (speed * 0.022 + 0.032) * fade, z - v * wind * 0.014 * fade], color);
  }
}
