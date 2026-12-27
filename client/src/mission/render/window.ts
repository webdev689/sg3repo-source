// Optional observation surface on a regular tiled wall. Its texture stays resident as the
// eye moves. Only the virtual plane is distant. The real pane still writes local depth.
export const WINDOW = /* wgsl */ `
fn outsideAt(uv:vec2f,way:vec3f,descriptor:vec3f) -> vec2f {
  let right=descriptor.yz;
  let forward=max(.05,abs(dot(way.xz,vec2f(right.y,-right.x))));
  let across=vec2f(dot(way.xz,right),-way.y);
  let depth=-descriptor.x;
  // Continue each ray past the pane. The landscape stands at its own depth while the rim
  // stays on the wall. Roll, vertical movement and optics use the same projection.
  let offset=(uv+across*(depth/forward))*vec2f(.475,1.425)/(depth+10.);
  let rim=max(abs(offset)-.31,vec2f(0.));
  return .5+sign(offset)*(min(abs(offset),vec2f(.31))+.189*rim/(.189+rim));
}

fn windowLight(source:vec3f,coords:vec2f,incidence:f32) -> vec3f {
  // At a grazing angle the compressed margin could stretch a single bright star across
  // the whole pane. Dissolve fine details into their own local average near the edge.
  let margin=abs(coords-.5);
  let edge=smoothstep(.342,.433,max(margin.x,margin.y));
  var colour=source;
  if(edge>0.){
    let veil=textureSampleLevel(tex,blended,coords,3.2).rgb;
    colour=mix(colour,veil,edge);
  }
  let graze=1.-saturate(incidence);
  return mix(colour,vec3f(.32,.45,.51),.018+.28*graze*graze);
}
`;
