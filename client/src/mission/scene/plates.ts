// The plates over a Major and above, as No Shores ranks them: a Major's bar is orange, an Elite's and a Miniboss's
// yellow with one chevron and two. A wave of Lessers and Minors dies too fast to be read, so they show none, and the
// Boss has the vault's meter.
import { MARKER_FADE, UI_EXIT } from '../../platform/uiMotion.ts';
import { fieldMotion } from '../hudMotion.ts';
import type { G } from '../render/g.ts';
import { gaze } from '../render/geometry.ts';
import type { Host, Run } from '../run.ts';
import { shotClearance } from './cameraClearance.ts';
import { ink, rect } from './draw.ts';
import { shrikeBody } from './level.ts';
import { dot } from './ribbon.ts';
import type { Edges } from './screen.ts';
import { clamp, enemySize, hypot, stature } from './shared.ts';
import { surfaceFor } from './trauma.ts';

const ranked = {
  major: { color: '#ff9a3d', chevrons: 0, w: 44 },
  elite: { color: '#ffd84a', chevrons: 1, w: 52 },
  miniboss: { color: '#ffd84a', chevrons: 2, w: 64 },
} as const;
type Ranked = keyof typeof ranked;
const isRanked = (rank: Host['rank']): rank is Ranked => rank in ranked;

/** Metres a plate reads at, the cosine of six degrees off the sight, and how long a hit keeps it up, seconds. */
const RANGE = 60;
const CONE = Math.cos((6 * Math.PI) / 180);
const FOUGHT = 6;

interface Plate {
  readonly id: number;
  readonly room: number;
  readonly x: number;
  readonly y: number;
  readonly share: number;
  readonly rank: Ranked;
}

/** The plates of this frame: over whoever is under the sight or was hit lately, and never through a wall. */
export function platesOf(run: Run, view: Pick<G, 'cam' | 'project'>, edge: Edges, drill = false): Plate[] {
  const wounds = surfaceFor(run.fx)?.wounds;
  const plates: Plate[] = [];
  for (const e of run.host) {
    if (!isRanked(e.rank) || e.hp <= 0 || e.t < 0 || e.appearance < 1) continue;
    const { cam } = view;
    const tall = e.shrike ? shrikeBody.high : enemySize[e.kind] * stature(e),
      foot = (e.lift ?? 0) + (e.shrike ? (e.ordeal?.up ?? 0) : 0),
      center = foot + (e.shrike ? shrikeBody.core : tall * 0.6);
    const to = [e.x - cam.x, center - cam.y, e.z - cam.z] as const;
    const far = hypot(...to);
    if (far > RANGE || !far) continue;
    const bearing = dot(to, gaze(cam)) / far;
    const remaining = FOUGHT - (run.t - (wounds?.get(e.id)?.latest.born ?? -Infinity));
    if (bearing <= CONE && remaining < 0) continue;
    const { x, y, depth } = view.project(e.x, foot + tall + (e.shrike ? 0.56 : 0.16), e.z);
    if (depth <= 0.04 || x < edge.l || x > 768 + edge.r || y > 432 + edge.b) continue;
    if (shotClearance(run, cam, { x: e.x, y: e.shrike ? center : foot + tall * 0.8, z: e.z }, drill) < 0.9999) continue;
    // Fade within the outer two metres of range, the rim of the sight or a hit's last instant.
    const aimed = (bearing - CONE) / ((1 - CONE) / 3);
    const margin = Math.min((RANGE - far) / 2, Math.max(remaining / UI_EXIT, aimed));
    plates.push({
      id: e.id,
      room: Math.min(x - edge.l, 768 + edge.r - x, 432 + edge.b - y, MARKER_FADE * margin),
      x: Math.round(x),
      y: Math.round(Math.max(edge.t + 82, y)),
      share: clamp(e.hp / e.full),
      rank: e.rank,
    });
  }
  return plates;
}

export function drawPlates(ctx: OffscreenCanvasRenderingContext2D, plates: readonly Plate[]) {
  for (const { id, room, x, y, share, rank } of plates) {
    ctx.save();
    ctx.globalAlpha *= fieldMotion.marker('major-' + id, true, room);
    const { color, chevrons, w } = ranked[rank];
    const left = x - w / 2;
    rect(left - 2, y - 2, w + 4, 8, ink);
    rect(left, y, w, 4, '#3a2a2c');
    rect(left, y, w * share, 4, color);
    ctx.fillStyle = color;
    for (let i = 0; i < chevrons; i++) {
      const cx = x + (i - (chevrons - 1) / 2) * 10;
      ctx.beginPath();
      ctx.moveTo(cx - 4, y - 5);
      ctx.lineTo(cx, y - 9);
      ctx.lineTo(cx + 4, y - 5);
      ctx.lineTo(cx, y - 7);
      ctx.fill();
    }
    ctx.restore();
  }
}
