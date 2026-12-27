// The model bake packs one material/lighting byte and one depth byte per
// occupied pixel. Reconstruct paint coordinates in gun space, so the finish
// and moving designs use the FPS shader, including fixed glass and metal.
function modelIcon(bank) {
  const { R, rows, burnt } = bank;
  function read(entry, w, h) {
    if (entry.points) return entry.points;
    const { cx, cy, pitch, z0, zStep } = entry;
    const src = atob(entry.data),
      points = [];
    let i = 0;
    for (let y = 0; y < h; y++) {
      const end = src.charCodeAt(i++),
        start = src.charCodeAt(i++);
      for (let x = start; x < end; x++) {
        const ink = src.charCodeAt(i++),
          depth = src.charCodeAt(i++);
        if (ink === 255) continue;
        const X = cx + (x + 0.5 - w * 0.5) * pitch,
          Y = cy - (y + 0.5 - h * 0.5) * pitch,
          Z = z0 + zStep * depth;
        const point = R[0].map((a, n) => X * a + Y * R[1][n] + Z * R[2][n]);
        const k = ink >> 4;
        // 10–12 are the corresponding 0, 1, 4 metals on a factory optic.
        points.push({
          at: 4 * (y * w + x),
          x,
          y,
          point,
          k: k >= 10 ? [0, 1, 4][k - 10] : k,
          t: ink & 15,
          glass: k >= 10 || k === 5 || (k === 6 && !burnt),
        });
      }
    }
    Object.defineProperty(entry, 'points', { value: points });
    return points;
  }
  const icon = ({ coat, step }, fit) => {
    const pair = rows[[fit.sight, fit.barrel, fit.grip, fit.mag].join('-')];
    return {
      model: true,
      px(small) {
        const w = small ? 64 : 128,
          h = small ? 28 : 56,
          p = new Uint8ClampedArray(w * h * 4);
        for (const { at, x, y, point, k, t, glass } of read(pair[small ? 1 : 0], w, h)) {
          const dye = glass ? coat.optics || FACTORY : coat;
          const rgb = dye.shade(k, t, point, x, y, step);
          p[at] = rgb[0];
          p[at + 1] = rgb[1];
          p[at + 2] = rgb[2];
          p[at + 3] = 255;
        }
        return p;
      },
    };
  };
  icon.model = bank;
  return icon;
}
