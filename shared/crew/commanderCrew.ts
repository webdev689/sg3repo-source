// The room owns the commander's pledge. A crew is a separate, slot-scoped record: the page's where the commander
// plays alone, the accounts' online. Read it during creation and enlist only after the room accepts the oath.
import { addCurrency } from '../loot.ts';
import type { CrewOwner } from './crewOwner.ts';
import { debrief } from './debrief.ts';
import { trainSquad } from './mastery.ts';
import { type RecruitFaction, utcDay } from './recruitDesk.ts';
import { deployed, economy, keepManned, newRoster, pledge, type Roster } from './recruitRoster.ts';
import { recruitFile, type RecruitStore } from './recruitSave.ts';
import { crewLabel } from './starfarer.ts';

export interface CrewCheck {
  readonly faction: RecruitFaction | null;
  readonly error?: string;
}

const unnamed = 'Choose a commander first.';

function failed(error: unknown): CrewCheck {
  return { faction: null, error: error instanceof Error ? error.message : 'Crew storage unavailable.' };
}

/** No applicant rolls, clock advance, grants or writes while choosing a faction. */
export function checkCrew(open: () => RecruitStore, commander: string): CrewCheck {
  if (!crewLabel(commander)) return { faction: null, error: unnamed };
  try {
    return { faction: recruitFile(open, commander).crew?.faction ?? null };
  } catch (error) {
    return failed(error);
  }
}

/** Replaying the same verified profile must never grant a second gun, rotate the
 * board, revive a casualty, or replace an established roster from an earlier build. */
export function syncCrew(open: () => RecruitStore, owner: CrewOwner, now = Date.now()): CrewCheck {
  const { alias, faction, survivor } = owner;
  if (!crewLabel(alias)) return { faction: null, error: unnamed };
  try {
    let file = recruitFile(open, alias);
    const serves = file.crew?.faction;
    if (serves && serves !== faction)
      return { faction: null, error: 'This crew already serves ' + serves + ': check the commander slot.' };
    if (!serves) {
      const day = utcDay(alias, faction, now);
      file.write(pledge(file.crew ?? newRoster(alias.trim()), faction, day, now, survivor));
      file = recruitFile(open, alias);
    }
    settleMissions(file, owner, now);
    return { faction };
  } catch (error) {
    return failed(error);
  }
}

/** What a Frag and a Medpatch each cost before supplies were bought once: any still held are paid back at it. */
const PAID_BACK = 15;

/** The mission bank is cumulative. Only the crew knows about sales, purchases and legacy refunds.
 * Project both spendable balances before the accounts accept a receipt and again when the crew settles it. */
export function projectedWallet(
  crew: Pick<Roster, 'credits' | 'banked' | 'given' | 'shards' | 'found' | 'market' | 'repaid'> | null,
  { earned, given = 0, patches = 0, shards = 0 }: Pick<CrewOwner, 'earned' | 'given' | 'patches' | 'shards'>,
) {
  const market = crew?.market;
  const left = Math.max(0, patches - (crew?.repaid ?? 0)) + (market?.patches ?? 0) + (market?.frags ?? 0);
  const pay = Math.max(0, earned - (crew?.banked ?? 0));
  const sent = Math.max(0, given - (crew?.given ?? 0));
  const credits = addCurrency(addCurrency(crew?.credits ?? economy.start, pay), sent);
  const refund = left * PAID_BACK;
  return {
    pay,
    refund,
    credits: addCurrency(credits, refund),
    shards: addCurrency(crew?.shards ?? 0, Math.max(0, shards - (crew?.found ?? 0))),
  };
}

/** Pays the crew what the commander's missions earned since the last time, once, trains the guns that went, and
 *  settles what became of who carried them: `earned` is all they ever paid, and `shards` all ever found on them. */
function settleMissions(file: ReturnType<typeof recruitFile>, owner: CrewOwner, now: number): void {
  const { earned, patches = 0, shards = 0, sorties = [], given = 0 } = owner;
  const { crew, aged } = file;
  if (!crew) return;
  const { banked, found = 0, market } = crew;
  const { pay, refund, credits, shards: available } = projectedWallet(crew, owner);
  crew.credits = credits;
  if (earned > (banked ?? -1)) crew.banked = earned;
  const sent = given > (crew.given ?? 0);
  if (sent) crew.given = given;
  if (shards > found) [crew.shards, crew.found] = [available, shards];
  if (patches > (crew.repaid ?? 0)) crew.repaid = patches;
  if (market) market.patches = 0;
  delete market?.frags;
  let settled = false;
  // Account manifests arrive in payment order, the newest last, even when rooms finish out of order.
  // A reconnect can include more reports than fit in the visible history. Advance the receipt together
  // with the crew write, including missions whose last soldier has since left the roster.
  const first = sorties.findIndex(({ id }) => id === crew.settledFlight) + 1;
  const pending = sorties.slice(first);
  for (const [index, sortie] of pending.entries()) {
    crew.settledFlight = sortie.id;
    settled = true;
    const { credits, team } = sortie;
    const went = team.map(({ id }) => id);
    if (crew.reports.some(({ id }) => id === sortie.id) || !deployed(crew).some(({ id }) => went.includes(id)))
      continue;
    // Before their debrief, as a gun left behind is gone after it.
    trainSquad(crew, credits, team, sortie.cargo);
    // A later receipt can still need a returned loan or a serial that changed hands.
    debrief(crew, sortie, now, pending.slice(index + 1));
  }
  // The first is the intro's, from before the foundry issued the crew its guns.
  // Only a legacy payment without a manifest can stand in for the guns that actually fired.
  if (!sorties.length && banked !== undefined && pay) trainSquad(crew, pay);
  const manned = keepManned(crew, now);
  if (aged || settled || manned || refund || sent || crew.banked !== banked || shards > found) file.write(crew);
}
