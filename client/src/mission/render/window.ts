// Optional observation surface on a regular tiled wall. Its texture stays resident as the
// eye moves. Only the virtual plane is distant. The real pane still writes local depth.
export const WINDOW = /* wgsl */ `
// Project fragments back onto the actual opening. way.xy is the horizontal
// tangent. way.zw is the offset per metre into the room. A negative post
// coordinate marks a steeper station mullion.
fn transmission(x:f32,h:f32,halfWidth:f32,post:f32,blur:f32)->f32 {
  // The open span has no mullions. Its three horizontal safety rails cast
  // narrow shadows when the sun is low. Soften them with the same footprint.
  if(post==0.){
    let rail=min(abs(h-1.12)-.076,min(abs(h-.76),abs(h-.33))-.044);
    let width=halfWidth-.16-abs(x);
    let strip=smoothstep(-blur,blur,min(min(h,9.3-h),width));
    return strip*(1.-(1.-smoothstep(-blur,blur,rail))*min(1.,.12/blur));
  }
  // Passage lights have a lower header and a shorter outer return.
  let narrow=halfWidth<5.;
  let sill=select(1.05,1.02,narrow);
  let rim=select(5.64,4.66,narrow);
  let y=clamp((h-sill)/(rim-sill),0.,1.);
  let bar=abs(post)-select(select(.48,.91,post<0.),post*.28,narrow)*y;
  let edge=min(min(h-sill-.11,rim-.12-h),halfWidth-.18-abs(x));
  let corners=halfWidth-abs(x)+min(h-sill,rim-h)*1.36-select(1.51,.72,narrow);
  let light=smoothstep(-blur,blur,min(edge,corners));
  let shadow=1.-smoothstep(.13-blur,.13+blur,abs(abs(x)-bar));
  return light*(1.-shadow*min(1.,.22/blur));
}
fn admitted(world:vec3f,eye:vec3f,normal:vec3f,grain:f32,span:f32,bay:vec4f,way:vec4f,tint:vec4f)->vec3f{
  if(bay.w<=0.){return vec3f(0.);}
  let at=world-bay.xyz;
  let inward=vec2f(-way.y,way.x);
  let v=dot(at.xz,inward);
  let u=dot(at.xz,way.xy);
  if(v<.03 || v>10. || abs(u)>bay.w+2.6 || at.y < -.09 || at.y>5.65){return vec3f(0.);}
  let blur=min(.55,.025+.025*v+.55*span);
  let shaft=transmission(u+v*way.z,at.y+v*way.w,bay.w,tint.w,blur);
  let incidence=dot(normal.xz,way.xy*way.z-inward)+normal.y*way.w;
  let diffuse=shaft*saturate(incidence*1.15)*(.58+.68*grain);
  // The damp floor also catches a broken reflection on the way towards the pane.
  let ray=eye-world;
  let reach=dot(ray.xz,inward);
  var glint=0.;
  if(normal.y>.95 && reach>.1 && at.y<.18){
    let s=v/reach;
    let mirror=transmission(u-s*dot(ray.xz,way.xy),s*ray.y,bay.w,tint.w,blur+.32);
    glint=mirror*smoothstep(.27,.78,grain)*.63;
  }
  let limit=select(10.,6.16,bay.w<5.);
  let edge=select(2.6,1.38,bay.w<5.);
  let fade=(1.-smoothstep(limit*.5,limit,v))*(1.-smoothstep(bay.w+edge*.38,bay.w+edge,abs(u)));
  return tint.rgb*(glint+diffuse)*fade*(1.-smoothstep(21.,32.,distance(eye,bay.xyz)));
}
fn outsideAt(uv:vec2f,way:vec3f,descriptor:vec3f) -> vec2f {
  // Orbital glass looks out in world space. A star stays at the same bearing through
  // the next pane. Close antennae and the sill still have their ordinary parallax.
  if (descriptor.x < -90.) {
    let ray=normalize(way);
    return vec2f(.5+atan2(ray.x,-ray.z)*.159154943,.5-asin(clamp(ray.y,-1.,1.))*.318309886);
  }
  let right=descriptor.yz;
  let forward=max(.05,abs(dot(way.xz,vec2f(right.y,-right.x))));
  let across=vec2f(dot(way.xz,right),-way.y);
  let depth=-descriptor.x;
  // Continue each ray past the pane. The landscape stands at its own depth while the rim
  // stays on the wall. Roll, vertical movement and optics use the same projection.
  var offset=(uv+across*(depth/forward))*vec2f(.475,1.425)/(depth+10.);
  if (depth>20.) {
    // On the surface the mountains and distant sky share one bearing, independent of
    // the observer's position. Match the 352 px lens and 200 px skyline of the painting.
    offset=(vec2f(0.,40.)+across*(352./forward))/vec2f(960.,320.);
  }
  let rim=max(abs(offset)-.31,vec2f(0.));
  return .5+sign(offset)*(min(abs(offset),vec2f(.31))+.189*rim/(.189+rim));
}

fn windowLight(source:vec3f,coords:vec2f,incidence:f32,orbit:bool) -> vec3f {
  // At a grazing angle the compressed margin could stretch a single bright star across
  // the whole pane. Dissolve fine details into their own local average near the edge.
  let margin=abs(coords-.5);
  let edge=smoothstep(.342,.433,max(margin.x,margin.y));
  var colour=source;
  if(orbit){
    // A soft moving terminator on the curved surface. Longitude is cyclic.
    // City lights and points above the limb keep their own emission.
    let phase=(frame.skyTime-146.)*.034906585;
    let shadow=smoothstep(.46,.90,cos(phase));
    let fall=coords.y-.465+.023*cos(coords.x*12.56637);
    let band=.086*sin(phase*2.+coords.x*6.28318);
    let umbra=smoothstep(-.09,.03,fall+band+.17*shadow)*shadow;
    let lamp=smoothstep(.11,.49,source.r-source.b)*smoothstep(.34,.91,source.r);
    colour*=mix(vec3f(1.),vec3f(.18,.26,.44),umbra*(1.-lamp));
  }
  if(!orbit && edge>0.){
    let veil=textureSampleLevel(tex,blended,coords,3.2).rgb;
    colour=mix(colour,veil,edge);
  }
  let graze=1.-saturate(incidence);
  return mix(colour,vec3f(.32,.45,.51),.018+.28*graze*graze);
}
`;
