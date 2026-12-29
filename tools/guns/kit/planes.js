// A gun of flat plates close before the eye: each plate takes one tone, that of its middle, and keeps only its real
// shadows; where two meet runs one whole line, a worn one on an outer corner and a dark one in an inner corner. Round
// things stay as kit/form.js lights them, less their glare.
const far = (t, i) => {
    const { CX, CY, F } = t.camera;
    return [(((i % t.W) + 0.5 - CX) / F) * t.Z[i], ((CY - 0.5 - ((i / t.W) | 0)) / F) * t.Z[i], t.Z[i]];
  },
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  L = [-0.507, 0.75, -0.426],
  SIDES = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
module.exports = (t, { STEEL, PLATE, POLY }) => {
  const { K, S, W, H, cel } = t,
    N = W * H,
    flat = [STEEL, PLATE, POLY],
    on = (i) => cel[i] && flat.includes(K[i]) && S[i] > 0,
    at = (i, x, y) => {
      const u = (i % W) + x,
        v = ((i / W) | 0) + y;
      return u < 0 || u >= W || v < 0 || v >= H ? -1 : v * W + u;
    };
  const P = Array(N),
    of = Array(N).fill(null),
    plates = [];
  for (let i = 0; i < N; i++) if (on(i)) P[i] = far(t, i);
  // A worn edge the light has already drawn, five pixels long or more and thin, stays whole and in one tone.
  const worn = new Set();
  for (let i = 0, seen = new Uint8Array(N); i < N; i++) {
    if (!on(i) || S[i] < 5.5 || seen[i]) continue;
    const run = [i];
    seen[i] = 1;
    for (let n = 0; n < run.length; n++)
      for (const x of [-1, 0, 1])
        for (const y of [-1, 0, 1]) {
          const j = at(run[n], x, y);
          if (j >= 0 && on(j) && S[j] >= 5.5 && !seen[j]) {
            seen[j] = 1;
            run.push(j);
          }
        }
    const xs = run.map((j) => j % W),
      ys = run.map((j) => (j / W) | 0),
      long = 1 + Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    if (long > 4 && run.length < 2 * long) run.forEach((j) => worn.add(j));
  }
  const off = (q, p) => Math.abs(dot(q.n, p) - q.d);
  for (let i = 0; i < N; i++)
    if (on(i) && !of[i]) {
      const q = { n: cel[i].n, d: dot(cel[i].n, P[i]), k: K[i] },
        heap = (q.heap = [i]);
      of[i] = q;
      for (let n = 0; n < heap.length; n++)
        for (const [x, y] of SIDES) {
          const j = at(heap[n], x, y);
          if (j < 0 || !on(j) || of[j] || K[j] !== K[i] || dot(q.n, cel[j].n) < 0.997 || off(q, P[j]) > 0.0022)
            continue;
          of[j] = q;
          heap.push(j);
        }
      const xs = heap.map((j) => j % W),
        ys = heap.map((j) => (j / W) | 0),
        tones = heap.map((j) => S[j]).sort((a, b) => a - b);
      q.is = heap.length >= 24 && Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) >= 2;
      // A broad plate in the shade keeps its colour: it never falls to black.
      q.tone = Math.min(5, Math.max(heap.length > 40 ? 2 : 0, tones[heap.length >> 1]));
      plates.push(q);
    }
  // The thin edge between two plates is neither: it goes to the brighter.
  const plate = (i) => (i >= 0 && of[i]?.is ? of[i] : null),
    give = [];
  for (const q of plates)
    if (!q.is && q.heap.length < 24)
      for (const i of q.heap) {
        const by = [
          ...new Set(
            SIDES.map(([x, y]) => plate(at(i, x, y))).filter((b) => b && b.k === K[i] && off(b, P[i]) < 0.004),
          ),
        ];
        if (by.length > 1 || (by.length && q.heap.length < 4)) give.push([i, by.sort((a, b) => b.tone - a.tone)[0]]);
      }
  for (const [i, b] of give) of[i] = b;
  for (let i = 0; i < N; i++) {
    const q = plate(i),
      c = cel[i];
    if (q && !t.rim(i) && (S[i] > q.tone - 0.6 || (1 - c.ao) * 2 + (1 - c.sh) * 1.2 < 0.7) && !(c.pt > 0.1))
      S[i] = q.tone;
  }
  const line = [];
  for (let i = 0; i < N; i++) {
    const a = plate(i);
    if (!a || t.rim(i)) continue;
    for (const [x, y] of SIDES) {
      const j = at(i, x, y),
        b = plate(j);
      if (!b || b === a) continue;
      const d = P[i].map((v, k) => v - P[j][k]);
      if (Math.abs(d[2]) > 0.012 + 0.02 * P[i][2]) continue;
      if (dot(a.n, b.n) > 0.9) continue;
      const bend = dot(a.n, d) - dot(b.n, d);
      if (bend > 0 ? a.tone > b.tone || (a.tone === b.tone && dot(a.n, L) > dot(b.n, L)) : a.tone < b.tone)
        line.push([i, bend > 0 ? Math.min(6, a.tone + 2) : Math.max(1, a.tone - 1.5)]);
    }
  }
  for (const [i, s] of line) S[i] = s;
  // No glare, and no lone glint.
  for (let i = 0; i < N; i++) if (on(i) && (worn.has(i) || S[i] > 6)) S[i] = 6;
  for (let i = 0; i < N; i++)
    if (on(i) && !plate(i) && !worn.has(i) && S[i] > 4) {
      let n = 0,
        low = 9;
      for (let y = -1; y < 2; y++)
        for (let x = -1; x < 2; x++)
          if (x || y) {
            const j = at(i, x, y);
            if (j < 0 || !on(j)) continue;
            S[j] >= S[i] - 0.5 ? n++ : (low = Math.min(low, S[j]));
          }
      if (n < 2 && low < 9) S[i] = low + 0.5;
    }
  return plate;
};
