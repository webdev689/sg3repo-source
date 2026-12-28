// The clock and sky of a single view. Never read back a pixel or adapt the eye to transient weapon fire.
import { RAUM_MOON } from '../../platform/skyCatalog.ts';
import { raumLight } from './daylight.ts';
import { skyTint } from './fieldSun.ts';
import { AT } from './frameUniform.ts';
import type { Camera } from './g.ts';
import { rgb } from './geometry.ts';

const NO_BEDS = [0, 0, 0, 0] as const;
const NO_WAKE = [0, 0, 0, 0] as const;
const NO_WIND = [1, 0, 0] as const;
const ABSENT = [0, 0, 0] as const;

export class SkyFrame {
  private time = NaN;
  private exposure = 1;
  private land: string | undefined;

  reset() {
    this.time = NaN;
    this.exposure = 1;
    this.land = undefined;
  }

  private adapt(c: Camera) {
    // The eye opens slowly on entering shelter and closes more quickly on leaving it.
    const dark = 1 - (c.solar?.day ?? 1);
    const target = 1 + (c.gallery ? 0.13 : 0.11 * dark + (c.sheltered ? 0.17 : 0));
    const dt = (c.skyTime ?? NaN) - this.time;
    const land = c.atmosphere?.terrainKey;
    const changed = this.land && land && this.land !== land;
    if (changed || !(dt >= 0 && dt <= 1)) this.exposure = target;
    else this.exposure += (target - this.exposure) * -Math.expm1(-dt * (target > this.exposure ? 1.4 : 4.6));
    this.time = c.skyTime ?? NaN;
    this.land = land;
    return this.exposure;
  }

  write(frame: Float32Array, c: Camera, out: boolean) {
    const air = c.atmosphere,
      weather = air?.weather;
    const sun = c.solar?.direction ?? RAUM_MOON.sun;
    frame[AT.skyTime] = c.skyTime && Number.isFinite(c.skyTime) ? c.skyTime : 0;
    frame[AT.steadyLeaves] = Number(!!c.steadyLeaves);
    frame[AT.gallery] = Number(!!c.gallery);
    frame[AT.exposure] = this.adapt(c);
    frame[AT.visualTier] = c.visualTier ?? 2;
    frame[AT.slope] = c.solar?.slope ?? 0;
    frame.set(sun, AT.star);
    frame[AT.bolt] = weather?.bolt?.[0] ?? c.x;
    frame[AT.bolt + 1] = weather?.bolt?.[1] ?? c.z;
    frame[AT.front] = air?.front ?? -1;
    frame.set(air?.bedding ?? NO_BEDS, AT.bedding);
    frame.set(c.wake ?? NO_WAKE, AT.wake);
    frame[AT.day] = Number(out);
    frame[AT.farZ] = air?.visibility ?? (out ? 680 : 36);
    frame.set(weather?.wave ?? NO_WIND, AT.wave);
    frame[AT.climate] = weather?.climate ?? 0;
    frame[AT.lightning] = c.steadyLeaves ? 0 : (weather?.lightning ?? 0);
    frame[AT.holdWeather] = Number(!weather || weather.fixed);
    frame[AT.patina] = weather?.patina ?? 0;
    frame[AT.residue] = weather?.residue ?? 0;
    if (!air) {
      frame.set(rgb(out ? '#dac19b' : '#1c2830'), AT.haze);
      frame.set(rgb(out ? '#44555f' : '#111822'), AT.zenith);
      return;
    }
    frame.set(skyTint(rgb(air.haze), c.solar, true), AT.haze);
    frame.set(skyTint(rgb(air.zenith), c.solar, false), AT.zenith);
    frame.set(rgb(air.water), AT.water);
    const light = c.solar?.gains ?? air.daylight ?? raumLight;
    for (let i = 0; i < 2; i++) {
      const moon = (c.solar?.moons ?? air.moons)[i];
      const j = i ? AT.second : AT.first;
      frame.set(moon?.direction ?? ABSENT, j);
      frame[j + 3] = moon ? Math.sin(moon.radius) : 0;
      const seed = moon?.seed ?? 0;
      const slot = i ? AT.seedB : AT.seedA;
      frame[slot] = seed & 65535;
      frame[slot + 1] = seed >>> 16;
      frame[slot + 2] = light[i ? 1 : 0];
    }
  }
}

