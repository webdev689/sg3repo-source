import assert from 'node:assert/strict';
import type { CargoSlot } from '../cargo.ts';
import { crewOf, now, sent, sortie } from './crewForTests.ts';
import { boardOf, gearDesk, type GearOrder } from './gearDesk.ts';
import { muster } from './muster.ts';
import type { Roster } from './recruitRoster.ts';
import { sortieOf } from './sortie.ts';
import { type WorkshopAction, workshopDesk } from './workshop.ts';

/** What the console is asked, of the board it shows. */
type Gear = GearOrder extends infer Order ? (Order extends unknown ? Omit<Order, 'revision'> : never) : never;
/** A crew at its console, as `fill` leaves it, and the missions it goes on with what the vessel has at the time. */
export function aboard(size: number, fill: (crew: Roster) => void) {
  const made = crewOf(size);
  made.have(fill);
  const { open, crew, fly } = made;
  const board = () => boardOf(crew());
  const works = (order: WorkshopAction, { revision } = board()) =>
    workshopDesk(open, 'Mariner', { revision, ...order });
  const gear = (order: Gear, { revision } = board()) => gearDesk(open, 'Mariner', { revision, ...order });
  /** Everyone goes down now. The room says later what each came back with, or that they were left there. */
  const launch = (id = 'm1') => {
    const gone = muster(open, 'Mariner', now)!.crew;
    const lands = (back: readonly (readonly CargoSlot[] | 'left')[], told = true) => {
      const team = gone.map(({ person, held }, pad) =>
        sent(person, { status: back[pad] === 'left' ? 'left' : 'standing', gun: held! }),
      );
      const cargo = gone.map(({ person, held, pack, down }, pad) => ({
        ...{ id: person.id, equipped: held!, deployed: pack!.items.map((item) => item.id) },
        items: back[pad] === 'left' ? [] : (back[pad] as CargoSlot[]),
        ...(told && down && { down }),
      }));
      const report = sortieOf(JSON.parse(JSON.stringify(sortie(id, team, { cargo, credits: 0 }))));
      assert.ok(report, 'the accounts take it as it is said');
      return report;
    };
    return { gone, packs: gone.map(({ pack }) => pack!.items), lands };
  };
  const settles = (...reports: Parameters<typeof fly>[0]) => assert.equal(fly(reports).error, undefined);
  return { ...made, board, works, gear, launch, settles };
}
