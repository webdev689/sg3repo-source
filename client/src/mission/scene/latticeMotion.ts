// The room keeps a stationary Husk or Skitterling in the walk state between
// attacks. Observe the actual path, including detours, once per simulation tick.
import type { MissionState } from '../../rules/mission.ts';
import type { Particle, Spot } from '../run.ts';

type Track = Spot & {
  kind: 'husk' | 'skitter';
  t: number;
  moved: number;
  dx: number;
  dz: number;
};
const history = new WeakMap<Particle[], { t: number; tracks: Map<number, Track> }>();
export const latticeMotion = (fx: Particle[], id: number) => history.get(fx)?.tracks.get(id);

export function trackLattice(
  previous: Particle[],
  next: Particle[],
  run: Pick<MissionState, 't' | 'host'>,
  clear: boolean,
) {
  const past = clear ? undefined : history.get(previous);
  const prior = past && past.t <= run.t ? past.tracks : undefined;
  let tracks: Map<number, Track> | undefined;
  for (const { kind, id, hp, x, z, t, shrike } of run.host) {
    if (shrike || (kind !== 'husk' && kind !== 'skitter') || hp <= 0 || t < 0) continue;
    tracks ??= new Map();
    const last = prior?.get(id);
    if (!last || last.kind !== kind || last.t > t) {
      tracks.set(id, { kind, x, z, t, moved: t, dx: 0, dz: 0 });
      continue;
    }
    const dx = x - last.x,
      dz = z - last.z;
    // Accumulate small displacements so sub-millimetre jitter won't turn a
    // planted actor, but even a slow advance still picks up its direction.
    if (dx * dx + dz * dz >= 0.002 ** 2) tracks.set(id, { kind, x, z, t, moved: t, dx, dz });
    else tracks.set(id, { ...last, t });
  }
  if (tracks) history.set(next, { t: run.t, tracks });
  else history.delete(next);
}
