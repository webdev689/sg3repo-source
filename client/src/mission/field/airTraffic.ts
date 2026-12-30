// The sky uses the same Foundry silhouettes in the survey, the pursuit and a live front. The hull is
// already shaded by its source. Only the pose changes per frame, including during a fleetfall.
import { capitalHull, drumAngle, type CapitalHull, type HullFace } from '../../gpu/capitalHulls.ts';
import { commandHull } from '../keel/commandHull.ts';
import { shining } from '../operations/siteKit.ts';
import type { Camera, G, Model, Picture, Point } from '../render/g.ts';
import { EYE_FOV, rgb } from '../render/geometry.ts';
import { airframe } from './conflictClock.ts';
import { cos, rgba, sin } from './kit.ts';
import type { Place } from './strike.ts';

type Section = { drum: number; model: Model };
const models = new WeakMap<CapitalHull, Section[]>();
const wrecks = new WeakMap<CapitalHull, Section[]>();
const white: Point = [1, 1, 1];
let canvas: Picture | undefined;

/** Keep the hull's vertex colours intact under the world renderer's textured model pass. */
function texture(): Picture {
  if (!canvas) {
    const surface = rgba(1);
    const pen = surface.getContext('2d')!;
    const pixel = pen.createImageData(1, 1);
    pixel.data.fill(255);
    pen.putImageData(pixel, 0, 0);
    canvas = surface;
  }
  return canvas;
}

function mesh(faces: readonly HullFace[], powered = true): Model {
  const vertices = new Float32Array(faces.length * 24);
  let cursor = 0;
  for (const { a, b, c, color, drive } of faces) {
    const tint = rgb(drive && !powered ? '#101722' : color);
    for (const point of [a, b, c]) {
      vertices.set(point, cursor);
      vertices.set(tint, cursor + 3);
      vertices[cursor + 6] = vertices[cursor + 7] = 0.5;
      cursor += 8;
    }
  }
  return {
    vertices,
    get texture() {
      return texture();
    },
  };
}

/** Keep the two Saturnian drums resident alongside the fixed keel. Only their axes rotate. */
function sections(hull: CapitalHull, powered: boolean): Section[] {
  // A falling capital can share the sky with a live one. Keep its drive plates dark
  // without touching the live model or putting the lights out in the habitat drums.
  const cache = powered ? models : wrecks;
  const existing = cache.get(hull);
  if (existing) return existing;
  const parts = [
    {
      drum: 0,
      model: mesh(
        hull.faces.filter((face) => !face.drum),
        powered,
      ),
    },
  ];
  for (const drum of [-1, 1]) {
    const rotating = hull.faces.filter((face) => face.drum === drum);
    if (rotating.length) parts.push({ drum, model: mesh(rotating) });
  }
  cache.set(hull, parts);
  return parts;
}

const axis = (point: Point, at: Point): Point => [point[0] - at[0], point[1] - at[1], point[2] - at[2]];

/** A 32-unit keel. The bow is +X, which lets the impact clock and the engine sockets use the
 * same bank, pitch and translation. Reduce fittings below a tenth of the view height. */
export function skyVessel(
  g: G,
  cam: Camera,
  kind: 'capital' | 'commander',
  faction: number,
  p: Place,
  scale: number,
  clock: number,
  powered = true,
): CapitalHull {
  const origin = p(0, 0, 0);
  const distance = Math.hypot(origin[0] - cam.x, origin[1] - cam.y, origin[2] - cam.z);
  // Command hulls cost only a few hundred triangles. Keep their bevels and the
  // drive collars through the near pass. A dive always uses its contact mesh.
  const range = cam.economy || cam.visualTier === 0 ? 155 : kind === 'commander' ? 355 : 260;
  const far = powered && distance * Math.tan((cam.fov || EYE_FOV) / 2) > range * scale;
  const hull = kind === 'capital' ? capitalHull(faction, far) : commandHull(faction, far);
  const forward = axis(p(1, 0, 0), origin);
  for (const { model, drum } of sections(hull, powered)) {
    const angle = drum ? drumAngle(clock, drum) : 0;
    const c = cos(angle),
      s = sin(angle);
    g.model(model, forward, axis(p(0, c, s), origin), axis(p(0, -s, c), origin), origin, white);
  }
  if (powered) {
    for (const {
      at: [x, y, z],
      radius,
      color,
    } of hull.engines) {
      const hot = 1 + 0.07 * sin(8 * clock + z);
      const tail = p(x - 11 * hot * radius, y, z);
      g.glow(...p(x - 0.3 * radius, y, z), 4.4 * radius * scale, color, 1.58 * hot);
      const exhaust = shining(parseInt(color.slice(1), 16));
      g.tri(p(x, y - 0.55 * radius, z), p(x, y + 0.55 * radius, z), tail, exhaust);
      g.tri(p(x, y, z - 0.55 * radius), p(x, y, z + 0.55 * radius), tail, exhaust);
    }
  }
  return hull;
}

/** Four different Foundries lead. Six smaller hulls cross the convoy and three pass close below
 * the camera. Reverse both horizontal axes on the two return lanes so liveries never mirror. */
export function ships(g: G, t: number, steady = false): void {
  const clock = steady ? 0 : t;
  for (let i = 0; i < 13; i++) {
    const { x, y, z } = airframe(t, i);
    if (g.project(x, y, z).depth < -110) continue;
    const heading = i === 5 || i === 8 ? -1 : 1;
    const scale = i < 4 ? (i === 2 ? 2.7 : 1.63) : i < 10 ? 0.56 : i === 10 ? 1.65 : 1;
    const bank = 0.17 + 0.09 * sin(clock * 0.27 + i);
    const roll = sin(bank),
      up = cos(bank);
    const pose: Place = (u, v, w) => [
      x + heading * scale * u,
      y + scale * (v * up + w * roll),
      z + heading * scale * (w * up - v * roll),
    ];
    skyVessel(g, g.cam, i < 4 ? 'capital' : 'commander', i % 4, pose, scale, clock);
  }
}
