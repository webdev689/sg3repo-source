// Downed hulls look out onto the terrain of the operation. Draw the four views with the
// same province colours and lighting. Each face gets its own stretch of the landscape.
import { tone } from './ecology.ts';
import type { ExpeditionPlan, Side } from './expeditionPlan.ts';
import { rockFace } from './shiftRelief.ts';
import { landingIndex } from './shiftBearing.ts';
import { bodies, iceStation, mast, sunlight, sunPosition, type Brush } from './shiftBrush.ts';
import type { Terrain } from './provinces.ts';

const width = 960,
  height = 320;
const ink = (colour: number) => '#' + colour.toString(16).padStart(6, '0');
const mix = (a: number, b: number, by: number) => ink(tone(a, b, by));

function coast(b: Brush, plan: ExpeditionPlan, side: Side) {
  const { land: p, night } = sunlight(plan);
  const { r, n, rect, line } = b;
  const [low, mid, high, rock, cap] = p.land;
  const shade = mix(rock, 0x08101f, 0.57),
    rim = mix(cap, p.haze, 0.56);
  const mist = ink(p.haze),
    foam = mix(p.haze, 0xffffff, 0.65 - 0.49 * night);
  const sun = sunPosition(plan, side);
  // Give the next district its own skyline. Keep tall landmarks just off
  // the centre post on one bearing and across the water on the reverse.
  const district = Math.max(0, landingIndex(plan.province, plan.at));
  const west = side === 'W' || side === 'E';
  const focus = (west !== (district % 3 === 2) ? 318 : 506) + r() * 110;
  const relief = [1, 0.83, 1.17, 1.06, 0.94][district % 5]!;

  // The more distant ridges pick up the haze of the planet. Keep the highest
  // contrast on the lower slopes, at the scale of the foreground vegetation.
  function range(y: number, depth: number, colour: string, seed: number) {
    for (let x = 0; x < width; x++) {
      const v =
        y - depth * relief * (n(x, 27, 116, seed) + n(x, 6, 31, seed) * 0.28 + n(x, 1, 7, seed) * 0.09) - 2 * r();
      rect(x, v, 1, height - v, colour);
    }
  }

  // Distant ripples merge at the horizon. Specular reflections fall under the
  // sun and terminate at the feet of the nearer headlands.
  function flood(y: number) {
    const sea = b.ctx.createLinearGradient(0, y, 0, height);
    sea.addColorStop(0, mix(p.water, p.haze, 0.54));
    sea.addColorStop(0.32, ink(p.water));
    sea.addColorStop(1, mix(p.water, rock, 0.67));
    rect(0, y, width, height - y, sea);
    for (let i = 0; i < 510; i++) {
      const x = r() * width,
        t = r() ** 1.4;
      const glint = sun && Math.abs(x - sun.x) < (40 + 110 * t) * r();
      rect(
        x,
        y + t * (height - y),
        (6 + 42 * t) * r() + 2,
        1 + 2 * r() * t,
        glint ? '#fff4c6c8' : i % 3 ? foam + '35' : shade + '33',
      );
    }
  }

  function bridge(left: number, spans: number, y: number, broken = false) {
    const metal = mix(rock, p.sky, 0.28);
    for (let i = 0; i < spans; i++) {
      const x = left + 46 * i;
      if (broken && i === Math.floor(spans / 2)) {
        line(x, y, x + 21, y + 29, 4, metal);
        line(x + 46, y, x + 35, y + 6, 3, metal);
        continue;
      }
      rect(x, y, 46, 5, metal);
      rect(x, y, 46, 1, rim);
      rect(x + 20, y + 3, 6, 31, metal);
      line(x + 6, y + 4, x + 21, y + 15, 2, metal);
      line(x + 38, y + 4, x + 23, y + 15, 2, metal);
      rect(x + 18, y + 33, 12, 2, metal);
      if (!(i % 2)) rect(x + 21, y - 2, 3, 2, '#ffcf84');
    }
  }

  // Small shelves break up the vertical clefts in the sea cliffs. Keep a
  // sliver of soil above the rim and a line of spray where the sea meets it.
  function cliff(x: number, top: number, base: number) {
    const cuts = n(x, 41, 13) + n(x, 29, 5) * 0.32;
    const wall = mix(rock, 0x08101f, Math.max(0, 0.62 - cuts * 0.55));
    rect(x, top, 1, base - top, wall);
    for (let i = 1; i <= 3; i++) {
      const y = base - i * 16 + 21 * n(x, i * 19, 46) - 8;
      if (y > top) rect(x, y, 1, 1 + 5 * n(x, 3, 11), i % 2 ? shade + '87' : ink(cap) + '45');
    }
    rect(x, top, 1, 3 + 0.11 * (base - top) * n(x, 12, 23), ink(high));
    if (r() > 0.3) rect(x, top, 1, 3 * r(), ink(low));
    rect(x, base - 5, 1, 5, shade + '73');
  }
  return {
    ...b,
    cliff,
    p,
    district,
    relief,
    low,
    mid,
    high,
    rock,
    cap,
    shade,
    rim,
    mist,
    foam,
    side,
    sun,
    focus,
    range,
    flood,
    bridge,
  };
}
type View = ReturnType<typeof coast>;

