// The Keel's actual exterior paints. A paint scheme doesn't pledge the crew to a foundry.
export const liveries = [
  { name: 'Vermilion', palette: 'crimson', paint: '#9e3033', stripe: '#e0cfad' },
  { name: 'Cobalt', palette: 'jovian', paint: '#234faa', stripe: '#f6c73c' },
  { name: 'Jade', palette: 'saturnian', paint: '#367668', stripe: '#dcaa53' },
  { name: 'Amethyst', palette: 'dorset', paint: '#675284', stripe: '#e3e3df' },
  { name: 'Porcelain', palette: 'porcelain', paint: '#d4d1bc', stripe: '#9c3a2d' },
  { name: 'Ochre', palette: 'ochre', paint: '#d79b32', stripe: '#262d32' },
  { name: 'Ember', palette: 'ember', paint: '#c25127', stripe: '#f3cc82' },
  { name: 'Glacier', palette: 'glacier', paint: '#5aaec3', stripe: '#e8f2ec' },
  { name: 'Graphite', palette: 'graphite', paint: '#30353d', stripe: '#d3a857' },
  { name: 'Lichen', palette: 'lichen', paint: '#838951', stripe: '#ded9ae' },
  { name: 'Rosewood', palette: 'rosewood', paint: '#a4526b', stripe: '#eed5bc' },
  { name: 'Dune', palette: 'dune', paint: '#c1a479', stripe: '#593c30' },
] as const;

export const patterns = [
  { id: 'yard', name: 'Yard' },
  { id: 'bands', name: 'Bands' },
  { id: 'chevron', name: 'Chevron' },
  { id: 'dazzle', name: 'Dazzle' },
] as const;

const steel = { name: 'Steel', palette: 'steel', paint: '#455f67', stripe: '#9aa5a1' } as const;

// The first four yard finishes are already in saves. The stride belongs to the wire format.
const stride = 12;
export function validLivery(code: number): boolean {
  return Number.isInteger(code) && code >= 0 && code < stride * patterns.length;
}

export function liveryCode(color: number, pattern: number): number {
  return color + stride * pattern;
}

export function splitLivery(code: number) {
  return validLivery(code) ? { color: code % stride, pattern: Math.floor(code / stride) } : { color: 0, pattern: 0 };
}

export function liveryOf(index?: number) {
  return index !== undefined && validLivery(index) ? liveries[index % stride]! : steel;
}

export function patternOf(index?: number) {
  return patterns[splitLivery(index ?? 0).pattern]!;
}
