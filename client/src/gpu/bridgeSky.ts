// The Conquest WebGPU 2.1 window shader, using the same terrain, lamp and
// cloud tiles as the chart. The local catalog supplies the star and satellites.
// The Keel only uses the orbital view, so transit and territory ink stay out.
export const BRIDGE_SKY = /* wgsl */ `
@group(0) @binding(2) var worldMaps: texture_2d<f32>;

fn planetMeta(world: i32, index: i32) -> vec3f {
  return textureLoad(worldMaps, vec2i(256 + index, 2048 + world), 0).rgb;
}

fn planetTexel(world: i32, xy: vec2i) -> vec4f {
  // Longitude wraps within the tile, latitude clamps at its poles.
  let local = vec2i(xy.x & 511, clamp(xy.y, 0, 255));
  let location = local + vec2i((world % 6) * 512, (world / 6) * 256);
  let tile = world / 3;
  let lamps = local + vec2i((tile % 6) * 512, 1536 + (tile / 6) * 256);
  return vec4f(textureLoad(worldMaps, location, 0).rgb, textureLoad(worldMaps, lamps, 0)[world % 3]);
}

fn planetMaterial(world: i32, longitude: f32, latitude: f32) -> vec4f {
  let coord = vec2f(longitude, latitude) * vec2f(512.0, 256.0) - 0.5;
  let tile = vec2i(floor(coord));
  let blend = fract(coord);
  let top = mix(planetTexel(world, tile), planetTexel(world, tile + vec2i(1, 0)), blend.x);
  let bottom = mix(planetTexel(world, tile + vec2i(0, 1)), planetTexel(world, tile + vec2i(1, 1)), blend.x);
  return mix(top, bottom, blend.y);
}

fn planetBand(radius: f32) -> f32 {
  if (radius < 1.21 || radius > 1.815) { return 0.0; }
  if (radius < 1.367) { return 0.12 + 0.22 * smoothstep(1.21, 1.367, radius); }
  if (radius < 1.558) { return select(0.90, 0.46, radius > 1.49 && radius < 1.51); }
  if (radius < 1.612) { return 0.0; }
  if (radius < 1.737) { return select(0.86, 0.65, radius > 1.63 && radius < 1.70); }
  return select(0.0, 0.54, radius > 1.772 && radius < 1.806);
}

@group(0) @binding(3) var skySampler: sampler;
const orbTau = 6.28318530718;

fn orbRandom(cell: vec2f) -> vec3f {
  var p = fract(cell.xyx * vec3f(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

fn orbSample(pixel: vec2f) -> vec3f {
  return textureSampleLevel(worldMaps, skySampler, pixel / vec2f(textureDimensions(worldMaps)), 0.0).rgb;
}

// The ice atlas is a ridged fractal height field. Reuse its red channel as
// erosion detail. Reflect the edges inside the tile to keep filtering local.
fn orbField(point: vec2f) -> f32 {
  let uv = abs(fract(point / vec2f(1000, 320)) * 2.0 - 1.0);
  return orbSample(vec2f(518, 48) + uv * vec2f(500, 160)).r;
}

fn orbStars(ray: vec3f, scale: f32, time: f32) -> vec3f {
  let axis = abs(ray);
  var face = ray;
  if (axis.y > max(axis.x, axis.z)) { face = ray.xzy; }
  if (axis.x > max(axis.y, axis.z)) { face = ray.zyx; }
  let uv = face.xy / face.z * scale;
  let seed = orbRandom(floor(uv) + floor(scale) * vec2f(7, face.z / abs(face.z)));
  let d = abs(fract(uv) - 0.25 - 0.5 * seed.xy);
  let rare = max(0.0, 20.0 * seed.z - 19.0);
  let width = (0.00095 + 0.00092 * rare) * scale;
  let core = max(0.0, 1.0 - dot(d, d) / (width * width));
  let halo = exp2(-9.0 * length(d));
  let spikes = exp2(-135.0 * min(d.x, d.y)) * halo;
  let light = core + rare * (0.34 * halo + 1.6 * spikes);
  let tint = mix(vec3f(0.54, 0.78, 1.0), vec3f(1.0, 0.81, 0.65), seed.x);
  let brightness = 0.72 + 0.22 * sin(time * 1.1 + seed.y * 71.0);
  return light * tint * brightness * smoothstep(0.65, 1.0, seed.z);
}

fn orbSpace(ray: vec3f, time: f32) -> vec3f {
  let uv = vec2f(ray.x + ray.z * 0.42, ray.y - ray.z * 0.25);
  let clouds = orbField(uv * 119.0 + 61.0);
  let dust = orbField(uv.yx * 387.0 + vec2f(121, 38));
  let latitude = dot(ray, vec3f(-0.36, 0.92, 0.14));
  let filament = abs(latitude + 0.18 * (clouds - 0.51) + 0.05 * (dust - 0.45));
  let disc = exp2(-5.0 * filament);
  let blue = vec3f(0.055, 0.13, 0.23);
  let red = vec3f(0.26, 0.09, 0.15);
  let nebula = mix(blue, red, smoothstep(-0.2, 0.35, ray.x - latitude));
  let glow = 0.25 + 0.64 * clouds + 0.41 * dust;
  let gas = nebula * disc * glow * (0.95 - 0.56 * exp2(-38.0 * filament));
  let stars = orbStars(ray, 46.0, time) + orbStars(ray.zxy, 17.0, time) * 1.6;
  return vec3f(0.011, 0.025, 0.063) + gas + stars * (0.82 + 0.46 * disc);
}

// One planetary rotation is one horizontal unit. Keeping the high-frequency
// layers in this frame avoids stretching the ground at the sides of a globe.
fn orbBody(n: vec3f, world: i32, spin: f32) -> vec2f {
  let pitch = select(select(0.085, -0.123, world == 5), 0.45, world == 0);
  let up = n.y * cos(pitch) - n.z * sin(pitch);
  let south = n.z * cos(pitch) + n.y * sin(pitch);
  let axis = select(0.0, orbTau * 0.5, up < 0.0);
  let longitude = select(atan2(n.x, up), axis, n.x == 0.0);
  let latitude = asin(clamp(south, -1.0, 1.0));
  return vec2f(fract(0.5 + (longitude + spin) / orbTau) - 0.5, latitude / orbTau);
}

fn orbMaterial(body: vec2f, world: i32, displacement: vec2f) -> vec4f {
  // Start over Raum's rift coast and Nacre's archipelago.
  let offset = select(select(0.0, 0.79, world == 0), -1.53, world == 5);
  let coord = vec2f(0.5 + body.x + offset / orbTau, 0.5 + 2.0 * body.y) + displacement;
  let pixel = vec2f(fract(coord.x), saturate(coord.y)) * vec2f(512, 256);
  if (pixel.x < 0.5 || pixel.x > 511.5) { return planetMaterial(world, fract(coord.x), coord.y); }
  let local = vec2f(pixel.x, clamp(pixel.y, 0.5, 255.5));
  let albedo = local + vec2f(f32(world % 6) * 512.0, f32(world / 6) * 256.0);
  let layer = world / 3;
  let lamps = local + vec2f(f32(layer % 6) * 512.0, 1536.0 + f32(layer / 6) * 256.0);
  return vec4f(orbSample(albedo), orbSample(lamps)[world % 3]);
}

fn orbDistricts(p: vec2f, density: f32) -> f32 {
  let seed = orbRandom(p);
  let grid = fract(p * 0.125);
  let road = min(grid.x, grid.y) < 0.052;
  let core = smoothstep(0.54, 0.74, density);
  let lamp = smoothstep(0.93 - 0.31 * core, 1.0, seed.r);
  return core * (lamp + select(0.0, 0.21, road) + 0.13 * core);
}

fn orbWeather(uv: vec2f, amount: f32, seed: f32, time: f32, day: f32, detail: f32) -> vec4f {
  let drift = fract(uv.x + time * 0.00004 + 0.49) - 0.5;
  let storm = vec2f(drift, uv.y + 0.01 * seed) * orbTau;
  let angle = 4.2 * exp2(-mix(12.0, 31.0, detail) * length(storm));
  let twisted = vec2f(storm.x * cos(angle) - storm.y * sin(angle),
                      storm.x * sin(angle) + storm.y * cos(angle));
  let p = floor(twisted * (51200.0 / orbTau)) * (3000.0 / 51200.0);
  let cells = orbField(p + vec2f(235, 93));
  let wisps = orbField(p.yx * 3.84 - vec2f(356, 127));
  let edge = orbField(p * (35.0 / 3.0));
  let shadow = orbField(p + vec2f(235.5, 93.78));
  // At high altitude blend out the subpixel wisps into large weather fronts.
  var top = cells * 0.53 + wisps * 0.31 + edge * 0.16;
  if (detail < 1.0) {
    let broad = orbField(twisted * (1000.0 / orbTau) + vec2f(301, 77));
    top = mix(0.76 * broad + 0.24 * cells, top, detail);
  }
  let threshold = 0.59 - 0.12 * amount;
  let cover = smoothstep(threshold, threshold + 0.12, top);
  let relief = round(saturate(0.5 + detail * ((cells - shadow) * 1.42 + 0.61 * (edge - 0.48))) * 5.0) * 0.2;
  let diffuse = vec3f(0.145, 0.217, 0.36) + vec3f(0.85, 0.79, 0.67) * day;
  let ice = mix(diffuse * vec3f(0.59, 0.72, 0.83), diffuse + 0.17, relief);
  return vec4f(ice, cover * min(0.96, 0.25 + amount));
}

fn orbGround(ray: vec3f, center: vec3f, radius: f32, distance: f32, world: i32,
             time: f32, spin: f32, sun: f32, tint: vec3f, ringAxis: vec3f, ring: f32, orbLight: vec3f) -> vec3f {
  let normal = (ray * distance - center) / radius;
  let body = orbBody(normal, world, spin);
  let weather = planetMeta(world, 2);
  let properties = planetMeta(world, 3);
  let detail = 1.0 - smoothstep(0.15, 0.9, distance / radius);
  // Each octave wraps an integer number of times around the longitude.
  let cell = floor(body * 51200.0);
  let grain = cell / 51200.0 + vec2f(0.043, 0.0);
  let relief = orbField(grain * 11000.0);
  let ridge = orbField(grain * 11000.0 - vec2f(0.47, 0.63));
  let broad = orbField(grain.yx * 2560.0 + weather.g * 315.0);
  let warp = vec2f(broad - 0.43, orbField(grain * 3000.0) - 0.43) + (relief - 0.43) * 0.38;
  let terrain = orbMaterial(body, world, warp * vec2f(0.006, 0.012) * (0.26 + 0.74 * detail));
  let district = world == 0 && abs(body.x + 0.79 / orbTau) < 0.06 &&
                   abs(body.y - 0.0775) < 0.04 && terrain.g > 0.41 * terrain.r;
  let ocean = world == 0 || properties.g > 0.5;
  let sea = select(0.0, smoothstep(0.045, 0.15, terrain.b - terrain.r), ocean);
  let incidence = dot(normal, orbLight);
  var shadow = 1.0;
  if (ring > 0.5 && abs(dot(orbLight, ringAxis)) > 0.0001) {
    let crossing = -dot(normal, ringAxis) / dot(orbLight, ringAxis);
    if (crossing > 0.0) { shadow -= 0.56 * planetBand(length(normal + crossing * orbLight)); }
  }
  let penumbra = mix(0.26, 0.11, detail);
  let day = smoothstep(-penumbra, penumbra * 1.32, incidence) * shadow;
  let slope = round(12.0 * (relief - ridge)) / 12.0;
  let hills = (detail * 0.94 * slope + 0.42 * (broad - 0.41)) * (1.0 - 0.84 * sea);
  let diffuse = 0.21 + day * 0.91 + (0.24 + 0.76 * day) * hills;
  var rgb = vec3f(0.009, 0.015, 0.035) + terrain.rgb * vec3f(diffuse, diffuse, diffuse + 0.07);
  let glint = pow(saturate(dot(reflect(ray, normal), orbLight)), 58.0);
  rgb += sea * glint * vec3f(1.0, 0.78, 0.42) * (0.66 + 1.19 * mix(0.42, relief, detail)) * shadow;
  let heat = select(planetMeta(world, 1), vec3f(1.0, 0.63, 0.21), district);
  let magma = select(0.86 - 0.45 * day, 1.21, properties.b > 0.5);
  rgb += terrain.a * heat * (magma + detail * (relief - 0.4));
  if (ocean) {
    let density = broad * 0.61 + relief * 0.24 + terrain.g * 0.36 + select(0.0, 0.11, world == 0);
    let lights = orbDistricts(cell, density) * (1.0 - day) * (1.0 - sea);
    rgb += vec3f(1.0, 0.64, 0.26) * lights * detail;
  }

  if (weather.r > 0.0) {
    let cloudRadius = radius * 1.002;
    let axis = dot(ray, center);
    let depth = axis - sqrt(max(0.0, axis * axis - dot(center, center) + cloudRadius * cloudRadius));
    let top = orbBody((depth * ray - center) / cloudRadius, world, spin);
    let clouds = orbWeather(top, weather.r, weather.g, time, day, detail);
    let amount = clouds.a * select(1.0, 0.52, district);
    rgb = mix(rgb, clouds.rgb, amount);
  }
  let view = saturate(-dot(normal, ray));
  let haze = exp2(-10.5 * view);
  let halo = tint * (0.28 + 0.56 * day) + vec3f(0.58, 0.27, 0.10) * sun;
  return mix(rgb, halo, haze * 0.84) + halo * (0.15 * haze + 0.26 * haze * haze);
}

fn orbRings(ray: vec3f, center: vec3f, radius: f32, axis: vec3f, tint: vec3f, bg: vec3f, limit: f32, orbLight: vec3f) -> vec3f {
  let incidence = dot(ray, axis);
  if (abs(incidence) < 0.00001) { return bg; }
  let depth = dot(center, axis) / incidence;
  if (depth < 0.0 || depth >= limit) { return bg; }
  let point = (depth * ray - center) / radius;
  let range = length(point);
  let coverage = planetBand(range);
  let light = dot(point, orbLight);
  let shadow = select(1.0, smoothstep(0.91, 1.06, dot(point, point) - light * light), light < 0.0);
  let bands = 0.81 + 0.095 * sin(range * 173.0) + 0.07 * sin(range * 420.0);
  let dust = mix(vec3f(0.83, 0.75, 0.69), tint, 0.29) * (0.18 + 0.82 * shadow) * bands;
  return mix(bg, dust, 0.89 * coverage);
}

fn bridgeSky(ray: vec3f, world: i32, time: f32, ring: f32) -> vec3f {
  if (world < 0) { return orbSpace(ray, time); }
  let center = vec3f(0., -cos(0.208), -sin(0.208));
  let radius = 0.967;
  let spin = time * 0.0008;
  var rgb = vec3f(0.);
  let axis = dot(center, ray);
  let tangent = sqrt(max(0.0, dot(center, center) - radius * radius));
  let horizon = (tangent - axis) / max(0.001, radius);
  let tint = planetMeta(world, 0);
  let ringAxis = normalize(vec3f(0.36, 0.68, 0.78));
  let orbLight = moonSun;
  let sunDist = length(ray - orbLight);
  let sun = exp2(-4.6 * sunDist);
  var distance = 1e6;
  if (axis >= tangent) {
    distance = axis - sqrt(max(0.0, axis * axis - tangent * tangent));
    rgb = orbGround(ray, center, radius, distance, world, time, spin, sun, tint, ringAxis, ring, orbLight);
  } else {
    rgb = companions(ray, orbSpace(ray, time));
    let aura = 0.47 * exp2(-27.0 * horizon) + 0.53 * exp2(-147.0 * horizon);
    rgb += (tint + sun * vec3f(0.59, 0.33, 0.15)) * aura;
    let disc = 1.0 - smoothstep(0.022, 0.024, sunDist);
    let flare = exp2(-285.0 * abs(ray.y - orbLight.y) - 5.0 * sunDist);
    rgb += vec3f(1.0, 0.65, 0.29) * (0.34 * sun * sun + 1.65 * exp2(-23.0 * sunDist) + 0.52 * flare);
    rgb += vec3f(1.55, 1.26, 0.9) * disc;
  }
  if (ring > 0.5) { rgb = orbRings(ray, center, radius, ringAxis, tint, rgb, distance, orbLight); }
  rgb += (vec3f(0.53, 0.71, 0.85) + 0.52 * tint) * exp2(-353.0 * abs(horizon));
  return saturate(rgb);
}
`;