function sky(v: View, plan: ExpeditionPlan) {
  const { p, sun, mist, foam, n, r, rect, glow } = v;
  v.sky(ink(p.sky), mist, ink(p.land[1]));
  if (sun) {
    glow(sun.x, sun.y, 185, mist + 'd9');
    glow(sun.x, sun.y, 53, '#fff8e8e6');
    v.disk(sun.x, sun.y, 17, '#fff8dc');
  }
  bodies(v, plan, v.side);
  const storm = p.terrain === 'storm';
  const shadow = mix(p.sky, p.land[3], 0.34);
  // Light catches the underside of the high cloud bank. Small detached wisps
  // run with the same wind and pick up a little of the colour of the surface.
  for (let x = 0; x < width; x += 2) {
    const top = 58 + 28 * n(x, 46, 105) + 13 * n(x, 3, 32) + 5 * n(x, 72, 8);
    const bottom = 68 + 26 * n(x, 188, 185);
    if (top > bottom) continue;
    rect(x, top, 2, bottom - top, storm ? shadow + '8a' : mist + '44');
    rect(x, bottom, 2, 1, foam + '59');
  }
  for (let i = 0; i < 76; i++) {
    const x = r() * width,
      y = 44 + r() * 92;
    rect(x, y, 12 + r() * 117, 1 + r() * 2, i % 2 ? shadow + '14' : foam + '28');
  }
  if (plan.seed >= 109) rockFace(v, plan, v.side);
  else v.range(173, 53, mix(p.land[2], p.haze, 0.68), 11);
}

// Snow survives on the shoulders of the peaks. A deep blue crack in each slab
// reveals the stratification of the calving face just below the station.
function shelf(v: View) {
  const { p, n, r, rect, line, focus, cap, foam, rock, shade, side } = v;
  for (const j of [0, 1]) {
    const face = mix(rock, p.haze, j ? 0.11 : 0.39);
    const cold = mix(rock, p.water, 0.58);
    const shadow = mix(cap, p.water, j ? 0.48 : 0.28);
    const peak = (x: number) =>
      80 + 52 * j + 85 * v.relief * Math.abs(2 * n(x, 36, 115, j) - 1) + 34 * n(x, 87, 36, j) + 9 * n(x, 1, 7, j);
    for (let x = 0; x < width; x++) {
      const y = peak(x) - 2 * r(),
        slope = Math.max(0, Math.min(1, 0.5 + (peak(x - 12) - peak(x + 12)) / 32));
      const snow = 6 + (28 + 35 * slope) * n(x, 16, 17, j) * n(x, j, 68);
      rect(x, y, 1, height - y, j ? cold : face);
      rect(x, y, 1, snow + 21 * slope * n(x, 7, 16, j), mix(rock, cap, j ? 0.21 : 0.51));
      rect(x, y, 1, snow, slope > 0.5 ? ink(cap) : shadow);
      if (slope > 0.5) rect(x, y, 1, 3, foam);
      if (r() < 0.24) rect(x, y + 3 + snow * r(), 2, 3, face + '4d');
    }
  }
  const ice = mix(cap, p.water, 0.45);
  for (let x = -8; x < width;) {
    const w = 8 + Math.floor(20 * r());
    const station = side !== 'S' && x + w > focus - 56 && x < focus + 56;
    const y = station ? 176 + r() * 5 : 191 + 31 * n(x, 33, 105) + 11 * r();
    rect(x, y, w, height - y, ice);
    rect(x, y, w, 5, ink(cap));
    rect(x, y + 5, w * 0.46, height - y, ink(p.water));
    rect(x, y + 5, w * 0.72, 7 * r(), foam);
    line(x + w - 3, y + 5, x + w * 0.46, y + 13 + 37 * r(), 2, ink(cap));
    rect(x + w / 2, y + 7, 2, 13 + r() * 16, ink(cap) + '7c');
    x += w;
  }
  iceStation(v, side, v.district, focus, shade, ink(cap), ice, foam);
  v.flood(247);
  for (let i = 0; i < 26; i++) {
    const x = r() * width,
      y = 248 + 69 * r(),
      w = 12 + 62 * r();
    rect(x, y, w, 6, ice);
    rect(x + 3, y - 2, w - 5, 3, ink(cap));
  }
}

