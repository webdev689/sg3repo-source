// The surface and the mesh use the very same sphere, in units of the distance to its centre.
export const ORBIT = {
  radius: 0.967,
  tilt: 0.208,
  spin: 0.0008,
  pitch: { raum: 0.45, nacre: -0.123, other: 0.085 },
} as const;

/** The latest account report, interpreted at the berth. The terrain doesn't require a live model. */
export interface WindowWar {
  readonly planet: string;
  readonly hour: number;
  readonly elapsed: number;
  readonly steady: boolean;
  readonly present: boolean;
  readonly firing: boolean;
  readonly regions: readonly number[];
}

export type Impact = readonly [number, number, number, number];
export interface WindowStrike {
  /** Unit normals and wave radii, newest first. A negative radius has yet to strike. */
  hits: readonly [Impact, Impact, Impact];
  scale: number;
  width: number;
  flash: number;
  force: number;
  mesh?: {
    data: Float32Array;
    count: number;
    specs: readonly { mode: number; off: number; len: number }[];
  };
}

export const BRIDGE_AXIS = /* wgsl */ `
const windowCenter = vec3f(0., -cos(${ORBIT.tilt}), -sin(${ORBIT.tilt}));
const windowRadius = ${ORBIT.radius};

// The same nearest-site rule as the chart, in surface coordinates. Pressure at the
// edge of two regions blends through the rock without drawing borders on the land.
var<private> territory: array<vec4f,7>;
fn progressAt(ground:vec3f, ridge:f32) -> f32 {
  let count = i32(camera.growth[1].w);
  var best = vec2f(-2.);
  var weight = vec2f(0.);
  for (var i=0; i<count; i++) {
    let score = dot(ground,territory[i].xyz);
    let hold = territory[i].w;
    if (score > best.x) {
      best = vec2f(score,best.x);
      weight = vec2f(hold,weight.x);
    } else if (score > best.y) {
      best.y = score;
      weight.y = hold;
    }
  }
  let seam = smoothstep(.0,.038,best.x - best.y + .016 * (ridge - .46));
  return mix(.5 * (weight.x + weight.y),weight.x,seam);
}

struct Change {
  land: vec3f,
  light: vec3f,
  open: f32,
}

// The three recent impacts are transient. Older crystal is read from the war,
// so the same occupied coastline survives the Axis leaving and the ship returning.
fn changedGround(world:i32, rgb: vec3f, normal: vec3f, body: Spot, relief: f32, ridge: f32, broad:f32, day: f32, span: f32) -> Change {
  let hit = camera.hits;
  let dist = vec3f(length(normal - hit[0].xyz), length(normal - hit[1].xyz), length(normal - hit[2].xyz));
  let wave = hit[0].w;
  let far = min(dist.x,min(dist.y,dist.z)) > .085;
  // Unit directions keep all the growth continuous over the longitude seam.
  let lon = body.at.x * orbTau + orbOffset(world);
  let lat = body.at.y * orbTau;
  let ground = vec3f(sin(lon)*cos(lat),sin(lat),cos(lon)*cos(lat));
  let progress = progressAt(ground,ridge);
  if (far && progress <= 0.) {return Change(rgb,vec3f(0.),0.);}

  // Broad growth follows the relief. Thin branches split between planar crystal faces.
  let rock = ground * 91.;
  let warp = sin(rock.yzx + .61*sin(1.82*rock.zxy));
  let branch = abs(sin(rock*1.68 + rock.zxy*.94 + warp*1.64 + (broad-.43)*4.));
  let cord = min(branch.x,min(branch.y,branch.z));
  let vein = 1.-smoothstep(.016,.20+span*65.,cord);
  let plate = abs(fract(rock * 2.74 + rock.zxy*1.42 + warp*.34 + (relief-.43)*.52)-.5);
  let facets = floor(max(plate.x,max(plate.y,plate.z))*12.)/6.;
  let cracks = 1.-smoothstep(.01,.087+span*58.,abs(plate.y-plate.z));
  let trunk = (warp.x + warp.z + .64*warp.y) * .104 + (broad-.43)*.66;
  let reach = progress * 1.09 - .69 + trunk + vein*.19 + (relief-.43)*.36;
  let rooted = smoothstep(.0,.13,reach) * smoothstep(.0,.2,progress);
  let radii = vec3f(wave, hit[1].w, hit[2].w);
  let fade = vec3f(1.) - smoothstep(vec3f(.35), vec3f(.52), radii);
  let limit = .022 + (relief - .42) * .019 + trunk*.028 + .006 * vein;
  let growth = min(.84 * radii, vec3f(limit));
  let affected = smoothstep(vec3f(0.), vec3f(max(.0025, span)), growth - dist) * fade;
  let recent = max(affected.x, max(affected.y, affected.z));
  let cover = max(recent,rooted);
  let hot = affected.x * (1. - smoothstep(.022, .073, wave));
  // Large plates catch the day differently from bare rock. Hot cuts cool
  // to dark red tissue around ridges of violet crystal.
  let plates = abs(fract(ground * 19. + .19*warp + .21*rock.yzx*.11)-.5);
  let band = floor(7. * max(plates.x,max(plates.y,plates.z))) / 3.;
  let mineral = smoothstep(-.05,.25,trunk + (ridge-.43)*.38);
  let lit = facets * facets * (.38+.62*band);
  let skin = mix(vec3f(.52,.039,.113),vec3f(.42,.14,.38),mineral);
  let crystal = mix(vec3f(.034,.008,.049),skin,lit) * (.49+.56*day);
  let bevel = smoothstep(.448,.49,plates.x)*smoothstep(.15,.5,plates.y);
  let tissue = crystal + vein * vec3f(.24,.018,.032) + cracks*vec3f(.08,.026,.051)
                  + bevel * mineral * vec3f(.45,.19,.22);
  let changed = mix(rgb,tissue + rgb*(.085 + .12*ridge),.98*cover);
  let flecks = (.24*cracks + .56*vein) * vec3f(1.,.25,.058);
  let seams = flecks * cover * (.14+.59*hot+.16*(1.-day)) + hot*vec3f(.34,.052,.015);

  // A compressed leading rim, a shadow and a fainter second front. The passing
  // shock pushes cloud cover back briefly, then the atmosphere closes over it.
  let activeWave = smoothstep(.0,.0025,wave) * (1. - smoothstep(.042,.075,wave));
  let offset = dist.x - wave;
  let edge = max(.00049,span);
  let bright = 1. - smoothstep(0.,edge * 1.63,abs(offset));
  let ember = 1. - smoothstep(0.,edge * 1.21,abs(offset + .0037 + .0011*trunk));
  let rim = exp2(-abs(offset)/.0024);
  let shadow = exp2(-abs(offset + .0019)/.00135);
  let light = vec3f(1.,.87,.51)*bright + vec3f(1.,.21,.055)*(rim*.87 + ember*.48);
  let core = exp2(-dist.x/.004) * camera.strike.w * vec3f(1.5,.51,.12);
  let breach = activeWave * (1.-smoothstep(-.013,.003,offset)) * smoothstep(-.048,-.01,offset);
  return Change(changed * (1.-.82*shadow*activeWave),light*activeWave+core+seams,.85*max(breach,hot));
}

// At the instant the needle changes places, the previous column of light
// is still dying. Its base follows the old strike over the moving ground.
fn departingLight(ray: vec3f) -> vec3f {
  if (camera.strike.x <= 0. || camera.strike.y >= 1. || camera.hits[0].w >= 0.) { return vec3f(0.); }
  let up = camera.hits[1].xyz;
  let foot = windowCenter + windowRadius * up;
  let east = normalize(cross(foot, up));
  if(dot(ray,foot)<=0.) {return vec3f(0.);}
  let offset = abs(dot(ray,east));
  let height = dot(ray,up) - dot(normalize(foot),up);
  let strength = (1.-camera.strike.y) * (1.-camera.strike.y);
  let lengthwise = smoothstep(.035,.21,height) * (1.-smoothstep(.40,.61,height));
  let core = exp2(-offset/max(.0018,raySpan)) * .0018/max(.0018,raySpan);
  let glow = exp2(-offset/.023);
  return strength * lengthwise * (vec3f(1.2,.68,.31)*core + vec3f(.44,.051,.07)*glow);
}

override softLight: bool = false;

struct Needle {
  @builtin(position) at: vec4f,
  @location(0) rgb: vec3f,
  @location(1) uv: vec2f,
  @location(2) local: vec3f,
}

// Orient the field model on the normal at exactly the place the shock starts.
// The observer is at the origin of the sky. Turning changes the view, walking
// changes which pane it is seen through. Keep the final depth band for its facets.
@vertex fn needleVertex(@location(0) local:vec3f, @location(1) rgb:vec3f, @location(2) uv:vec2f) -> Needle {
  let up = camera.hits[0].xyz;
  let east = normalize(cross(up,vec3f(0.,0.,1.)));
  let south = cross(east,up);
  let across = max(select(0.,.18,softLight),camera.strike.y) * (east * local.x + south * local.z);
  let foot = windowCenter + windowRadius * up;
  let point = foot + camera.strike.x * (across + up * local.y);
  let z = dot(point,camera.forward.xyz);
  let xy = vec2f(dot(point,camera.right.xyz),-dot(point,camera.up.xyz)) * camera.focal.xy;
  // Soft light spills over the crystal yet stays behind hulls and window posts.
  let depth = z * select(.99968 + .00030 * saturate(length(point) / .23), .99964, softLight);
  return Needle(vec4f(xy, depth, z), rgb, uv,local);
}

@fragment fn needleColor(input:Needle) -> Output {
  let seam = select(0.,1.,input.uv.x == 2.);
  let normal = cross(dpdx(input.local),dpdy(input.local));
  let glint = abs(dot(normal,vec3f(-.74,.51,-.43))) * inverseSqrt(max(1.e-7,dot(normal,normal)));
  let warm = vec3f(.29,.085,.035) * glint * glint;
  let ember = vec3f(1.,.26,.09) * camera.strike.z * .27;
  let rgb = input.rgb * (1.35 + seam * .5) + warm + vec3f(.026,.009,.018) + ember*.45;
  return Output(vec4f(rgb,1.),vec4f(rgb * seam + ember * glint,1.));
}

@fragment fn needleGlow(input:Needle) -> Output {
  let off = 2. * input.uv - 1.;
  let intensity = max(0., 1. - length(off));
  let light = input.rgb * intensity * intensity * intensity * .54;
  return Output(vec4f(light,0.),vec4f(light,0.));
}
`;
