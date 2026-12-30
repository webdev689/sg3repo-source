import { colours, northFracture } from './courtIndustry.ts';
import { courtAnnex, onWing, tribute } from './courtAnnex.ts';
import { districts } from '../../../shared/crew/districts.ts';
import { marketNames } from '../../../shared/crew/market.ts';
import { furnishCounter } from './marketStalls.ts';
import { pendant } from './atelierCanopy.ts';
import { atelierPlot, pendantName } from './marketPlan.ts';
import { marketFront } from './marketFronts.ts';
import { relocateWorkshop } from './districtAlley.ts';
import { clearMarket } from './courtArcades.ts';
import { promenade } from './courtPromenade.ts';
import { northDeck, onLookout, openShore } from './courtLookout.ts';
import { courtLife } from './courtLife.ts';
import { factionServices, marketSigns } from './marketSigns.ts';
import { jovian } from './districtExchange.ts';
import { dorset } from './districtBastion.ts';
import type { City, Rect } from './raumData.ts';
import type { V } from './raumPath.ts';
import { DistrictMesh } from './districtMesh.ts';
import { crimson } from './districtIndustry.ts';
import { saturnian, terracePlants } from './districtGardens.ts';
import { cutDistrictPaths } from './districtCut.ts';

export const avenues = districts.map((ward, index) => ({
  ...ward,
  build: [crimson, jovian, saturnian, dorset][index]!,
}));
export function courtBoundary(x: number, z: number) {
  const depth = Math.abs(z),
    offset = Math.abs(Math.abs(x) - 15.5);
  return (
    onWing(x, z) ||
    onLookout(x, z) ||
    (Math.abs(x) <= 25.11 && depth <= 25.11) ||
    (depth >= 24 && depth <= 71.5 && offset <= (depth < 32 ? 2.66 : 10.5))
  );
}
function street(mesh: DistrictMesh, index: number) {
  const { name, faction, trim, light, build } = avenues[index]!;
  const metal = '#394250',
    deck = '#656369',
    iron = '#212735',
    ivory = '#ffdfb6';
  mesh.box(0, -0.34, 5, 6.3, 0.68, 10, metal, 6);
  mesh.box(0, -0.35, 28.4, 22.5, 0.7, 40.8, metal, 6);
  for (let i = 0; i < 24; i++) {
    const z = i * 2 + 1;
    for (const side of [-1, 1]) {
      mesh.box(1.47 * side, 0.005, z, 2.91, 0.01, 1.97, i % 3 ? '#66666b' : deck, 2);
      if (i >= 4) mesh.box(7 * side, 0.005, z, 8, 0.01, 1.97, '#545862', 2);
      mesh.box(2.26 * side, 0.013, z, 0.17, 0.006, 1.94, trim, 6);
      if (i % 2 === 0) mesh.box(2.04 * side, 0.014, z, 0.04, 0.007, 0.71, light, 11);
    }
  }
  for (const side of [-1, 1]) {
    const x = side * 3.45;
    mesh.box(x, 2.34, 4.6, 0.92, 4.68, 8.1, iron);
    mesh.block(x, 4.6, 0.92, 8.1);
    for (const z of [0.75, 4.3, 7.65]) {
      mesh.box(x, 2.25, z, 1.17, 4.5, 0.69, metal, 6);
      mesh.box(x, 2.27, z - 0.36, 1.04, 3.65, 0.09, trim);
      mesh.box(x - side * 0.52, 2.27, z - 0.42, 0.06, 3.49, 0.09, light, 11);
      mesh.beam([x, 3.08, z], [1.97 * side, 4.46, z], 0.28, metal);
    }
    for (const y of [0.6, 2.86, 3.14]) mesh.tube([side * 2.97, y, 1], [side * 2.97, y, 8.1], 0.083, trim);
    mesh.lamp(side * 2.53, 2.14, 2.7, 5.2, light, 0.85);
    mesh.box(side * 3.44, 2.08, 0.305, 1.03, 1.48, 0.05, iron);
    mesh.glyph(side * 3.44, 2.08, 0.274, 0.98);
    for (const z of [1.6, 5.6]) mesh.box(side * 2.92, 2, z + 0.5, 0.09, 0.118, 1.67, ivory, 11);
    for (const z of [10, 22, 34, 46]) {
      mesh.box(side * 2.78, 0.014, z, 0.38, 0.008, 1.5, iron, 40);
      for (let i = -3; i <= 3; i++) mesh.box(side * 2.78, 0.02, z + i * 0.19, 0.32, 0.01, 0.064, metal, 6);
    }
  }
  mesh.box(0, 5, 4.4, 8.12, 1.24, 8.08, metal, 6);
  mesh.box(0, 5.19, 0.27, 8.16, 1.92, 0.36, iron, 6);
  mesh.box(0, 6.16, 0.24, 8.32, 0.12, 0.46, trim);
  mesh.box(0, 4.2, 0.27, 7.97, 0.072, 0.42, light, 11);
  mesh.sign(0, 5.46, 0.065, 5.16, 0.72, name.toUpperCase(), ivory);
  mesh.sign(0, 4.7, 0.065, 4.7, 0.38, faction.toUpperCase(), light);
  // The same service plate marks every district entrance. Staff are inside
  // their original workshops, so the avenue stays free of duplicate prompts.
  mesh.box(0, 3.85, 0.27, 4.72, 0.57, 0.21, iron, 6);
  mesh.sign(0, 3.85, 0.145, 4.23, 0.32, factionServices, light);
  for (const side of [-1, 1]) {
    mesh.box(side * 2.25, 3.85, 0.151, 0.061, 0.39, 0.032, light, 11);
    mesh.box(side * 1.98, 4.15, 0.27, 0.11, 0.19, 0.14, metal, 6);
  }
  // The reverse face hangs over the route back, legible from inside the district.
  mesh.box(0, 5.06, 8.51, 6.62, 1.21, 0.22, iron, 6);
  mesh.box(0, 4.48, 8.65, 6.48, 0.054, 0.07, light, 11);
  mesh.sign(0, 5.07, 8.64, 3.5, 0.62, 'SOL COURT', ivory, true);
  for (const side of [-1, 1]) {
    for (const tip of [-1, 1])
      mesh.beam([side * 2.48 + tip * 0.26, 5, 8.66], [side * 2.48, 5.27, 8.66], 0.078, light, 11);
    mesh.box(side * 2.48, 5.02, 8.66, 0.078, 0.52, 0.078, light, 11);
    // Cross-bracing and inset light strips on both faces of the covered passage.
    for (const z of [2.55, 6.05]) {
      mesh.beam([2.92 * side, 0.24, z - 1.42], [2.92 * side, 2.61, z + 1.42], 0.09, metal);
      mesh.beam([2.93 * side, 2.61, z - 1.42], [2.93 * side, 0.24, z + 1.42], 0.09, metal);
      mesh.box(2.2 * side, 4.36, z, 0.08, 0.06, 2.5, light, 11);
    }
    for (const z of [2.85, 4.2, 5.55]) {
      mesh.beam([side * 1.15, 0.028, z + 0.16], [side * 1.46, 0.028, z - 0.15], 0.038, light, 11);
      mesh.beam([side * 1.77, 0.028, z + 0.16], [side * 1.46, 0.028, z - 0.15], 0.038, light, 11);
    }
  }
  mesh.box(0, 4.37, 5.3, 3.8, 0.12, 0.28, ivory, 11);
  // Route stripes connect the memorial walk to each district.
  const inward = index === 0 || index === 3 ? 1 : -1;
  mesh.box(4.32 * inward, 0.023, -6.55, 0.17, 0.02, 9.9, trim, 6);
  mesh.box(2.16 * inward, 0.023, -1.54, 4.49, 0.02, 0.17, trim, 6);
  mesh.box(0, 0.023, -0.72, 0.17, 0.02, 1.51, trim, 6);
  for (let i = 0; i < 3; i++) {
    const z = -4.4 + i * 0.61;
    for (const side of [-1, 1])
      mesh.beam([4.32 * inward + side * 0.32, 0.045, z], [4.32 * inward, 0.045, z + 0.22], 0.048, light, 11);
  }
  colours(mesh, index, trim, light);
  build(mesh);
}
function transit(city: City) {
  // The former tram crossed the new north avenues at eye height. Keep every carriage, its
  // original pace and the hidden part of its loop, on one viaduct above the foundry.
  const pierOffset = city.parts.some((part) => part.id === 'Lookout') ? 58 : 23;
  for (const mover of city.movers) {
    if (/^car[012]$/.test(mover.name)) for (const point of mover.pts) point[1] += 13;
    if (/^burn[012]$/.test(mover.name)) for (const point of mover.pts) point[2] -= pierOffset;
  }
  // The courier and its separately baked engine plumes leave from the same northern apron.
  const courier = city.parts.find((part) => part.id === 'Perimeter / Courier ascent');
  if (courier) for (const pose of courier.track) pose[2] -= pierOffset;
}
function details(city: City, mesh: DistrictMesh, index: number) {
  if (index < 2) {
    mesh.box(0, 11.99, 20, 31, 0.5, 1.12, '#343949', 6);
    mesh.box(0, 11.8, 19.42, 31, 0.055, 0.08, '#ffbd71', 11);
    for (const side of [-1, 1]) {
      mesh.box(10.65 * side, 10.29, 20, 0.59, 3.16, 0.81, '#505564', 6);
      mesh.beam([10.65 * side, 10.15, 20], [8.95 * side, 11.94, 20], 0.33, '#626078');
    }
  }
  if (index === 2) terracePlants(city, mesh);
}
function buildDistricts(city: City, vertices: Float32Array, lettering: (text: string) => Rect) {
  const lookout = city.parts.find((part) => part.id === 'Lookout');
  if (lookout) openShore(city, vertices, lookout);
  cutDistrictPaths(city, vertices);
  clearMarket(city, vertices);
  for (const [i, { faction }] of avenues.entries()) relocateWorkshop(city, vertices, i, faction);
  transit(city);
  let total = vertices.length;
  const chunks: Float32Array[] = [];
  function install(mesh: DistrictMesh, name: string, track: City['parts'][number]['track'] = []) {
    const extra = mesh.finish();
    const min: V = [Infinity, Infinity, Infinity],
      max: V = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < extra.length; i += 12)
      for (let j = 0; j < 3; j++) {
        min[j] = Math.min(min[j]!, extra[i + j]!);
        max[j] = Math.max(max[j]!, extra[i + j]!);
      }
    city.parts.push({ id: name, first: total / 12, count: extra.length / 12, track, min, max });
    total += extra.length;
    chunks.push(extra);
  }
  for (const [index, avenue] of avenues.entries()) {
    const mesh = new DistrictMesh(city, index, lettering);
    street(mesh, index);
    details(city, mesh, index);
    if (city.parts.some((part) => part.id === avenue.faction)) promenade(city, mesh, index, avenue);
    install(mesh, avenue.name);
  }
  if (lookout) {
    const bridge = new DistrictMesh(city, 'north', lettering);
    const distant = new DistrictMesh(city, 'north', lettering);
    northFracture(distant);
    install(distant, 'North / Lattice breakwater');
    northDeck(bridge);
    install(bridge, 'North lookout');
    const wing = new DistrictMesh(city, 'north', lettering);
    courtAnnex(wing);
    install(wing, 'Watch Mess and east gallery');
  }
  if (city.parts.some((part) => part.id === 'High market')) {
    const display = new DistrictMesh(city, atelierPlot, lettering, true);
    furnishCounter(display, 'atelier');
    marketFront(city, display, 'atelier');
    install(display, marketNames.atelier);
    const stone = new DistrictMesh(city, 'north', lettering);
    install(stone, pendantName, pendant(stone));
  }
  courtLife(city);
  return { chunks, total };
}
// CPU geometry checks need random access across the whole scene. The renderer uploads each
// chunk directly so that loading the city does not allocate another copy of the original mesh.
export function expandCourt(city: City, vertices: Float32Array, lettering: (text: string) => Rect) {
  const { chunks, total } = buildDistricts(city, vertices, lettering);
  const joined = new Float32Array(total);
  joined.set(vertices);
  let offset = vertices.length;
  for (const chunk of chunks) {
    joined.set(chunk, offset);
    offset += chunk.length;
  }
  return joined;
}
/** Reuse the original plaza placements, wind joints, shadow cuts and atlas gutters. */
export function copperTrees(ctx: OffscreenCanvasRenderingContext2D, regions: City['tex'], copper: ImageBitmap) {
  const w = 212,
    h = 192;
  if (copper.width !== 2 * w || copper.height !== 2 * h) throw new Error('Unexpected copper tree sheet');
  const targets = [0, 1, 2, 3].map((i) => {
    const rect = regions['copper.' + i];
    if (!rect) throw new Error('Missing copper tree crop');
    const [x, y, width, height] = rect;
    if (
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      x < 0 ||
      y < 0 ||
      x + w > 2048 ||
      y + h > 1600 ||
      width !== w ||
      height !== h
    )
      throw new Error('Unexpected copper tree crop');
    return rect;
  });
  for (const [i, [x, y]] of targets.entries()) {
    if (targets.some(([a, b], j) => i !== j && Math.abs(x - a) < w && Math.abs(y - b) < h))
      throw new Error('Overlapping copper tree crops');
  }
  for (const [i, rect] of targets.entries()) {
    ctx.clearRect(...rect);
    ctx.drawImage(copper, (i % 2) * w, Math.floor(i / 2) * h, w, h, ...rect);
  }
}