// Treetops open into several flat, overlapping fans. The closest salt trees
// show their prop roots and pendulous seed pods above the flooded channel.
function marsh(v: View) {
  const { r, p, high, rock, cap, focus, rect, line, glow, shade } = v;
  function tree(x: number, y: number, h: number, trunk: string, crown: string) {
    const u = x + (r() - 0.5) * h * 0.56,
      top = y - h;
    const thick = Math.ceil(h / 24);
    line(x, y - h * 0.15, u, top, thick, trunk);
    for (let k = 0; k < 9; k++) {
      const a = u + (r() - 0.5) * h,
        b = top - h * 0.15 * r();
      line(u + 2, top + h * 0.31, a, b, Math.ceil(thick / 3), trunk);
      const w = h * (0.13 + 0.19 * r());
      rect(a - w, b, w * 2, 0.09 * h, crown);
      rect(a - w * 0.6, b - h * 0.04, w, h * 0.05, crown);
      rect(a - w / 2, b - h * 0.04, w * 0.74, 2, ink(cap) + '8c');
      if (h > 80) {
        for (let i = 0; i < 12; i++) {
          const px = a + (r() - 0.5) * w * 2,
            py = b + h * 0.11 * r() - 7;
          rect(px, py, 4 + r() * 6, 6 + r() * 8, i % 3 ? crown : ink(high));
          if (i % 4 === 0) rect(px, py, 5, 2, ink(cap));
        }
        const root = x + h * (r() - 0.5) * 0.74;
        line(x + 1, y - h * 0.26, root, y, 3, trunk);
        rect(root - 3, y, 15, 2, crown);
        rect(root, y + 4 + r() * 35, 23, 2, shade + '77');
        const pod = b + 12 + r() * 44;
        line(a, b + 4, a, pod, 1, trunk);
        if (k % 2 === 0) {
          rect(a - 1, pod, 3, 6, '#ffe397');
          glow(a, pod, 11, '#ffe5608d');
        }
      }
    }
  }
  for (const layer of [0, 1]) {
    const trunk = mix(rock, p.haze, layer ? 0.13 : 0.47);
    const crown = mix(high, p.haze, layer ? 0.19 : 0.48);
    const y = 174 + 24 * layer;
    for (let x = 0; x < width; x += 28 + r() * 30) tree(x, y, 31 + 42 * r(), trunk, crown);
    v.range(y + 19, 32, trunk, layer);
  }
  v.flood(198);
  if (v.side !== 'S') {
    v.bridge(focus - 184, 8, 177);
    for (let i = 0; i < 5; i++) {
      const x = focus + i * 26;
      rect(x - 14, 159, 28, 18, shade);
      rect(x - 17, 156, 34, 4, ink(cap));
      rect(x - 9, 163, 10, 3, '#ffcc84');
    }
    if (v.side === 'N') mast(v, focus + 26, 157, 49, shade, ink(cap));
    else {
      const lean = v.side === 'E' ? 20 : -20;
      for (let i = 0; i < 2; i++) {
        const x = focus + i * 96;
        line(x, 157, x + lean, 133, 2, shade);
        line(x + lean, 133, x + lean, 154, 1, shade);
        rect(x + lean - 4, 149, 8, 7, shade);
      }
    }
  }
  for (const x of [81, 192, 280, 708, 785, 902]) {
    if (Math.abs(focus - x) < 110) continue;
    tree(x, 224 + r() * 57, 97 + r() * 51, shade, mix(high, rock, 0.55));
  }
  for (let i = 0; i < 102; i++) {
    const x = r() * width,
      y = 109 + r() * 163;
    rect(x, y, 2, 1 + r() * 2, '#f4f69bad');
    if (i % 6 === 0) glow(x, y, 6, '#f0fa797b');
  }
}

