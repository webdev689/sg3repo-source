// The C2 carry sheet and the R3 crate share a clock and a 192 × 112 viewport.
// The controlled actor supplies the current phase and its elapsed milliseconds.
import { droneArt } from '../../platform/droneArt.ts';
import { isDrone, type Drone } from '../../../../shared/crew/supplies.ts';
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
  kind: 'medkit' | 'ammoCrate' | Drone;
  grade?: number;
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
  sheet: ImageBitmap | undefined,
  carry: Consumable,
  state: WeaponState,
  edge: Edges,
) {
  const move = state.motion?.kind;
  if (move === 'climb' || move === 'mantle') return false;
  const hand = state.tone;
  if (carry.kind === 'medkit' && (hand === 'Bionic' || hand === 6)) return false;
  const track = tracks[carry.phase];
  const id = track.first + frame(track, carry.ms);
  if (id === tracks.empty.first) return false;

  const [x, y] = fieldOffset(state);
  const bottom = ironView(false, edge.h, null).y;
  if (isDrone(carry.kind)) {
    // The same 13 exposures and sight clearance as the carried case, with the fans folded in.
    const drop = [0, 0, 4, 10, 17, 26, 36, 52, 36, 26, 17, 10, 4][id]!;
    ctx.save();
    ctx.translate(edge.x + 4 * (140 + x), bottom + 4 * (87 + y + drop));
    ctx.rotate(-0.14 + drop * 0.006);
    ctx.scale(5, 5);
    droneArt(
      carry.kind,
      carry.grade ?? 0,
      (ink, u, v, w, h) => {
        ctx.fillStyle = ink;
        ctx.fillRect(u - 24, v - 20, w, h);
      },
      true,
    );
    ctx.restore();
    return true;
  }
  if (!sheet) return false;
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
