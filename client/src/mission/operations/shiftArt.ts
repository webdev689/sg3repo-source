// Drawn between the field's begin and the ordinary soldier, find and pad calls. Panel caches key on
// the seed and their own state alone, so an opening barrier never rebuilds either adjacent room.
import type { ExpeditionState } from '../../rules/operation.ts';
import type { Camera, FieldG, G } from '../render/g.ts';
import { black, dark, iron, wire } from '../wreck/kit.ts';
import { brass } from '../wreck/insignia.ts';
import { stamp } from '../wreck/stamps.ts';
import { puddle } from '../wreck/walkStamps.ts';
import type { ExpeditionPlan, Hall, Site } from './expeditionPlan.ts';
import { random } from './land.ts';
import { alarm, amber, deck, ice, mouth, pair, wallKit } from './shiftKit.ts';
import { crown, plating, seam, shell, slabs } from './shiftHull.ts';
import { overhead } from './shiftVistas.ts';
import { onDeck, incline } from './shiftGrades.ts';
import { elevation } from './shiftStrata.ts';
import { sightlines } from './shiftView.ts';
import { stores } from './shiftStores.ts';
import { dressing, life } from './shiftLife.ts';
import { burst, doors, work } from './shiftWorks.ts';

function passage(g: G, hall: Hall, site: Site, id: number) {
  const { x, z, alongX, h } = hall;
  const len = alongX ? hall.w : hall.d;
  const k = wallKit(g, x, z, alongX ? 'E' : 'N');
  const { block, bar, mat, p } = k;
  const r = random(id);
  slabs(k, 2 * mouth, len, h, site, id, true);
  const col = site === 'wreck' ? amber : ice;
  for (const s of pair) {
    const [a, , b] = p(s * mouth, 0, 0);
    const side = wallKit(g, a, b, alongX ? (s === 1 ? 'S' : 'N') : s === 1 ? 'E' : 'W');
    if (site === 'cave') seam(side, -len / 2, len / 2, h, id + s, true);
    else plating(side, -len / 2, len / 2, h, site, id + 2 + s);
    block(2.29 * s, 0.017, 0, 0.074, 0.028, len, brass);
    block(2.42 * s, 0.015, 0, 0.027, 0.023, len, dark);
    bar([s * 1.54, h - 0.49, -len / 2], [s * 1.54, h - 0.49, len / 2], 0.181, black, 6);
    const n = Math.max(2, Math.floor(len / 3.82));
    for (let i = 0; i < n; i++) {
      const v = ((i + 0.5) * len) / n - len * 0.5;
      block(2.89 * s, 2.45, v, 0.226, 4.9, 0.34, black);
      bar([2.89 * s, 4.86, v], [1.61 * s, 6.41, v], 0.21, iron);
      block(2.76 * s, 0.62, v, 0.12, 0.42, 0.119, col);
      block(2.28 * s, 0.038, v, 0.14, 0.035, 0.46, col);
      if (s === 1) {
        block(0, 6.5, v, 3.84, 0.21, 0.45, iron);
        block(0, 6.36, v, 2.04, 0.084, 0.28, i % 3 === 1 ? dark : col);
      }
    }
    if (s === 1 || r() > 0.52) {
      const d = Math.min(len / 2 - 0.54, 4);
      wire(
        g,
        [
          p(s * 1.6, h - 0.7, -d),
          p(s * 1.23, 5.13, -d * 0.52),
          p(s * 1.66, 4.71, -0.16),
          p(s * 1.88, 4.98, d * 0.47),
          p(s * 1.57, h - 0.63, d),
        ],
        0.049,
        black,
      );
    }
  }
  mat(id % 4 === 0 ? puddle(id) : stamp(id % 3), 0.57, 0.017, len * 0.253, 1.72, 2.82);
}

function motes(g: G, cam: Camera, plan: ExpeditionPlan, t: number) {
  const { site } = plan;
  // Dust never follows the camera. A fixed cell keeps the same airborne particles at tile boundaries.
  const size = 8,
    cx = Math.floor(cam.x / size),
    cz = Math.floor(cam.z / size);
  for (let i = cx - 1; i <= cx + 1; i++)
    for (let j = cz - 1; j <= cz + 1; j++) {
      const r = random(plan.seed + i * 917 + j * 73);
      for (let n = 0; n < 15; n++) {
        const x = (i + r()) * size + 0.162 * Math.sin(n * 5 + t * 0.4);
        const y = deck + 0.12 + ((r() * 5 + t * (0.051 + 0.021 * r())) % 5);
        const z = (j + r()) * size + 0.23 * Math.cos(i * n + t * 0.48);
        const radius = 0.012 + r() * 0.014;
        if (Math.hypot(x - cam.x, z - cam.z) < 1.18) continue;
        g.box(x, y, z, radius, radius, radius, site === 'wreck' ? '#d6a372' : '#8bafba');
      }
    }
}

export function drawShift(view: FieldG, cam: Camera, plan: ExpeditionPlan, state: ExpeditionState, steady: boolean) {
  const g = onDeck(view, plan);
  const { site, rooms, seed } = plan,
    t = steady ? 0 : state.t;
  const revision = site + '/' + seed;
  const visible = sightlines(cam, plan, state);
  for (const r of rooms) {
    const { id, x, z, w, d, h } = r;
    if (!visible.rooms.has(id)) continue;
    g.cache(
      'shift/room/' + id,
      () => {
        const kit = wallKit(g, x, z);
        slabs(kit, w, d, h, site, id);
        overhead(kit, plan, r);
        shell(g, r, plan);
        crown(g, r, site, seed + id);
        dressing(g, r, site, seed + id);
        for (const [i, cover] of r.cover.entries()) stores(g, cover, r, site, seed + i + id * 47);
      },
      revision,
      'visible',
    );
    work(g, r, state, t, revision, site);
    life(g, r, site, t, steady);
  }
  for (const [id, hall] of plan.halls.entries()) {
    if (!visible.halls.has(id)) continue;
    g.cache(
      'shift/passage/' + id,
      () => {
        if (elevation(plan, rooms[hall.a]!.z) !== elevation(plan, rooms[hall.b]!.z)) incline(g, hall, plan, id);
        else passage(g, hall, site, id + 1);
      },
      revision,
      'visible',
    );
    if (Math.hypot(hall.x - cam.x, hall.z - cam.z) < 21) {
      const { x, z } = hall;
      g.glow(x, deck + 6.21, z, 2.89, site === 'wreck' ? amber : ice, 0.24);
    }
  }
  doors(g, plan, state, revision);
  burst(g, state, steady);
  motes(g, cam, plan, t);
  const warning = state.warning;
  const adjacent = warning && Math.hypot(cam.x - warning.x, cam.z - warning.z) < 9;
  if (adjacent) g.light(warning.x, deck + 1.2, warning.z, alarm, 0.67, 7.55);
  else
    view.light(
      cam.x + Math.sin(cam.yaw) * 3.4,
      cam.y + 0.7,
      cam.z - Math.cos(cam.yaw) * 3.4,
      site === 'wreck' ? '#ffcf96' : '#b5e9ff',
      0.19,
      6.84,
    );
}
