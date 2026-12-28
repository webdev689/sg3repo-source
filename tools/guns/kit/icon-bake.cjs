// Model -> Z-tested assembly -> independent native-size projections.
// The surfaces are the same orthographic samples used for the inspection
// gallery. Their lighting is resolved before reducing to a sprite palette.
'use strict';
const assert = require('node:assert/strict');
const { W, H, K, A, Z, STRIDE } = require('../inspect.cjs');
const sat = (v, min, max) => Math.max(min, Math.min(max, v));
function surfaces(src) {
  const { o, left, right, top, bottom, field, levels } = src;
  const points = [];
  for (let y = top; y <= bottom; y++)
    for (let x = left; x <= right; x++) {
      const j = y * W + x,
        i = j * STRIDE;
      if (field[i + A] === 0) continue;
      const k = field[i + K];
      points.push({
        x: x + (o.dx || 0),
        y: y + (o.dy || 0),
        z: field[i + Z],
        k: k === 2 ? 3 : k,
        t: levels[j],
        alpha: field[i + A],
      });
    }
  return points;
}
function assemble(layers, pose) {
  let l = Infinity,
    t = Infinity,
    r = -Infinity,
    b = -Infinity;
  for (const { points } of layers)
    for (const p of points) {
      l = Math.min(l, p.x);
      r = Math.max(r, p.x);
      t = Math.min(t, p.y);
      b = Math.max(b, p.y);
    }
  const width = r + 1 - l,
    height = b + 1 - t,
    mask = new Array(width * height);
  for (const part of layers)
    for (const p of part.points) {
      const i = (p.y - t) * width + (p.x - l);
      if (!mask[i] || p.z < mask[i].p.z) mask[i] = { p, id: part.id };
    }
  const pixels = mask.filter(Boolean);
  const visible = {};
  let near = Infinity,
    far = -Infinity;
  for (const { p, id } of pixels) {
    visible[id] = (visible[id] || 0) + 1;
    near = Math.min(near, p.z);
    far = Math.max(far, p.z);
  }
  // A component on the far side (e.g. a laser) can be fully occluded in profile.
  assert(pixels.length > 0, 'Empty projection ' + pose.label);
  return { pose, l, t, width, height, pixels, near, far, visible };
}
// Weight the true area covered by a surface inside each output pixel.
// A small luminous aperture or a grazing metal edge must survive a footprint
// containing many more dark samples. Do not paint in missing shapes.
function project(scene, w, h, detail, frame = scene) {
  const { pose: o, l, t, width, height, pixels, near, far } = scene;
  const compact = w === 64;
  const zoom = Math.min((w - 4) / frame.width, (h - 4) / frame.height);
  const cx = (l + width / 2 - W / 2) / o.ortho - o.T[0],
    cy = (H / 2 - t - height / 2) / o.ortho - o.T[1];
  const ox = (w - width * zoom) / 2 - l * zoom,
    oy = (h - height * zoom) / 2 - t * zoom;
  const pitch = 1 / (o.ortho * zoom),
    z0 = near - 1.5 - o.T[2],
    zStep = (far - near) / 255;
  const lamp = (k) => k === 3 || k === 9 || (k === 6 && !o.burnt);
  const cells = new Array(w * h),
    final = new Array(w * h);
  for (const { p, id } of pixels) {
    const u = ox + p.x * zoom,
      v = oy + p.y * zoom;
    for (let y = Math.floor(v); y < v + zoom; y++)
      for (let x = Math.floor(u); x < u + zoom; x++) {
        const area =
          (Math.min(u + zoom, x + 1) - Math.max(u, x)) * (Math.min(v + zoom, y + 1) - Math.max(v, y)) * p.alpha;
        if (area < 1e-9) continue;
        const px = (cells[y * w + x] ??= { area: 0, types: [], total: 0 });
        const glass = id === 'dot' || id === 'optic' || id === 'scope';
        const k = glass && [0, 1, 4].includes(p.k) ? 10 + [0, 1, 4].indexOf(p.k) : p.k;
        const m = (px.types[k] ??= { k, area: 0, total: 0, z: 0, hi: 0, lo: 0 });
        px.area += area;
        px.total += area * p.t;
        m.area += area;
        m.total += area * p.t;
        m.z += area * p.z;
        m.hi += area * Math.max(0, p.t - 8);
        m.lo += area * Math.max(0, 5 - p.t);
      }
  }
  const ink = new Uint8Array(w * h).fill(255),
    depth = new Uint8Array(w * h);
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    if (!c || c.area < (compact ? 0.36 : 0.42)) continue;
    let best = 0,
      m;
    // Bias the compact icon toward small light sources without filling the
    // metal separator between the thermal lens and its segmented outer ring.
    for (const a of c.types) {
      if (!a) continue;
      const boost = { 3: compact ? 2.85 : 1.45, 5: 2, 6: o.burnt ? 1 : 2.6, 8: 2.15, 9: 1.65 }[a.k] || 1;
      if (a.area * boost > best) {
        m = a;
        best = a.area * boost;
      }
    }
    const k = m.k,
      glow = lamp(k);
    const mean = m.total / m.area;
    let level = glow ? mean : mean * 0.8 + (0.2 * c.total) / c.area;
    if (!glow) {
      level += (m.hi * 0.35 - m.lo * 0.28) / m.area;
      level = (level - 5.5) * 1.18 + 5.5;
    } else if (k === 3) level = Math.min(11, level - 0.85);
    final[i] = { k, z: m.z / m.area, level };
  }
  // Creases are found in the geometry rather than painted at fixed addresses.
  // Use a single hard outside line at each size and leave narrow apertures open.
  for (let i = 0; i < final.length; i++) {
    const f = final[i];
    if (!f) continue;
    const { k, z } = f;
    let light = 0,
      shadow = 0,
      local = 0;
    for (const d of [-w, -1, 1, w]) {
      const n = final[i + d],
        top = d === -w || d === -1;
      if (!n) {
        ink[i + d] = 0;
        if (top) light = Math.max(light, d === -w ? 1.6 : 0.5);
        else shadow = Math.max(shadow, d === w ? 1.55 : 0.6);
        continue;
      }
      if (lamp(n.k)) shadow = Math.max(shadow, 2.2);
      local += sat(f.level - n.level, -3, 3) / 4;
      const delta = n.z - z;
      if (delta > pitch * 1.1 && top) light = Math.max(light, d === -w ? 2 : 1.2);
      if (delta < -pitch * 1.1) shadow = Math.max(shadow, top ? 2.5 : 0.6);
    }
    // Keep even the deepest cuts on the material ramp. Only the outside line uses ink zero.
    const solid = [0, 1, 4, 8, 10, 11, 12].includes(k) || (k === 6 && o.burnt);
    let value = f.level + (solid ? light - shadow + local * 0.68 : 0);
    if (solid && value > 9) value = 9 + (value - 9) * 0.58;
    const tone = sat(Math.round(value), solid ? 1 : 0, 14);
    ink[i] = (k << 4) | tone;
    depth[i] = sat(Math.round((z - near) / zStep), 0, 255);
  }
  detail?.({ ink, depth, w, h, pitch, zStep, cells });
  const bins = [];
  for (let y = 0; y < h; y++) {
    const begin = y * w;
    let start = 0,
      end = w;
    while (start < w && ink[begin + start] === 255) start++;
    if (start === w) {
      bins.push(0, 0);
      continue;
    }
    while (end > start && ink[begin + end - 1] === 255) end--;
    assert(start >= 1 && end < w && y > 0 && y < h - 1, 'Clipped inventory border');
    bins.push(end, start);
    for (let x = start; x < end; x++) bins.push(ink[begin + x], depth[begin + x]);
  }
  const rnd = (v) => +v.toFixed(8);
  const entry = {
    cx: rnd(cx),
    cy: rnd(cy),
    pitch: rnd(pitch),
    z0: rnd(z0),
    zStep: rnd(zStep),
    data: Buffer.from(bins).toString('base64'),
  };
  return entry;
}

