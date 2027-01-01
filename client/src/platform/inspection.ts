import type { CommanderDisplay } from '../../../shared/rooms/departures.ts';

/** Page-to-worker artwork only. Membership and equipment are read through the existing account channels. */
export interface InspectionRequest {
  readonly kind: 'inspection';
  readonly ask: number;
  readonly commander: CommanderDisplay;
}

export interface InspectionPicture {
  readonly kind: 'inspection';
  readonly ask: number;
  readonly actor?: ImageData;
  readonly vessel?: ImageBitmap;
}

/** The bitmap belongs to the callback until it returns. Cancel when its subject is no longer visible. */
export type Paint = (commander: CommanderDisplay, draw: (picture: InspectionPicture) => void) => () => void;
