// One star field for the Keel and the ground beneath it. The caller sets raySpan to
// the angular footprint of one pixel before looking up any distant points of light.
export const SKY_RANDOM = /* wgsl */ `fn orbRandom(cell: vec2f) -> vec3f {
  var p = fract(cell.xyx * vec3f(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}`;

export const SKY_STARS = /* wgsl */ `fn orbStars(ray: vec3f, scale: f32, time: f32) -> vec3f {
  let axis = abs(ray);
  var face = ray;
  if (axis.y > max(axis.x, axis.z)) { face = ray.xzy; }
  if (axis.x > max(axis.y, axis.z)) { face = ray.zyx; }
  let uv = face.xy / face.z * scale;
  let span = raySpan * scale / abs(face.z);
  let seed = orbRandom(floor(uv) + floor(scale) * vec2f(7, face.z / abs(face.z)));
  let d = abs(fract(uv) - 0.25 - 0.5 * seed.xy);
  let rare = max(0.0, 20.0 * seed.z - 19.0);
  let width = (0.00095 + 0.00092 * rare) * scale;
  let disc = max(width, 1.1 * span);
  let core = max(0.0, 1.0 - dot(d, d) / (disc * disc)) * width / disc;
  let halo = exp2(-9.0 * length(d));
  let beam = max(0.0214, span);
  let spikes = max(0.0, 1.0 - min(d.x, d.y) / beam) * halo * 0.0214 / beam;
  let light = core + rare * (0.34 * halo + 1.6 * spikes);
  let tint = mix(vec3f(0.54, 0.78, 1.0), vec3f(1.0, 0.81, 0.65), seed.x);
  let brightness = 0.72 + 0.22 * sin(time * 1.1 + seed.y * 71.0);
  return light * tint * brightness * smoothstep(0.65, 1.0, seed.z);
}`;
