// The city's ordinary buildings: exchange towers, offices, housing slabs, terraces of shops and works sheds. Each is
// drawn in its own frame, its front at +z and its feet on y=0, from the lot the plan gave it.
import { storey, type Building } from './cityPlan.ts';
import { shedHeight, towerShape } from './storeys.ts';
import { shaft } from './cityCover.ts';
import { spill, torn } from './cityRuins.ts';
import { back, cladding } from './cityBacks.ts';
import { char, type Colony } from './colony.ts';
import { tone } from './ecology.ts';
import {
  balconies,
  hash,
  masonry,
  roof,
  shopfront,
  volume,
  walls,
  type Level,
  type Look,
  type Order,
} from './facades.ts';
import { bone, coal, frame, lamp, orange, rust, signal, steel, trim, yellow, glazed } from './siteKit.ts';

/** A receiving room at the middle of a shed's front. Its armoured shutter is a part of its own, so it can be broken. */
export const bay = { width: 6, height: 3.1, depth: 7.6, base: 0.06 } as const;

export function lookOf(c: Colony, b: Building): Look {
  const { seed } = b;
  const tones = masonry[c.terrain];
  const wall = tone(tones[Math.floor(hash(seed, 1) * tones.length)]!, 0x2c3134, hash(seed, 2) * 0.14);
  const orders: Record<Building['ward'], readonly Order[]> = {
    exchange: ['fins', 'ribbon', 'grid', 'fins'],
    housing: ['punched', 'grid', 'punched', 'ribbon'],
    market: ['punched', 'punched', 'grid'],
    industry: ['ribbon', 'punched'],
    freight: ['ribbon', 'grid'],
  };
  const list = orders[b.ward];
  return {
    wall,
    metal: hash(seed, 3) < 0.5 ? c.paint : hash(seed, 4) < 0.5 ? steel : tone(wall, 0x1f2629, 0.5),
    accent: c.accent,
    order: list[Math.floor(hash(seed, 5) * list.length)]!,
    lit: b.damage ? 0.02 : { exchange: 0.24, housing: 0.17, market: 0.2, industry: 0.1, freight: 0.1 }[b.ward],
    damage: b.damage,
    seed,
  };
}

function lobby(c: Colony, level: Level, hw: number, hd: number, look: Look, open: readonly number[], h: number) {
  const f = walls(c, hw, hd);
  for (let s = 0; s < 4; s++) {
    if (open[s] !== 2) continue;
    const L = f.len(s);
    f.pane(s, -L + 0.6, L - 0.6, 0.1, h - 0.5, 0.05, look.damage ? char : 0x2f4f55);
    if (level === 2) continue;
    const n = Math.max(2, Math.round((2 * L) / 4.4));
    for (let i = 0; i <= n; i++) f.slab(s, -L + 0.4 + ((2 * L - 0.8) * i) / n, h / 2, 0.12, 0.7, h, 0.3, look.metal);
    if (level) continue;
    f.pane(s, -L + 0.8, L - 0.8, h - 1.1, h - 0.72, 0.09, look.damage ? rust : lamp);
    for (let i = 0; i < n; i++)
      f.pane(
        s,
        -L + 0.9 + ((2 * L - 0.8) * i) / n,
        -L + 1.02 + ((2 * L - 0.8) * i) / n + 0.1,
        0.1,
        h - 0.6,
        0.1,
        frame,
      );
    if (s) continue;
    f.slab(s, 0, 2.95, 1.5, Math.min(9, L * 1.3), 0.32, 3, look.metal);
    f.slab(s, 0, 2.95, 3.02, Math.min(9, L * 1.3), 0.4, 0.12, look.accent);
    f.slab(s, 0, 2.74, 1.5, Math.min(7, L), 0.08, 1.6, look.damage ? coal : lamp);
    for (const e of [-1, 1]) {
      f.pane(s, e * 1.05 - 0.95, e * 1.05 + 0.95, 0.12, 2.6, 0.12, 0x486a6c);
      f.slab(s, e * 0.28, 1.2, 0.2, 0.08, 0.9, 0.1, trim);
    }
  }
}

