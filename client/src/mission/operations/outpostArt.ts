// The post’s hardware belongs to the army that built it. The flag and capture ring above it follow the current
// owner. These assemblies use the same local metre grid and the same pieces as collision and demolition.
import { accents } from '../arms/bladeAtlas.ts';
import { iron } from '../field/kit.ts';
import { badgeOf } from '../insignia.ts';
import type { G, Point } from '../render/g.ts';
import { floorStamp } from '../scene/smoke.ts';
import { standsAt, type Stage } from './breakable.ts';
import { sides } from './colony.ts';
import { sunk } from './comingDown.ts';
import type { ConquestPlan } from './conquestPlan.ts';
import { colours, frameOf, type Outpost } from './conquestWorks.ts';
import { earth, type paintField, tone } from './ecology.ts';
import type { FieldWear } from './fieldDamage.ts';
import { gridOf, step, type XZ } from './land.ts';
import { cast } from './provinces.ts';
import { coal, frame, glazed, insetKit, lamp, rust, shining, siteKit, type SiteKit, steel, trim } from './siteKit.ts';

/** Remove foliage and expose the local soil where the engineers unloaded, and beside each mast. The outcrop stream
 * and the underlying region stay untouched. */
export function clearWorks(
  {
    region,
    posts,
    outposts,
    parts,
  }: Pick<ConquestPlan, 'region' | 'outposts' | 'parts'> & { readonly posts: readonly XZ[] },
  paint: ReturnType<typeof paintField>,
) {
  const { extent, count } = gridOf(region),
    { province } = region,
    bare = cast(province, earth[province.terrain].bare);
  function patch({ x, z }: XZ, radius: number) {
    const u = Math.round((x + extent) / step),
      v = Math.round((z + extent) / step),
      range = Math.ceil(radius / step);
    for (let j = v - range; j <= v + range; j++)
      for (let i = u - range; i <= u + range; i++) {
        const t = Math.hypot(i * step - extent - x, j * step - extent - z) / radius;
        if (t > 1 || i < 0 || j < 0 || i >= count || j >= count) continue;
        const id = i + j * count;
        if (!paint.wear[id]) paint.albedo[id] = tone(paint.albedo[id]!, bare, 0.55 * (1 - t * t));
        paint.wear[id] ||= 1;
      }
  }
  for (const post of posts) patch(post, 10);
  for (const p of outposts) patch(p, p.radius + 4);
  for (const part of parts) if (part.id.startsWith('cover-') && part.id.endsWith('-1')) patch(part, 5);
}

const bearingLamp = (army: Outpost['army']) => shining(parseInt(accents[army].slice(1), 16));

/** A painted plaque with the actual envoy stamp, facing forward even when the kit was mirrored. */
function plate(k: SiteKit, army: Outpost['army'], x: number, y: number, z: number, r: number) {
  const mark = badgeOf(army),
    { paint, stripe } = colours(army);
  k.box(x, y, z, r * 2.45, r * 2.45, 0.1, paint);
  k.box(x, y, z + 0.06, r * 2.14, r * 2.14, 0.055, coal);
  k.box(x, y - r * 1.12, z + 0.065, r * 1.72, 0.048, 0.06, stripe);
  if (!mark) return;
  const decal = floorStamp('garrison-' + army, 96, 96, (pen) => pen.drawImage(mark, 0, 0, 96, 96));
  const corner = (u: number, v: number) => k.p(x + u * r * k.mirror, y + v * r, z + 0.102);
  k.g.tile(decal, corner(-1, 1), corner(1, 1), corner(1, -1), corner(-1, -1));
}

