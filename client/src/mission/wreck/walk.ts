// The long walk between the wreck's rooms: which set pieces stand in which passage, and what moves among them.
// Nothing here is solid. The room's walls, floor and headroom are the only collision on the walk.
import type { G } from '../render/g.ts';
import { ossuary, ossuaryLife } from './walkOssuary.ts';
import { pumps, pumpsLife } from './walkPumps.ts';
import { quarantine, quarantineLife } from './walkQuarantine.ts';
import { triage, triageLife } from './walkTriage.ts';

/** A fixed set piece, drawn once into the batch of the stretch that holds `z`. */
export interface Piece {
  readonly z: number;
  readonly draw: (g: G) => void;
}
/** What moves in one passage, each frame, at `t` seconds. `far` is the farthest the pilot has come; `steady` holds
 *  every motion at rest. */
export type Life = (g: G, t: number, far: number, steady: boolean) => void;

const pieces: readonly (readonly Piece[])[] = [triage, pumps, quarantine, ossuary];
const lives: readonly Life[] = [triageLife, pumpsLife, quarantineLife, ossuaryLife];

/** Passage `id`'s set pieces between `start` and `end`. */
export function walkPieces(g: G, id: number, start: number, end: number): void {
  for (const piece of pieces[id]!) if (piece.z <= start && piece.z > end) piece.draw(g);
}

/** What moves in passage `id` near the camera. */
export function walkLife(g: G, id: number, t: number, far: number, steady: boolean): void {
  lives[id]!(g, steady ? 0 : t, far, steady);
}