function tower(c: Colony, b: Building, level: Level, look: Look) {
  const { box, bar } = c;
  const hw = b.w / 2,
    hd = b.d / 2,
    top = b.floors * storey;
  const shape = towerShape(b);
  const { form, foot } = shape;
  const base = foot * storey;
  const plinth: Look = { ...look, order: 'grid', wall: tone(look.wall, 0x262c2f, 0.32) };
  volume(c, level, [0, 0], [hw, hd], [4.6, base], plinth, b.open);
  box(0, 2.3, 0, 2 * hw, 4.6, 2 * hd, tone(look.wall, 0x1f2528, 0.5));
  lobby(c, level, hw, hd, look, b.open, 4.6);
  // The bands at its foot and its setbacks end level with the terrace one stands on.
  box(0, base - 0.2, 0, 2 * hw + 0.7, 0.44, 2 * hd + 0.7, look.metal);
  const cut = b.damage === 2 ? top - 2 * storey : top;
  const all = [2, 2, 2, 2];
  if (form === 0) {
    const w = hw * 0.8,
      d = hd * 0.8,
      neck = Math.min(cut, shape.neck * storey);
    volume(c, level, [0, 0], [w, d], [base, neck], look, all);
    if (level < 2) box(0, neck - 0.23, 0, 2 * w + 0.9, 0.5, 2 * d + 0.9, look.metal);
    if (neck < cut) volume(c, level, [0, 0], [w * 0.74, d * 0.74], [neck, cut], look, all);
    if (b.damage === 2) torn(c, level, w * 0.74, d * 0.74, cut, look, 2 * storey);
    else roof(c, level, [0, 0], [w * 0.74, d * 0.74], cut, look);
  } else if (form === 1) {
    // Two blades slide past each other. The taller one carries the mast.
    const d = hd * 0.44,
      low = Math.min(cut, shape.low * storey);
    volume(c, level, [0, d * 0.86], [hw * 0.8, d], [base, low], look, [2, 2, -1, 2]);
    volume(
      c,
      level,
      [0, -d * 0.86],
      [hw * 0.8, d],
      [base, low],
      { ...look, wall: tone(look.wall, 0x273034, 0.3) },
      [-1, 2, 2, 2],
    );
    if (low < cut) volume(c, level, [0, -d * 0.86], [hw * 0.8, d], [low, cut], look, all);
    roof(c, level, [0, d], [hw * 0.8, d * 0.86], low, { ...look, damage: 0 }, false);
    if (b.damage === 2) torn(c, level, hw * 0.8, d, cut, look, 2 * storey, 0, -d * 0.86);
    else roof(c, level, [0, -d * 0.86], [hw * 0.8, d], cut, look);
  } else if (form === 2) {
    // A stepped mass: every setback is a terrace.
    let y = base;
    const steps = 3;
    for (let i = 0; i < steps && y < cut; i++) {
      const k = 0.92 - i * 0.19,
        y1 = i === steps - 1 ? cut : Math.min(cut, y + shape.step * storey);
      volume(c, level, [0, 0], [hw * k, hd * k], [y, y1], look, all);
      if (level < 2) box(0, y1 - 0.29, 0, 2 * hw * k + 0.6, 0.62, 2 * hd * k + 0.6, i % 2 ? look.accent : look.metal);
      y = y1;
      if (y === cut) {
        if (b.damage === 2) torn(c, level, hw * k, hd * k, cut, look, 2 * storey);
        else roof(c, level, [0, 0], [hw * k, hd * k], cut, look);
      }
    }
  } else {
    const w = hw * 0.78,
      d = hd * 0.78;
    volume(c, level, [0, 0], [w, d], [base, cut], look, all);
    // An outer frame carries the shaft: crossed members, four floors to a bay.
    if (level < 2) {
      const f = walls(c, w, d);
      const n = Math.max(1, Math.round((cut - base) / (storey * 4))),
        h = (cut - base) / n;
      for (let s = 0; s < 4; s++) {
        const L = f.len(s) + 0.3;
        for (const e of [-1, 1]) f.slab(s, e * L, (base + cut) / 2, 0.7, 0.7, cut - base, 0.7, look.metal);
        for (let i = 0; i < n; i++) {
          bar(f.at(s, -L, base + i * h, 0.7), f.at(s, L, base + (i + 1) * h, 0.7), 0.24, look.metal, 4);
          if (level === 0)
            bar(f.at(s, L, base + i * h, 0.7), f.at(s, -L, base + (i + 1) * h, 0.7), 0.24, look.metal, 4);
        }
      }
    }
    if (b.damage === 2) torn(c, level, w, d, cut, look, 2 * storey);
    else roof(c, level, [0, 0], [w, d], cut, look);
  }
  if (b.damage < 2 && b.floors > 15) {
    // The tallest roofs carry a lit crown, the way ships find the exchange.
    const k = form === 0 ? 0.59 : form === 2 ? 0.54 : 0.78;
    const z = form === 1 ? -hd * 0.38 : 0,
      d = form === 1 ? hd * 0.44 : hd * k;
    for (const s of [-1, 1]) box(s * hw * k * (form === 1 ? 1.02 : 1), top + 2.1, z, 0.5, 4.2, d * 1.7, look.metal);
    box(0, top + 4.1, z, 2 * hw * k + 1, 0.5, d * 1.8, look.metal);
    if (level < 2) box(0, top + 3.7, z, 2 * hw * k + 0.4, 0.18, d * 1.84, signal);
  }
  if (b.damage > 1) spill(c, level, 0, hd + 2, hw, 3.4, look.wall, b.seed);
}

