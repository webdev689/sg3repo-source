// The far side of the observation bays. Paint each district once, including the cropped bridge views.
// The ship's two existing port paintings retain their sun, star field, weather and planetary limb.
import type { ExpeditionPlan } from './expeditionPlan.ts';
import { noise, random } from './land.ts';
import { canvas, port } from './shiftKit.ts';

const width = 960,
  height = 320;
function brush(ctx: OffscreenCanvasRenderingContext2D, seed: number) {
  const r = random(seed),
    n = noise(seed + 149);
  function rect(x: number, y: number, w: number, h: number, col: string | CanvasGradient) {
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  function line(x: number, y: number, endX: number, endY: number, weight: number, col: string) {
    const steps = Math.ceil(Math.max(Math.abs(x - endX), Math.abs(y - endY), 1));
    ctx.fillStyle = col;
    for (let i = 0; i <= steps; i++) {
      ctx.fillRect(Math.round(x + ((endX - x) * i) / steps), Math.round(y + ((endY - y) * i) / steps), weight, weight);
    }
  }
  function sky(top: string, mid: string, bottom: string) {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, top);
    sky.addColorStop(0.53, mid);
    sky.addColorStop(1, bottom);
    rect(0, 0, width, height, sky);
  }
  function glow(x: number, y: number, radius: number, col: string) {
    const haze = ctx.createRadialGradient(x, y, 0, x, y, radius);
    haze.addColorStop(0, col);
    haze.addColorStop(1, col.slice(0, 7) + '00');
    rect(x - radius, y - radius, 2 * radius, 2 * radius, haze);
  }
  function disk(x: number, y: number, radius: number, col: string) {
    ctx.fillStyle = col;
    for (let i = -radius; i <= radius; i++) {
      const w = Math.round(Math.sqrt(radius ** 2 - i ** 2));
      ctx.fillRect(x - w, y + i, 2 * w + 1, 1);
    }
  }
  return { ctx, r, n, rect, line, sky, glow, disk };
}
type Brush = ReturnType<typeof brush>;

// A plumb mast has a feed line to the platform below. Its stays catch the low light.
function mast(b: Brush, x: number, y: number, h: number, col: string, rim: string) {
  const { line, rect, glow } = b;
  line(x, y - h, x - h * 0.33, y, 1, col);
  line(x, y - h, x + h * 0.33, y, 1, col);
  rect(x - 2, y - h, 4, h, col);
  rect(x + 1, y - h, 1, h, rim);
  rect(x - 9, y - h * 0.78, 20, 3, col);
  rect(x - 5, y - h * 0.9, 10, 1, col);
  rect(x - 1, y - h - 1, 3, 3, '#ffccb2');
  glow(x, y - h, 8, '#ff5c3388');
}

