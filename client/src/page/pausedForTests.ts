import type { Paused } from '../platform/messages.ts';

/** The run as the pause menu looks at it, at `step`, with `change` over it. */
export function pausedAt(step: string, change: Partial<Paused> = {}): Paused {
  return {
    kind: 'paused',
    step,
    alias: 'Kestrel',
    save: step,
    practice: false,
    drill: false,
    touch: false,
    pad: false,
    origin: 4,
    primary: null,
    support: null,
    ordnance: 'ready',
    frags: 2,
    time: 30,
    canOperate: false,
    boost: null,
    path: 0,
    hp: 100,
    stamina: 1,
    tired: false,
    ...change,
  };
}

export const deployedAt = (step: string, change: Partial<Paused> = {}) =>
  pausedAt(step, { context: 'deployment', ...change });