function office(c: Colony, b: Building, level: Level, look: Look) {
  const hw = b.w / 2,
    hd = b.d / 2,
    top = b.floors * storey,
    cut = b.damage === 2 ? top - storey : top;
  c.box(0, 1.9, 0, 2 * hw - 0.04, 3.8, 2 * hd - 0.04, tone(look.wall, 0x22282b, 0.4));
  const f = walls(c, hw, hd);
  if (b.ward === 'exchange') lobby(c, level, hw, hd, look, b.open, 3.76);
  else for (let s = 0; s < 4; s++) if (b.open[s] === 2) shopfront(c, level, f, s, look);
  volume(c, level, [0, 0], [hw, hd], [storey, cut], look, b.open);
  if (level < 2) c.box(0, storey, 0, 2 * hw + 0.8, 0.36, 2 * hd + 0.8, look.metal);
  if (b.damage === 2) {
    torn(c, level, hw, hd, cut, look, storey);
    spill(c, level, 0, hd + 1.6, hw, 3, look.wall, b.seed);
  } else roof(c, level, [0, 0], [hw, hd], cut, look);
  if (!level) back(c, b, f, look);
}

function slab(c: Colony, b: Building, level: Level, look: Look) {
  const hw = b.w / 2,
    hd = b.d / 2,
    top = b.floors * storey,
    cut = b.damage === 2 ? top - 2 * storey : top;
  const f = walls(c, hw, hd);
  c.box(0, 1.9, 0, 2 * hw - 0.04, 3.8, 2 * hd - 0.04, tone(look.wall, 0x22282b, 0.35));
  for (let s = 0; s < 4; s++) if (b.open[s] === 2) shopfront(c, level, f, s, look);
  volume(c, level, [0, 0], [hw, hd], [storey, cut], look, b.open);
  for (let s = 0; s < 4; s++) if (b.open[s] === 2) balconies(level, f, s, Math.round(cut / storey), look);
  // The shaft gives the slab its one strong upright.
  const { x: u, z, wide, deep, foot, top: head } = shaft(b),
    proud = z + deep / 2 - hd;
  c.box(u, (foot + head) / 2, z, wide, head - foot, deep, tone(look.wall, 0xffffff, 0.14));
  c.box(u, head + 0.19, z, wide + 0.5, 0.4, deep + 0.5, look.accent);
  if (level < 2)
    for (let j = 1; j < cut / storey; j++)
      f.pane(
        0,
        u - wide * 0.26,
        u + wide * 0.26,
        j * storey + 1,
        j * storey + 2.9,
        proud + 0.02,
        look.damage ? char : hash(b.seed, 9, j) < 0.55 ? lamp : glazed(0x35575a),
      );
  if (level === 0) {
    f.slab(0, 0, 2.9, 1.3, 4.6, 0.2, 2.7, look.accent);
    for (let k = 0; k < 3; k++)
      f.pane(0, u + (k * 0.27 - 0.37) * wide, u + (k * 0.27 - 0.17) * wide, cut + 0.6, cut + 2, proud + 0.04, bone);
  }
  if (b.damage === 2) {
    torn(c, level, hw, hd, cut, look, 2 * storey);
    spill(c, level, 0, hd + 2, hw, 3.6, look.wall, b.seed);
  } else roof(c, level, [0, 0], [hw, hd], cut, look);
  if (!level) back(c, b, f, look);
}

