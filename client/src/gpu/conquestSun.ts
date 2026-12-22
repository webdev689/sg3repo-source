// The system star. A snapped photosphere and twelve updates a second keep the scale of the art
// while the resolution of the orbit lines and labels remains independent.
export const SUN = `
const sunSpectra = array<u32, 30>(
  0x812326u, 0xb53018u, 0xe94310u, 0xfc6b14u, 0xff8e17u, 0xffb735u, 0xffd761u, 0xffe894u, 0xfff7c1u, 0xffffedu,
  0x182465u, 0x234ea0u, 0x2077cfu, 0x3899e4u, 0x41bfffu, 0x67d5ffu, 0x93eaffu, 0xbff4ffu, 0xe1fcffu, 0xf6ffffu,
  0x721729u, 0xab1d25u, 0xda1d16u, 0xf73b17u, 0xff5426u, 0xff7133u, 0xff9653u, 0xffbd7bu, 0xffd79fu, 0xffead1u
);

fn sunGrain(cell: vec2i) -> f32 {
  var h = bitcast<u32>(cell.x) * 0x9e3779b9u + bitcast<u32>(cell.y) * 0x7f4a7c15u;
  h = (h ^ (h >> 16u)) * 0x7feb352du;
  h = (h ^ (h >> 15u)) * 0x846ca68bu;
  return f32(h ^ (h >> 16u)) / 4294967296.0;
}

fn sunNoise(pos: vec2f) -> f32 {
  let ij = vec2i(floor(pos));
  let q = smoothstep(vec2f(0.0), vec2f(1.0), fract(pos));
  let upper = mix(sunGrain(ij), sunGrain(ij + vec2i(1,0)), q.x);
  let lower = mix(sunGrain(ij + vec2i(0,1)), sunGrain(ij + vec2i(1,1)), q.x);
  return mix(upper, lower, q.y);
}

fn sunFlow(pos: vec2f) -> f32 {
  let octave = mat2x2f(1.67, 1.24, -1.24, 1.67);
  let finer = octave * pos + vec2f(11.0, -25.0);
  return 0.57 * sunNoise(pos) + 0.28 * sunNoise(finer) + 0.15 * sunNoise(octave * finer + vec2f(19.0, 22.0));
}

fn sunBell(x: f32) -> f32 {
  return exp(-x * x);
}

fn drawSun(uv: vec2f, info: vec4f) -> vec4f {
  let radius = clamp(round(info.y * 0.5), 6.0, 50.0);
  let pos = round(uv * radius) / radius;
  let h = length(pos);
  let t = floor(info.z * 12.0) / 12.0;
  let drift = t * 0.1;
  var heat: f32;
  var opacity = 1.0;
  if h <= 1.0 {
    let depth = sqrt(1.0 - h*h);
    let flow = pos * (1.22 - depth * 0.24) - vec2f(0.28 * drift, 0.0);
    let granules = sunFlow(7.0 * flow + vec2f(drift, -0.56 * drift));
    let detail = sunFlow(24.0 * flow + vec2f(3.0, 1.7) * granules + vec2f(1.2, -0.69) * drift);
    let cells = smoothstep(0.23, 0.79, mix(granules, detail, 0.53));
    let lace = sunBell((mix(granules, detail, 0.58) - 0.61) * 18.0);
    let edge = sunBell((h - 0.985) * radius * 0.68);
    heat = 0.098 + depth * 0.43 + 0.51 * cells + 0.078 * lace + 0.27 * edge;
  } else {
    let angle = atan2(pos.y, pos.x);
    let z = h - 1.0;
    let flow = sunFlow(pos * 7.5 + vec2f(drift, -drift));
    let tufts = 0.92 + 0.23*sin(angle*11.0+t*0.5) + 0.21*cos(angle*35.0-t*0.78) + 0.14*cos(angle*68.0+t);
    let veil = exp(-z * (7.0 + 4.0 * flow)) * (0.45 + 1.55 * flow) * tufts;
    let breath = sin(t * 0.64);
    let bend = 0.026 * cos(t * 0.88);
    let arch1 = length(pos + vec2f(0.49, 0.92 + 0.028 * breath));
    let arch2 = length(pos + vec2f(-0.93 + bend, -0.4));
    let arch3 = length(pos + vec2f(0.86, -0.54 + bend));
    let arches = sunBell((arch1-0.245)*radius*1.12) + 0.93*sunBell((arch2-0.173)*radius*1.34)
                   + 0.72*sunBell((arch3-0.119)*radius*1.54);
    let flux = arches * smoothstep(4.0,16.0,radius) * (0.65 + 0.52 * flow) * (0.83 + 0.13 * breath);
    let light = (0.86*veil + 0.88*flux) * (1.0 - smoothstep(0.33,0.45,z));
    heat = min(light * 0.52, 0.8);
    opacity = min(light * 1.48, 1.0);
  }
  let rgb = sunSpectra[min(2u, u32(info.x)) * 10u + min(9u, u32(heat * 10.0))];
  return vec4f(vec3f(f32(rgb >> 16u), f32((rgb >> 8u) & 255u), f32(rgb & 255u)) / 255.0, opacity);
}
`;