// Trace from either a receiver or the eye to the same travelling cloud layer.
// A cut in the rendering budget drops high frequencies first, leaving the banks in place.
export const FIELD_AIR = /* wgsl */ `
fn adapted(col:vec3f)->vec3f{
  let room=saturate(1.-max(col.r,max(col.g,col.b)));
  return col*(1.+(frame.exposure-1.)*room);
}
fn grainAt(ray:vec3f)->f32{
  let u=ray.xz/max(.065,ray.y+.08)*vec2f(1.75,3.);
  var grain=cloud(u)*.53;
  if(frame.visualTier<.5){return grain+.235;}
  grain+=cloud(u*2.6)*.28;
  if(frame.visualTier<1.5){return grain+.095;}
  return grain+cloud(u*7.)*.12+cloud(u*18.)*.07;
}
fn cloudUV(p:vec3f,ray:vec3f)->vec2f{
  let deck=p.xz+ray.xz*max(20.,625.-p.y)/max(.24,ray.y);
  return deck*vec2f(.0031,.0043)-frame.skyTime*frame.wave.xy*.014;
}
fn cloudMass(uv:vec2f)->f32{
  let bank=cloud(uv)*.53;
  if(frame.visualTier<.5){return bank+.235;}
  return bank+cloud(uv*2.45)*.26+.105;
}
fn cloudShade(world:vec3f)->f32{
  return smoothstep(.32,.72,cloudMass(cloudUV(world,fieldSun())));
}
struct Clouds { front: f32, thick: f32, cover: f32 }
fn cloudsAt(ray: vec3f, grain: f32) -> Clouds {
  let front=stormAt(frame.eye.xz+ray.xz*min(910.,226./max(.17,ray.y)));
  let uv=cloudUV(frame.eye,ray);
  var thick=cloudMass(uv);
  if(frame.visualTier>1.5){
    thick+=(cloud(uv*5.+grain)-.5)*.13+(cloud(uv*11.)-.5)*.08;
  }
  return Clouds(front,thick,smoothstep(.46-.2*front,.77-.2*front,thick)*smoothstep(-.03,.24,ray.y));
}
// A gale's bright cloud and the top of its drawn bolt share the same position.
fn boltRay(p:vec3f)->vec3f{
  let delta=vec3f(frame.bolt.x,frame.eye.y+240.,frame.bolt.y)-p;
  return delta/max(.001,length(delta));
}
fn lightningSky(ray:vec3f,clouds:Clouds,grain:f32)->vec3f{
  if(frame.lightning<=0.){return vec3f(0.);}
  let facing=saturate(dot(ray,boltRay(frame.eye)));
  let bank=clouds.cover*(.32+.68*grain);
  let glow=smoothstep(.53,1.,facing)+1.3*smoothstep(.944,1.,facing);
  return vec3f(.128,.162,.209)*frame.lightning*clouds.front*(bank+(.32+.68*bank)*glow);
}
// A wall sees both hemispheres. Snow reflects cooler light onto the underside of eaves and rock.
fn fillAt(n:vec3f,sky:vec3f,sun:vec3f,front:f32)->vec3f{
  let soil=mix(sky*vec3f(.91,.81,.73),sun*vec3f(.75,.67,.56),.23);
  let reflected=mix(soil,sky*vec3f(.94,1.,1.07),select(0.,front,frame.climate==2.));
  return mix(reflected,sky,saturate(.5+.5*n.y));
}
`;