function row(c: Colony, b: Building, level: Level, look: Look) {
  const hd = b.d / 2,
    n = Math.max(1, Math.round(b.w / 8.6)),
    w = b.w / n;
  const tones = masonry[c.terrain];
  const snow = c.terrain === 'frost';
  for (let i = 0; i < n; i++) {
    const seed = b.seed + i * 131,
      x = -b.w / 2 + w * (i + 0.5),
      hw = w / 2;
    const top = b.floors * storey;
    const wall = tone(tones[Math.floor(hash(seed, 12) * tones.length)]!, 0x33302c, hash(seed, 13) * 0.18);
    const own: Look = {
      ...look,
      wall,
      seed,
      order: 'punched',
      metal: hash(seed, 14) < 0.5 ? c.paint : tone(wall, 0x22282a, 0.5),
    };
    const deep = hd;
    const open = [b.open[0]!, i === n - 1 ? b.open[1]! : 0, b.open[2]!, i === 0 ? b.open[3]! : 0];
    c.box(x, 1.8, deep - hd, w - 0.04, 3.6, 2 * deep, tone(wall, 0x24282a, 0.4));
    const f = walls(c, hw - 0.02, deep, x, deep - hd);
    for (let s = 0; s < 4; s++) if (open[s] === 2) shopfront(c, level, f, s, own);
    volume(c, level, [x, deep - hd], [hw - 0.02, deep], [3.6, top], own, open);
    if (b.damage > 1) {
      if (i === 0) torn(c, level, hw, deep, top, own, 2.6);
      continue;
    }
    if (snow || hash(seed, 16) < 0.42) {
      // A gable to the street, its ridge running back.
      const ridge = snow ? 4.6 : 2.7,
        z0 = 2 * deep - hd + 0.4,
        z1 = -hd - 0.2;
      const cover = snow ? 0xcfdde2 : own.metal;
      for (const s of [-1, 1])
        c.quad(
          [x, top + ridge, z0],
          [x + s * (hw + 0.3), top, z0],
          [x + s * (hw + 0.3), top, z1],
          [x, top + ridge, z1],
          cover,
        );
      for (const z of [z0 - 0.4, z1 + 0.2]) c.tri([x - hw, top, z], [x + hw, top, z], [x, top + ridge - 0.2, z], wall);
      if (level === 0) {
        f.pane(0, -0.6, 0.6, top + 0.5, top + 1.7, 0.03, glazed(0x2b444a));
        c.box(x + hw * 0.5, top + ridge * 0.7, -hd * 0.3, 0.9, 2.6, 0.9, tone(wall, 0x5a3b30, 0.5));
      }
    } else {
      // Every other roof a centimetre off, and the rows round a corner two, so that no parapet lies level with the next
      // house's where the two cross.
      const off = ((i % 2) + 2 * (b.spin % 2)) * 0.01;
      roof(c, level, [x, deep - hd], [hw - 0.02 - off, deep + off], top + off, own);
    }
    if (level === 0 && hash(seed, 17) < 0.66 && Math.abs(x + hw * 0.62) > 4) {
      // Blade signs over the pavement, but none before the windows in the middle of the row.
      const y = 5.2 + hash(seed, 18) * 1.6,
        h = 2.2 + hash(seed, 19) * 2.4;
      f.slab(0, hw * 0.62, y + h / 2, 0.62, 0.2, h, 1.2, hash(seed, 20) < 0.5 ? c.accent : 0x3f7f80);
      f.slab(0, hw * 0.62, y + h / 2, 0.62, 0.26, h - 0.5, 0.62, bone);
    }
  }
  if (!level) back(c, b, walls(c, b.w / 2, hd), look);
}

