// Where a squad can be sent, and what for. The regions' names, the missions' names and their one line each are the
// Conquest build's (WebGPU 2.1), and stand-ins like the rest of the prototype. What is played there is the prototype's.

/** The seed each world opens on, in the order of `provinces`. */
export const seeds = [7314, 1041, 8821, 1942, 3460, 7242];
/** The land of a world's region, by the region's place in Conquest's list. */
export const landingSeed = (world: number, region: number) => seeds[world]! + region * 101;

interface Orders {
  /** The open zone, 800 m across. */
  zone: readonly [name: string, line: string];
  /** The objective, in a built place 200 m across. */
  objective: readonly [name: string, line: string];
  dungeon: string;
}
/** By the world's id. */
export const orders: Readonly<Record<string, Orders>> = {
  briar: {
    zone: ['Spore count', 'Collect samples along the contaminated perimeter'],
    objective: ['Clean air', 'Keep the scrubbers online through a spore surge'],
    dungeon: 'Rootbound',
  },
  tern: {
    zone: ['Whiteout', 'Trace the emergency flares across the ice'],
    objective: ['Thaw', 'Hold the drill while it melts a path to the shelter'],
    dungeon: 'Thin ice',
  },
  rusk: {
    zone: ['Ash fall', 'Lead the stranded survey team through the ash'],
    objective: ['Cold start', 'Restore coolant flow to both blast doors'],
    dungeon: 'Furnace heart',
  },
  mire: {
    zone: ['Low tide', 'Recover the tide logs from two sunken buoys'],
    objective: ['Hold the line', 'Keep the sea gates open until the last ferry clears'],
    dungeon: 'Undertow',
  },
  bastion: {
    zone: ['Long shadow', 'Recover the lost convoy’s water filters'],
    objective: ['Dust signal', 'Raise the buried distress mast and guard the uplink'],
    dungeon: 'Sand trap',
  },
  suture: {
    zone: ['Refraction', 'Mark the safe paths through the glass'],
    objective: ['Shatter', 'Protect the sonic emitters while they charge'],
    dungeon: 'Fault line',
  },
};

/** The regions' names by world, out of Conquest's own table (`tools/stargrim/conquest-regions.tsv`). */
export function regionNames(table: string): Record<string, string[]> {
  const names: Record<string, string[]> = {};
  for (const line of table.trim().split('\n').slice(1)) {
    const [, , world, name] = line.split('\t');
    if (world! in orders) (names[world!] ??= []).push(name!);
  }
  return names;
}
