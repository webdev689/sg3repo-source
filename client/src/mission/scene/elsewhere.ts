// The mission's other modules, as the scene calls them: the wreck and Raum, the hostiles, the arms, the crew and the
// Keel, each ported on its own. The Keel draws its pictures into the frame's bridge texture, where the reference
// drew them on its own `#bridge` canvas.
import { Arms as Armoury } from '../arms/arms.ts';
import type { Gun as Armed } from '../arms/guns.ts';
import { Crew } from '../crew/crew.ts';
import { Raum } from '../field/raum.ts';
import { Hostiles as Lattice } from '../hostiles/hostiles.ts';
import { type Camera as KeelCamera, Keel as Yard } from '../keel/keel.ts';
import type { Camera } from '../render/g.ts';
import type { Gun, Kind, Profile } from '../run.ts';
import { Wreck } from '../wreck/wreck.ts';
import { aboard, bridge, profile, saved } from './frame.ts';

export { Crew, Raum, Wreck };

/** The hostiles, their bodies' measures by the kinds the run names. */
export const Hostiles = Lattice as Omit<typeof Lattice, 'aspect' | 'foot'> & {
  readonly aspect: Readonly<Record<Kind, number>>;
  readonly foot: Readonly<Record<Kind, number>>;
};

/** The arms, their guns by the keys the run names. */
export const Arms = Armoury as Omit<typeof Armoury, 'guns'> & { readonly guns: Readonly<Record<Gun, Armed>> };

/** The Keel, the vessel the mission ends aboard (`src/deck.js`): its deck from the game's camera, the ship
 *  over the planet, the ship alone, and the crossing's broadside. */
export const Keel = {
  show: (c: Camera, t: number, wound?: number) =>
    Yard.show(c as KeelCamera, t, bridge, profile.planet, profile, aboard, wound),
  over: (c: Camera, t: number, wound: number) =>
    Yard.over(c as KeelCamera, t, bridge, profile.planet, wound, profile.intro?.vessel === '' ? undefined : profile),
  // A resumed soldier has a zero placeholder until the player commissions a ship.
  cross: (t: number) => Yard.cross(t, bridge, saved?.intro?.vessel === '' ? undefined : (saved ?? undefined)),
  ship: (t: number, commission = false) => Yard.ship(t, bridge, profile, commission),
  aloft: (home: Profile) => Yard.aloft(home),
};