function shed(c: Colony, b: Building, level: Level, look: Look) {
  const { box, drum, stripe } = c;
  const hw = b.w / 2,
    hd = b.d / 2,
    h = shedHeight(b);
  const wall = tone(look.wall, 0x3c4547, 0.24),
    f = walls(c, hw, hd);
  if (b.dock) {
    // Leave the room itself open: the wall is built round the doorway, not over it.
    const w = hw - bay.width / 2,
      z = hd - bay.depth / 2,
      top = bay.base + bay.height;
    box(0, h / 2, -bay.depth / 2, 2 * hw, h, 2 * hd - bay.depth, wall);
    box(0, (h + top) / 2, z, 2 * hw, h - top, bay.depth, wall);
    for (const s of [-1, 1]) box(s * (bay.width / 2 + w / 2), top / 2, z, w, top, bay.depth, wall);
  } else box(0, h / 2, 0, 2 * hw, h, 2 * hd, wall);
  // North lights: a row of steep glazed teeth.
  const n = Math.max(2, Math.round((2 * hd) / 8.4)),
    pitch = (2 * hd) / n;
  const cover = c.terrain === 'frost' ? 0xcbd9de : look.metal;
  for (let i = 0; i < n; i++) {
    const z0 = -hd + i * pitch,
      z1 = z0 + pitch;
    // Torn open, most of its teeth are only the bars that held them.
    const bare = b.damage === 2 && (i === n >> 1 || hash(b.seed, 23, i) < 0.6);
    if (bare) {
      if (level < 2)
        for (let k = -3; k <= 3; k++)
          c.bar([k * hw * 0.33, h, z0], [k * hw * 0.33, h + 2.2 + hash(b.seed, 24, i, k + 3), z1 - 0.7], 0.09, rust, 3);
      box(0, h + 0.06, (z0 + z1) / 2, 2 * hw - 0.8, 0.1, pitch - 0.5, char);
      continue;
    }
    c.quad([-hw - 0.2, h, z0], [hw + 0.2, h, z0], [hw + 0.2, h + 3.1, z1 - 0.7], [-hw - 0.2, h + 3.1, z1 - 0.7], cover);
    c.quad(
      [-hw - 0.2, h, z1],
      [hw + 0.2, h, z1],
      [hw + 0.2, h + 3.1, z1 - 0.7],
      [-hw - 0.2, h + 3.1, z1 - 0.7],
      look.damage ? char : glazed(0x4d6c70),
    );
    for (const s of [-1, 1]) c.tri([s * hw, h, z0], [s * hw, h, z1], [s * hw, h + 3.1, z1 - 0.7], wall);
    if (level === 0)
      for (let k = -2; k <= 2; k++) c.bar([k * hw * 0.4, h, z1], [k * hw * 0.4, h + 3.1, z1 - 0.7], 0.09, frame, 3);
  }
  if (level === 2) return;
  box(0, h - 0.1, 0, 2 * hw + 0.5, 0.46, 2 * hd + 0.5, look.metal);
  box(0, 0.7, 0, 2 * hw + 0.24, 1.4, 2 * hd + 0.24, b.dock ? wall : tone(wall, 0x1d2325, 0.4));
  for (let s = 0; s < 4; s++) {
    if (!b.open[s]) continue;
    const L = f.len(s),
      m = Math.max(2, Math.round((2 * L) / 5.6));
    f.pane(s, -L + 0.8, L - 0.8, h - 2.6, h - 1.1, 0.06, look.damage ? char : glazed(0x4d6c70));
    for (let i = 0; i <= m; i++) {
      const u = -L + 0.3 + ((2 * L - 0.6) * i) / m;
      if (!s && b.dock && Math.abs(u) < bay.width / 2 + 0.5) continue;
      f.slab(s, u, h / 2, 0.16, 0.46, h, 0.42, tone(wall, 0x20272a, 0.4));
    }
    if (level) continue;
    cladding(b, f, s, h, wall, look);
    for (let i = 0; i < m; i++) {
      const u = -L + 0.3 + ((2 * L - 0.6) * (i + 0.5)) / m;
      if (!s && b.dock && Math.abs(u) < bay.width / 2 + 3) continue;
      const roll = hash(b.seed, 22, s, i);
      if (b.open[s] === 2 && roll < 0.36) {
        f.slab(s, u, 2, 0.12, 4, 4, 0.2, coal);
        for (let j = 0; j < 8; j++)
          f.pane(s, u - 1.8, u + 1.8, 0.3 + j * 0.46, 0.64 + j * 0.46, 0.25, j === 3 ? look.accent : steel);
        f.slab(s, u, 4.3, 0.7, 4.7, 0.2, 1.4, look.metal);
      } else if (roll < 0.7)
        for (let j = 0; j < 3; j++)
          f.pane(s, u - 1.7, u + 1.7, 3.6 + j * 0.42, 3.8 + j * 0.42, 0.065, tone(wall, 0x1d2325, 0.5));
    }
  }
  const x = hw * (b.seed % 2 ? 0.7 : -0.7),
    z = -hd * 0.72;
  drum(x, z, h - 1, h + 9.6, 0.9, steel, level ? 6 : 9);
  drum(x, z, h + 8.7, h + 9.9, 1.12, look.accent, level ? 6 : 9);
  if (level) return;
  drum(x, z, h + 3.6, h + 4, 1.06, frame, 9);
  if (!b.dock) return;
  // The dock face: bumpers, lamps, a floor below the lintel and what was last unloaded.
  const { width: w, base, height } = bay,
    v = hd - bay.depth / 2,
    top = base + height;
  box(0, base - 0.12, v, w, 0.26, bay.depth, 0x424c4d);
  box(0, top - 0.02, hd + 0.2, w + 1.1, 0.5, 0.6, coal);
  stripe(0, top - 0.12, hd + 0.52, w + 0.7);
  for (const s of [-1, 1]) {
    box(s * (w / 2 + 0.24), 1.6, hd + 0.16, 0.46, 3.1, 0.4, steel);
    box(s * (w / 2 + 0.24), 2.66, hd + 0.4, 0.22, 0.56, 0.1, signal);
    box(s * (w / 2 - 0.16), 0.36, v, 0.22, 0.5, bay.depth - 0.4, steel);
    box(s * 1.8, top - 0.12, v, 0.3, 0.16, bay.depth - 1.6, lamp);
    box(s * (w / 2 + 0.34), 0.5, hd + 1.9, 0.34, 1, 0.34, orange);
    box(s * 2.4, 0.031, hd + 2.6, 0.14, 0.03, 4.4, yellow);
  }
  c.crate(-1.5, hd - bay.depth + 1.2, look.accent, base);
  c.crate(-1.4, hd - bay.depth + 1.2, steel, 1.04);
  c.crate(1.4, hd - bay.depth + 1.3, c.paint, base);
}

export const houses = { tower, office, slab, row, shed };
