// Where a squad can be sent, and what for. The missions' names and their one line each are the
// Conquest build's (WebGPU 2.1), and stand-ins like the rest of the prototype. What is played there is the prototype's.
import type { Terrain } from '../../client/src/mission/operations/provinces.ts';

interface Orders {
  /** The open zone, 800 m across. */
  zone: readonly [name: string, line: string];
  /** The objective, in a built place 200 m across. */
  objective: readonly [name: string, line: string];
  dungeon: string;
}
/** By the planet's terrain, as Conquest gives them. */
export const orders: Readonly<Record<Terrain, Orders>> = {
  spore: {
    zone: ['Spore count', 'Collect samples along the contaminated perimeter'],
    objective: ['Clean air', 'Keep the scrubbers online through a spore surge'],
    dungeon: 'Rootbound',
  },
  frost: {
    zone: ['Whiteout', 'Trace the emergency flares across the ice'],
    objective: ['Thaw', 'Hold the drill while it melts a path to the shelter'],
    dungeon: 'Thin ice',
  },
  cinder: {
    zone: ['Ash fall', 'Lead the stranded survey team through the ash'],
    objective: ['Cold start', 'Restore coolant flow to both blast doors'],
    dungeon: 'Furnace heart',
  },
  ocean: {
    zone: ['Low tide', 'Recover the tide logs from two sunken buoys'],
    objective: ['Hold the line', 'Keep the sea gates open until the last ferry clears'],
    dungeon: 'Undertow',
  },
  desert: {
    zone: ['Long shadow', 'Recover the lost convoy’s water filters'],
    objective: ['Dust signal', 'Raise the buried distress mast and guard the uplink'],
    dungeon: 'Sand trap',
  },
  crystal: {
    zone: ['Refraction', 'Mark the safe paths through the glass'],
    objective: ['Shatter', 'Protect the sonic emitters while they charge'],
    dungeon: 'Fault line',
  },
  storm: {
    zone: ['Aftershock', 'Find the missing crew in the storm debris'],
    objective: ['Live wire', 'Ground both towers before the next surge'],
    dungeon: 'Blackout',
  },
};