function coast(b: Brush) {
  const { ctx, r, n, rect, line, glow } = b;
  ctx.drawImage(port('wreck'), 0, 0, width, height);
  glow(745, 172, 146, '#ffd37a70');
  // A battery of refinery stacks still smoulders downwind of the trench.
  const iron = '#402e39',
    edge = '#e58048';
  for (const x of [255, 294, 321, 391]) {
    const y = 75 + Math.floor(r() * 64);
    for (let j = 0; j < 28; j++) {
      const u = x - 2.5 * j - 6 * Math.sin(0.3 * j);
      glow(u, y - j * 1.7, 6 + j * 0.5, '#442e372f');
    }
    rect(x - 6, y + 10, 12, 226 - y, iron);
    rect(x + 5, y + 10, 1, 196 - y, edge);
    rect(x - 8, y + 4, 16, 8, iron);
    for (let j = 0; j < 4; j++) rect(x - 7, y + 18 + j * 14, 14, 2, '#774544');
    rect(x - 5, y, 10, 6, edge);
    glow(x, y, 32, '#fc61358f');
    line(x + 6, y + 51, x + 26, 215, 3, iron);
  }
  for (let i = 0; i < 34; i++) {
    const x = 147 + r() * 254,
      y = 161 + r() * 42,
      w = 8 + r() * 26;
    rect(x, y, w, 228 - y, iron);
    rect(x, y, w, 2, '#ac5847');
    if (i % 2 === 0) rect(x + 1, y + 6, w * 0.6, 2, '#ffb454');
  }
  // Viaduct piers continue off the foundation. A broken span drops into the ravine.
  for (let i = 0; i < 10; i++) {
    const x = 344 + i * 47;
    if (i === 4) {
      line(x, 196, x + 21, 222, 5, iron);
      line(x + 47, 196, x + 30, 205, 3, iron);
      continue;
    }
    rect(x, 191, 47, 6, iron);
    rect(x, 191, 47, 1, edge);
    rect(x + 34, 194, 7, 65, iron);
    line(x + 19, 196, x + 34, 214, 3, iron);
    if (i % 2 === 0) rect(x + 37, 189, 3, 2, '#ffde83');
  }
  mast(b, 446, 192, 49, iron, edge);
  // Anchor the trestle ends to the two facing ridges.
  for (let x = 0; x < width; x++) {
    const slope = 35 * Math.sin((x - 263) / 175) + 18 * Math.sin(x / 73);
    const y = Math.min(247, 215 + slope - 22 * n(x, 7, 54) - r() * 5);
    rect(x, y, 1, height - y, '#332737');
    if (x % 9 === 0) rect(x, y + 3, 3, 1, edge);
  }
  glow(467, 222, 151, '#e37c461c');
  glow(247, 266, 127, '#e167271c');
  for (let i = 0; i < 278; i++) {
    const x = r() * width,
      y = 209 + r() * 110;
    rect(x, y, 5 + r() * 34, 2 + r() * 5, y < 239 ? '#67353637' : '#1719244b');
  }
}

function shelf(b: Brush) {
  const { r, n, rect, glow, sky, line, disk } = b;
  sky('#334d6a', '#d0e5f1', '#859fb6');
  glow(367, 112, 205, '#fffbe4bc');
  disk(367, 112, 24, '#ffeccc');
  for (let i = 0; i < 134; i++) rect(r() * width, 34 + 108 * r(), 24 + r() * 121, 1 + 3 * r(), '#f2feff30');
  // Snow holds on the shoulders. Sheer faces break through in dark slivers.
  for (let j = 0; j < 3; j++) {
    let last = 0;
    for (let x = 0; x < width; x++) {
      const peak = 43 * Math.abs(Math.sin(x / 62 + j * 7 + 0.91 * n(x, j, 128)));
      const y = 162 + j * 38 + peak - n(x, 32, 141, j) * 108 - n(x, 9, 18, j) * 19 - r() * 3;
      const face = y > last;
      rect(x, y, 1, height - y, ['#8fa5bb', '#5a748e', '#274963'][j]!);
      rect(x, y, 1, 3 + Math.max(0, 171 - y) * 0.65 * n(x, j, 19), face ? '#a4bed2' : '#f2ffff');
      last = last * 0.95 + y * 0.05;
    }
  }
  glow(386, 165, 145, '#e1f4ff73');
  // The weather relay perched on top of the calving shelf.
  mast(b, 613, 166, 84, '#284257', '#aab8bd');
  for (let x = 571; x < 665; x += 18) {
    rect(x, 158, 19, 16, '#34475c');
    rect(x, 155, 19, 3, '#e9f6fa');
    rect(x + 3, 161, 9, 3, '#ffbd71');
  }
  for (let x = -8; x < width;) {
    const w = 7 + Math.floor(21 * r()),
      station = x + w > 554 && x < 681;
    const y = station ? 166 + r() * 6 : 183 + 12 * Math.cos(x / 59) + 50 * n(x, 3, 91) + 19 * r();
    const h = Math.round(y);
    rect(x, h, w, height - h, '#6699bf');
    rect(x, h, w, 5, '#e3f9ff');
    rect(x, h + 4, w * 0.45, height - h, '#387194');
    rect(x + w * 0.42, h + 4, 3, 14 + 28 * r(), '#5fa2bf');
    rect(x, h + 6, w * 0.7, 7 * r(), '#ccf0f4');
    line(x + w * 0.7, h + 4, x + w * 0.35, h + 32 * r(), 2, '#b0e1ef');
    if (station) rect(x, 172, w, 3, '#89b0be');
    x += w;
  }
  rect(0, 257, width, 63, '#426b88');
  for (let x = 0; x < width; x += 4) {
    const depth = 24 * n(x, 0, 46) + r() * 4;
    rect(x, 257, 4, depth, '#396687');
    rect(x, 257 + depth, 8, 1, '#c4e3e977');
  }
  for (let i = 0; i < 260; i++) rect(width * r(), 258 + r() * 62, 7 + 36 * r(), 1 + r() * 4, '#a3c6cf55');
}