/** A roof instrument distinctive to its foundry. All four mount on the same rotating shoe. */
function station(k: SiteKit, army: Outpost['army']) {
  const { box, bar, drum, cable } = k,
    { paint, stripe } = colours(army),
    lit = bearingLamp(army);
  drum(0, 0, 0, 0.25, 1.05, coal, 8);
  drum(0, 0, 0.25, 0.38, 0.86, paint, 8);
  switch (army) {
    case 'Crimson': {
      // A segmented photonic collector with a caged focal lamp.
      drum(0, 0, 0.38, 1.43, 0.27, trim, 6);
      const rim = (i: number, r: number): Point => [
        Math.cos((i * Math.PI) / 5) * r,
        1.4 + Math.sin((i * Math.PI) / 5) * r * 0.8 + r * 0.42,
        -Math.sin((i * Math.PI) / 5) * r * 0.6 + r * 0.56,
      ];
      for (let i = 0; i < 10; i++) {
        k.quad(rim(i, 0.28), rim(i + 0.97, 0.28), rim(i + 0.97, 1.44), rim(i, 1.44), i % 2 ? paint : steel);
        bar(rim(i, 0.28), rim(i, 1.46), 0.034, trim);
        bar(rim(i, 1.44), rim(i + 1, 1.44), 0.056, stripe);
        if (!(i % 3)) bar(rim(i, 1.36), [0, 2.46, 1.4], 0.035, coal);
      }
      box(0, 2.46, 1.4, 0.34, 0.34, 0.34, lit);
      break;
    }
    case 'Jovian': {
      // Twin pressure vessels, each with a service manifold and a return hose.
      for (const s of sides) {
        const x = s * 0.55;
        drum(x, 0, 0.36, 2.54, 0.46, paint);
        for (const y of [0.5, 1.84, 2.4]) drum(x, 0, y, y + 0.12, 0.49, stripe);
        drum(x, 0, 2.54, 2.86, 0.19, trim, 6);
        bar([x, 2.86, 0], [x, 2.86, 0.7], 0.1, steel);
        bar([x, 2.86, 0.7], [x, 0.46, 0.7], 0.082, trim);
        cable([x, 1.6, 0.72], [-x, 0.48, 0], 0.38);
        box(x, 1.2, 0.48, 0.16, 0.86, 0.08, lit);
      }
      bar([-0.55, 2.82, 0], [0.55, 2.82, 0], 0.09, stripe);
      break;
    }
    case 'Saturnian': {
      // An axial beam resonator held between two vanes.
      drum(0, 0, 0.33, 3.07, 0.15, lit);
      for (let j = 0; j < 6; j++) {
        const h = 0.55 + j * 0.43;
        drum(0, 0, h, h + 0.13, 0.67 - j * 0.048, j % 2 ? stripe : paint, 8);
      }
      for (const s of sides) {
        bar([0.98 * s, 0.29, 0], [0.46 * s, 3.46, 0], 0.15, paint);
        box(0.46 * s, 3.46, 0, 0.25, 0.18, 0.35, lit);
      }
      break;
    }
    case 'Dorset': {
      // An armoured rack of launch tubes with recessed mouths, recoil bands and a range finder.
      for (let i = -1; i <= 1; i++) {
        const x = i * 0.65;
        bar([x, 0.36, -0.5], [x, 2.54, 0.63], 0.32, paint, 8);
        bar([x, 2.42, 0.57], [x, 2.63, 0.68], 0.35, stripe, 8);
        bar([x, 2.63, 0.68], [x, 2.66, 0.7], 0.24, coal, 8);
      }
      box(0, 1.34, 0, 2.2, 0.31, 0.81, steel);
      box(0, 1.34, 0.47, 0.52, 0.14, 0.15, lit);
      break;
    }
  }
}