/** The published atlas's unused lower rows start below its last decal at 1581. */
export function districtAssets(scene: { city: City; vertices: Float32Array }, atlas: ImageBitmap, copper: ImageBitmap) {
  if (
    atlas.width !== 2048 ||
    atlas.height !== 2048 ||
    Object.values(scene.city.tex).some(([, top, , height]) => top + height > 1600)
  )
    throw new Error('Sol Court lettering requires the reserved lower atlas rows.');
  const sheet = new OffscreenCanvas(atlas.width, atlas.height);
  const ctx = sheet.getContext('2d')!;
  ctx.drawImage(atlas, 0, 0);
  copperTrees(ctx, scene.city.tex, copper);
  marketSigns(ctx, scene.city.tex);
  ctx.font = 'bold 45px DM,monospace';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const signs = new Map<string, Rect>();
  const { chunks } = buildDistricts(scene.city, scene.vertices, (text) => {
    const prior = signs.get(text);
    if (prior) return prior;
    const slot = signs.size;
    if (slot >= 32) throw new Error('Sol Court lettering exceeds the atlas');
    const x = (slot % 4) * 512 + 4,
      y = 1600 + Math.floor(slot / 4) * 56 + 2;
    const memorial = text.startsWith('REMEMBRANCE ');
    const w = memorial ? 504 : Math.min(504, Math.ceil(ctx.measureText(text).width) + 2);
    ctx.fillText(memorial ? (tribute[Number(text.at(-1))] ?? '') : text, x + w / 2, y + 26, 502);
    const region: Rect = [x / 2048, y / 2048, w / 2048, 52 / 2048];
    signs.set(text, region);
    scene.city.tex['lettering.' + text] = [x, y, w, 52];
    return region;
  });
  return { vertices: scene.vertices, extra: chunks, atlas: sheet.transferToImageBitmap() };
}
