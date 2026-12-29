// The chart, wrist, interaction prompts and debrief use the same three steps, indexed as in sortie/orders.rs.
// The simulation can replace a lost crew or vehicle with the order to recover its record.
export const operations = [
  { key: 'classic', title: 'Open country', brief: '', steps: [] },
  {
    key: 'brood',
    title: 'Breeding ground',
    brief: 'Destroy both colonies. Start the burn and keep the pump ring clear of the Lattice.',
    steps: [
      ['Colony', 'Destroy the first colony'],
      ['Colony', 'Destroy the second colony'],
      ['Purge pump', 'Start the burn'],
    ],
  },
  {
    key: 'convoy',
    title: 'Broken column',
    brief: 'Get the Panther moving and bring a cell to the convoy. If the Panther is destroyed, recover its log.',
    steps: [
      ['Convoy', 'Recover the Panther'],
      ['Power cell', 'Power the winch'],
      ['Winch', 'Pull the column clear'],
    ],
  },
  {
    key: 'battery',
    title: 'Sky battery',
    brief: 'Load the cell and align the radar. Cover the battery as it charges to bring fire support online.',
    steps: [
      ['Power cell', 'Power the battery'],
      ['Radar', 'Align radar'],
      ['Battery', 'Charge the battery'],
    ],
  },
  {
    key: 'garrison',
    title: 'Missing garrison',
    brief: 'The watch log holds the tape’s alarm code. Check both positions, then transmit the report.',
    steps: [
      ['Watch log', 'Read the watch log'],
      ['Recorder', 'Play the patrol tape'],
      ['Relay', 'Transmit the report'],
    ],
  },
  {
    key: 'roots',
    title: 'Deep roots',
    brief: 'Clear the surface nest and follow the ramp down to the buried colony. Seal the feed from outside.',
    steps: [
      ['Surface', 'Clear the surface camp'],
      ['Bunker', 'Destroy the buried nest'],
      ['Breaker', 'Seal the feed'],
    ],
  },
  {
    key: 'evac',
    title: 'Last shuttle',
    brief: 'Escort the survivor to extraction. Open a corridor and keep the landing zone clear for the last shuttle.',
    steps: [
      ['Survivor', 'Escort the survivor'],
      ['Corridor', 'Open the corridor'],
      ['Evac zone', 'Call the shuttle'],
    ],
  },
  {
    key: 'hunt',
    title: 'Blood trail',
    brief: 'Tune two probes to find the creature. Set the lure, then kill the marked one.',
    steps: [
      ['Probe A', 'Tune probe A'],
      ['Probe B', 'Tune probe B'],
      ['Lure', 'Set the lure'],
    ],
  },
] as const;

export function stepOf(order: number | undefined, index: number, fallback?: boolean) {
  if (fallback)
    return order === 2 ? (['Panther log', 'Recover the log'] as const) : (['Crew roll', 'Recover the names'] as const);
  return operations[order ?? 0]?.steps[index];
}