// Lava splits on the lip of the cone. A black, broken ore line crosses the
// lowest of the flows. The smelter and the vent are on different bearings.
function cinders(v: View) {
  const { r, n, p, shade, rock, high, cap, focus, side, rect, line, glow } = v;
  const hot = ink(p.water),
    flame = mix(p.water, 0xffec9a, 0.73);
  v.range(201, 72, mix(high, p.haze, 0.36), 19);
  const vent = side === 'N' || side === 'S',
    x0 = vent ? focus : width - focus;
  const top = vent ? 98 : 148;
  for (let i = 0; i < 58; i++) {
    const x = x0 - i * 4 + 11 * Math.sin(i * 0.24);
    glow(x, top - i * 1.6, 15 + i * 0.96 + r() * 11, shade + '34');
  }
  const face = mix(rock, cap, 0.22);
  for (let x = 0; x < width; x++) {
    const slope = Math.max(0, Math.abs(x - x0) - 18);
    const y = Math.min(199, top + slope * 0.49) + 9 * n(x, 2, 41) + 3 * r();
    rect(x, y, 1, height - y, x < x0 || n(x, 8, 16) > 0.68 ? face : ink(rock));
    if (slope < 3) rect(x, y - 3, 1, 4, flame);
  }
  for (const dir of [-1, 1]) {
    let x = x0 + dir * 9;
    for (let y = top + 5; y < 208; y++) {
      x += dir * (1 + r() * 0.9) + 2.4 * Math.sin(y * 0.31);
      rect(x, y, 5, 1, hot);
      rect(x + 1, y, 2, 1, flame);
      if (y % 11 === 0) glow(x, y, 21, hot + 'a3');
    }
  }
  glow(x0, top, 78, hot + 'cc');
  v.flood(207);
  if (side !== 'N') v.bridge(-19, 22, 176, side !== 'W');
  const plant = vent ? width - focus : focus;
  if (side !== 'S') {
    for (let i = 0; i < 4; i++) {
      const x = plant - 55 + i * 31,
        y = 85 + r() * 54;
      for (let j = 0; j < 25; j++) glow(x - j * 2.5 - 6 * Math.sin(j * 0.3), y - 1.7 * j, 6 + 0.5 * j, shade + '55');
      rect(x - 5, y, 10, 204 - y, shade);
      rect(x + 3, y, 1, 194 - y, hot);
      rect(x - 7, y + 6, 14, 5, shade);
      for (let j = 0; j < 4; j++) rect(x - 6, y + 19 + j * 13, 12, 2, ink(cap));
      rect(x - 4, y - 2, 8, 4, flame);
      glow(x, y, 27, hot + 'c0');
      line(x + 5, y + 25, x + 19, 180, 2, shade);
    }
    for (let i = 0; i < 31; i++) {
      const x = plant - 114 + r() * 202,
        y = 151 + r() * 30,
        w = 9 + 26 * r();
      rect(x, y, w, 207 - y, shade);
      rect(x, y, w, 2, ink(cap));
      if (i % 2 === 0) rect(x + 1, y + 5, w * 0.66, 2, flame);
    }
  }
  v.range(284, 63, shade, 5);
  for (let i = 0; i < 86; i++) rect(r() * width, 115 + r() * 164, 2, 1 + r() * 3, flame);
}