function marsh(b: Brush) {
  const { r, n, rect, sky, glow, line, disk } = b;
  sky('#294453', '#bbcfaf', '#415759');
  glow(626, 110, 135, '#ebd690ba');
  disk(626, 110, 24, '#f8e7bd');
  for (const [j, col] of ['#60786b', '#344f46', '#172f32'].entries()) {
    for (let x = 0; x < width; x++) {
      const y = 166 + 23 * j - 53 * n(x, 51, 146, j) - 18 * n(x, 5, 33, j) - 7 * r();
      rect(x, y, 1, height - y, col);
    }
    for (let i = 0; i < 18; i++) {
      const x = r() * width,
        y = 105 + 42 * j - 58 * r();
      line(x, 190 + j * 11, x + 8, y, 3, col);
      for (let k = 0; k < 12; k++) {
        const u = x + 7 + (r() - 0.5) * 82,
          v = y + r() * 15;
        line(x + 4, y + 28, u, v, 1, col);
        rect(u - 8, v, 22, 3 + 7 * r(), col);
      }
    }
    glow(568, 151, 155, '#d9e6b94a');
  }
  rect(0, 199, width, 122, '#567674');
  for (let i = 0; i < 480; i++) {
    const x = r() * width,
      y = 183 + 20 * n(x, 13, 113) + r() * 19;
    rect(x, y, 16, 2, '#1a3030');
    if (r() < 0.32) line(x, y, x + 4 * r(), y - r() * 14, 1, '#233733');
  }
  // Reflections of sky and the leaning salt trees in the flooded channel.
  for (let i = 0; i < 740; i++) {
    const x = width * r(),
      y = 199 + r() * 121;
    rect(x, y, r() * 45 + 2, 1 + r() * 2, Math.abs(x - 608) < 132 * r() ? '#ffe9aab3' : '#a7cfa136');
  }
  for (const x of [137, 247, 311, 729, 776, 882]) {
    const top = 54 + 67 * r(),
      y = 211 + 47 * r(),
      col = '#192831',
      lean = 77 * (r() - 0.5);
    line(x - 3, y - 18, x + lean, top, 7, col);
    for (let i = 0; i < 8; i++) {
      const u = x + lean + (r() - 0.5) * 104,
        v = top - r() * 39;
      const joint = x + lean + 0.6 * (u - x - lean);
      line(x, y - 24, u - lean, y, 4, col);
      line(x + lean + 3, top + 6, joint, top - 6, 3, col);
      line(joint, top - 6, u, v, 2, col);
      if (i % 2 === 0) line(u, v, u - 9, v - 8, 1, col);
      rect(u - lean - 4, y, 22, 2, '#95a37d');
      rect(u - lean, y + 4 + r() * 38, 23, 2, '#152a36ab');
    }
  }
  glow(486, 193, 191, '#d2e3c449');
}

