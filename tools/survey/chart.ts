// The survey's map: the land once for a region, then the route, the sites and what is broken over it each time they
// change. A city and a town are drawn from the same plans the scene is.
import { footprint, type Ward } from '../../client/src/mission/operations/cityPlan.ts';
import type { CityPlace } from '../../client/src/mission/operations/cityPlace.ts';
import type { Deployment } from '../../client/src/mission/operations/deployments.ts';
import { paintField, tone } from '../../client/src/mission/operations/ecology.ts';
import { distance, gridOf, step, type XZ } from '../../client/src/mission/operations/land.ts';
import { orders, type SiteKind } from '../../client/src/mission/operations/provinces.ts';
import { rings } from '../../client/src/mission/operations/ramparts.ts';
import type { Region } from '../../client/src/mission/operations/regions.ts';
import { roadStyle, type RoadStyle } from '../../client/src/mission/operations/roadWear.ts';
import type { planRoute } from '../../client/src/mission/operations/route.ts';
import { siteFrame } from '../../client/src/mission/operations/siteKit.ts';
import { planTown, planYard, rim, type LotKind, type Town } from '../../client/src/mission/operations/townPlan.ts';
import type { Camera } from '../../client/src/mission/render/g.ts';

import { heldPlace } from './holdPlan.ts';

type Pen = CanvasRenderingContext2D;
export type Route = ReturnType<typeof planRoute>;
type Rect = { x0: number; x1: number; z0: number; z1: number };
export const side = 1024;

export const roadInk: Record<RoadStyle, string> = {
  'Broken asphalt': '#d69874',
  'Gravel': '#cdbc93',
  'Twin track': '#b6ce83',
  'Causeway': '#d3e9ee',
  'Freight': '#ffefe1',
};
export const wardInk: Record<Ward, string> = {
  exchange: '#e8c57a',
  housing: '#93a9c9',
  industry: '#c98d70',
  market: '#8fc3a4',
  freight: '#ada0cf',
};
const lotInk: Partial<Record<LotKind, string>> = { garden: '#6d8a4c', glasshouse: '#8fb8ae', solar: '#3f6d9a' };

/** Metres to the map's own units, for a region of either size. */
const scaleOf = (op: Region) => side / (2 * op.radius);
export const on = (op: Region, p: XZ): [number, number] => [side / 2 + p.x * scaleOf(op), side / 2 + p.z * scaleOf(op)];

function stroke(g: Pen, op: Region, line: XZ[], ink: string, width: number, dash: number[] = []) {
  Object.assign(g, { strokeStyle: ink, lineWidth: width, lineJoin: 'round', lineCap: 'round' });
  g.setLineDash(dash);
  g.beginPath();
  for (const p of line) g.lineTo(...on(op, p));
  g.stroke();
  g.setLineDash([]);
}

/** The land from above, with its water, its contours and its cover. */
function relief(op: Region): ImageData {
  const { extent, count } = gridOf(op),
    f = scaleOf(op),
    { albedo } = paintField(op);
  const image = new ImageData(side, side),
    lava = op.shape === 'Lava branches';
  const deep = tone(lava ? 0xe74919 : op.province.water, op.province.id === 'rusk' || lava ? 0x522a21 : 0x0e2834, 0.7);
  const shade = (x: number, z: number, i: number) => {
    const y = op.height(x, z);
    if (y < 0) return deep;
    if (y < 1.2) return 0xb8c3ac;
    const slope = op.height(x + 3, z) - op.height(x - 3, z) + op.height(x, z + 3) - op.height(x, z - 3);
    const level = (h: number) => Math.floor(h / 10);
    const land = tone(albedo[i]!, 0x202928, 0.32, 0.97 + 0.16 * Math.tanh(slope * 0.27));
    const contour = level(y) !== level(op.height(x + 1.5, z)) || level(y) !== level(op.height(x, z + 1.5));
    return contour ? tone(land, 0x14191a, 0.36) : land;
  };
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      const x = i / f - extent,
        z = j / f - extent;
      const c = shade(x, z, Math.round((x + extent) / step) + count * Math.round((z + extent) / step));
      image.data.set([c >> 16, (c >> 8) & 255, c & 255, 255], 4 * (i + j * side));
    }
  return image;
}

