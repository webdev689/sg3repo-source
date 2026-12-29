// Compare the baked gun and the live hand by depth. Reconstruct the paint position from the gun pose.
// For a moving finish, keep only its painted pixels, materials, tones and coordinates for the next redraw.
function stack(
  gun,
  hand,
  skin,
  coat,
  { R, T, offset = 0 },
  w = 192,
  h = 108,
  step = 0,
  log,
  still = 0,
  outline = 'dark',
) {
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
      if (under[i] >= 0) c = skin[Math.min(14, 2 * Math.round(under[i] / 2))];
      else if (side[i]) {
        let j = i + side[i] + 1;
        const l = x && (held(i - 1) || gun.z[i - 1]);
        c = coat.finish[gun.k[j] || 1][Math.max(2, gun.s[j] - (l ? 4 : 2))];
      } else if (held(i)) {
        // The upper-left key casts a short shadow onto the lower surface. Cap it at the nearest
        // contact so a corner does not collect the same shadow three times.
        let shade = 0;
        for (const [a, b] of [
          [-1, 0],
          [0, -1],
          [1, 0],
          [0, 1],
          [-1, -1],
          [-2, -2],
        ]) {
          const j = at(a, b);
          if (j < 0) continue;
          if (held(j)) {
            // A curled digit shades the one behind it, never its own flank.
            if (hand.part[i] !== hand.part[j] && hand.z[i] - hand.z[j] > 0.009 && a * b === 0)
              shade = Math.max(shade, 2);
          } else if (gun.z[j]) {
            const gap = hand.z[i] - gun.z[j];
            if (gap > 0 && gap < 0.095) shade = Math.max(shade, a + b > 0 || a === -2 ? 1.4 : 2.8);
          }
        }
        c = skin[Math.max(0, Math.min(14, 2 * Math.round((hand.v[i] - shade) / 2)))];
      } else if (gun.z[i]) {
        let s = gun.s[i];
        for (const [a, b, shade] of [
          [-1, 0, 4],
          [0, -1, 4],
          [-1, -1, 4],
          [1, 0, 2],
          [0, 1, 2],
          [-2, -2, 2],
        ]) {
          const j = at(a, b);
          if (j < 0 || !held(j)) continue;
          const gap = gun.z[i] - hand.z[j];
          if (gap > 0 && gap < 0.09) {
            // Contact keeps the material's shadow colour. Only a drawn outline reaches black.
            if (s > 0) s = Math.max(2, s - shade);
            break;
          }
        }
        const k = gun.k[i],
          q = gun.z[i] / F,
          e = [(x + 0.5 - CX) * q - T[0], (CY + offset - y - 0.5) * q - T[1], gun.z[i] - T[2]],
          g = [0, 1, 2].map((j) => R[0][j] * e[0] + R[1][j] * e[1] + R[2][j] * e[2]);
        s = Math.max(0, 2 * Math.round(s / 2));
        // Compare outer edges only. Leave seams, glass, the hand and contact shadows alone.
        // Along the silhouette recover the nearest painted face's tone in the same material.
        if (outline !== 'dark' && !s && !gun.s[i] && (k === 0 || k === 1 || k === 4)) {
          let edge = false,
            tone = 0;
          for (const j of [at(-1, 0), at(1, 0), at(0, -1), at(0, 1)]) {
            if (j < 0) continue;
            if (empty(j) && !shut[j]) edge = true;
            if (!held(j) && gun.z[j] && gun.k[j] === k) tone = Math.max(tone, gun.s[j]);
          }
          if (edge) s = outline === 'soft' ? 4 : Math.max(6, Math.min(10, tone));
        }
        const fixed = gun.own[i] === 1;
        c = (fixed ? coat.optics || FACTORY : coat).shade(k, s, g, x, y, step);
        if (log && !fixed && coat.paint(k, s)) log.push(i, k, s, ...g);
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
    depth = hand && hand.z;
  for (let i = 0; i < N; i++) {
    if (!px[i * 4 + 3]) continue;
    if (px[i * 4 + 3] < 255) {
      out[i * 4 + 3] = 0;
      continue;
    }
    let v;
    const palm = hand && hand.z[i] > 0 && (!gun.z[i] || hand.z[i] < gun.z[i]);
    if (palm) {
      // Use a one-sided slope at a silhouette. A different finger across a depth step
      // must not tip this one into the light.
      const z = depth[i],
        x = i % w,
        u = z / F,
        slope = (a, b) => {
          const p = depth[a],
            q = depth[b],
            left = Math.abs(p - z) < 0.013,
            right = Math.abs(q - z) < 0.013;
          return ((right ? q - z : 0) + (left ? z - p : 0)) / ((left && right ? 2 : 1) * u);
        },
        nx = slope(x ? i - 1 : -1, x < w - 1 ? i + 1 : -1),
        ny = slope(i + w < N ? i + w : -1, i - w),
        len = Math.hypot(nx, ny, 1);
      if (fire) {
        const dx = at[0] - (x + 0.5 - CX) * u,
          dy = at[1] - (CY - ((i / w) | 0) - 0.5) * u,
          dz = at[2] - z,
          r = Math.max(0.001, Math.hypot(dx, dy, dz)),
          facing = Math.max(0, (nx * dx + ny * dy - dz) / (len * r));
        // One falloff, including coloured emitters. Keep the reflected light on skin modest.
        v = (0.17 + 0.42 * facing) / (1 + 5 * r * r);
      } else v = 0.48 * Math.max(0, (ny * 0.95 - nx * 0.12 + 0.3) / len);
    } else if (gun.z[i]) {
      const k = gun.k[i],
        s = gun.s[i];
      // Glass is composited only once. Lit inserts and the aiming bead have their own light.
      if (!s || k === 5 || k === 6 || k === 9) continue;
      v = (fire ? gun.l[i] >> 4 : gun.l[i] & 15) / 15;
      if (photonic || blue) {
        const z = gun.z[i],
          u = z / F,
          x = ((i % w) + 0.5 - CX) * u,
          y = (CY - ((i / w) | 0) - 0.5) * u,
          r = Math.hypot(at[0] - x, at[1] - y, at[2] - z);
        // The installed emitter catches bevels near the muzzle, never the dark seams.
        v = (v + (s >= 8 || k === 8 ? 0.14 : 0.025)) / (1 + 3.4 * r * r);
        if (photonic && k === 3 && s >= 5) v = Math.max(v, 0.17);
      }
      // Rubber takes diffuse light. Polished copper and brass throw a sharper glint.
      v *= k === 4 ? 0.48 : k === 2 || k === 8 ? 1.17 : k === 1 ? 0.88 : 1;
    } else v = i < w ? 0 : V[i - w]; // a closed sliver is lit as what it runs down from
    V[i] = v;
    shine(px, out, i, V[i], fire, photonic, blue);
  }
  out.v = V;
  return out;
}
// A pixel under so much of a light, in four flat bands, as all its shading is.
function shine(px, out, i, v, fire, photonic = false, blue = false) {
  const j = i * 4,
    band = Math.round(Math.min(1, v * (fire ? 3.4 : 1.25)) * 4) / 4,
    peak = Math.max(px[j], px[j + 1], px[j + 2]),
    strength = band * Math.min(1, Math.max(0, (peak - 16) / 104)),
    tint =
      photonic === 'jade'
        ? [0.065, 0.67, 0.32]
        : photonic
          ? [0.74, 0.11, 0.08]
          : blue
            ? [0.08, 0.38, 0.68]
            : fire
              ? [0.58, 0.29, 0.07]
              : [0.42, 0.44, 0.48];
  // Spend only a fraction of each channel's remaining headroom. A pale facet
  // keeps its colour and stays distinct from the next step up, even at full flash.
  for (let c = 0; c < 3; c++) {
    const b = px[j + c];
    out[j + c] = b + Math.max(0, 254 - b) * strength * tint[c];
  }
}
if (typeof module !== 'undefined') module.exports = { stack, lit };
