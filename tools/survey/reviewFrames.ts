// Alternate exposures share a camera, or show the same trip from the other seat.
export const exposures: Record<string, [string, string][]> = {
  barrage: [
    ['barrage', 'First strike'],
    ['flank', '+0.75 s'],
    ['streak', '+1.60 s'],
    ['salvo', '+2.55 s'],
    ['smoke', '+4.10 s'],
    ['aftermath', '+5.70 s'],
  ],
  fight: [
    ['fight', 'Blast'],
    ['crossfire', 'Crossfire'],
    ['afterdark', 'After dark'],
  ],
  forest: [
    ['forest', 'Full · storm'],
    ['flash', 'Lightning'],
    ['wet', 'After rain'],
    ['dry', 'Dry road'],
    ['balanced', 'Balanced'],
    ['minimum', 'Performance'],
  ],
  'return-2-1760': [
    ['return', 'First pass'],
    ['return-2-1760', '29 min later'],
  ],
  cab: [
    ['cab', 'Driver'],
    ['chase', 'Chase'],
  ],
  iron: [
    ['iron', 'Sight picture'],
    ['shot', 'Firing'],
  ],
  rain: [['rain', 'Cloud ceiling']],
};
export const stillKeys = [
  'vault',
  'nacre',
  'spar',
  'rusk',
  'thorn',
  'snow',
  ...Object.values(exposures).flatMap((series) => series.map(([key]) => key)),
];