/** A settlement's lanes and lots, or a yard's. */
function town(g: Pen, op: Region, at: XZ & { angle: number; seed: number }, plan: Town, ruined = false) {
  const { p } = siteFrame(at.x, 0, at.z, at.angle, at.seed);
  const place = (q: XZ): XZ => {
    const [x, , z] = p(q.x, 0, q.z);
    return { x, z };
  };
  for (const lane of plan.lanes) stroke(g, op, lane.line.map(place), '#d9cba455', 2 * lane.half * scaleOf(op));
  for (const lot of plan.lots) {
    g.fillStyle = lot.broken || ruined ? '#9c4553' : (lotInk[lot.kind] ?? '#ded3b6');
    g.beginPath();
    for (const i of [0, 2, 8, 6]) g.lineTo(...on(op, place(rim(lot)[i]!)));
    g.fill();
  }
}

/** The part of the map that only a new region changes. */
export function baseMap(op: Region, sheet: HTMLCanvasElement): HTMLCanvasElement {
  const g = sheet.getContext('2d')!;
  g.putImageData(relief(op), 0, 0);
  g.font = '19px DM';
  g.textAlign = 'center';
  g.fillStyle = '#e9e8cc99';
  g.lineWidth = 1;
  g.strokeStyle = '#ebecc732';
  for (let i = 0; i < 6; i++) {
    const t = (side * i) / 6;
    g.fillText('ABCDEF'[i]!, t + side / 12, 24);
    g.fillText(String(i + 1), 16, t + side / 12);
    g.strokeRect(t, 0, side / 6, side);
    g.strokeRect(0, t, side, side / 6);
  }
  for (const line of op.trails) stroke(g, op, line, '#bfeae1bb', 3, [7, 6]);
  op.roads.forEach((road, i) => {
    if (road.street) return;
    const style = roadStyle(op, road, i);
    stroke(g, op, road.line, '#081316c0', road.minor ? 6 : 9);
    stroke(g, op, road.line, roadInk[style], road.minor ? 3.2 : 4, style === 'Twin track' ? [11, 5] : []);
  });
  for (const h of op.landmarks)
    if (h.kind === 'village' || h.kind === 'overrun')
      town(g, op, h, planTown(h.seed, h.radius, h.kind === 'overrun'), h.kind === 'overrun');
  for (const h of op.outskirts) town(g, op, h, planYard(h.kind, h.seed, h.radius));
  g.fillStyle = '#ffffff';
  g.textAlign = 'left';
  g.fillText('200 m', 32, 977);
  g.fillRect(32, 989, 200 * scaleOf(op), 4);
  g.font = '27px Barlow';
  g.fillText('N', 969, 77);
  g.beginPath();
  for (const [x, y] of [
    [975, 20],
    [965, 48],
    [975, 43],
    [985, 48],
  ] as const)
    g.lineTo(x, y);
  g.fill();
  return sheet;
}

/** The city in the frame its walls and contacts use. A bay that is down leaves its gap. */
function cityMap(g: Pen, op: Region, { plan, mirror, angle, x, z }: CityPlace, gaps: readonly string[]) {
  const f = scaleOf(op);
  const fill = (r: Rect, ink: string) => {
    g.fillStyle = ink;
    g.fillRect(r.x0, r.z0, r.x1 - r.x0, r.z1 - r.z0);
  };
  g.save();
  g.translate(...on(op, { x, z }));
  g.rotate(angle);
  g.scale(mirror * f, f);
  fill({ x0: -plan.half.x, x1: plan.half.x, z0: -plan.half.z, z1: plan.half.z }, '#39484b');
  for (const b of plan.blocks) fill(b, '#1b2a2d');
  fill(plan.plaza, '#5d6a66');
  for (const b of plan.blocks.flatMap((k) => k.buildings))
    fill(footprint(b), b.damage === 3 ? '#a23c48' : b.form === 'park' ? '#5f7a4b' : wardInk[b.ward]);
  fill(plan.cut, '#0c1517');
  for (const b of plan.cut.bridges) fill(b, '#6d7a7a');
  fill({ x0: plan.line.x - 2, x1: plan.line.x + 2, z0: plan.line.z0, z1: plan.line.z1 }, '#e9e4d6');
  for (const b of rings(plan).flat()) {
    if (b.id.endsWith('-bridge') || gaps.includes(b.id)) continue;
    g.save();
    g.translate(b.x, b.z);
    g.rotate(b.yaw);
    g.fillStyle = b.fixed ? '#fff3c9' : '#daa463';
    const deep = b.fixed ? 10 : 5.2;
    g.fillRect(-b.w / 2, -deep / 2, b.w, deep);
    g.restore();
  }
  g.restore();
}