// One bright native pixel along the upper-left edge of each step, a dark
// lip on the opposite face. Hide the little successive steps of cylinders.
// Fittings fill their own canvas. At the much coarser rifle pitch, use
// shallower steps and keep the brightest metal samples on rolled edges.
function rim({ ink, depth, w, zStep, pitch, cells }, rifle = false) {
  const step = rifle ? Math.max(0.007, pitch * 0.75) : pitch * 2.8;
  const source = ink.slice();
  for (let i = 0; i < source.length; i++) {
    if (!source[i] || source[i] === 255) continue;
    const type = source[i] >> 4;
    if (rifle && ![0, 1, 4, 10, 11, 12].includes(type)) continue;
    const edge = (offset) => {
      const j = i + offset;
      if (source[j] === 255 || (!source[j] && !depth[j])) return 1;
      const z = (depth[j] - depth[i]) * zStep;
      if (Math.abs(z) > step) return Math.sign(z);
      if (type === source[j] >> 4) return 0;
      return rifle ? 0.45 : 0.55;
    };
    const up = edge(-w),
      left = edge(-1),
      down = edge(w),
      right = edge(1);
    const lit = Math.max(0, up, left * (rifle ? 0.7 : 0.57));
    const shade = rifle
      ? Math.max(0, down, right * 0.5, -up, -left * 0.65)
      : Math.max(0, down, right * 0.48, -up * 0.84, -left * 0.5);
    let tone = source[i] & 15;
    if (rifle) {
      const m = cells[i].types[type];
      const sheen = Math.min(1, m.hi / m.area / 2);
      if (lit > 0) tone = Math.max(tone, 4 + lit * (type === 4 || type === 12 ? 5.2 : 7.8) + sheen);
      if (shade > 0 && lit < 0.55) tone = Math.min(tone, Math.max(2, tone * (1 - 0.37 * shade)));
      else if (!lit && tone > 6) tone += sheen;
    } else if (lit > 0) tone = Math.max(tone, (type === 3 ? 7 : type === 4 ? 3.5 : 5.5) + 6.5 * lit);
    else if (shade > 0) tone *= 1 - 0.48 * shade;
    ink[i] = (type << 4) | Math.max(1, Math.min(14, Math.round(tone)));
  }
}

module.exports = { surfaces, assemble, project, rim };
