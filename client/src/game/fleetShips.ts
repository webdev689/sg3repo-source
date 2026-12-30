// Each First Fleet has its Foundry capital ship and two fitted Keel escorts, independent of player berths.
import { factions } from '../../../shared/crew/portrait.ts';
import { type Fleet, type Fleets, onStation } from '../../../shared/war/fleet.ts';
import type { Neighbour } from '../mission/keel/hullPictures.ts';
import { liveries, liveryCode } from '../platform/liveries.ts';
import { withLevel } from '../platform/vesselModules.ts';
import { approach, distanceScale } from './orbitFlight.ts';

export interface FleetView {
  readonly planet: string;
  readonly fleets: Fleets;
}

/** A flagship carries a full command deck. The two outboard hulls carry drives and a lighter fit. */
const fits = [
  [3, 3, 3],
  [1, 3, 1],
  [2, 2, 1],
].map((ranks) => ranks.reduce((fit, rank, index) => withLevel(fit, index, rank), 0));

const paints = factions.map((name) => liveries.findIndex(({ palette }) => palette === name.toLowerCase()));

/** Each side has its own bearing throughout a watch, including when a second fleet arrives.
 *  The approach stays on the same sight line so the Keel can reuse the hull's picture. */
function ship(fleet: Fleet, slot: number, now: number, arrived: number, steady: boolean, facing?: number): Neighbour {
  const below = facing !== undefined;
  const { faction } = fleet;
  const lane = factions.indexOf(faction);
  const side = lane % 2 ? 1 : -1;
  const wing = slot === 0 ? 0 : slot === 1 ? -1 : 1;
  const sway = steady ? 0 : Math.sin(now / 9400 + lane * 2.1);
  // Keep the flagships between the window uprights. The aft pair sits above and below them.
  const bearing = (lane < 2 ? 0.15 : 0.65) + (slot === 1 ? -0.04 : slot === 2 ? 0.296 : 0);
  const round = (facing ?? 0) + side * (bearing + sway * 0.012);
  const up = (below ? 0.37 : 0.115) + wing * 0.105 + sway * 0.017;
  const range = (slot ? 113 + wing * 9 : 70) * (below ? 1.9 : 1);
  const far = range * distanceScale(arrived);
  const level = Math.cos(up) * far;
  return {
    id: (below ? 'high:' : 'orbit:') + faction + ':' + slot,
    at: [Math.sin(round) * level, Math.sin(up) * far, -Math.cos(round) * level],
    heading: round - side * 1.19,
    vessel: faction + (slot ? ' Guard ' + slot : ' Command'),
    pledge: faction,
    ...(slot === 0 && { capital: faction }),
    modules: fits[slot]!,
    livery: liveryCode(paints[lane]!, slot ? 1 : 2),
  };
}

interface Passage {
  arrived: number;
  seen: number;
}

/** The map controls location and hull integrity. Only the short passage in or out is local to a viewer. */
export class FleetShips {
  private planet: string | undefined;
  private readonly present = new Map<Fleet['faction'], Passage>();

  frame(view: FleetView | undefined, now: number, steady: boolean, facing?: number): Neighbour[] {
    const fresh = this.planet !== view?.planet;
    if (fresh) this.present.clear();
    this.planet = view?.planet;
    const visible: Neighbour[] = [];
    if (!view) return visible;
    for (const faction of factions) {
      const fleet = view.fleets[faction];
      const here = onStation(fleet, view.planet);
      let passage = this.present.get(faction);
      if (!passage && !here) continue;
      if (!passage) {
        passage = { arrived: fresh ? 1 : 0, seen: now };
        this.present.set(faction, passage);
      }
      passage.arrived = approach(passage.arrived, !here, now - passage.seen, steady);
      passage.seen = now;
      if (!here && passage.arrived <= 0) {
        this.present.delete(faction);
        continue;
      }
      for (const [slot, integrity] of fleet.hull.entries()) {
        if (integrity > 0) visible.push(ship(fleet, slot, now, passage.arrived, steady, facing));
      }
    }
    return visible;
  }
}