function bunker(k: SiteKit, army: Outpost['army']) {
  const { box, bar, cable } = k,
    { paint, stripe } = colours(army);
  box(0, 3.2, 0, 8.08, 0.18, 5.9, coal);
  box(0, 3.53, 0, 8.06, 0.16, 5.88, paint);
  box(0, 2.47, 2.72, 7.4, 0.66, 0.09, paint);
  box(0, 2.18, 2.79, 7.52, 0.07, 0.12, stripe);
  box(0, 1.01, 2.4, 7.5, 0.11, 0.8, trim);
  for (const s of sides) {
    for (const z of [-2.28, 0, 2.28]) {
      box(3.68 * s, 1.59, z, 0.22, 3.18, 0.27, coal);
      box(3.72 * s, 1.1, z, 0.24, 0.56, 0.32, paint);
    }
    for (const y of [0.56, 2.61]) box(3.71 * s, y, 0, 0.12, 0.18, 4.42, stripe);
    // Service lights in the vestibule and a shelf inside the firing port.
    box(1.41 * s, 3.14, -0.7, 0.12, 0.1, 1.46, lamp);
    box(1.5 * s, 0.93, 1.98, 2.65, 0.12, 0.3, frame);
    box(2.58 * s, 1.86, -2.72, 2.1, 2.4, 0.12, paint);
    for (let j = 0; j < 3; j++) box(s * (2.1 + j * 0.46), 2.15, -2.82, 0.26, 1.33, 0.11, frame);
    bar([3 * s, 0.5, -2.82], [3 * s, 4.8, -2.82], 0.055, steel);
    bar([3 * s, 4.78, -2.82], [3 * s, 5.7, -2.82], 0.028, stripe);
    cable([3 * s, 4.72, -2.82], [s * 0.5, 3.92, -0.25], 0.7);
  }
  k.stripe(0, 0.43, 2.71, 6.84, stripe);
  plate(k, army, -3.04, 1.58, 2.74, 0.49);
  station(insetKit(k, 0, -0.25, 0, k.seed, 3.58), army);
}

function hangar(k: SiteKit, army: Outpost['army']) {
  const { bar, box, cable } = k,
    { paint, stripe } = colours(army);
  for (const s of sides) {
    box(0, 5.19, s * 3.81, 10.65, 0.55, 0.2, paint);
    box(0, 4.93, s * 3.79, 10.64, 0.08, 0.28, stripe);
    for (const z of [-2.8, 2.8]) {
      const x = s * 4.4;
      box(x, 2.49, z, 1.34, 4.96, 1.32, paint);
      for (const y of [0.76, 1.28, 3.93]) box(x, y, z, 1.37, 0.19, 1.36, stripe);
      box(x, 3.09, z + 0.69, 0.84, 0.91, 0.12, coal);
      for (let i = 0; i < 3; i++) box(x, 3.36 - i * 0.26, z + 0.76, 0.58, 0.1, 0.05, i === 0 ? lamp : trim);
      bar([x, 5.42, z], [s * 2.3, 6.9, z], 0.11, trim);
    }
    // Gantry rail with a travelling hoist parked above one side of the drive-through.
    box(s * 2.3, 5.43, 0, 0.34, 0.44, 7.67, frame);
    box(s * 2.3, 4.92, 0, 0.23, 0.11, 6.84, lamp);
    box(0, 6.91, s * 2.8, 4.83, 0.32, 0.35, paint);
    for (let j = 0; j < 6; j++) box(s * 4.86, 5.52, -2.5 + j, 0.72, 0.18, 0.64, steel);
  }
  box(0, 6.98, 0, 0.45, 0.26, 6, steel);
  box(-2.8, 4.79, 0, 1.07, 0.36, 1.92, coal);
  for (const s of sides) bar([-2.8, 4.7, s * 0.56], [-2.8, 4.29, s * 0.56], 0.05, steel);
  box(-2.8, 4.28, 0, 0.47, 0.24, 1.64, stripe);
  cable([-2.8, 4.72, 0], [-3.79, 4.76, -2.37], 0.58, 0.065);
  plate(k, army, 0, 5.82, 3.97, 0.76);
  k.stripe(2.86, 5.1, 3.93, 3.09, stripe);
  k.stripe(-2.86, 5.1, 3.93, 3.09, stripe);
}

