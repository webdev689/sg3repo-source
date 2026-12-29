// Work at the original 192-wide art scale on the inside of a plate. The finer
// grid remains available for small fittings and the actual silhouette.
export function cutBevels(keys: Uint8Array, w: number) {
  // Codes 1 and 2 borrow the colour to the right or left. Codes 3 through
  // 5 are a half step, a full step, and the brightest part of the bevel.
  const cut = new Uint8Array(keys.length);
  const h = keys.length / w;
  // The upper five bits identify the surface. Never join separate materials.
  // A block may straddle two broad shades, but neither may be a thin line.
  for (let y = 2; y < h - 2; y += 2) {
    for (let x = 2, p = y * w + x; x < w - 2; x += 2, p += 2) {
      const a = keys[p]!;
      if (!a || (a & 7) < 1 || (a & 7) > 5) continue;
      const b = keys[p + 1]!,
        c = keys[p + w]!,
        d = keys[p + w + 1]!;
      if (a === b && a === c && a === d) continue;
      if (((a ^ b) | (a ^ c) | (a ^ d)) >= 8) continue;
      const lo = Math.min(a, b, c, d),
        hi = Math.max(a, b, c, d);
      if (!(lo & 7) || (hi & 7) > 5 || hi - lo > 2) continue;
      if (a !== b && a !== c && a !== d && b === c && b === d && keys[p - w] === a && keys[p - 1] === a) cut[p] = 1;
      if (b !== a && a === c && a === d && keys[p + 1 - w] === b && keys[p + 2] === b) cut[p + 1] = 2;
      if (c !== a && a === b && a === d && keys[p + 2 * w] === c && keys[p + w - 1] === c) cut[p + w] = 1;
      if (d !== a && a === b && a === c && keys[p + 2 * w + 1] === d && keys[p + w + 2] === d) cut[p + w + 1] = 2;
    }
  }
  // A glint starts where light reaches an uninterrupted edge. Follow
  // converging rails diagonally as well as the horizontal and upright cuts.
  function ridge(p: number, k: number, across: number) {
    if (across === 1 && p % w === 0) return false;
    const rim = keys[p - across]!;
    return keys[p] === k && rim && (rim & 7) < (k & 7);
  }
  function bevel(p: number, step: number, across: number, limit: number) {
    const k = keys[p]!;
    if (!(step === w - 1 && p % w === w - 1) && ridge(p - step, k, across)) return;
    let n = 1;
    while (n < limit && ridge(p + n * step, k, across)) n++;
    if (n < 6) return;
    const lead = n >= 13 ? 2 : 0;
    const end = Math.min(11, Math.ceil(n * 0.68));
    for (let j = 0; j < end; j++) {
      const i = p + (j + lead) * step;
      cut[i] = j < Math.ceil(end * 0.6) ? (n >= 9 && j < Math.min(3, Math.ceil(n / 4)) ? 5 : 4) : 3;
      if (across === 1 && i % w >= w - 2) continue;
      if (keys[i + across] !== k || keys[i + across * 2] !== k) continue;
      if (j < end - 2) cut[i + across] = j < 3 ? 4 : 3;
      if (n >= 9 && j < 2 && (across !== 1 || i % w < w - 3) && keys[i + 3 * across] === k) cut[i + 2 * across] = 3;
    }
    if (n >= 15) {
      const i = p + (n - 5) * step;
      cut[i] = cut[i + step] = cut[i + step * 2] = 3;
    }
  }
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1, p = y * w + 1; x < w - 1; x++, p++) {
      const k = keys[p]!;
      if (k < 10 || k >= 24 || (k & 7) < 2 || (k & 7) > 6) continue;
      if (ridge(p, k, w)) {
        bevel(p, 1, w, w - x);
        if (keys[p - 1] !== k || keys[p + 1] !== k) {
          bevel(p, w + 1, w, Math.min(w - x, h - y));
          bevel(p, w - 1, w, Math.min(x + 1, h - y));
        }
      }
      if (ridge(p, k, 1)) {
        bevel(p, w, 1, h - y);
        if (keys[p - w] !== k || keys[p + w] !== k) bevel(p, w + 1, 1, Math.min(w - x, h - y));
      }
    }
  }

  // Turn broad facets once. Start at a change of plane, never at a screen
  // coordinate. Each casting gets a lit shoulder and a cooler return.
  for (let y = 2; y < h - 2; y++) {
    for (let x = 0, p = y * w; x < w;) {
      const key = keys[p]!;
      let n = 1;
      while (n < w - x && keys[p + n] === key) n++;
      const step = key & 7;
      if (n >= 9 && step >= 2 && step <= 6 && key < 24) {
        const edge = Math.min(8, Math.max(2, n >> 2));
        const end = p + n - 1;
        if (x && keys[p - 1] && (keys[p - 1]! & 7) < step && keys[p + w + 1] === key && keys[p + 1 - w] === key) {
          const catchEdge = keys[p - 2 * w + 1] !== key && keys[p - 2 * w + 4] !== key && keys[p - 2 * w + 7] !== key;
          for (let j = 0; j < edge; j++) {
            const i = p + j;
            if (!cut[i] && keys[i + w] === key)
              cut[i] = catchEdge && j < 3 && step >= 4 ? 4 : j === 0 && step >= 3 ? 4 : 3;
          }
        }
        if (n >= 12 && x + n < w && keys[end + 1] && (keys[end + 1]! & 7) < step) {
          for (let j = 0; j < edge; j++) {
            const i = end - j;
            if (!cut[i] && keys[i + w] === key && keys[i - w] === key) cut[i] = 6;
          }
        }
      }
      x += n;
      p += n;
    }
  }
  return cut;
}
