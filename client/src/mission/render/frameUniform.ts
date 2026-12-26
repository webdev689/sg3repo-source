// What every shader of the world knows of the frame it draws: the eye, the air and the light, in one uniform.

/** The floats of the shader's `Frame`, as WGSL lays it out for a uniform. */
export const FRAME_FLOATS = 64;

/** Where each of `Frame`'s fields starts, in floats. */
export const AT = {
  eye: 0,
  scale: 3,
  R: 4,
  farZ: 7,
  U: 8,
  day: 11,
  F: 12,
  skyTime: 15,
  haze: 16,
  flashRange: 19,
  zenith: 20,
  height: 23,
  flashPoint: 24,
  zoomX: 27,
  flashTint: 28,
  zoomY: 31,
  vault: 32,
  front: 35,
  water: 36,
  climate: 39,
  first: 40,
  sizeA: 43,
  second: 44,
  sizeB: 47,
  seedA: 48,
  lightning: 51,
  seedB: 52,
  holdWeather: 55,
  wave: 56,
  gallery: 59,
  sunX: 60,
  sunZ: 61,
  hasActors: 62,
  steadyLeaves: 63,
} as const;

/** `Frame` in WGSL, and where it is bound. */
export const FRAME = /* wgsl */ `struct Frame {
  eye: vec3f, scale: f32,
  R: vec3f, farZ: f32,
  U: vec3f, day: f32,
  F: vec3f, skyTime: f32,
  haze: vec3f, flashRange: f32,
  zenith: vec3f, height: f32,
  flashPoint: vec3f, zoomX: f32,
  flashTint: vec3f, zoomY: f32,
  vault: vec3f, front: f32,
  water: vec3f, climate: f32,
  first: vec3f, sizeA: f32,
  second: vec3f, sizeB: f32,
  seedA: vec3f, lightning: f32,
  seedB: vec3f, holdWeather: f32,
  wave: vec3f, gallery:f32,
  sunX:f32,sunZ:f32,hasActors:f32,steadyLeaves:f32,
}
@group(0) @binding(0) var<uniform> frame: Frame;`;
