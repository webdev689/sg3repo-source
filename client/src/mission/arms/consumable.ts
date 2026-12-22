// The C2 carry sheet and the R3 crate share a clock and a 192 × 112 viewport.
// The controlled actor supplies the current phase and its elapsed milliseconds.
import { frame, gait } from './firearmMotion.ts';
import type { WeaponState } from './guns.ts';
import { ironView } from './kick.ts';
import { grip } from './traversal.ts';
import type { Edges } from '../scene/screen.ts';

function clip(first: number, ...ms: number[]) {
  return { first, ms, total: ms.reduce((sum, exposure) => sum + exposure, 0) };
}
const tracks = {
  idle: clip(0, 1000),
  use: clip(1, 80, 100, 80, 80, 80, 80, 100),
  empty: clip(7, 580),
  enter: clip(7, 80, 80, 80, 80, 100, 120),
};

export interface Consumable {
  kind: 'medkit' | 'ammoCrate';
  phase: keyof typeof tracks;
  ms: number;
}

/** Follow the gun's gait and traversal, without inheriting its aim, reload or weight. */
export function fieldOffset(state: WeaponState): [number, number] {
  const carry = { ...state, gun: null, aim: 0, action: 'idle' };
  const [x, y] = gait(carry);
  const [tx, ty] = grip(carry);
  return [x + tx, y + ty];
}

/** The supplied sheet is for one grade. The final use cel, the wait and the first enter cel
 * are deliberately empty. A blank cel never authorises a grant or a switch back to a gun. */
export function drawConsumable(
  ctx: OffscreenCanvasRenderingContext2D,
  sheet: ImageBitmap,
  carry: Consumable,
  state: WeaponState,
  edge: Edges,
) {
  const move = state.motion?.kind;
  if (state.outsideView || move === 'climb' || move === 'mantle') return false;
  const hand = state.tone ?? state.skin;
  if (carry.kind === 'medkit' && (hand === 'Bionic' || hand === 6)) return false;
  const track = tracks[carry.phase];
  const id = track.first + frame(track, carry.ms);
  if (id === tracks.empty.first) return false;

  const [x, y] = fieldOffset(state);
  const bottom = ironView(false, edge.h, null).y;
  const scale = carry.kind === 'ammoCrate' ? 2 : 1;
  const width = 192 * scale,
    height = 112 * scale;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    sheet,
    (id % 4) * width,
    Math.floor(id / 4) * height,
    width,
    height,
    edge.x + x * 4,
    bottom + y * 4,
    192 * 4,
    112 * 4,
  );
  ctx.restore();
  return true;
}
