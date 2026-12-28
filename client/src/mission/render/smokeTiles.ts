// Four low-resolution density maps, sampled in card space. The whole bank is 4 KiB and is
// immutable for a device's lifetime. Depth, sparks, fragments and the blast wave keep full resolution.
export function smokeTiles() {
  const tiles = new Uint8Array(128 * 32);
  let state = 85019;
  function lattice(k: number) {
    const grid = Float32Array.from({ length: (k + 1) * (k + 1) }, () => {
      state = (1664525 * state + 1013904223) >>> 0;
      return state / 4294967296;
    });
    return (x: number, y: number) => {
      const u = x * k,
        v = y * k,
        i = Math.floor(u),
        j = Math.floor(v),
        a = u - i,
        b = v - j;
      const row = (t: number) => grid[t]! * (1 - a) + grid[t + 1]! * a;
      const at = j * (k + 1) + i;
      return row(at) * (1 - b) + row(at + k + 1) * b;
    };
  }
  for (let n = 0; n < 4; n++) {
    const broad = lattice(7),
      chip = lattice(16);
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < 32; x++) {
        const u = (x + 0.5) / 32,
          v = (y + 0.5) / 32;
        tiles[y * 128 + n * 32 + x] = Math.round(255 * (0.73 * broad(u, v) + 0.27 * chip(u, v)));
      }
  }
  return tiles;
}
