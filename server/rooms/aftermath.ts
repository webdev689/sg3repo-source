// What a mission did to everyone on it, as each commander's crew is told: the rules say it by pad (`Run::aftermath`),
// and a crew knows its own by the names in its file (`shared/crew/debrief.ts`).

import { siteAt } from '#ground';
import { limbs } from '../../shared/crew/medical.ts';
import type { Fit } from '../../shared/crew/muster.ts';
import { roll } from '../../shared/crew/recruitIdentity.ts';
import type { Sortie } from '../../shared/crew/sortie.ts';
import type { Clock } from '../../shared/rooms/clock.ts';
import type { Aftermath } from '../../shared/rooms/companyDoor.ts';
import type { MissionKind, Planned } from '../../shared/rooms/rally.ts';
import { clean } from './missionWords.ts';

/** Somebody who went down, and the seat of the commander whose they are. */
export type Went = Fit & { readonly seat: number };

const objectives: Readonly<Record<MissionKind, string>> = { open: 'Open country', hold: 'Walled place' };
/** Where a hit lands, which the rules do not say: each soldier's own roll for the mission. */
const sites = ['head', 'chest', ...limbs];

/** The mission `id` as it is told to the crew of the commander at `seat`: `went` are those who flew it, by their pads,
 *  and `at` is when it ended. */
export function sortieFor(
  seat: number,
  { id, planned, went, at }: { id: string; planned: Planned; went: readonly Went[]; at: number },
  { primary, team }: Aftermath,
): Sortie {
  // Every crew's file counts its names from the first: nobody of another's is taken for one of this, there or at home.
  const ids = went.map((one) => (one.seat === seat ? one.id : `${one.id} of ${one.seat}`));
  return {
    ...{ id, at, place: siteAt(planned.at).site, objective: objectives[planned.kind], primary },
    // shortcut: missions pay nothing yet, until the room can write a commander's bank.
    credits: 0,
    team: team.map(({ rescued, ...toll }, pad) => {
      const { name, call } = went[pad]!.seat === seat ? went[pad]! : clean(went[pad]!),
        site = toll.cause && sites[Math.floor(roll(went[pad]!.id, id, 'site') * sites.length)]!;
      return { id: ids[pad]!, name, call, ...toll, site, rescued: rescued.map((other) => ids[other]!) };
    }),
  };
}

/** The waits before the accounts are told again of what they could not be told, milliseconds. */
const AGAIN_MS = [1000, 4000, 15_000, 60_000];

/** Has `tell` done, and again a while later where it fails or answers that it was not. */
export function toldUntilDone(clock: Pick<Clock, 'after'>, tell: () => Promise<boolean>, waits = AGAIN_MS): void {
  const [wait, ...rest] = waits;
  const failed = (why: unknown) => {
    console.error('A crew could not be told what a mission did to it:', why);
    if (wait !== undefined) clock.after(wait, () => toldUntilDone(clock, tell, rest));
  };
  tell().then((done) => done || failed('its file kept changing'), failed);
}
