// The Conquest WebGPU 2.1 window shader, using the same terrain, lamp and
// cloud tiles as the chart. The local catalog supplies the star and satellites.
// The Keel uses the orbital view and the transit's streaks, so territory ink stays out. Whatever is finer than a screen
// pixel here widens to one and dims as it does, or shows its mean: left finer, it winks as the world turns and the eye
// moves. The streaks are not held to that: they are moving light for under four seconds.
import { ORBIT } from './bridgeAxis.ts';
import { WORLD_TILES } from './conquestWorlds.ts';

export const BRIDGE_SKY = /* wgsl */ `
${WORLD_TILES}
@group(0) @binding(3) var skySampler: sampler;
@group(0) @binding(5) var skyGrain: sampler;
const orbTau = 6.28318530718;

fn orbRandom(cell: vec2f) -> vec3f {
  var p = fract(cell.xyx * vec3f(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

// A place in a map, and how far it moves from one screen pixel to the next, across and down.
struct Spot { at: vec2f, across: vec2f, down: vec2f }

fn spotScaled(spot: Spot, scale: f32) -> Spot { return Spot(spot.at * scale, spot.across * scale, spot.down * scale); }
fn spotMoved(spot: Spot, by: vec2f) -> Spot { return Spot(spot.at + by, spot.across, spot.down); }
fn spotTurned(spot: Spot) -> Spot { return Spot(spot.at.yx, spot.across.yx, spot.down.yx); }
// Cells flat within, their edges blended over the pixel they fall in; as they are where a pixel holds several.
fn spotCells(spot: Spot) -> Spot { return Spot(crispAt(spot.at, spotWidth(spot)) - 0.5, spot.across, spot.down); }
fn spotWidth(spot: Spot) -> vec2f { return abs(spot.across) + abs(spot.down); }

fn orbSample(pixel: vec2f, across: vec2f, down: vec2f) -> vec3f {
  let size = vec2f(textureDimensions(worldMaps));
  return textureSampleGrad(worldMaps, skyGrain, pixel / size, across / size, down / size).rgb;
}

// The ice atlas is a ridged fractal height field. Reuse its red channel as
// erosion detail. Reflect the edges inside the tile to keep filtering local.
// One unit of the point is one of its pixels; past the smaller copies its mean stands in.
fn orbField(point: Spot) -> f32 {
  let fold = fract(point.at / vec2f(1000, 320)) * 2.0 - 1.0;
  let side = select(vec2f(-1.0), vec2f(1.0), fold >= vec2f(0.0));
  let field = orbSample(vec2f(518, 48) + abs(fold) * vec2f(500, 160), point.across * side, point.down * side).r;
  let narrow = min(length(point.across), length(point.down));
  return mix(field, 0.425, smoothstep(6.0, 14.0, narrow));
}

fn orbStars(ray: vec3f, scale: f32, time: f32) -> vec3f {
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
}

fn orbShear(ray: vec3f) -> vec2f { return vec2f(ray.x + ray.z * 0.42, ray.y - ray.z * 0.25); }

fn orbSpace(ray: vec3f, view: Pixel, time: f32) -> vec3f {
  let uv = Spot(orbShear(ray), orbShear(view.across), orbShear(view.down));
  let clouds = orbField(spotMoved(spotScaled(uv, 119.0), vec2f(61.0)));
  let dust = orbField(spotMoved(spotScaled(spotTurned(uv), 387.0), vec2f(121, 38)));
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

// The step from one pixel's ray to the next, across and down.
struct Pixel { across: vec3f, down: vec3f }

// The streaks of a vessel under way, drawn out from dead ahead.
fn orbWarp(ray: vec3f, view: Pixel, time: f32) -> vec3f {
  let distance = length(ray.xy);
  let angle = select(atan2(ray.x, ray.y), select(0.0, orbTau * 0.5, ray.y < 0.0), ray.x == 0.0);
  let theta = angle / orbTau + 0.5;
  let along = log2(max(0.001, 1.0 - ray.z));
  let blue = vec3f(0.17, 0.52, 1.0);
  var light = vec3f(0.0);
  for (var i = 0; i < 2; i++) {
    let azimuth = theta * (192.0 + 394.0 * f32(i));
    let seed = orbRandom(vec2f(floor(azimuth), f32(i) + 62.0));
    let width = abs(fract(azimuth) - 0.20 - 0.6 * seed.x) * distance;
    let phase = fract(seed.z * 41.0 + along * 0.37 - time * (0.65 + seed.y));
    let streak = smoothstep(0.58, 0.98, phase) * (1.0 - smoothstep(0.98, 1.0, phase));
    let trail = max(0.0, 1.0 - width * 11.0) + 0.19 * exp2(-4.5 * width);
    let hue = mix(blue, vec3f(0.98, 0.95, 0.94), seed.z * seed.z);
    light += streak * trail * hue * (0.42 + 1.32 * seed.z);
  }
  let depth = exp2(-7.0 * (1.0 + ray.z));
  let core = vec3f(0.93, 1.0, 1.0) * exp2(-45.0 * distance);
  let reach = 74.0 / max(0.03, distance);
  let cloud = orbField(Spot(ray.xy * reach + time * 3.0, view.across.xy * reach, view.down.xy * reach));
  return 0.8 * ((0.76 + 0.42 * depth) * light + core + blue * (0.1 + 0.72 * depth * (0.5 + cloud)));
}

// One planetary rotation is one horizontal unit. Keeping the high-frequency
// layers in this frame avoids stretching the ground at the sides of a globe.
fn orbBody(n: vec3f, world: i32, spin: f32) -> vec2f {
  let pitch = select(select(${ORBIT.pitch.other}, ${ORBIT.pitch.nacre}, world == 5), ${ORBIT.pitch.raum}, world == 0);
  let up = n.y * cos(pitch) - n.z * sin(pitch);
  let south = n.z * cos(pitch) + n.y * sin(pitch);
  let axis = select(0.0, orbTau * 0.5, up < 0.0);
  let longitude = select(atan2(n.x, up), axis, n.x == 0.0);
  let latitude = asin(clamp(south, -1.0, 1.0));
  return vec2f(fract(0.5 + (longitude + spin) / orbTau) - 0.5, latitude / orbTau);
}

// The step between two such places, the short way round.
fn orbStep(a: vec2f, b: vec2f) -> vec2f { let d = b - a; return vec2f(d.x - round(d.x), d.y); }

// Start over Raum's rift coast and Nacre's archipelago.
fn orbOffset(world: i32) -> f32 {
  return select(select(0.0, 0.79, world == 0), -1.53, world == 5);
}

fn orbMaterial(body: Spot, world: i32, displacement: vec2f) -> vec4f {
  let offset = orbOffset(world);
  let coord = vec2f(0.5 + body.at.x + offset / orbTau, 0.5 + 2.0 * body.at.y) + displacement;
  let pixel = vec2f(fract(coord.x), saturate(coord.y)) * vec2f(512, 256);
  if (pixel.x < 0.5 || pixel.x > 511.5) { return planetMaterial(world, fract(coord.x), coord.y); }
  let local = vec2f(pixel.x, clamp(pixel.y, 0.5, 255.5));
  let albedo = local + vec2f(f32(world % 6) * 512.0, f32(world / 6) * 256.0);
  let layer = world / 3;
  let lamps = local + vec2f(f32(layer % 6) * 512.0, 1536.0 + f32(layer / 6) * 256.0);
  let across = body.across * 512.0;
  let down = body.down * 512.0;
  return vec4f(orbSample(albedo, across, down), orbSample(lamps, across, down)[world % 3]);
}

// Streets and lamps by cell, or their mean where a pixel holds more than one.
fn orbDistricts(cells: Spot, density: f32) -> f32 {
  let p = floor(cells.at);
  let width = spotWidth(cells);
  let near = 1.0 - smoothstep(0.2, 0.7, max(width.x, width.y));
  let core = smoothstep(0.54, 0.74, density);
  var lamp = 0.035 + 0.155 * core;
  var road = 0.234;
  if (near > 0.0) {
    let grid = fract(p * 0.125);
    lamp = mix(lamp, smoothstep(0.93 - 0.31 * core, 1.0, orbRandom(p).r), near);
    road = mix(road, select(0.0, 1.0, min(grid.x, grid.y) < 0.052), near);
  }
  return core * (lamp + 0.21 * road + 0.13 * core);
}

fn orbTwist(uv: vec2f, seed: f32, time: f32, detail: f32) -> vec2f {
  let drift = fract(uv.x + time * 0.00004 + 0.49) - 0.5;
  let storm = vec2f(drift, uv.y + 0.01 * seed) * orbTau;
  let angle = 4.2 * exp2(-mix(12.0, 31.0, detail) * length(storm));
  return vec2f(storm.x * cos(angle) - storm.y * sin(angle),
               storm.x * sin(angle) + storm.y * cos(angle)) / orbTau;
}

// Steps of a shade, smoothed away where its cells are finer than a pixel.
fn orbShade(value: f32, steps: f32, width: vec2f) -> f32 {
  return mix(round(value * steps) / steps, value, smoothstep(0.3, 0.9, max(width.x, width.y)));
}

fn orbWeather(uv: Spot, amount: f32, seed: f32, time: f32, day: f32, detail: f32) -> vec4f {
  let twisted = orbTwist(uv.at, seed, time, detail);
  let turned = Spot(twisted, orbStep(twisted, orbTwist(uv.at + uv.across, seed, time, detail)),
                    orbStep(twisted, orbTwist(uv.at + uv.down, seed, time, detail)));
  let cell = spotCells(spotScaled(turned, 51200.0));
  let p = spotScaled(cell, 3000.0 / 51200.0);
  let cells = orbField(spotMoved(p, vec2f(235, 93)));
  let wisps = orbField(spotMoved(spotScaled(spotTurned(p), 3.84), vec2f(-356, -127)));
  let edge = orbField(spotScaled(p, 35.0 / 3.0));
  let shadow = orbField(spotMoved(p, vec2f(235.5, 93.78)));
  // At high altitude blend out the subpixel wisps into large weather fronts.
  var top = cells * 0.53 + wisps * 0.31 + edge * 0.16;
  if (detail < 1.0) {
    let broad = orbField(spotMoved(spotScaled(turned, 1000.0), vec2f(301, 77)));
    top = mix(0.76 * broad + 0.24 * cells, top, detail);
  }
  let threshold = 0.59 - 0.12 * amount;
  let cover = smoothstep(threshold, threshold + 0.12, top);
  let relief = orbShade(saturate(0.5 + detail * ((cells - shadow) * 1.42 + 0.61 * (edge - 0.48))), 5.0, spotWidth(cell));
  let diffuse = vec3f(0.145, 0.217, 0.36) + vec3f(0.85, 0.79, 0.67) * day;
  let ice = mix(diffuse * vec3f(0.59, 0.72, 0.83), diffuse + 0.17, relief);
  return vec4f(ice, cover * min(0.96, 0.25 + amount));
}

// The ring's shadow or band at a radius a pixel spans that much of.
fn orbBand(radius: f32, span: f32) -> f32 {
  let step = 0.33 * span;
  return (planetBand(radius - step) + planetBand(radius) + planetBand(radius + step)) / 3.0;
}

// Where a ray first meets a sphere about the center, as a place on its map; past its limb, the limb's.
fn orbHit(ray: vec3f, center: vec3f, radius: f32, world: i32, spin: f32) -> vec2f {
  let axis = dot(ray, center);
  let depth = axis - sqrt(max(0.0, axis * axis - dot(center, center) + radius * radius));
  return orbBody((depth * ray - center) / radius, world, spin);
}

fn orbSpot(ray: vec3f, view: Pixel, center: vec3f, radius: f32, world: i32, spin: f32) -> Spot {
  let at = orbHit(ray, center, radius, world, spin);
  return Spot(at, orbStep(at, orbHit(normalize(ray + view.across), center, radius, world, spin)),
              orbStep(at, orbHit(normalize(ray + view.down), center, radius, world, spin)));
}

// Where the Axis struck Raum, on its ground, burning by force of 1: a white heart, cracks running out from it, and
// the land about it scorched and lit red.
const orbWoundAt = vec3f(0.0186, 0.9952, 0.0964);

fn orbWound(ground: vec3f, normal: vec3f, relief: f32, ridge: f32, time: f32, force: f32) -> vec3f {
  let off = normal - orbWoundAt;
  let far = length(off);
  let around = select(atan2(off.x, off.z), 0.0, far < 0.00001);
  let turn = around * 3.5 + (ridge - 0.43) * 7.0 + far * 260.0 * (relief - 0.43);
  let crack = exp2(-15.0 * abs(sin(turn)) * smoothstep(0.0, 0.005, far) - far / 0.0078);
  let heart = exp2(-far * far / 0.0000052);
  let light = vec3f(1.0, 0.85, 0.6) * heart * 1.5 + vec3f(1.0, 0.24, 0.12) * crack * 1.25 +
              vec3f(0.62, 0.05, 0.07) * exp2(-far / 0.018) * (0.5 + 0.9 * relief);
  return ground * (1.0 - 0.8 * force * exp2(-far / 0.015)) + light * force * (0.92 + 0.08 * sin(time * 1.7));
}

fn orbGround(ray: vec3f, view: Pixel, center: vec3f, radius: f32, distance: f32, world: i32,
             time: f32, spin: f32, sun: f32, tint: vec3f, ringAxis: vec3f, ring: f32, orbLight: vec3f) -> vec3f {
  let normal = (ray * distance - center) / radius;
  let body = orbSpot(ray, view, center, radius, world, spin);
  let weather = planetMeta(world, 2);
  let properties = planetMeta(world, 3);
  let detail = 1.0 - smoothstep(0.15, 0.9, distance / radius);
  // Each octave wraps an integer number of times around the longitude.
  let cell = spotCells(spotScaled(body, 51200.0));
  let grain = spotMoved(spotScaled(cell, 1.0 / 51200.0), vec2f(0.043, 0.0));
  let relief = orbField(spotScaled(grain, 11000.0));
  let ridge = orbField(spotMoved(spotScaled(grain, 11000.0), vec2f(-0.47, -0.63)));
  let broad = orbField(spotMoved(spotScaled(spotTurned(grain), 2560.0), vec2f(weather.g * 315.0)));
  let warp = vec2f(broad - 0.43, orbField(spotScaled(grain, 3000.0)) - 0.43) + (relief - 0.43) * 0.38;
  let terrain = orbMaterial(body, world, warp * vec2f(0.006, 0.012) * (0.26 + 0.74 * detail));
  let district = world == 0 && abs(body.at.x + 0.79 / orbTau) < 0.06 &&
                   abs(body.at.y - 0.0775) < 0.04 && terrain.g > 0.41 * terrain.r;
  let ocean = world == 0 || properties.g > 0.5;
  let sea = select(0.0, smoothstep(0.045, 0.15, terrain.b - terrain.r), ocean);
  let incidence = dot(normal, orbLight);
  var shadow = 1.0;
  if (ring > 0.5 && abs(dot(orbLight, ringAxis)) > 0.0001) {
    let crossing = -dot(normal, ringAxis) / dot(orbLight, ringAxis);
    if (crossing > 0.0) { shadow -= 0.56 * orbBand(length(normal + crossing * orbLight), raySpan * distance / radius); }
  }
  let penumbra = mix(0.26, 0.11, detail);
  let day = smoothstep(-penumbra, penumbra * 1.32, incidence) * shadow;
  let slope = orbShade(relief - ridge, 12.0, spotWidth(cell));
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
    let lights = orbDistricts(spotScaled(body, 51200.0), density) * (1.0 - day) * (1.0 - sea);
    rgb += vec3f(1.0, 0.64, 0.26) * lights * detail;
  }

  var light = vec3f(0.);
  var clearing = 0.;
  if (camera.strike.x > 0. || camera.growth[1].w > 0.) {
    let span = min(.002, raySpan * distance / (radius * max(.04, -dot(normal, ray))));
    let shift = changedGround(world,rgb,normal,body,relief,ridge,broad,day,span);
    rgb = shift.land;
    light = shift.light;
    clearing = shift.open;
  }
  if (weather.r > 0.0) {
    let cloudRadius = radius * 1.002;
    let top = orbSpot(ray, view, center, cloudRadius, world, spin);
    let clouds = orbWeather(top, weather.r, weather.g, time, day, detail);
    let amount = clouds.a * select(1.0, 0.52, district) * (1. - clearing);
    rgb = mix(rgb, clouds.rgb, amount);
    light *= 1. - .64 * amount;
  }
  rgb += light;
  if (camera.focal.z > 0.0) { rgb = orbWound(rgb, normal, relief, ridge, time, camera.focal.z); }
  let facing = saturate(-dot(normal, ray));
  let haze = exp2(-10.5 * facing);
  let halo = tint * (0.28 + 0.56 * day) + vec3f(0.58, 0.27, 0.10) * sun;
  return mix(rgb, halo, haze * 0.84) + halo * (0.15 * haze + 0.26 * haze * haze);
}

// How far out from the center, in its radii, a ray meets the plane of its rings.
fn ringRange(ray: vec3f, center: vec3f, radius: f32, axis: vec3f) -> f32 {
  return length(dot(center, axis) / dot(ray, axis) * ray - center) / radius;
}

fn orbRings(ray: vec3f, view: Pixel, center: vec3f, radius: f32, axis: vec3f, tint: vec3f, bg: vec3f, limit: f32, orbLight: vec3f) -> vec3f {
  let incidence = dot(ray, axis);
  if (abs(incidence) < 0.00001) { return bg; }
  let depth = dot(center, axis) / incidence;
  if (depth < 0.0 || depth >= limit) { return bg; }
  let point = (depth * ray - center) / radius;
  let range = length(point);
  let span = abs(ringRange(ray + view.across, center, radius, axis) - range) +
             abs(ringRange(ray + view.down, center, radius, axis) - range);
  let coverage = orbBand(range, span);
  let light = dot(point, orbLight);
  let shadow = select(1.0, smoothstep(0.91, 1.06, dot(point, point) - light * light), light < 0.0);
  let bands = 0.81 + 0.095 * (1.0 - smoothstep(1.0, 4.0, 173.0 * span)) * sin(range * 173.0) +
                     0.07 * (1.0 - smoothstep(1.0, 4.0, 420.0 * span)) * sin(range * 420.0);
  let dust = mix(vec3f(0.83, 0.75, 0.69), tint, 0.29) * (0.18 + 0.82 * shadow) * bands;
  return mix(bg, dust, 0.89 * coverage);
}

fn bridgeSky(ray: vec3f, view: Pixel, world: i32, time: f32, ring: f32) -> vec3f {
  if (world < 0) { return orbSpace(ray, view, time); }
  let center = windowCenter;
  let radius = windowRadius;
  let spin = camera.focal.w;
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
  // The limb crosses a pixel: how much of it the ground covers.
  let ground = saturate(0.5 - horizon / raySpan);
  if (ground > 0.0) {
    distance = axis - sqrt(max(0.0, axis * axis - tangent * tangent));
    rgb = orbGround(ray, view, center, radius, distance, world, time, spin, sun, tint, ringAxis, ring, orbLight);
  }
  if (ground < 1.0) {
    var space = companions(ray, view, orbSpace(ray, view, time));
    let aura = 0.47 * exp2(-27.0 * horizon) + 0.53 * exp2(-147.0 * horizon);
    space += (tint + sun * vec3f(0.59, 0.33, 0.15)) * aura;
    let disc = 1.0 - smoothstep(0.023 - 0.75 * raySpan, 0.023 + 0.75 * raySpan, sunDist);
    let flare = exp2(-285.0 * abs(ray.y - orbLight.y) - 5.0 * sunDist);
    space += vec3f(1.0, 0.65, 0.29) * (0.34 * sun * sun + 1.65 * exp2(-23.0 * sunDist) + 0.52 * flare);
    space += vec3f(1.55, 1.26, 0.9) * disc;
    rgb = mix(space, rgb, ground);
    if (ground < 0.5) { distance = 1e6; }
  }
  if (ring > 0.5) { rgb = orbRings(ray, view, center, radius, ringAxis, tint, rgb, distance, orbLight); }
  let line = max(1.0 / 353.0, raySpan);
  rgb += (vec3f(0.53, 0.71, 0.85) + 0.52 * tint) * exp2(-abs(horizon) / line) / (353.0 * line);
  return saturate(rgb);
}
`;