function relay(k: SiteKit, army: Outpost['army']) {
  const { box, bar } = k,
    { paint, stripe } = colours(army);
  for (const s of sides) {
    box(0.87 * s, 1.45, 0, 0.24, 1.46, 2, paint);
    box(s * 1.1, 0.66, 0, 0.15, 0.16, 2.3, stripe);
    bar([s * 0.86, 2.08, 0], [s * 0.26, 4.84, 0], 0.12, paint);
    k.cable([s * 0.79, 2.04, 0.81], [s * 0.28, 5.5, 0.23], 0.85, 0.047);
  }
  for (let j = 0; j < 4; j++) box(0, 2.97 + j * 0.88, 0, 0.86, 0.16, 0.85, j === 3 ? stripe : coal);
  plate(k, army, 0, 1.42, 0.97, 0.53);
  station(insetKit(k, 0, 0, 0, k.seed, 6.65), army);
}

/** A site office shut at the front, since the rules hold it as one block that nobody walks into. */
function office(k: SiteKit, army: Outpost['army']) {
  const { box } = k,
    { paint, stripe } = colours(army);
  k.hut(0, 0, paint);
  box(0, 1.5, 2.19, 6.8, 3, 0.32, steel);
  box(0, 0.58, 0, 6.86, 0.94, 4.8, frame);
  for (const x of [-2.94, 0, 0.98, 1.96, 2.94]) box(x, 1.98, 2.37, 0.09, 1.86, 0.06, frame);
  // A door with a step, and a lamp and a hood over it.
  box(-1.88, 1.23, 2.41, 1.64, 2.46, 0.2, coal);
  box(-1.88, 1.2, 2.54, 1.31, 2.27, 0.08, iron[2]!);
  for (const y of [0.62, 1.3, 1.98]) box(-1.88, y, 2.585, 1.02, 0.5, 0.03, steel);
  box(-1.38, 1.24, 2.62, 0.07, 0.34, 0.06, trim);
  box(-1.88, 0.09, 2.62, 1.5, 0.16, 0.36, trim);
  box(-1.88, 2.65, 2.45, 1.44, 0.14, 0.23, lamp);
  box(-1.88, 2.82, 2.52, 1.7, 0.07, 0.34, paint);
  // A window of three panes between its sill and a hood of its own.
  box(1.27, 1.89, 2.39, 3.01, 1.17, 0.13, coal);
  for (const x of [0.39, 1.27, 2.15]) {
    box(x, 1.94, 2.47, 0.77, 0.63, 0.08, glazed(x === 1.27 ? 0x52716e : 0x30464b));
    box(x, 2.16, 2.53, 0.77, 0.04, 0.05, trim);
  }
  box(1.27, 2.52, 2.44, 3.1, 0.07, 0.2, paint);
  box(1.27, 1.32, 2.44, 3.06, 0.08, 0.2, trim);
  box(0, 1.6, -2.45, 6.2, 1.38, 0.14, paint);
  k.stripe(0, 1.31, -2.54, 5.4, stripe);
  plate(k, army, -0.41, 1.95, 2.66, 0.36);
  station(insetKit(k, -1.44, 0.53, 0, k.seed, 3.47), army);
}

/** Main shapes follow each surviving solid. At a distance only those masses and the faction colours survive. */
export function drawWork(g: G, at: Outpost, stage: Stage, far: boolean, drop?: number, wreck = false) {
  const { army, kind, x, y, z, seed, angle } = at,
    { paint, stripe } = colours(army),
    k = siteKit(g, x, y - (drop ?? 0), z, angle, seed),
    first = at.parts[0]!,
    bottom = first.y - first.h / 2 - y;
  for (const [[u, v, w, d, b, t], stages] of frameOf(kind, bottom)) {
    if (!standsAt(stages, stage)) continue;
    const prop = kind === 'cabin' || kind === 'freight';
    if (!stage && !far && prop) {
      // Only the bedding underneath is additional. The site office and case are the existing yard models.
      if (b < 0) k.box(u, b / 2, v, w, -b, d, frame);
    } else {
      k.box(u, (b + t) / 2, v, w, t - b, d, stage ? steel : t > 3 || prop ? paint : frame);
    }
    if (stage && !far) {
      // Broken stanchions anchored in the cap and torn sheets folded over it.
      k.box(u, t, v, w + 0.03, 0.06, d + 0.03, coal);
      for (let n = 0; n < 4; n++) {
        const dx = (k.rnd() - 0.5) * w * 0.86,
          dz = (k.rnd() - 0.5) * d * 0.8;
        k.box(u + dx, t + 0.05, v + dz, 0.42, 0.13, 0.32, n % 2 ? rust : paint, k.rnd(), k.rnd() * 0.48);
        k.bar([u + dx, t, v + dz], [u + dx + 0.11, t + 0.18 + k.rnd() * 0.38, v + dz], 0.035, trim);
      }
    }
  }
  if (stage || far) return;
  switch (kind) {
    case 'bunker':
      return bunker(k, army);
    case 'hangar':
      return hangar(k, army);
    case 'relay':
      return relay(k, army);
    case 'cabin':
      return office(k, army);
    case 'freight':
      if (wreck) return burntCarrier(k, stripe);
      k.crate(-0.87, 0, paint);
      k.crate(0.87, 0, steel);
      k.crate(-0.87, 0, paint, 1);
      k.box(-0.87, 1.62, 0.67, 0.66, 0.14, 0.07, stripe);
  }
}

