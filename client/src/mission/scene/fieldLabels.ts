// Place a symbol and its caption inside the map's actual clip, including the inset for the wrist portrait.
// If only the glyph fits, retain that. If all slots are occupied, protect the original mission marks.
type Box = readonly [number, number, number, number];
const offsets = [
  [1, 0],
  [-1, 0],
  [0, -1],
  [0, 1],
  [1, -1],
  [-1, -1],
  [1, 1],
  [-1, 1],
] as const;

export function fieldLabels(gutter: number, zoom: boolean) {
  const left = 60 + gutter;
  const used: Box[] = [[451, 93, 10, 13]];
  if (!zoom) used.push([104, 142, 42, 58], [101, 285, 40, 10]);
  function free([u, v, w, h]: Box) {
    return (
      u - w >= left &&
      u + w <= 466 &&
      v - h >= 74 &&
      v + h <= 296 &&
      used.every(([x, y, a, b]) => Math.abs(x - u) >= w + a + 1 || Math.abs(y - v) >= h + b + 1)
    );
  }
  function place(x: number, y: number, direction: number, captionOnly = false) {
    if (x < left || x > 466 || y < 74 || y > 296) return;
    for (const gap of zoom ? [24, 36, 48] : [16, 24, 32]) {
      for (const [dx, dy] of offsets) {
        const u = x + direction * dx * gap,
          v = y + dy * gap,
          label: Box = [u, v, 6, 6];
        if (!free(label)) continue;
        if (!captionOnly) used.push(label);
        if (zoom) {
          for (const side of [Math.sign(u - x) || direction, -(Math.sign(u - x) || direction)]) {
            const middle = u + side * 25,
              caption: Box = [middle, v + 14.5, 30, 6.5];
            if (!free(caption)) continue;
            used.push(caption);
            return { u, v, middle };
          }
        }
        // Duty captions have no fallback glyph. Keep searching if the first slot only fits a symbol.
        if (!captionOnly) return { u, v };
      }
    }
    return undefined;
  }
  return {
    reserve: (x: number, y: number, gap: number) => {
      used.push([x, y, gap, gap]);
    },
    place,
  };
}
