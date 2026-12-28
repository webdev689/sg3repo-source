// Follow the catalog's sky along the equator, using the local meridian for noon.
// The survey can move the clock without touching a world's seed, mesh or weather.
import { SKY_RANDOM, SKY_STARS } from '../../gpu/stellarSky.ts';
import { RAUM_MOON, skyAt } from '../../platform/skyCatalog.ts';
import { daylight, raumLight, type Daylight } from './daylight.ts';
import type { Rgb } from './geometry.ts';
import type { Point } from './g.ts';

export type FieldSun = {
  key: string;
  direction: Point;
  moons: readonly { direction: Point; radius: number; seed: number }[];
  gains: Daylight;
  day: number;
  afterglow: number;
  slope: number;
};

const meridian = Math.atan2(RAUM_MOON.sun[0], RAUM_MOON.sun[1]);
const smooth = (x: number) => {
  const v = Math.min(1, Math.max(0, x));
  return v * v * (3 - 2 * v);
};
let last: FieldSun | undefined;

export function fieldSun(id: string, hour: number): FieldSun | undefined {
  if (!Number.isFinite(hour)) return;
  // Five-minute stops keep the depth map stable while the weather and foliage animate.
  const stop = ((Math.round(hour * 12) % 288) + 288) % 288;
  const key = id + '/' + stop;
  if (last?.key === key) return last;
  const sky = skyAt(id, meridian + (stop - 144) * (Math.PI / 144));
  if (!sky) return;
  const height = sky.sun[1];
  const day = smooth((height + 0.17) / 0.42);
  const afterglow = smooth(1 - Math.abs(height) / 0.26);
  // Keep the planet's light colours. The direct beam warms as it flattens and fades
  // into cool diffuse light. Keep a little blue in shadow so a night slope can be read.
  function tint(packed: number, direct: boolean) {
    const channel = (shift: number, night: number, sunset: number) => {
      const peak = (packed >> shift) & 255;
      return Math.round(night * (1 - day) + peak * day + sunset * afterglow);
    };
    return (
      (channel(16, direct ? 43 : 31, direct ? 80 : 12) << 16) |
      (channel(8, direct ? 58 : 44, direct ? 12 : 0) << 8) |
      channel(0, direct ? 88 : 71, direct ? -14 : 0)
    );
  }
  const [sun, skyLight] = daylight[id] ?? raumLight;
  last = {
    key,
    direction: sky.sun,
    moons: sky.moons.filter((moon) => moon.visible),
    gains: [tint(sun, true), tint(skyLight, false)],
    day,
    afterglow,
    // Match the existing field's compressed shadow projection in daylight. Lengthen
    // shadows near the horizon without pushing tall occluders off the local map.
    slope: 1 / (0.84 - 0.36 * afterglow),
  };
  return last;
}

export function skyTint([r, g, b]: Rgb, solar: FieldSun | undefined, horizon: boolean): Rgb {
  if (!solar) return [r, g, b];
  const { day, afterglow } = solar;
  return [
    r * (0.08 + 0.92 * day) + afterglow * (horizon ? 0.42 : 0.06),
    g * (0.13 + 0.87 * day) + afterglow * (horizon ? 0.09 : 0.01),
    b * (0.23 + 0.77 * day) + afterglow * (horizon ? -0.04 : 0.08),
  ];
}

export const solarLight = /* wgsl */ `
${SKY_RANDOM}
${SKY_STARS}
fn fieldSun() -> vec3f { return select(moonSun, frame.star, frame.slope>0.); }
// Invert the equatorial observer's turn so each star stays fixed with respect to the moons.
fn fieldStars(ray:vec3f, time:f32)->vec3f {
  let axis=normalize(fieldSun().xy);
  let home=normalize(moonSun.xy);
  let c=dot(axis,home);
  let s=axis.y*home.x-axis.x*home.y;
  let skyRay=vec3f(c*ray.x+s*ray.y,c*ray.y-s*ray.x,ray.z);
  return (orbStars(skyRay,46.,time)+1.6*orbStars(skyRay.zxy,17.,time))*smoothstep(.03,.46,ray.y);
}
fn airColour(packed:f32, fallback:vec3f)->vec3f {
  let bits=u32(packed);
  let rgb=vec3f(vec3u(bits>>16u,(bits>>8u)&255u,bits&255u))/200.;
  return select(fallback,rgb,frame.slope>0.);
}
`;
