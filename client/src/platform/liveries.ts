// The Keel's actual exterior paints. A paint scheme doesn't pledge the crew to a foundry.
export const liveries = [
  { name: 'Vermilion', palette: 'crimson', paint: '#9e3033', stripe: '#e0cfad' },
  { name: 'Cobalt', palette: 'jovian', paint: '#234faa', stripe: '#f6c73c' },
  { name: 'Jade', palette: 'saturnian', paint: '#367668', stripe: '#dcaa53' },
  { name: 'Amethyst', palette: 'dorset', paint: '#675284', stripe: '#e3e3df' },
] as const;

const steel = { name: 'Steel', palette: 'steel', paint: '#455f67', stripe: '#9aa5a1' } as const;

export function liveryOf(index?: number) {
  return liveries[index ?? -1] ?? steel;
}
