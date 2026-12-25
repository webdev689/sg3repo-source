// What a worn vehicle's shader reads its mud, scratches and cracked glass from: one small picture made by code, the
same // every time. Red is grain, green the soil's patches, blue the cuts of a glancing hit and alpha a pane's cracks.

/** Pixels across and down. */
export const MASK = 256;

export function wornMask(): Uint8Array<ArrayBuffer> {
  const data = new Uint8Array(MASK * MASK * 4);
  let seed = 0x5c0a7;
  const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const at = (x: number, y: number) => 4 * ((x & 255) + MASK * (y & 255));
  for (let i = 0; i < data.length; i += 4) data[i] = next() * 256;
  /** The grain read at a coarser cell. */
  const field = (x: number, y: number, cell: number) => {
    const [a, b] = [x & -cell, y & -cell];
    const [u, w] = [(x - a) / cell, (y - b) / cell];
    const near = data[at(a, b)]! * (1 - u) + data[at(a + cell, b)]! * u;
    return (1 - w) * near + w * (data[at(a, b + cell)]! * (1 - u) + data[at(a + cell, b + cell)]! * u);
  };
  for (let y = 0; y < MASK; y++)
    for (let x = 0; x < MASK; x++)
      data[at(x, y) + 1] = 0.51 * field(x, y, 4) + 0.31 * field(x, y, 8) + 0.18 * field(x, y, 16);
  for (let i = 0; i < 92; i++) {
    const [x, y] = [next() * MASK, next() * MASK];
    const slope = next() * 0.4 - 0.2;
    const long = 8 + next() * 76;
    for (let j = 0; j < long; j++) {
      const k = at(x + j, y + slope * j) + 2;
      data[k] = next() > 0.13 ? 217 : 88;
      if (i % 4 === 0 && j > long * 0.2 && j < long * 0.78) data[(k + 1024) % data.length] = 149;
    }
  }
  function split(x: number, y: number, long: number, way: number, strength: number, forks: boolean): void {
    let turn = way;
    for (let i = 0; i < long; i++) {
      if (i % 4 === 0) turn = way + (next() - 0.5) * 0.72;
      const k = at(x, y) + 3;
      data[k] = Math.max(data[k]!, strength * (1 - (0.65 * i) / long));
      if (forks && i % 10 === 8 && next() > 0.33)
        split(x, y, 6 + next() * 14, turn + (next() > 0.5 ? 0.78 : -0.78), 142, false);
      x += Math.cos(turn);
      y += Math.sin(turn);
    }
  }
  for (let i = 0; i < 11; i++) split(128, 128, 16 + next() * 41, i * 0.571 + next() * 0.26, 242, true);
  for (let i = 0; i < 43; i++) data[at(125 + next() * 6, 125 + next() * 6) + 3] = 136 + next() * 119;
  return data;
}