// The far haulage line sags between two anchor piers. One car has no cabin lights.
function tram(b: Brush, accent: string) {
  const { rect, line, glow } = b;
  const iron = '#101b26';
  const wire = (x: number) => 85 + 55 * Math.sin((Math.PI * x) / width) + x * 0.023;
  for (let x = 0; x < width; x++) {
    rect(x, wire(x), 1, 2, iron);
    rect(x, wire(x) - 8, 1, 1, '#18202a');
  }
  for (const x of [188, 328, 511, 666, 854]) {
    const y = wire(x);
    rect(x - 6, y - 3, 12, 4, iron);
    line(x, y, x + 5, y + 15, 2, iron);
    line(x, y, x - 5, y + 15, 2, iron);
    rect(x - 15, y + 13, 30, 4, iron);
    rect(x - 13, y + 17, 26, 13, iron);
    rect(x - 10, y + 30, 20, 3, iron);
    if (x === 511) continue;
    for (let k = -10; k < 10; k += 7) rect(x + k, y + 18, 6, 5, accent);
    glow(x, y + 21, 17, accent + '41');
  }
  for (const x of [112, 778]) {
    const y = wire(x);
    rect(x - 21, y - 8, 44, 9, iron);
    for (const s of [-1, 1]) {
      line(x + 4 * s, y, x + 27 * s, height, 6, iron);
      for (let j = 0; j < 5; j++) {
        const h = (height - y) / 5;
        line(x + 2 + s * (4 + 4.6 * j), y + j * h, x + 2 - s * (4 + 4.6 * (j + 1)), y + (j + 1) * h, 2, iron);
      }
    }
    mast(b, x, y - 7, 43, iron, accent);
  }
}

// Counterweighted cages in the ice shaft. One has passed the landing, the other is waiting below it.
function cages(b: Brush) {
  const { rect, line, glow } = b;
  const iron = '#0f2b44';
  for (const [x, y] of [
    [339, 162],
    [654, 225],
  ] as const) {
    for (const s of [-1, 1]) {
      rect(x + 24 * s, 0, 3, height, iron);
      rect(x + 24 * s, 0, 1, height, '#89ced6');
      rect(x + 3 * s, 0, 2, y - 32, iron);
      line(x + 3 * s, y - 34, x + 20 * s, y - 17, 3, iron);
      rect(x + 17 * s, y - 15, 4, 40, iron);
    }
    rect(x - 25, y - 17, 52, 6, iron);
    rect(x - 21, y - 11, 42, 22, '#194663b3');
    rect(x - 22, y + 11, 46, 14, iron);
    for (let i = -2; i <= 2; i++) rect(x + i * 7, y - 14, 2, 26, iron);
    rect(x - 22, y + 15, 4, 6, '#ffa968');
    rect(x - 25, y + 25, 52, 3, iron);
    rect(x - 9, y + 26, 18, 3, '#e5ffff');
    glow(x, y + 31, 29, '#a0f8ff6d');
  }
  rect(0, 226, 274, 3, iron);
  rect(0, 194, 314, 7, iron);
  rect(0, 177, 314, 2, iron);
  for (let x = 0; x < 314; x += 30) {
    rect(x, 177, 2, 17, iron);
    line(x, 198, x - 30, 226, 4, iron);
    line(x - 30, 226, x - 47, 198, 3, iron);
    rect(x + 3, 193, 12, 2, '#ffb95b');
  }
}

// The catwalk has torn away at its centre. Vines follow the handrail down into the sump.
function catwalk(b: Brush) {
  const { r, rect, line, glow } = b;
  const iron = '#1b2926';
  for (const s of [-1, 1]) {
    const edge = s === 1 ? 588 : 412;
    const sag = s === 1 ? 1 : 2;
    const deck = (i: number) => 208 - 0.125 * i + sag * Math.max(0, 74 - i) * 0.54;
    for (let i = 0; i < 574; i++) {
      const x = edge + s * i,
        y = deck(i);
      rect(x, y, 1, 6, iron);
      rect(x, y - 18, 1, 2, iron);
      if (i % 20 === 0) rect(x, y - 17, 2, 19, iron);
      if (i % 87 === 36) {
        rect(x, 0, 2, y, iron);
        rect(x - 6, y - 5, 13, 3, '#ffc475');
        glow(x, y - 4, 21, '#ffae3957');
      }
      if (r() < 0.42) rect(x, y - 18 - r() * 4, 3, 6, '#273b25');
      if (r() < 0.09) line(x, y, x - 1, y + 13 + 37 * r(), 1, '#283a2a');
    }
  }
}

