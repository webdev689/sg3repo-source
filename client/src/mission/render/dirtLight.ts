// How the sun lights the ruts and stones of a dirt road. Its sheet is a carriageway with a torn verge to each side, and
// on the right half the relief of the same: red its slope across, green along, blue where water gathers.

/** The sheet's pixels: across the carriageway, across a verge, across one half of the sheet, and along. */
export const dirtLane = 128,
  dirtVerge = 32,
  dirtColumns = dirtLane + 2 * dirtVerge,
  dirtRows = 2048;

/** `dirtAt`: where on the sheet a road's own place lies, 0 to 1 across its carriageway. `bumpsAt`: the way the ground
 *  faces by the `relief` read there, and how much water stands on it, `dx` and `dy` the steps on the sheet and
 *  `toRight` and `toBelow` those over the ground to the next screen pixels. `dirtLight`: `col` as the sun lights it.
 *  The relief's smaller copies are flat, so what is finer than a screen pixel lies still. */
export const DIRT_LIGHT = /* wgsl */ `
fn dirtAt(uv:vec2f)->vec2f{return vec2f((uv.x*${dirtLane}.+${dirtVerge}.)/${2 * dirtColumns}.,uv.y);}
fn bumpsAt(relief:vec3f,dx:vec2f,dy:vec2f,toRight:vec3f,toBelow:vec3f,up:vec3f)->vec4f{
  let turn=sign(dx.x*dy.y-dx.y*dy.x);
  let across=normalize((toRight*dy.y-toBelow*dx.y)*turn+vec3f(.0000001,0.,0.));
  let along=normalize((toBelow*dx.x-toRight*dy.x)*turn+vec3f(0.,0.,.0000001));
  let slope=(relief.xy*255.-128.)/127.;
  return vec4f(normalize(up-across*slope.x-along*slope.y),smoothstep(.8,.96,relief.z));
}
fn dirtLight(col:vec3f,bumps:vec4f,up:vec3f,view:vec3f,sun:f32,front:f32)->vec3f{
  let star=fieldSun();
  let turned=(dot(bumps.xyz,star)-dot(up,star))/max(.35,star.y);
  var result=col*clamp(1.+turned*.8*sun*(1.-.7*front),.52,1.38);
  // Standing water shows the sky at any time.
  let light=reflect(view,up);
  let sky=mix(frame.haze,frame.zenith,saturate(light.y*1.6));
  let glance=1.-saturate(abs(dot(view,up)));
  result=mix(result,sky,bumps.w*(.16+.6*glance*glance));
  return result+sky*bumps.w*sun*smoothstep(.97,.999,dot(light,star))*(1.-front);
}`;
