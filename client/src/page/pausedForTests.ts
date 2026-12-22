import type { Paused } from '../platform/messages.ts';

/** The run as the pause menu looks at it, at `step`, with `change` over it. */
export function pausedAt(step: string, change: Partial<Paused> = {}): Paused {
  return {
    kind: 'paused',
    step,
    alias: 'Kestrel',
    save: step,
    storable: true,
    practice: false,
    drill: false,
    touch: false,
    pad: false,
    tags: 0,
    starter: 'Crimson Lotus',
    origin: 4,
    live: 0,
    linked: 0,
    mask: 0,
    recover: null,
    wave: 1,
    note: null,
    primary: null,
    support: null,
    ordnance: 'ready',
    frags: 2,
    age: 0,
    time: 30,
    canOperate: false,
    boost: null,
    path: 0,
    hp: 100,
    stamina: 1,
    tired: false,
    team: [],
    ...change,
  };
}

export const deployedAt = (step: string, change: Partial<Paused> = {}) =>
  pausedAt(step, { context: 'deployment', ...change });