function workings(b: Brush, variant: number) {
  const { r, n, rect, sky, line, glow } = b;
  const basalt = variant === 0,
    ice = variant === 1;
  const edge = ['#ffb54e', '#bdffff', '#dfeb96'][variant]!;
  if (basalt) sky('#291524', '#c95527', '#ffb740');
  else if (ice) sky('#113f65', '#9ee7ef', '#4b99c6');
  else sky('#10282c', '#bbd694', '#64836a');
  // A fault in the distant vault. Sheaves of light spill down through the ice and root canopy.
  if (!basalt) {
    for (let i = 0; i < 35; i++) {
      const x = r() * width;
      line(x - 85, 0, x, 247, 3 + Math.floor(14 * r()), ice ? '#d5ffff04' : '#ecffb803');
    }
  }
  for (let j = 0; j < 3; j++) {
    const shade = ['#172a4048', '#0c1a2d74', '#081527ad'][j]!;
    for (let x = -8; x < width;) {
      const w = basalt ? 8 + Math.floor(39 * r()) : 5 + Math.floor(14 * r());
      const arch = Math.cos(x / 92 + j * 0.64);
      const y = 166 + 34 * j + arch * 36 + 54 * (n(x, 17, 87, j) - 0.5) + r() * 24;
      const top = 101 - 27 * j + arch * 31 + 22 * r() + 38 * (n(x, 86, 61) - 0.5) - (ice ? 36 : 0);
      rect(x, y, w, height - y, shade);
      rect(x, 0, w, top, shade);
      if (basalt) {
        for (let i = 0; i < 4; i++) {
          const chip = (n(x + i * 3, top, 6) * 0.8 + 0.2) * w;
          rect(x + (i * w) / 4, top - 1, w / 4 + 1, 3 + chip * 0.29, shade);
        }
        rect(x, y, w, 3, edge + '90');
        rect(x, y + 3, w * 0.36, 104, '#fc753527');
        rect(x + w * 0.69, y + 4, w * 0.3, 104, '#24152350');
        if (r() < 0.21) {
          rect(x, y, 2, height - y, '#ff992fce');
          glow(x, y, 39, '#ff852e8b');
        }
      } else if (ice) {
        const size = 18 + Math.floor(52 * r());
        const drift = (n(x, 4, 143) - 0.5) * size * 0.3;
        for (let k = 0; k < size; k += 2) {
          const u = x + (drift * k) / size;
          const span = w * (1 - k / size);
          rect(u, top + k - 1, span, 2, '#264e72');
          rect(u, top + k - 1, span * 0.34, 2, '#518daf');
          if (n(x, j, 35) > 0.51) rect(u, top + k - 1, 2, 2, edge + 'b3');
        }
        line(x, y, x + w * 0.49, y - 32 * r(), 4, '#5da9ca');
        rect(x, y, w, 3, edge + '72');
      } else {
        for (let i = 0; i < 4; i++) rect(x + r() * w, y - 6 * r(), w * 0.61, 13, '#1e402c5a');
        const end = top + 19 + 92 * r();
        line(x, top, x + 3, end, 1, '#1a3835b3');
        if (r() < 0.4) rect(x + 2, end, 3, 4, edge);
      }
      x += w;
    }
  }
  if (basalt) {
    for (const x of [251, 463, 696]) {
      rect(x, 202, 5, 118, '#ffb654');
      rect(x - 2, 228, 2, 91, '#ff7936');
      glow(x, 241, 107, '#ff8a229a');
      for (let k = 0; k < 9; k++) glow(x + 18 * Math.sin(k * 0.8), 221 - 8 * k, 10 + k * 4, '#ffb99513');
    }
  } else if (ice) {
    glow(577, 120, 152, '#c9ffffb4');
    for (let j = 0; j < 7; j++) {
      const x = 220 + 73 * j + r() * 60;
      line(x - 95, 0, x, 194, 7, '#d0f3ff06');
    }
  } else {
    for (const x of [172, 306, 704, 833]) {
      const bend = x + Math.round(84 * r() - 42),
        fork = 72 + 77 * r();
      line(x, 0, bend, fork, 18, '#1a2e29');
      for (const s of [-1, 1]) {
        const foot = x + Math.floor(43 * r() + 20) * s;
        const joint = foot + 26 * s;
        line(bend + 4, fork + 2, foot, 194, 9, '#18292a');
        line(foot, 194, joint, height, 9, '#172426');
        line(bend + 8, fork, foot - 19 * s, 186, 3, '#274436');
        line(foot - 19 * s, 186, joint + 27, height, 3, '#233f32');
        for (let i = 0; i < 28; i++) rect(bend + r() * 22, fork - 19 + r() * 39, 6, 3, r() < 0.08 ? edge : '#304730');
      }
    }
    glow(447, 146, 155, '#ebff9564');
  }
  for (let i = 0; i < 136; i++) {
    const x = width * r(),
      y = 50 + r() * 246;
    rect(x, y, 1 + r(), 1 + r() * 3, edge);
    if (i % 6 === 0) glow(x, y, 6, edge + '66');
  }
  if (basalt) tram(b, edge);
  else if (ice) cages(b);
  else catwalk(b);
}