function archipelago(v: View) {
  const { r, n, p, high, rock, focus, side, shade, foam, rect, glow, line } = v;
  v.range(204, 61, mix(high, p.haze, 0.4), 4);
  v.flood(178);
  const tower = side === 'N' || side === 'E';
  const start = focus - 23;
  if (side !== 'N') v.bridge(start, 16, 161);
  // The top of the islet supports a pilot light or a loading jib. Its walls
  // step out into the surf, with a broken reflection beneath each outcrop.
  function island(at: number, y: number, w: number, rise: number) {
    for (let i = -w; i < w; i++) {
      const x = at + i,
        t = Math.abs(i / w);
      const h = rise * Math.sqrt(1 - t * t) * (0.75 + 0.29 * n(x, 7, 32));
      const cliff = y - h - 2 * r();
      v.cliff(x, cliff, y);
      if (i % 6 === 0 && t > 0.32 && t < 0.74 && n(x, 25, 23) > 0.4) {
        const top = cliff - 4 - n(x, 24, 6) * 17;
        line(x, cliff, x + 4, top, 2, shade);
        rect(x - 5, top - 3, 17, 6, ink(high));
        rect(x, top - 5, 9, 2, ink(v.mid));
      }
      rect(x, y, 1, 4 + 21 * r(), shade + '68');
      if (i % 6 === 0) rect(x - 5, y + r() * 5, 13, 1, foam);
    }
  }
  island(focus, 207, 112, 68);
  rect(focus - 16, 151, 36, 11, shade);
  if (tower) {
    for (let j = 0; j < 55; j++) {
      const w = 6 + j / 10;
      rect(focus - w, 107 + j, 2 * w, 1, Math.floor(j / 14) % 2 ? shade : foam);
      rect(focus + 2, 107 + j, w - 2, 1, shade + '69');
    }
    rect(focus - 12, 102, 24, 5, shade);
    rect(focus - 7, 89, 14, 13, shade);
    rect(focus - 5, 92, 10, 7, '#fffcbf');
    rect(focus - 10, 88, 20, 3, shade);
    rect(focus, 78, 1, 11, shade);
    glow(focus, 95, 33, '#ffde919e');
  } else {
    rect(focus, 99, 6, 60, shade);
    rect(focus - 25, 111, 104, 5, shade);
    line(focus, 91, focus + 76, 111, 2, shade);
    line(focus, 91, focus - 22, 111, 2, shade);
    rect(focus - 12, 112, 17, 11, shade);
    rect(focus - 10, 115, 7, 3, '#ffe89e');
    rect(focus + 66, 115, 1, 21, shade);
    rect(focus + 54, 135, 23, 11, ink(rock));
  }
  island(focus + 425, 208, 118, 52);
  island(76, 246, 167, 98);
  island(884, 276, 134, 85);
  for (let i = 0; i < 5; i++) {
    const x = 256 + i * 95 + r() * 57,
      y = 221 + r() * 59;
    rect(x, y, 22, 4, shade);
    rect(x + 4, y - 5, 9, 5, foam);
    rect(x + 8, y - 15, 1, 11, shade);
    rect(x + 3, y + 4, 29, 1, foam);
  }
}

function basin(v: View) {
  const { r, n, p, focus, low, high, cap, rock, rim, shade, rect } = v;
  // Remnants of the fractured rim. The hard cap overhangs the eroded strata.
  for (const j of [0, 1]) {
    const lit = mix(high, p.haze, j ? 0.26 : 0.55);
    const dark = mix(rock, p.haze, j ? 0.14 : 0.39);
    for (let i = 0; i < 10; i++) {
      const centre = i * 108 - 38 + 83 * r(),
        w = 8 + r() * 53;
      const top = 85 + 33 * j + r() * 45;
      if (Math.abs(centre - focus) < 90 && j) continue;
      for (let x = -90; x <= 90; x++) {
        const u = centre + x,
          slope = Math.max(0, Math.abs(x) - w);
        const y = top + Math.sqrt(slope) * 14 + n(u, 27, 26) * 6 + 2 * r();
        if (y > 212) continue;
        rect(u, y, 1, 220 - y, x > 0 && n(u, 3, 14) > 0.25 ? dark : lit);
        if (slope > 1) continue;
        rect(u, y, 1, 4, rim);
        for (const band of [9, 15, 28]) rect(u, y + band, 1, 3, dark + '70');
      }
    }
  }
  v.flood(197);
  if (v.side === 'E' || v.side === 'S') {
    v.bridge(-42, 23, 167, v.side === 'S');
    mast(v, focus, 167, 62, shade, rim);
  } else {
    // A long freight train slipping behind the dunes on the lake shore.
    rect(0, 192, width, 6, ink(rock));
    const start = focus - 175;
    for (let i = 0; i < 13; i++) {
      const x = start + i * 28;
      rect(x, 181, 26, 10, shade);
      rect(x + 1, 180, 24, 3, i % 3 ? ink(high) : ink(cap));
      rect(x - 1, 189, 28, 3, shade);
      if (!(i % 4)) rect(x + 2, 184, 4, 3, '#ffda8e');
    }
    rect(start - 5, 172, 23, 16, shade);
    rect(start - 6, 175, 14, 4, '#ffe1a1');
  }
  // The advancing dune fronts have a narrow windward ridge and a broad slip face.
  for (let j = 0; j < 4; j++) {
    const sand = mix(cap, low, j / 4),
      shadow = mix(high, rock, j * 0.22);
    const phase = r() * 5;
    for (let x = 0; x < width; x++) {
      const slope = Math.sin(x / 138 + phase) + 0.32 * Math.sin(x / 62 + phase);
      const y = 220 + j * 25 + 29 * slope + 8 * n(x, 4, 59, j);
      rect(x, y, 1, height - y, shadow);
      rect(x, y, 1, 7 + 28 * n(x, 37, 106, j), sand);
      rect(x, y, 1, 2, rim);
      if (r() < 0.06) rect(x, y + 5 + r() * 13, 2 + 12 * r(), 1, shadow + '4a');
    }
  }
}

