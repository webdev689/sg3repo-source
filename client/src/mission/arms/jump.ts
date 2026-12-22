// Traversal v5 exposes one cel every three room ticks. Ground contact restarts
// the tick count, even if a raised landing or a long fall changed flight time.
import type { Player } from '../run.ts';
import type { WeaponState } from './guns.ts';

const contact = { jump: 17, boost: 26 };

type Motion = NonNullable<Player['motion']>;

function jumpClip(m: Motion) {
  if (m.kind === 'ground') return m.landing;
  return m.kind === 'jump' || m.kind === 'boost' ? m.kind : undefined;
}

export function jumpFrame(m: Motion) {
  const clip = jumpClip(m);
  if (!clip) return;
  const frame = Math.floor(m.tick / 3);
  const index = m.kind === 'ground' ? contact[clip] + frame : Math.min(frame, contact[clip] - 1);
  return { clip, index };
}

/** The jump supplies the entire offset from Ready, including its settling frames. */
export function usesJumpGrip(s: WeaponState) {
  return !!s.motion && s.aim <= 0.5 && (s.action === 'idle' || s.action === 'fire') && !!jumpClip(s.motion);
}
