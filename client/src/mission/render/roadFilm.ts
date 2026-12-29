// Use the tile's unused tint to identify paving. A decal or a soldier's atlas can have
// the same dimensions as a road. Only pictures registered at bake time carry tracks.
import type { Picture } from './g.ts';

export let surfacePass = true;
export function setSurfacePass(active: boolean) {
  surfacePass = active;
}

export const rutProfiles = new WeakMap<Picture, readonly [number, number, number]>();

// Ruts follow the width of each graded segment. Soil and bitumen lose free water at
// different rates. Relief comes from the same two noise reads as the original wet
// tile. There is no scene copy, reflection texture or extra pass.
export const ROAD_FILM = /* wgsl */ `
fn roadFilm(col:vec3f,world:vec3f,normal:vec3f,u:f32,profile:vec3f,film:f32,
            front:f32,span:f32,dist:f32)->vec3f{
  let wet=smoothstep(.055,.94,film);
  if(wet<=0.){return col;}
  let local=cloud(world.xz*.88);
  let broad=cloud(world.xz*.17);
  let lane=abs(2.*u-1.);
  let roll=lane+.074*(local-.5);
  let track=1.-smoothstep(.026,.113,min(abs(roll-profile.y),abs(roll-profile.z)));
  let edge=smoothstep(.67,.96,lane);
  let fine=1.-smoothstep(.045,.36,span);
  let tilt=length(normal.xz);
  let flat=1.-smoothstep(.035,.2,tilt);
  let rough=.47*local+.53*broad;
  let roughRoad=profile.x>2.5;
  let bed=rough+.25*track+.083*edge-.14*(1.-smoothstep(.01,.15,lane));
  // Stagnant water recedes into the wheel paths. A grade can keep a thin
  // sheen during rainfall even where a puddle would drain straight away.
  let depth=bed+wet*.44;
  let blur=mix(.13,.032,fine);
  let pool=smoothstep(.995-blur,.995+blur,depth)*flat;
  let view=(world-frame.eye)/max(.001,dist);
  let light=reflect(view,normal);
  let grazing=1.-saturate(abs(dot(view,normal)));
  let exposure=select(1.,.67,roughRoad);
  let surface=(.09+pool*.65+.1*track+.06*edge)*wet*exposure;
  let sky=mix(frame.haze,frame.zenith,saturate(light.y*1.6));
  let gloss=.32+.63*grazing*grazing;
  let sweep=mix(.62,1.15,local);
  var result=mix(col*(1.-wet*(.31+.14*track)),sky*vec3f(.89,1.01,1.13),surface*gloss*sweep);
  if(surface>.06 && dist<90.){
    let sun=smoothstep(.967,.999,dot(light,fieldSun()))*(1.-front);
    result+=sky*sun*surface*1.11;
    if(frame.flashRange>0. && frame.visualTier>.5){
      // The winning lamp makes a narrow streak in front of its emitter.
      // Distance, slope and broken water all trim its reach.
      let toLamp=frame.flashPoint-world;
      let d2=max(.001,dot(toLamp,toLamp));
      let facing=dot(light,toLamp)*inverseSqrt(d2);
      let fall=saturate(1.-d2/(frame.flashRange*frame.flashRange));
      let stripe=smoothstep(.92,.997,facing);
      result+=frame.flashTint*(stripe*stripe*fall*surface*(.14+1.12*local));
    }
    if(frame.visualTier>1.5 && fine>0. && front>.22 && frame.steadyLeaves<.5){
      // Short, sparse rain crowns. The cell phase never follows the camera.
      let at=world.xz*3.46;
      let grain=hash(floor(at));
      let age=fract(grain*11.+frame.skyTime*1.64);
      let gap=length(fract(at)-vec2f(.39+.21*grain,.61-.21*grain));
      let ripple=(1.-smoothstep(.018,.097,abs(gap-age*.34)))*(1.-age);
      result+=sky*front*pool*fine*ripple*step(.63,grain)*.56;
    }
  }
  return result;
}`;

// The field crew sheet contains 21 poses by eight directions. Mark only registered
// cutouts so a vertical sign never receives the shoulder response or a wet-road glint.
export const crewSheets = new WeakSet<Picture>();
const crewProfile = [1, -21, 8] as const;
export function tileProfile(sheet: Picture) {
  const ruts = rutProfiles.get(sheet);
  // Dirt cannot be read without its profile.
  if (!surfacePass && !(ruts && ruts[0] > 2.5)) return;
  return crewSheets.has(sheet) ? crewProfile : ruts;
}