/** Metres across the close map of a walled place. */
const close = 290;
/** Where a point is on the map the page shows: the region's, or the close one of a place to hold. */
export function shown(op: Region, p: XZ): [number, number] {
  const place = heldPlace(op);
  if (!place) return on(op, p);
  return [side / 2 + ((p.x - place.x) * side) / close, side / 2 + ((p.z - place.z) * side) / close];
}
/** A walled place close up, for the mission that is held inside it. */
export function drawPlace(g: Pen, op: Region, base: CanvasImageSource, place: CityPlace, gaps: readonly string[]) {
  const [x, y] = on(op, place),
    zoom = (2 * op.radius) / close;
  g.save();
  g.translate(side / 2, side / 2);
  g.scale(zoom, zoom);
  g.translate(-x, -y);
  g.drawImage(base, 0, 0);
  cityMap(g, op, place, gaps);
  g.restore();
}

export interface Shown {
  route: Route;
  /** The road that is closed, or -1. */
  closed: number;
  selected: SiteKind;
  gaps: readonly string[];
}
type Box = [left: number, top: number, right: number, bottom: number];

/** A square or a disc with a letter in it. */
function badge(
  g: Pen,
  [x, y]: [number, number],
  text: string,
  ink: string,
  edge: string,
  round: boolean,
  half: number,
) {
  g.beginPath();
  if (round) g.arc(x, y, half, 0, Math.PI * 2);
  else g.rect(x - half, y - half, 2 * half, 2 * half);
  g.fillStyle = '#111d20';
  g.fill();
  Object.assign(g, { strokeStyle: edge, lineWidth: round ? 3 : 2 });
  g.stroke();
  Object.assign(g, { fillStyle: ink, textAlign: 'center', font: `${round ? 26 : 21}px DM` });
  g.fillText(text, x, y + (round ? 9 : 8));
}

function crossing(g: Pen, [x, y]: [number, number], closed: boolean) {
  g.save();
  g.translate(x, y);
  Object.assign(g, {
    fillStyle: closed ? '#d04637' : '#192526',
    strokeStyle: closed ? '#ffc5ae' : '#fff6df',
    lineWidth: 2,
  });
  g.fillRect(-15, -15, 30, 30);
  g.strokeRect(-15, -15, 30, 30);
  g.fillStyle = '#fff6df';
  if (closed) {
    g.rotate(Math.PI / 4);
    g.fillRect(-11, -2, 22, 4);
    g.fillRect(-2, -11, 4, 22);
  } else {
    g.fillRect(-10, -4, 20, 3);
    for (const j of [-8, 5]) g.fillRect(j, -6, 3, 14);
  }
  g.restore();
}

/** An order that keeps to one place: the rest of the region is dimmed, and the place is named. */
function focus(g: Pen, op: Deployment) {
  const { centre, radius, name } = op.brief,
    [x, y] = on(op, centre);
  g.font = '34px Barlow';
  g.textAlign = 'center';
  const label = name.toUpperCase(),
    w = g.measureText(label).width + 28,
    left = Math.min(side - w - 4, Math.max(4, x - w / 2)),
    top = y > side - 145 ? y - 84 : y + 40;
  g.fillStyle = '#0a161df8';
  g.fillRect(left, top, w, 46);
  g.fillStyle = '#ffcc7d';
  g.fillText(label, left + w / 2, top + 35);
  Object.assign(g, { strokeStyle: '#ffc066', lineWidth: 4 });
  for (const r of [21, radius * scaleOf(op)]) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.stroke();
  }
}

/** Names a site beside its mark, on whichever side is free of the marks and names before it. */
function name(g: Pen, text: string, [x, y]: [number, number], taken: Box[]) {
  g.font = '30px Barlow';
  g.textAlign = 'left';
  const w = g.measureText(text).width + 23,
    held = (l: number) => Math.max(6, Math.min(l, side - 6 - w));
  const [right, left] = [x + 39, x - 39 - w],
    [first, second] = x > side / 2 ? [left, right] : [right, left];
  const spots = [
    [first, y + 11],
    [first, y - 50],
    [second, y + 11],
    [second, y - 50],
    [held(x - w / 2), y + 40],
    [held(x - w / 2), y - 79],
    [held(first), y + 49],
    [held(first), y - 88],
  ] as const;
  const free = ([l, t]: readonly [number, number]) =>
    l > 3 &&
    l + w < side - 3 &&
    t > 4 &&
    t + 44 < side &&
    taken.every(([a, b, c, d]) => l > c + 4 || l + w < a - 4 || t > d + 4 || t + 39 < b - 4);
  const [l, t] = spots.find(free) ?? [held(first), y + 11];
  taken.push([l, t, l + w, t + 39]);
  g.fillStyle = '#0b1315de';
  g.fillRect(l, t, w, 39);
  g.fillStyle = '#f9f1df';
  g.fillText(text, l + 11, t + 30);
}