function orbit(b: Brush) {
  const { ctx, r, n, rect, line, glow } = b;
  ctx.drawImage(port('derelict'), 0, 0, width, height);
  const limb = (x: number) => 2 * (441 - Math.sqrt(400 ** 2 - ((x * 448) / width - 170) ** 2));
  // A sunset terminator sweeps across the existing cloud bands. Lights gather along the coast below.
  for (let x = 0; x < width; x += 2) {
    const y = limb(x);
    const sunset = Math.round(132 + 2.3 * (665 - x) + 0.016 * Math.max(0, 701 - x) ** 2);
    rect(x, y - 15, 2, 3, '#69b9ff55');
    rect(x, y, 2, 4, '#d7f8ffcc');
    for (let j = 0; j < 16; j++) {
      const top = Math.max(sunset - 215 + 31 * j, y + 5);
      if (top < height) rect(x, top, 2, height - top, '#07142b20');
    }
    for (let i = 0; i < 4; i++) {
      const h = y + r() * 163 + 14;
      if (h > sunset && n(x, h, 23) > 0.57) rect(x, h, 1 + r() * 4, 1, r() > 0.5 ? '#ffc673' : '#e38e4c');
    }
  }
  glow(320, 88, 191, '#91deff81');
  // Solar wings and radiator fins around a utility spine, seen edge-on against the clouds.
  const hull = '#0d1e31';
  for (const s of [-1, 1]) {
    const x = s === 1 ? 409 : 324;
    line(368, 170, x, 170, 4, hull);
    rect(x - 18, 151, 36, 42, hull);
    for (let j = 0; j < 6; j++) rect(x - 16, 153 + 7 * j, 32, 5, '#243955');
    rect(x - 18, 151, 36, 1, '#f1c796');
    rect(x + 3, 144, 3, 55, hull);
  }
  rect(363, 133, 9, 82, hull);
  for (let k = 0; k < 4; k++) rect(356, 144 + 17 * k, 24, 10, hull);
  rect(368, 118, 1, 24, hull);
  rect(368, 117, 2, 2, '#ff8756');
  rect(356, 163, 9, 2, '#ffc283');
}

function belt(b: Brush) {
  const { r, rect, glow, disk } = b;
  // A small, shaded moon seen through the inclined debris field.
  glow(599, 127, 93, '#75b8db77');
  disk(599, 127, 49, '#d4e7eb');
  disk(600, 128, 48, '#90adb9');
  disk(610, 138, 46, '#223345');
  for (let i = 0; i < 45; i++) {
    const x = r() * width;
    glow(x, 280 - x * 0.265, 38 + r() * 67, '#d8c4b313');
  }
  for (let i = 0; i < 660; i++) {
    const x = r() * width,
      y = 280 - x * 0.265 + (r() + r() - 1) * 117;
    const size = i < 649 ? 1 + Math.floor(13 * r() ** 5) : 17 + Math.floor(22 * r());
    const tilt = (r() - 0.5) * 1.55;
    const aspect = 0.26 + 1.2 * r(),
      chip = r() * 0.66 + 0.17;
    for (let j = 0; j < size; j++) {
      const t = (j + 0.5) / size;
      const face = Math.min(1, 5 * t + 0.18, (1.04 - t) * 3.82);
      const half = Math.max(1, Math.ceil(size * aspect * face * (0.72 - 0.47 * t) + r()));
      const a = x - half + j * tilt;
      const lit = Math.max(1, half * (1.21 - t) + size * 0.036);
      rect(a, y + j, 2 * half, 1, t < chip ? '#7e8f9b' : '#586674');
      rect(a + lit, y + j, 2 * half - lit, 1, t < 0.66 ? '#19273b' : '#101827');
      rect(a, y + j, Math.max(1, lit * 0.34), 1, j ? '#c1a594' : '#d0dfea');
      if (t < chip && size > 13) rect(a + lit, y + j, (chip - t) * half, 1, '#485771');
    }
  }
}

