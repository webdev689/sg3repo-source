import type { Evidence } from './fieldEvidence.ts';

export interface CourtPulse {
  readonly clock: number; // seconds UTC
  readonly night: number; // 0..1
  readonly rain: number; // 0..1
  readonly wind: number; // 0..1
  readonly fog: number; // 0..1
  readonly axis: boolean;
  readonly refugees: boolean;
  readonly wounded: boolean;
  readonly victory: boolean;
  readonly alert: boolean;
  readonly damage: number; // 0..1
  readonly wards: readonly number[]; // -1 (loss) to 1 (win), in districts order
  readonly bulletin: string; // empty if unavailable
  readonly decorated: boolean;
  readonly mourning: boolean;
}

export interface Remembrance {
  readonly title: string;
  readonly subtitle: string;
  readonly detail: string;
  readonly note: string;
}
export interface CourtArchive {
  readonly fallen: readonly Remembrance[];
  readonly finds: readonly Evidence[];
  readonly missingCrew: boolean;
  readonly missingEvidence: boolean;
  readonly decorated: boolean;
}
export type CourtRequest = { kind: 'courtRecords'; alias: string; localCrew: boolean; visit: number };
export type CourtReply = { kind: 'courtRecords'; visit: number; alias: string; archive: CourtArchive };