export function drawMap(g: Pen, op: Deployment, base: CanvasImageSource, { route, closed, selected, gaps }: Shown) {
  g.drawImage(base, 0, 0);
  const local = op.brief.mode !== 'Operations',
    city = op.landmarks.find((h) => h.city);
  if (city?.city) cityMap(g, op, city.city, gaps);
  if (local) {
    g.fillStyle = '#030b11a1';
    g.beginPath();
    g.rect(0, 0, side, side);
    g.arc(...on(op, op.brief.centre), op.brief.radius * scaleOf(op), 0, Math.PI * 2, true);
    g.fill('evenodd');
  } else {
    stroke(g, op, route.points, '#13191cbb', 11);
    stroke(g, op, route.points, '#ffc05a', 6);
  }
  const taken: Box[] = [
    [0, 945, 175, side],
    [937, 0, side, 90],
  ];
  const take = ([x, y]: [number, number], half: number) => taken.push([x - half, y - half, x + half, y + half]);
  for (const s of op.sites) take(on(op, s), 30);
  op.roads.forEach(({ line }, i) => {
    const deck = line.filter((p) => p.bridge),
      shut = closed === i,
      run = deck.length ? deck : shut ? line : [];
    if (!run.length) return;
    const at = on(op, run[Math.floor(run.length / 2)]!);
    if (shut) stroke(g, op, run, '#df674b', 8, deck.length ? [] : [9, 8]);
    crossing(g, at, shut);
    take(at, 19);
  });
  op.landmarks.forEach((h, i) => {
    if (local && op.brief.centre.kind === h.kind) return;
    const at = on(op, h);
    take(at, h.city ? h.city.plan.half.z * scaleOf(op) : 15);
    badge(g, at, String.fromCharCode(65 + i), '#ffe3b6', '#bba482', false, 14);
  });
  if (local) return focus(g, op);
  for (const s of op.sites) {
    const leg = op.itinerary.indexOf(s),
      ink = leg < 0 ? '#e0dcce' : leg === 0 || leg === 3 ? '#7de2d3' : '#ffc566',
      at = on(op, s);
    if (s.kind === selected) {
      g.beginPath();
      g.arc(...at, 34, 0, Math.PI * 2);
      Object.assign(g, { strokeStyle: ink, lineWidth: 3 });
      g.stroke();
    }
    badge(g, at, leg < 0 ? '+' : ['D', '1', '2', 'X'][leg]!, ink, ink, true, 23);
    name(g, orders[s.kind][0].toUpperCase(), at, taken);
  }
}

/** The whole map small, and which way the eye looks over it. */
export function drawMini(g: Pen, op: Region, chart: CanvasImageSource, cam?: Camera) {
  const small = g.canvas.width;
  g.drawImage(chart, 0, 0, small, small);
  if (!cam) return;
  const [x, y] = shown(op, cam);
  g.save();
  g.translate((x * small) / side, (y * small) / side);
  g.rotate(cam.yaw);
  g.fillStyle = '#7fffea44';
  g.beginPath();
  g.moveTo(0, 0);
  g.arc(0, 0, 47, -2.29, -0.85);
  g.fill();
  Object.assign(g, { fillStyle: '#fff5cd', strokeStyle: '#152023', lineWidth: 2 });
  g.beginPath();
  for (const [u, v] of [
    [0, -10],
    [7, 6],
    [0, 3],
    [-7, 6],
  ] as const)
    g.lineTo(u, v);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

/** The climb along the route. */
export function drawProfile(g: Pen, { points, distance: total }: Route) {
  const { width, height } = g.canvas,
    top = Math.max(6, ...points.map((p) => p.y)) * 1.1;
  g.clearRect(0, 0, width, height);
  if (!points.length) return;
  let run = 0;
  g.beginPath();
  g.moveTo(0, height);
  points.forEach((p, i) => {
    if (i) run += distance(points[i - 1]!, p);
    g.lineTo((run / total) * width, height * (1 - p.y / top));
  });
  g.lineTo(width, height);
  Object.assign(g, { fillStyle: '#f3b85c35', strokeStyle: '#ffbd5d', lineWidth: 2 });
  g.fill();
  g.stroke();
}
