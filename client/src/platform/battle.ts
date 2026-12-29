import { letters } from './postMark.ts';

// The index travels in Conquest orders. Keep in step with conquest/theater.rs.
export const battles = [
  { key: 'classic', name: 'Conquest', order: 'Drain enemy reserves or hold all five posts for 20s.' },
  { key: 'breakthrough', name: 'Breakthrough', order: 'Secure B, C, then D in order. Hold each for 8s.' },
  { key: 'siege', name: 'Siege', order: 'Hold B and D to open E. Take E and defend it for 10s.' },
  { key: 'invasion', name: 'Invasion', order: 'Take B within 90s to save the landing wave. Hold B–D for 12s.' },
  { key: 'encirclement', name: 'Encirclement', order: 'Open an escape route. Hold A, C and either B or D for 15s.' },
  { key: 'total-war', name: 'Total War', order: 'Break the enemy line. Reserves fight across all five posts.' },
  {
    key: 'three-way',
    name: 'Three-Way War',
    order: 'Drive off the Lattice. They attack both armies and block captures.',
  },
] as const;

/** The attacking side lands at A. The defenders already own B and must take C. */
export const beachheadPost = (attacks: boolean) => (attacks ? 1 : 2);

export function fieldOrder(battle: (typeof battles)[number], level: number, attacks: boolean): string {
  if (!level) return battle.order;
  switch (battle.key) {
    case 'breakthrough':
      return 'Secure B, C, then D in order. Keep a squad member at each for 8s. Defend C and D for 20s from either post.';
    case 'siege':
      return 'Hold B and D for 10s with a squad member at either post to open E. Defend D and E for 20s from E.';
    case 'invasion':
      return `Take ${letters[beachheadPost(attacks)]} within 90s to save the landing wave. Hold B, C and D for 12s from any of them. Defend C, D and E for 20s from D or E.`;
    case 'encirclement':
      return 'Hold A, B and C for 15s with a squad member at C. Add D and defend all four for 20s from B or D.';
    case 'classic':
    case 'total-war':
    case 'three-way':
      return battle.order;
  }
}

/** A stable draw from the same mission seed used by the room, preview and solo page. */
export function battleVariant(seed: number, level: number): number {
  const draw = Math.imul(seed ^ (seed >>> 16) ^ 0x3d13, 0x45d9f3b) >>> 0;
  // The introductory difficulty keeps the five-post objective.
  return level === 0 ? 0 : draw % battles.length;
}

/** The warning, sound and world ring share the simulation's impact clock and radius. */
export const fleetfall = { delay: 10, radius: 30 } as const;

export const phases = ['Landing', 'Engagement', 'Escalation', 'Desperation', 'Collapse'];
export const roles = ['Airfield', 'Battery', 'Motor pool', 'HQ', 'Medical', 'Uplink', 'Depot', 'Shield'];
export const incidents = [
  '',
  'Broken Arrow',
  'Fleetfall',
  'Encirclement',
  'Armored Breakthrough',
  'Blackout',
  'Lattice breach',
  'Last Convoy',
  'Command Collapse',
];
export const calls = [
  '',
  'Relieve the garrison',
  'Clear 30 m before impact',
  'Reach the cut-off patrol',
  'Stop enemy armor',
  'Power down. Fire missions suspended',
  'Clear the Lattice',
  'Protect the supply column',
  'Enemy command is down. Push',
];
