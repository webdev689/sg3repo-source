// The exchange at the duty desk uses only locations the chart can name and a debrief heard in this session.
import { siteAt } from '../../../shared/rooms/rally.ts';
import { PLACES } from '../../../shared/war/galaxy.ts';
import type { Outcome } from '../platform/outcome.ts';
import type { VoiceMood } from '../platform/messages.ts';

export type Exchange = readonly [opening: string, reply: string, first?: VoiceMood, second?: VoiceMood];
type Owner = readonly [slot: number, account: number | undefined, seed: number | undefined];
type Result = Pick<Outcome, 'world' | 'site' | 'primary' | 'how' | 'team'>;

function debrief({ world, primary, team }: Result): Exchange {
  const question = 'Any word from ' + world + '?';
  if (team.some((member) => member.status === 'left'))
    return [
      question,
      primary ? 'Job’s done. Check the missing list.' : 'Still names on the missing list.',
      'nervous',
      'whispering',
    ];
  if (team.some((member) => member.status === 'carried'))
    return [question, 'They carried someone out.', 'nervous', 'relieved'];
  return [question, 'They’re back. All accounted for.', 'nervous', 'relieved'];
}

interface Report {
  readonly lines: Exchange;
  readonly confirm: () => boolean;
}

export class CourtReports {
  private readonly owner: () => Owner;
  private last?: { owner: Owner; lines: Exchange };

  constructor(owner: () => Owner) {
    this.owner = owner;
  }

  /** No names, records, incoming messages or persistent history enter a resident's dialogue. */
  remember(region: string | undefined, result: Result): void {
    delete this.last;
    if (!region || !PLACES.has(region)) return;
    const { world, site } = siteAt(region);
    if (world !== result.world || site !== result.site) return;
    this.last = { owner: this.owner(), lines: debrief(result) };
  }

  private pending() {
    if (!this.last) return;
    const owner = this.owner();
    if (this.last.owner.every((value, i) => value === owner[i])) return this.last;
    delete this.last;
    return;
  }

  /** An opening only reserves a topic. The answer must still apply when its own talk pose begins.
   * Walking away, opening a menu or missing the response leaves the report available for later. */
  report(): Report | undefined {
    const pending = this.pending();
    if (pending)
      return {
        lines: pending.lines,
        confirm: () => {
          if (this.pending() !== pending) return false;
          delete this.last;
          return true;
        },
      };
    return;
  }
}
