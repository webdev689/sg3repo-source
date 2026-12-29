// The exchange at the duty desk uses only locations the chart can name and a debrief heard in this session.
import { siteAt } from '../../../shared/rooms/rally.ts';
import { PLACES } from '../../../shared/war/galaxy.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import type { WarLink } from '../net/warLink.ts';
import type { Outcome } from '../platform/outcome.ts';
import type { VoiceMood } from '../platform/messages.ts';

export type Exchange = readonly [opening: string, reply: string, first?: VoiceMood, second?: VoiceMood];
type Owner = readonly [slot: number, account: number | undefined, seed: number | undefined];
type Result = Pick<Outcome, 'world' | 'site' | 'primary' | 'how' | 'team'>;

function debrief({ world, how, primary, team }: Result): Exchange {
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
  if (how === 'out') return [question, 'They’re back. All accounted for.', 'nervous', 'relieved'];
  return [question, primary ? 'They got the job done.' : 'They couldn’t finish the job.', 'nervous', 'exhausted'];
}

interface Report {
  readonly lines: Exchange;
  readonly confirm: () => boolean;
}

export class CourtReports {
  private readonly link: Pick<WarLink, 'war' | 'hour'> | null;
  private readonly owner: () => Owner;
  private last?: { owner: Owner; lines: Exchange };
  private readonly told = new Set<string>();

  constructor(link: Pick<WarLink, 'war' | 'hour'> | null, owner: () => Owner) {
    this.link = link;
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

  private front(ward: number | undefined, requested?: string) {
    const war = this.link?.war;
    if (!this.link || !war) return;
    const hour = Math.floor(this.link.hour);
    if (hour !== war.hour) return;
    const side = ward === undefined ? undefined : factions[ward];
    for (const seen of this.told)
      if (!war.fronts.some((item) => seen === item.region + '/' + item.opened)) this.told.delete(seen);
    for (const { region, opened, ends, attacker, defender } of war.fronts) {
      if (hour < opened || (ends !== null && hour >= ends) || !PLACES.has(region)) continue;
      if (side && attacker !== null && attacker !== side && defender !== side) continue;
      const key = region + '/' + opened;
      if (this.told.has(key) || (requested && key !== requested)) continue;
      return { key, region, attacker };
    }
    return;
  }

  /** An opening only reserves a topic. The answer must still apply when its own talk pose begins.
   * Walking away, opening a menu or missing the response leaves the report available for later. */
  report(ward: number | undefined): Report | undefined {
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
    const front = this.front(ward);
    if (!front) return;
    const { world, site } = siteAt(front.region);
    return {
      lines:
        front.attacker === 'Lattice'
          ? ['Lattice on ' + world + '.', 'Where? Down at ' + site + '?', 'nervous', 'whispering']
          : ['Still fighting on ' + world + '?', 'Yeah. Around ' + site + '.', 'nervous', 'exhausted'],
      confirm: () => {
        if (this.pending() || this.front(ward, front.key)?.attacker !== front.attacker) return false;
        this.told.add(front.key);
        return true;
      },
    };
  }
}
