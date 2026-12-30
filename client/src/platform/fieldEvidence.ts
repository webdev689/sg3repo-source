// A personal copy of a record the soldier saw. This cannot unlock a case or settle a mission.
export const sources = {
  document: 'Log',
  roll: 'Roll',
  recording: 'Recording',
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
}

export interface EvidenceSaid {
  readonly kind: 'evidence';
  readonly alias: string;
  readonly slot: number;
  readonly online: boolean;
  readonly page: Evidence;
}
