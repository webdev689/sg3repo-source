import type { DistrictMesh } from './districtMesh.ts';
import { coal, steel } from './industrialFrame.ts';

// Local solid surfaces use material slots 40–54. The fabric is anchored on
// the edge of each gate, above the walk and outside the lettering.
export function colours(mesh: DistrictMesh, index: number, trim: string, light: string) {
  for (const side of [-1, 1]) {
    const x = side * 4.61;
    mesh.beam([side * 3.5, 5.52, 0.44], [x + side * 0.75, 5.52, 0.44], 0.11, steel);
    mesh.beam([side * 3.64, 4.62, 0.44], [x + side * 0.42, 5.52, 0.44], 0.075, coal);
    mesh.box(x, 5.52, 0.44, 1.29, 0.14, 0.15, coal);
    mesh.box(x, 5.43, 0.423, 1.15, 0.062, 0.09, light, 41 + index);
    for (let i = 0; i < 6; i++) {
      const a = x - 0.51 + i * 0.17,
        b = a + 0.17;
      const depth = (j: number) => (j % 2 ? 0.379 : 0.43);
      mesh.sheet(
        [a, 5.39, depth(i)],
        [b, 5.39, depth(i + 1)],
        [b, 2.6 + Math.abs(i - 2) * 0.11, depth(i + 1)],
        [a, 2.6 + Math.abs(i - 3) * 0.11, depth(i)],
        i === 1 || i === 4 ? light : trim,
        45,
      );
    }
  }
}

/** The breakwater where the far shoreline has started to crystallise.
 * Each branch has a dark back, iron-red flat planes and a fractured seam.
 * Shapes are real geometry with parallax against the upper borough. */
export function northFracture(mesh: DistrictMesh) {
  for (const [x, z, h, b] of [
    [-107, 420, 102, 23],
    [-54, 437, 65, 11],
    [84, 412, 90, 16],
    [110, 464, 126, 24],
    [42, 419, 37, 8],
  ] as const) {
    for (let branch = 0; branch < 5; branch++) {
      const dir = branch % 2 ? 1 : -1;
      const tilt = dir * branch * 0.16;
      const y = 24 + h * (1 - branch * 0.14);
      const foot = x + dir * branch * b * 0.45;
      const top = foot + h * tilt;
      const w = b * (1 - branch * 0.17);
      const tip: [number, number, number] = [top, y, z + branch * 6];
      const slope = foot * 0.23 + top * 0.77;
      const front = z - w * 0.69;
      mesh.sheet(
        [foot - w, -14, z],
        [foot, -14, front],
        [slope, y * 0.74, front],
        [slope - w * 0.47, y * 0.74, z],
        '#321d37',
        1,
      );
      mesh.sheet(
        [foot, -14, front],
        [foot + w, -14, z],
        [slope + w * 0.61, y * 0.74, z],
        [slope, y * 0.74, front],
        '#703045',
        6,
      );
      mesh.sheet(
        [slope - w * 0.47, y * 0.74, z],
        [slope, y * 0.74, front],
        tip,
        [top - 0.24, y - 0.6, z + branch * 6],
        '#762841',
        6,
      );
      mesh.sheet(
        [slope, y * 0.74, front],
        [slope + w * 0.61, y * 0.74, z],
        [top + 0.54, y - 0.77, z + branch * 6],
        tip,
        '#421c3b',
        1,
      );
      mesh.beam([foot, -14, front], [slope, y * 0.74, front], w * 0.082, '#ec585d', 53);
      mesh.beam([slope, y * 0.74, front], tip, w * 0.062, '#ed5c51', 53);
      mesh.beam([foot - w * 0.79, -8, z - 1], [slope, y * 0.65, front], w * 0.047, '#b63849', 53);
    }
  }
}

// Surface IDs 40 to 54 are in the same draw as the rigid street meshes.
// Only the working end of the forge, travelling load and cloth can move.
const moving = [45, 50, 51];
/** Identify the contiguous moving surfaces during upload. Their shadows use
 * the existing animated caster pass, with no second copy of the geometry. */
export function movingSurfaces(chunks: readonly Float32Array[], first: number) {
  const runs: { first: number; count: number }[] = [];
  for (const chunk of chunks) {
    for (let i = 0; i < chunk.length; i += 36, first += 3) {
      if (!moving.includes(chunk[i + 11]!)) continue;
      const last = runs.at(-1);
      if (last && last.first + last.count === first) last.count += 3;
      else runs.push({ first, count: 3 });
    }
  }
  return runs;
}

export const WORKS = /* wgsl */ `
fn working(kind:i32)->bool{return ${moving.map((id) => 'kind==' + id).join('||')};}
fn workerTime()->f32{return u.eye.w*(1.-u.fx.x);}
fn foundryShift(p:vec3f,kind:i32)->vec3f{
 var q=p;
 let t=workerTime();
 if(kind==50){
  let cam=sin(t*2.1+select(0.,3.14,p.x< -15.));
  q.y-=.31*smoothstep(.27,.9,cam);
 }
 if(kind==51){
  q.x+=1.14*sin(t*.68);
 }
 if(kind==45){
  let ward=select(0,1,p.x>0.)+select(0,2,p.z>0.);
  let bias=u.wards[ward];
  let fold=5.39-p.y;
  q.y+=fold*(.26-.26*bias);
  q.z+=fold*.089*u.weather.z*sin(p.x*1.78+t*2.2)*(1.-u.fx.x);
 }
 return q;
}
fn processColour(kind:i32,base:vec3f,p:vec3f,uv:vec2f)->vec3f{
 let t=workerTime();
 if(kind==40){
   let drain=fract(abs(p.z)*4.-t*1.45);
   return base*(.37+.63*(1.-u.weather.x))+vec3f(.15,.28,.41)*u.weather.x*smoothstep(.71,.98,drain);
 }
 if(kind>=41 && kind<=44){
   let bias=u.wards[kind-41];
   let emergency=vec3f(.89,.24,.064)*(.88+.12*cos(1.7*t));
   return mix(base*(.87+.38*max(0.,bias)),emergency,max(0.,-bias));
 }
 if(kind==49){
   let streak=.42*sin(15.*p.z+t*5.)+.27*cos(8.*p.x-4.*t)+.31*cos(22.*p.x-9.*p.z+6.*t);
   return mix(base,vec3f(1.,.95,.55),smoothstep(.04,.89,streak))*(.83+.16*u.wards.x);
 }
 if(kind==52){
   let pressure=fract(p.y*.91+1.27*t);
   return mix(vec3f(.023,.31,.56),base,smoothstep(.52,.78,pressure))*(.92+.24*u.wards.y);
 }
 if(kind==53){
   let vein=sin(p.y*.21+p.x*.051-t*1.62);
   return base*(.81+.50*u.weather.w+.22*vein);
 }
 let impact=sin(t*2.8);
 return mix(base,vec3f(.96,.92,.88),smoothstep(.93,.998,impact)*(1.-u.fx.x));
}
`;
