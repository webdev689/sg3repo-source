import { letters } from './postMark.ts';

/** The capture circle in metres, shared by planning and field decoration. See conquest/post.rs. */
export const postRadius = 12;

// The index travels in Conquest orders. Keep in step with conquest/theater.rs.
export const battles = [
  { key: 'classic', name: 'Conquest' },
  { key: 'breakthrough', name: 'Breakthrough' },
  { key: 'siege', name: 'Siege' },
  { key: 'invasion', name: 'Invasion' },
  { key: 'encirclement', name: 'Encirclement' },
  { key: 'total-war', name: 'Total War', order: 'Break the enemy line. Extra troops fight across all five posts.' },
  {
    key: 'three-way',
    name: 'Three-Way War',
    order: 'Drive off the Lattice. They attack both armies and block captures.',
  },
] as const;

/** The attacking side lands at A. The defenders already own B and must take C. */
export const beachheadPost = (attacks: boolean) => (attacks ? 1 : 2);

export function fieldOrder(battle: Exclude<(typeof battles)[number], { key: 'classic' }>, attacks: boolean): string {
  switch (battle.key) {
    case 'breakthrough':
      return 'Secure B, C, then D in order. Keep a squad member at each for 8s. Defend C and D for 20s from either post.';
    case 'siege':
      return 'Hold B and D for 10s with a squad member at either post to open E. Defend D and E for 20s from E.';
    case 'invasion':
      return `Take ${letters[beachheadPost(attacks)]} within 90s to save the landing wave. Hold B, C and D for 12s from any of them. Defend C, D and E for 20s from D or E.`;
    case 'encirclement':
      return 'Hold A, B and C for 15s with a squad member at C. Add D and defend all four for 20s from B or D.';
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
  'Power down. Artillery is out',
  'Clear the Lattice',
  'Protect the supply column',
  'Enemy command is down. Push',
];