// Salvaged troop carrier used as a barricade. The cab and missing roof over
// the flatbed fit the same three collidable pieces as the freight they replace.
function burntCarrier({ box, bar }: SiteKit, stripe: string | number) {
  box(0, 0.61, 0, 3.4, 0.67, 1.3, coal);
  box(-0.87, 1.33, 0, 1.64, 0.87, 1.32, frame);
  box(-0.87, 1.91, 0, 1.67, 0.14, 1.36, steel, 0, 0.03);
  box(-1.71, 1.48, 0, 0.065, 0.49, 1.13, coal);
  box(-1.72, 0.79, 0, 0.08, 0.19, 1.31, rust);
  for (const s of [-1, 1]) {
    const z = s * 0.67;
    box(-0.86, 1.49, z, 1.35, 0.4, 0.05, coal);
    box(-1.07, 1.49, z, 0.08, 0.51, 0.069, steel);
    box(-0.92, 1.16, z, 1.5, 0.07, 0.06, stripe);
    box(0.89, 0.85, z, 1.58, 0.28, 0.064, rust);
    for (const x of [-1.07, 1.07]) {
      bar([x, 0.38, s * 0.39], [x, 0.38, s * 0.68], 0.37, coal, 8);
      bar([x, 0.38, s * 0.68], [x, 0.38, s * 0.71], 0.2, steel, 6);
    }
  }
  for (let i = 0; i < 4; i++) box(0.29 + i * 0.33, 0.96, 0, 0.21, 0.17, 1.04, i % 2 ? steel : frame, 0, 0.04, -0.31);
}

type Visible = Parameters<FieldWear['draw']>[4];
type Remote = (key: string, at: XZ, r: number) => boolean;
export function drawOutposts(
  g: G,
  { outposts }: Pick<ConquestPlan, 'outposts'>,
  wear: FieldWear,
  revision: string,
  visible: Visible,
  remote: Remote,
  t?: number,
  scars = 0,
) {
  let hulks = (scars >>> 15) & 3;
  for (const at of outposts) {
    // Choose in generation order, before culling, so a turn of the eye never moves a wreck.
    const wreck = at.kind === 'freight' && hulks > 0;
    if (wreck) hulks--;
    const usage = visible(at.x, at.z, at.radius + 1.6, at.y + 4, 7);
    if (!usage) continue;
    const key = 'conquest-' + at.id,
      stage = wear.stage(at.id),
      far = remote(key, at, at.radius);
    g.cache(
      key,
      () => drawWork(g, at, stage, far, undefined, wreck),
      revision + '/' + stage + Number(far) + Number(!!badgeOf(at.army)) + Number(wreck),
      usage,
    );
    if (!stage || far || t === undefined || usage === 'light') continue;
    const down = wear.down.get(at.id)!;
    const drop = sunk(t - down.at, at.kind === 'relay' ? 10 : at.kind === 'freight' ? 2 : 7);
    if (drop !== null) drawWork(g, at, down.was, false, drop, wreck);
  }
}
