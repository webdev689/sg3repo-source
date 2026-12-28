// A personal copy of a document the soldier saw. This cannot unlock a case or settle a mission.
export const sources = {
  document: 'Document',
  roll: 'Crew roll',
  recording: 'Recording',
  manifest: 'Vault paper',
  desk: 'Desk',
  locker: 'Locker find',
  copy: 'Satchel',
  letter: 'Locker',
  detail: 'Observation',
  trace: 'Drawing',
  keepsake: 'Observation',
};
export type Source = keyof typeof sources;
export interface Evidence {
  readonly id: string;
  readonly kind: Source;
  readonly world: string;
  readonly site: string;
  readonly district: string;
  readonly room: string;
  readonly who: string;
  readonly text: string;
  readonly print?: 'pencil' | 'cut' | 'carbon';
}

export interface EvidenceSaid {
  readonly kind: 'evidence';
  readonly alias: string;
  readonly slot: number;
  readonly online: boolean;
  readonly page: Evidence;
}

// One child's drawing, in a 120 by 76 frame. The left gate hangs by its upper hinge.
// In the mine, the same nicks in the bottom rail survive the change from pencil to chisel.
export const schoolGate = [
  [8, 66, 19, 66, 18, 10, 25, 7, 27, 65, 34, 67],
  [89, 65, 94, 65, 95, 9, 102, 11, 101, 66, 113, 66],
  [26, 17, 62, 27, 54, 63, 46, 61, 43, 57, 39, 60, 24, 55],
  [29, 49, 58, 31],
  [30, 26, 55, 34],
  [34, 20, 29, 54],
  [42, 22, 37, 56],
  [50, 24, 45, 57],
  [58, 27, 51, 61],
  [66, 17, 95, 18, 94, 56, 66, 57, 66, 17],
  [68, 20, 93, 52],
  [66, 26, 94, 27],
  [73, 18, 72, 57],
  [81, 18, 80, 57],
  [88, 18, 87, 56],
  [20, 18, 29, 21],
  [19, 48, 22, 48],
  [93, 21, 100, 21],
  [93, 50, 100, 50],
  [9, 44, 9, 60, 15, 60, 15, 49, 9, 44],
  [11, 49, 13, 53, 10, 55],
] as const;
