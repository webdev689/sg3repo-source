// Compare the baked gun and the live hand by depth. Reconstruct the paint position from the gun pose.
// For a moving finish, keep only its painted pixels, materials, tones and coordinates for the next redraw.
function stack(gun, hand, skin, coat, { R, T, offset = 0, cel = false }, w = 192, h = 108, step = 0, log, still = 0) {
  const N = w * h,
    out = new Uint8ClampedArray(N * 4),
    front = (i) => hand && hand.z[i] > 0 && (!gun.z[i] || hand.z[i] < gun.z[i]),
    near = new Uint8Array(N);
  // A scrap of finger showing past the gun, too small to read as one, is left out.
  for (let i = 0; i < N; i++)
    if (!near[i] && front(i)) {
      const heap = [i];
      near[i] = 1;
      for (let n = 0; n < heap.length; n++) {
        const j = heap[n],
          x = j % w;
        for (const k of [x ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w])
          if (k >= 0 && k < N && !near[k] && front(k)) {
            near[k] = 1;
            heap.push(k);
          }
      }
      if (heap.length < 14) for (const j of heap) near[j] = 2;
    }
  // So is a lone pixel standing up from a finger's edge.
  for (let i = 0; i < N; i++)
    if (near[i] === 1) {
      const x = i % w,
        n = [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w].filter((k) => k >= 0 && k < N);
      if (n.filter((k) => near[k] === 1).length < 2 && !n.some((k) => gun.z[k])) near[i] = 2;
    }
  const held = (i) => near[i] === 1,
    shut = new Uint8Array(N),
    seen = new Uint8Array(N);
  // The picture's bottom never shows through between the arm and the gun: the arm runs on down to the edge, and past
  // the grip, where only fingertips show, the gun's own side does, in the hand's shade. That closes a sliver. The
  // taller
  // the opening, the less of it is painted, down to none: a hand far up the gun has a real opening under its arm.
  const side = new Uint8Array(N),
    under = new Float32Array(N).fill(-1),
    open = (i) => !held(i) && !gun.z[i],
    foot = N - w;
  if (hand && still)
    for (let x = 0; x < w; x++)
      if (open(foot + x)) {
        let e = x;
        while (e < w && open(foot + e)) e++;
        const roof = (c) => {
          let y = h - 1;
          while (y >= 0 && open(y * w + c)) y--;
          return y;
        };
        let arm = x && held(foot + x - 1),
          tall = 0;
        if (x && e < w) for (let c = x; c < e; c++) tall = Math.max(tall, h - 1 - roof(c));
        const deep = !arm || tall <= 12 ? h : 12 - (tall - 12) * 6;
        // An opening more than a sliver both ways is a real one, however low the arm.
        if (x && e < w && !(arm && Math.min(tall, e - x) > 5))
          for (let c = x; c < e; c++) {
            const y = roof(c),
              top = y * w + c;
            if (y < 0 || h - 1 - y > 45) continue;
            arm &&= held(top);
            for (let r = y + 1; r < h && r <= y + deep; r++)
              if (arm) under[r * w + c] = Math.max(3, hand.v[top] - (r - y) * 0.4);
              else if (e - x < 29) side[r * w + c] = e - c;
          }
        x = e;
      }
  // A hole of a few pixels where the hand meets the gun closes into the dark line round it, and a pinhole anywhere:
  // the ring of a sight stays open.
  const empty = (i) => open(i) && under[i] < 0 && !side[i];
  for (let i = 0; i < N; i++)
    if (!seen[i] && empty(i)) {
      const heap = [i];
      seen[i] = 1;
      let open = 0,
        most = 8;
      for (let n = 0; n < heap.length; n++) {
        const j = heap[n],
          x = j % w;
        if (!x || x === w - 1 || j < w || j >= N - w) open = 1;
        for (const k of [j - 1, j + 1, j - w, j + w]) {
          if (k < 0 || k >= N) continue;
          if (held(k)) most = 16;
          if (empty(k) && !seen[k]) {
            seen[k] = 1;
            heap.push(k);
          }
        }
      }
      if (!open && heap.length <= most) for (const j of heap) shut[j] = 1;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        at = (a, b) => (x + a >= 0 && x + a < w && y + b >= 0 && y + b < h ? i + b * w + a : -1);
      let c;
      if (under[i] >= 0) c = skin[Math.round(under[i])];
      else if (side[i]) {
        let j = i + side[i] + 1;
        const l = x && (held(i - 1) || gun.z[i - 1]);
        c = coat.finish[gun.k[j] || 1][Math.max(2, gun.s[j] - (l ? 4 : 2))];
      } else if (held(i)) {
        let t = hand.v[i]; // what stands before the hand shades it
        for (const [a, b] of [
          [0, -1],
          [1, 0],
          [0, -2],
        ]) {
          const j = at(a, b);
          if (j >= 0 && gun.z[j] && !held(j) && gun.z[j] < hand.z[i] - 0.004) t -= 1.6;
        }
        // Where one finger passes behind another, the one behind darkens, so each reads on its own.
        for (const [a, b] of [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ]) {
          const j = at(a, b);
          if (j >= 0 && held(j) && hand.part[j] >= 2 && hand.part[j] < 2.35 && hand.z[i] - hand.z[j] > 0.009) {
            t -= 2.4;
            break;
          }
        }
        // Keep the large moving forearms in six ink tones. A single dark
        // contour separates the glove or skin from the pack at contact.
        if (cel) {
          const edge =
            (x && !held(i - 1)) || (x + 1 < w && !held(i + 1)) || (y && !held(i - w)) || (y + 1 < h && !held(i + w));
          t = edge ? 0 : 3 * Math.round(t / 3);
        }
        c = skin[Math.max(0, Math.min(15, Math.round(t)))];
      } else if (gun.z[i]) {
        let s = gun.s[i]; // and the hand's shadow falls on the gun, down and to the right; a dark line rounds it
        for (const [a, b, d] of [
          [-1, 0, 2],
          [1, 0, 2],
          [0, -1, 2],
          [0, 1, 2],
          [-1, -1, 1],
          [-2, -2, 1],
        ]) {
          const j = at(a, b);
          if (j >= 0 && held(j) && hand.z[j] < gun.z[i] && gun.z[i] - hand.z[j] < 0.09) {
            s -= d * 2;
            break;
          }
        }
        const k = gun.k[i],
          q = gun.z[i] / F,
          e = [(x + 0.5 - CX) * q - T[0], (CY + offset - y - 0.5) * q - T[1], gun.z[i] - T[2]],
          g = [0, 1, 2].map((j) => R[0][j] * e[0] + R[1][j] * e[1] + R[2][j] * e[2]);
        s = Math.max(0, cel ? 2 * Math.round(s / 2) : s);
        c = (gun.own[i] ? coat.optics || FACTORY : coat).shade(k, s, g, x, y, step);
        if (log && !gun.own[i] && coat.paint(k, s)) log.push(i, k, s, ...g);
      } else if (shut[i]) c = coat.finish[1][0];
      else continue;
      out.set([c[0], c[1], c[2], gun.z[i] && gun.k[i] === 5 && !held(i) ? CLEAR[gun.s[i]] : 255], i * 4);
    }
  return out;
}
// The same picture under a light, for the play area to lay over the plain one as strongly as the light is: the
// lamps' above it,
// and the fire's at the muzzle, each from how the light strikes the gun, and the hand's own round shape.
function lit(px, gun, hand, at, which, w = 192, h = 108, photonic = false, blue = false) {
  const N = w * h,
    out = new Uint8ClampedArray(px),
    fire = which === 'fire',
    V = new Float32Array(N),
    depth = hand && ((i) => hand.z[i]);
  for (let i = 0; i < N; i++) {
    if (!px[i * 4 + 3]) continue;
    if (px[i * 4 + 3] < 255) {
      out[i * 4 + 3] = 0;
      continue;
    }
    let v;
    if (hand && hand.z[i] > 0 && (!gun.z[i] || hand.z[i] < gun.z[i])) {
      const z = depth(i),
        side = (a, b) => {
          const p = a >= 0 && a < N && Math.abs(depth(a) - z) < 0.02 && depth(a) ? depth(a) : z,
            q = b >= 0 && b < N && Math.abs(depth(b) - z) < 0.02 && depth(b) ? depth(b) : z;
          return (q - p) / 2;
        },
        u = z / F,
        nx = side(i - 1, i + 1) / u,
        ny = -side(i - w, i + w) / u,
        l = Math.hypot(nx, ny, 1),
        n = [nx / l, ny / l, -1 / l];
      if (fire) {
        const p = [((i % w) + 0.5 - CX) * u, (CY - ((i / w) | 0) - 0.5) * u, z],
          d = [at[0] - p[0], at[1] - p[1], at[2] - p[2]],
          r = Math.hypot(...d);
        v = (Math.max(0, (n[0] * d[0] + n[1] * d[1] + n[2] * d[2]) / r) * 0.85 + 0.25) / (1 + r * r * 5);
      } else v = Math.max(0, n[1] * 0.95 - n[0] * 0.12 - n[2] * 0.3) * 0.8;
    } else if (gun.z[i]) v = gun.s[i] ? (fire ? gun.l[i] >> 4 : gun.l[i] & 15) / 15 : 0;
    else v = i < w ? 0 : V[i - w]; // a closed sliver is lit as what it runs down from
    if (photonic || blue) {
      // The baked lighting encodes surface orientation. Attenuate it from the
      // installed emitter and catch the forward-facing bevels.
      const palm = hand && hand.z[i] > 0 && (!gun.z[i] || hand.z[i] < gun.z[i]);
      const z = palm ? hand.z[i] : gun.z[i],
        x = (((i % w) + 0.5 - CX) * z) / F,
        y = ((CY - ((i / w) | 0) - 0.5) * z) / F;
      const r = Math.hypot(at[0] - x, at[1] - y, at[2] - z);
      const edge = !palm && (gun.s[i] >= 8 || gun.k[i] === 8);
      if (!palm && (gun.k[i] === 5 || gun.k[i] === 9)) v = 0;
      else if (z > 0) v = (v * (palm ? 0.32 : 0.93) + (edge ? 0.165 : 0.028)) / (1 + 3.4 * r * r);
      if (photonic && !palm && gun.k[i] === 3 && gun.s[i] >= 5) v = Math.max(v, 0.21);
    }
    V[i] = v;
    shine(px, out, i, v, fire, photonic, blue);
  }
  out.v = V;
  return out;
}
// A pixel under so much of a light, in four flat bands, as all its shading is.
function shine(px, out, i, v, fire, photonic = false, blue = false) {
  v = Math.round(Math.min(1, v * (fire ? 3.4 : 1.25)) * 4) / 4;
  const full = Math.min(1, Math.max(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) / 80); // the dark lines stay dark
  for (let c = 0; c < 3; c++) {
    const b = px[i * 4 + c];
    out[i * 4 + c] =
      photonic === 'jade'
        ? b * (1 + v * [0.04, 0.55, 0.29][c]) + [6, 74, 35][c] * v * full
        : photonic
          ? b * (1 + v * [0.67, 0.105, 0.08][c]) + [109, 12, 10][c] * v * full
          : blue
            ? b * (1 + v * [0.1, 0.36, 0.62][c]) + [7, 31, 64][c] * v * full
            : fire
              ? b * (1 + v * [0.5, 0.27, 0.05][c]) + [36, 19, 3][c] * v * full
              : b * (1 + v * 0.75) + 20 * v * full;
  }
}
if (typeof module !== 'undefined') module.exports = { stack, lit };