function transit(b: Brush) {
  const { r, n, rect, glow, disk } = b;
  const x = 569,
    y = 232,
    radius = 173;
  glow(x, y, 344, '#ff9a47');
  // Fine prominences above the limb share the curvature of the surrounding corona.
  for (let j = 0; j < 410; j++) {
    const angle = 2.92 + r() * 3.8;
    const size = 3 + 16 * r() ** 3;
    const px = x + radius * Math.cos(angle),
      py = y + radius * Math.sin(angle);
    rect(px + r() * 8, py - size * r(), 3, 2, '#ff9d325e');
    if (j % 6 === 0) glow(px, py, 24, '#ff872c44');
  }
  for (const angle of [3.53, 3.55, 4.28, 4.3, 4.35, 5.76]) {
    const size = 12 + r() * 37;
    for (let k = 0; k < 80; k++) {
      const a = angle + 0.073 * Math.cos(k / 25) + 0.005 * Math.sin(k / 4);
      const rad = radius + size * Math.sin(k / 25) + r() * 4;
      rect(x + rad * Math.cos(a), y + rad * Math.sin(a), 3, 2, '#ff98385b');
    }
  }
  disk(x, y, radius + 4, '#ff8f36');
  disk(x, y, radius, '#fff6c4');
  // Angular bands stay foreshortened toward the rim. Darker granules gather under each swirl.
  for (let v = -radius + 4; v < height - y; v += 2) {
    const half = Math.floor(Math.sqrt((radius - 4) ** 2 - v * v));
    for (let u = -half; u < half; u += 4) {
      const arc = Math.asin(u / half) * radius;
      const wave = v + 18 * Math.sin(arc / 47 + v / 63) + 7 * Math.cos(arc / 11 - v / 27);
      const value = n(arc, wave * 3, 58) * 0.64 + n(arc, wave * 2, 12) * 0.24 + r() * 0.12;
      rect(
        x + u,
        y + v,
        4,
        2,
        value < 0.25 ? '#eb6423' : value < 0.45 ? '#ff972e' : value < 0.67 ? '#ffbe49' : '#ffe38b',
      );
    }
  }
  // The same transiting body visible from the bridge, with a hot sunward crescent.
  disk(464, 162, 33, '#ffcd7d');
  disk(462, 162, 32, '#852d25');
  disk(456, 164, 28, '#241827');
  glow(608, 86, 121, '#fff3a14f');
}

function space(b: Brush, variant: number) {
  if (!variant) return orbit(b);
  if (variant === 1) b.sky('#050912', '#19293f', '#293a4b');
  else b.sky('#170b16', '#6c2333', '#cf5336');
  for (let i = 0; i < 682; i++) {
    const x = width * b.r(),
      y = height * b.r();
    const c = i % 9 ? '#a7bacb' : '#ffdab5';
    b.rect(x, y, 1, 1, c);
    if (i % 32 === 0) {
      b.rect(x - 2, y, 5, 1, c);
      b.rect(x, y - 2, 1, 5, c);
      b.glow(x, y, 7, c + '55');
    }
  }
  if (variant === 1) belt(b);
  else transit(b);
}

export function horizon({ site, variant }: ExpeditionPlan) {
  return canvas('vista/' + site + variant, width, height, (ctx) => {
    const b = brush(ctx, 420 + variant);
    if (site === 'derelict') space(b, variant);
    else if (site === 'cave') workings(b, variant);
    else if (!variant) coast(b);
    else if (variant === 1) shelf(b);
    else marsh(b);
  });
}
