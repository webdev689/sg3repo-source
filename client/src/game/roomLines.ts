// What the player reads of the rooms they may be in at once: the campaign's, and the one of the mission their Company
// goes on.
import type { Platform } from '../platform/platform.ts';

type Say = Platform['say'];
type Told = Parameters<Say>[0];

/** The campaign's line comes first, and the mission's shows while it has none. */
export function roomLines(say: Say) {
  let campaign: Told = null;
  let mission: Told = null;
  return {
    campaign: (line: Told, ends?: boolean) => {
      campaign = line;
      say(line ?? mission, line ? ends : undefined);
    },
    mission: (line: Told) => {
      if (line === mission) return;
      mission = line;
      if (!campaign) say(line);
    },
  };
}
