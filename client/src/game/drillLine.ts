// What a screen reader is told as the throw drill starts, by what the player plays with.
import type { SkipLabel } from '../platform/messages.ts';

const LINES = {
  pad: 'Throw drill. Hold D-pad up and press A to call the Gatling. RB throws a frag grenade.',
  touch: 'Throw drill. Tap Orbitals, then Gatling. Tap Throw for a frag grenade.',
  keys: 'Throw drill. Hold Q and press 1 to call the Gatling. G throws a frag grenade.',
} as const;

export const drillLine = (played: Extract<SkipLabel, keyof typeof LINES>): string => LINES[played];
