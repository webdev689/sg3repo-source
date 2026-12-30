// What the player reads of the rooms they may be in at once: the campaign's, and the one of the mission their Company
// goes on.
import type { Platform } from '../platform/platform.ts';

type Say = Platform['say'];
type Told = Parameters<Say>[0];

/** The campaign's line comes first, and the mission's shows while it has none. */
export function roomLines(say: Say) {
  let campaign: Told = null;
  let mission: Told = null;
  // The reconnect and welcome can both happen between frames. Count only time the player can read the warning.
  let remaining = 0;
  const visible = () => campaign ?? mission ?? (remaining > 0 ? 'disagreed' : null);
  return {
    disagreed: () => {
      const before = visible();
      remaining = 3;
      if (before !== visible()) say(visible());
    },
    frame: (seconds: number, flying: boolean) => {
      if (remaining <= 0) return;
      const before = visible();
      if (!flying) remaining = 0;
      else if (!campaign && before === 'disagreed') remaining -= seconds;
      if (before !== visible()) say(visible());
    },
    campaign: (line: Told, ends?: boolean) => {
      campaign = line;
      say(visible(), line ? ends : undefined);
    },
    mission: (line: Told) => {
      if (line === mission) return;
      const before = visible();
      mission = line;
      if (before !== visible()) say(visible());
    },
  };
}