function city(v: View) {
  const { p, r, mid, high, cap, shade, rim, focus, side, rect, glow } = v;
  const light = mix(p.haze, 0xfffaff, 0.52);
  function crystal(x: number, y: number, h: number, tilt: number) {
    const base = h * (0.09 + r() * 0.1);
    for (let j = 0; j < h; j++) {
      const t = j / h,
        u = x + (1 - t) * tilt;
      const w = base * Math.min(1, t * 3.3) * (1 - 0.29 * t);
      const ledge = t < 0.32;
      rect(u - w, y - h + j, w * 2, 1, ledge ? ink(mid) : ink(high));
      rect(u - w, y - h + j, w * (0.54 + 0.86 * t), 1, ledge ? rim : ink(cap));
      rect(u - w, y - h + j, 2, 1, light);
    }
    glow(x + tilt, y - h, 21, light + 'a6');
  }
  for (let i = 0; i < 26; i++) crystal(r() * width, 192, 15 + 72 * r(), (r() - 0.5) * 48);
  rect(0, 96, width, height - 96, ink(p.haze) + '3f');
  // The city wall is still intact beyond the breach. A few upper floors
  // have lost their cladding and leave only the frame and the lift core.
  for (let x = -9; x < width;) {
    const w = Math.floor(13 + 28 * r());
    const top = 188 - Math.floor(75 * r() ** 2 + 14 * r());
    rect(x, top, w, 220 - top, shade);
    rect(x, top, w * 0.26, 220 - top, ink(high));
    rect(x + 3, top - 5, w * 0.55, 6, shade);
    if (r() < 0.3) {
      for (let i = 0; i < 3; i++) {
        rect(x, top - 26 + 9 * i, w - 4, 2, shade);
        rect(x + 3 + ((w - 10) * i) / 2, top - 28, 2, 28, shade);
      }
    }
    for (let y = top + 5; y < 202; y += 7) {
      rect(x + 1, y, w - 4, 2, ink(mid) + '66');
      if (r() < 0.24) rect(x + 3, y, 5, 2, '#ffb173');
    }
    x += w + Math.floor(9 * r());
  }
  v.flood(207);
  rect(0, 187, width, 18, shade);
  for (let i = 0; i < 20; i++) rect(i * 49, 179, 10, 29, ink(high));
  for (const at of [focus, 81, 852]) {
    const h = at === focus ? 123 : 70;
    for (const t of [-1, 1, -0.5, 0.4, 0])
      crystal(
        at + 55 * t,
        228,
        h * (0.79 + 0.31 * r() - Math.abs(t) * 0.47),
        t * 38 + (side === 'W' ? -17 : 14) + 24 * (r() - 0.5),
      );
    glow(at, 223, 72, ink(cap) + '8f');
    for (let i = 0; i < 62; i++) rect(at - 72 + r() * 144, 228 + 64 * r(), 4 + r() * 22, 2, rim + '74');
  }
  v.range(299, 53, shade, 4);
  for (let i = 0; i < 76; i++) rect(width * r(), 120 + 152 * r(), 1, 1 + r() * 4, light);
}

