// An ordnance weapon as a mission has it, for the bench: its link opens, it is taken and fired, it is empty, it is
// loaded again, and the Ordnance Pack goes on and fills it.
import { GunTrack } from '../../client/src/game/gunTrack.ts';
import { HeldTrack } from '../../client/src/game/heldTrack.ts';
import { StrikeTrack } from '../../client/src/game/strikeTrack.ts';
import { PIECE } from '../../client/src/mission/ordnance/clock.ts';
import type { ScoreCommand } from '../../client/src/platform/messages.ts';
import type { MissionEvent, MissionState } from '../../client/src/rules/mission.ts';
import type { OrdnanceEvent } from '../../client/src/rules/ordnance.ts';
import type { Said } from './tell.ts';

type Weapon = 'Flamethrower' | 'Lobber';
const says = (name: string): MissionEvent => ({ kind: 'fx', name, pan: 0, voice: null });
const shows = (what: OrdnanceEvent['what'], x: number, z: number, size = 1, ground = 'solid'): OrdnanceEvent => ({
  ...{ kind: 'ordnance', what, x, y: 0, z, dx: 0, dy: 0, dz: 0 },
  ...{ on: ground, size, born: 0 },
});

/** When its link opens and when it is taken, when a change of tank or drum starts, and when the pack's link opens. */
const [OPENS, TAKEN, RELOADS, PACKS] = [0.5, 2.6, 11, 15];
const after: readonly (readonly [number, string])[] = [
  [PACKS + 1.7, 'packOn'],
  [PACKS + 3, 'packFill'],
  [PACKS + 4.25, 'packFilled'],
];
/** What the rules say of each weapon, second by second. */
const said: Readonly<Record<Weapon, readonly (readonly [number, MissionEvent])[]>> = {
  Flamethrower: [
    [4, says('flameStart')],
    ...[...Array(14).keys()].map((nth) => [4.4 + nth * 0.22, shows('splash', 0, -9)] as const),
    ...[0, 1, 2].map((nth) => [4.8 + nth, shows('lit', nth - 1, -9)] as const),
    [7.6, says('flameStop')],
    [9, says('flameStart')],
    [10, says('flameEmpty')],
    [10.5, says('dryClick')],
    [RELOADS, says('flameHandle')],
    [RELOADS + 0.64, says('flameUnlatch')],
    [RELOADS + 1.9, says('flameLatch')],
    ...after.map(([when, name]) => [when, says(name)] as const),
  ],
  Lobber: [
    ...[0, 1, 2, 3].flatMap((nth) => [
      [4 + nth * 1.4, says('lobFire')] as const,
      [4.17 + nth * 1.4, says('lobTurn')] as const,
      ...(nth > 1 ? [[4.7 + nth * 1.4, shows('lobBounce', 0, -14, 9)] as const] : []),
      ...(nth === 3 ? [[4.9 + nth * 1.4, shows('lobThump', 0, -16)] as const] : []),
      [5 + nth * 1.4 + (nth > 1 ? 1 : 0), shows('lob', 0, -18)] as const,
    ]),
    [9.8, says('lobFuse')],
    [10.6, says('lobClick')],
    [RELOADS, says('lobHandle')],
    [RELOADS + 0.64, says('lobUnlatch')],
    [RELOADS + 1.9, says('lobLatch')],
    ...after.map(([when, name]) => [when, says(name)] as const),
  ],
};

/** What the game tells the score of `gun` for `seconds`, thirty times a second as it does. */
export function wielded(gun: Weapon, seconds: number): [number, Said][] {
  const told: [number, Said][] = [];
  let t = 0;
  const send = (command: ScoreCommand) => told.push([t, command as Said]);
  const [strikes, held, arms] = [new StrikeTrack(send), new HeldTrack(send), new GunTrack()];
  const place = { x: 1, z: -2, near: false };
  const slot = PIECE[gun === 'Lobber' ? 'lobber' : 'flamethrower'];
  const burning = [
    [4, 7.6],
    [9, 10],
  ] as const;
  for (let tick = 0; (t = tick / 30) < seconds; tick++) {
    const events = said[gun].filter(([when]) => when <= t && when > t - 1 / 30).map(([, event]) => event);
    const press = gun === 'Flamethrower' && burning.some(([from, to]) => t >= from && t < to) ? 1 : 0;
    const reloads = t >= RELOADS && t < RELOADS + 2.2;
    const state = {
      ...{ t, dead: false, paused: false, p: { x: 0, z: 0, yaw: 0 } as MissionState['p'], host: [], works: [] },
      ...{ brought: [{ slot }], gun: t < TAKEN ? undefined : gun, action: reloads ? 'reload' : 'ready' },
      ...{
        act: reloads ? t - RELOADS : 0,
        ammo: { [gun]: t >= 10 && t < RELOADS + 1.9 ? 0 : 6 },
        heavy: { spares: 1, press },
      },
      landed: [
        ...(t < TAKEN ? [{ slot, born: OPENS, ...place }] : []),
        ...(t >= PACKS - 1 && t < PACKS + 1.7 ? [{ slot: PIECE.pack, born: PACKS, ...place }] : []),
      ],
    } as unknown as Parameters<StrikeTrack['heard']>[0];
    arms.follow(state, send);
    strikes.heard(state, events);
    held.follow({ ...state, step: 'operation', age: t });
  }
  return told;
}
