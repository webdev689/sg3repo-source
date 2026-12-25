// What a commander can have the inside of their vessel coated with: a colour and a finish for its steel. The first of
// each is the command room's own, which every vessel is commissioned in.

/** Each colour, `steel` as its walls show it, and the light its lamps throw, red, green and blue. */
export const interiors = [
  { name: 'Command blue', steel: '#54718a', light: [0.54, 0.83, 1.1] },
  { name: 'Gunmetal', steel: '#5a6067', light: [0.78, 0.86, 0.97] },
  { name: 'Porcelain', steel: '#e6e9e4', light: [0.8, 0.9, 1] },
  { name: 'Deep teal', steel: '#377a74', light: [0.66, 0.92, 0.98] },
  { name: 'Field olive', steel: '#6c7350', light: [0.88, 0.92, 0.84] },
  { name: 'Desert sand', steel: '#b09468', light: [0.98, 0.91, 0.82] },
  { name: 'Oxide red', steel: '#99503f', light: [1, 0.88, 0.84] },
  { name: 'Royal violet', steel: '#6b6090', light: [0.84, 0.82, 1.08] },
] as const;

export const finishes = [
  { id: 'plate', name: 'Plate' },
  { id: 'ribbed', name: 'Ribbed' },
  { id: 'quilted', name: 'Quilted' },
  { id: 'hex', name: 'Hex tile' },
] as const;

export type Finish = (typeof finishes)[number]['id'];

// The stride belongs to the saves, as the liveries' does: `MAX_INTERIOR` of `crates/mission/src/profile.rs`.
const stride = interiors.length;
export const validInterior = (code: number): boolean =>
  Number.isInteger(code) && code >= 0 && code < stride * finishes.length;

export const interiorCode = (color: number, finish: number): number => color + stride * finish;

/** A code's colour and finish by their places in the lists; the first of each for a code there is no such thing as. */
export function splitInterior(code = 0) {
  return validInterior(code) ? { color: code % stride, finish: Math.floor(code / stride) } : { color: 0, finish: 0 };
}

export function interiorOf(code?: number) {
  const { color, finish } = splitInterior(code);
  return { color, ...interiors[color]!, finish: finishes[finish]! };
}