function gale(v: View) {
  const { r, n, p, high, shade, rim, foam, focus, side, rect, line, glow } = v;
  // Counter-lit rain curtains under the squall. The flash breaks into smaller
  // branches as it approaches the headland on the far side of the strait.
  for (let x = 0; x < width; x += 2) {
    const y = 65 + 37 * n(x, 43, 77) + 14 * n(x, 31, 13);
    rect(x, 0, 2, y, ink(p.sky) + '94');
    if (n(x, 64, 91) > 0.52) {
      rect(x, y, 2, 176 - y, ink(p.sky) + '2d');
      if (r() > 0.72) line(x, y, x - 27, 175, 1, ink(p.sky) + '42');
    }
  }
  if (side === 'W' || side === 'S') {
    let prev = 395 + r() * 63;
    glow(prev, 91, 96, '#d4efffc0');
    for (let y = 86; y < 179; y += 9) {
      const next = prev - 11 + r() * 19;
      line(prev, y, next, y + 9, 2, '#edfbff');
      glow(prev, y, 18, '#e8ffff7a');
      if (r() < 0.32) line(prev, y, prev + 19, y + 26, 1, '#c9ecff');
      prev = next;
    }
  }
  v.range(202, 49, mix(high, p.haze, 0.44), 4);
  v.flood(181);
  if (side === 'E' || side === 'N') {
    for (const dx of [-62, -24, 24, 62]) {
      rect(focus + dx, 154, 8, 54, shade);
      const foot = Math.abs(dx) === 62 ? 24 : 62;
      line(focus + dx, 160, focus + Math.sign(dx) * foot, 201, 3, shade);
      rect(focus + dx - 6, 207, 24, 2, foam);
    }
    rect(focus - 79, 151, 177, 9, shade);
    rect(focus - 58, 132, 98, 22, shade);
    rect(focus - 58, 130, 98, 3, rim);
    for (let i = 0; i < 12; i++) rect(focus - 55 + i * 8, 135, 5, 3, i % 4 ? '#ffce77' : rim);
    mast(v, focus + 15, 133, 52, shade, rim);
  } else
    for (const i of [-2, -1, 0, 1, 2]) {
      const x = focus + 109 * i,
        h = 87 - Math.abs(i) * 18,
        y = 204 - h;
      const start = r() * 6;
      rect(x - 2, y, 4, h, shade);
      rect(x + 2, y, 1, h, rim);
      rect(x - 9, 199, 18, 5, shade);
      rect(x - 13, 204, 36, 2, foam);
      for (let j = 0; j < 3; j++) {
        const a = start + (j * Math.PI * 2) / 3;
        const dx = h * 0.47 * Math.cos(a),
          dy = h * 0.47 * Math.sin(a);
        line(x, y, x + 0.45 * dx, y + 0.45 * dy, 4, shade);
        line(x + 0.38 * dx, y + 0.38 * dy, x + dx, y + dy, 2, shade);
      }
      rect(x - 4, y - 3, 8, 7, shade);
      rect(x - 2, y - 5, 3, 2, '#ff9064');
    }
  for (const sign of [-1, 1]) {
    const extent = (sign === -1 ? focus : width - focus) * 0.61;
    for (let i = 0; i < extent; i++) {
      const x = sign === -1 ? i : width - i - 1;
      const top = 103 + (75 * i) / extent + 34 * n(x, 2, 72) + 6 * r();
      const bottom = 275 - (49 * i) / extent + 4 * r();
      v.cliff(x, top, bottom);
      if (i % 4 === 0) rect(x - 5, bottom - 2, 15, 2 + 4 * r(), foam);
    }
  }
}

const views: Record<Terrain, (v: View) => void> = {
  spore: marsh,
  frost: shelf,
  cinder: cinders,
  ocean: archipelago,
  desert: basin,
  crystal: city,
  storm: gale,
};

export function surface(b: Brush, plan: ExpeditionPlan, side: Side) {
  const view = coast(b, plan, side);
  sky(view, plan);
  views[plan.province.terrain](view);
}
