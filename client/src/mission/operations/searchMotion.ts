// Live cargo belongs to the controlled soldier. Derive motion from the room's
// hold clock, never from elapsed wall time or the order a camera saw the drawer.
import type { FoundThing } from '../../rules/operation.ts';

type SearchState = Pick<FoundThing, 'cache' | 'seals' | 'taken' | 'searched'>;
export const sealed = (item: SearchState) => item.cache === 'vault' && item.seals !== 3;

export function travel(item: SearchState | undefined, held: number, inspecting: boolean, steady = false) {
  if (!item || sealed(item)) return 0;
  if (item.taken !== null || inspecting) return 1;
  const rest = item.searched ? 0.42 : 0;
  const phase = steady ? 0 : Math.max(0, Math.min(1, held / 0.94));
  return rest + (1 - rest) * phase * phase * (3 - 2 * phase);
}
