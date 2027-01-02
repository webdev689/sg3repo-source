// A mission that is over, as the results screen shows it: each thing it asked, what became of everyone, and what its
// room pays the player.
import { fieldValue, recoveredStock } from '../../../shared/fieldCargo.ts';
import { creditsFor } from '../../../shared/missionPay.ts';
import { siteAt } from '../../../shared/rooms/rally.ts';
import { missionOf } from '../mission/activeMission.ts';
import { stepOf } from '../platform/operationOrders.ts';
import { unionName } from '../platform/unionTags.ts';
import { fieldIdentity } from '../platform/fieldIdentity.ts';
import type { Asked, Outcome, Returned } from '../platform/outcome.ts';
import type { SortieState } from '../rules/operation.ts';
import type { FieldRun } from './menuState.ts';

type Roster = Pick<FieldRun, 'company' | 'squad' | 'members' | 'sent'>;
type Over = Roster &
  Pick<FieldRun, 'sortie' | 'hold' | 'conquest' | 'front' | 'expedition'> &
  Pick<FieldRun, 'p' | 'kills' | 'profile'>;

/** What a mission that is over paid the player, as its room works it out (`server/rooms/missionPay.ts`), for one that a
 *  room ran. */
function paidFor({ company, squad }: Over, over: NonNullable<ReturnType<typeof missionOf>>, primary: boolean) {
  if (!company) return {};
  if (company.borrowed) return { shared: true, borrowed: true };
  const won = over.outcome === 'out';
  let lost = 0;
  const items =
    over.returned?.flatMap((pack, pad) => {
      if (company.owners[pad] !== company.seat || company.relief?.includes(pad)) return [];
      const aboard =
        !squad || (squad.me === pad ? squad.out : squad.mates.some((mate) => mate.slot === pad && mate.out));
      if (won && aboard) return pack;
      // The squad's Alloy and Shards are everyone's once anyone is out.
      lost += pack.filter(({ kind }) => !won || (kind !== 'alloy' && kind !== 'shards')).length;
      return [];
    }) ?? [];
  const paid = { ...fieldValue(items), alloy: 0, shards: 0 };
  if (won) ({ alloy: paid.alloy = 0, shards: paid.shards = 0 } = over);
  paid.credits += creditsFor(company.level, { primary, won });
  return { shared: true, paid, ...(over.returned && { recovery: { ...recoveredStock(items), lost } }) };
}

/** Everyone who went, by their pad, as the rules tell their fate at the end (`squad/tally.rs`). */
function teamOf({ squad, members = [], company, p, kills, profile }: Over, how: Outcome['how']): Returned[] {
  const own = squad?.me ?? 0,
    fates = [
      { slot: own, kills, out: squad?.out ?? how === 'out', up: !squad?.fall && p.hp > 0 },
      ...(squad?.mates ?? []).map(({ slot, kills, out, fall }) => ({ slot, kills, out, up: !fall })),
    ];
  return fates
    .sort((a, b) => a.slot - b.slot)
    .map(({ slot, kills, out, up }) => {
      const record = members[slot] ?? null,
        { name, call } = record ?? fieldIdentity(profile),
        owner = company?.owners[slot] ?? 0,
        pilot = company?.airRoster?.[slot];
      // The launch owner keeps credit through Last Stand and relief.
      const commander = pilot
        ? unionName(pilot.name, pilot.tag ?? '')
        : company && owner !== company.seat && company.names[owner]
          ? unionName(company.names[owner], company.tags?.[owner] ?? '')
          : '';
      return {
        ...{ record, name, call, kills, you: slot === own },
        status: !out ? 'left' : up ? 'standing' : 'carried',
        of: commander,
        ...(pilot && { pilot: pilot.id }),
      };
    });
}

const jobsOf = ({ jobs, camps, order }: SortieState) =>
  jobs.map((job, index): Asked => {
    const done = job.state === 'done';
    const step = stepOf(order, index, job.fallback);
    if (step || job.task === 'station') {
      const title = order === 7 && index === 2 ? 'Kill the marked creature' : step![1];
      return { task: 'order', title, done };
    }
    if (job.task === 'machine') return { task: job.task, done, started: job.state !== 'open' };
    if (job.task === 'carry') return { task: job.task, done };
    const { nests } = camps[job.camp]!;
    return { task: job.task, done, left: nests.filter((nest) => nest.left > 0).length, nests: nests.length };
  });

/** How the mission of `run` ended; nothing while it goes on. */
export function resultOf(run: Over): Outcome | null {
  const { hold, sortie, conquest, squad, sent, front } = run,
    over = missionOf(run),
    how = over?.outcome;
  if (!over || !how) return null;
  const { world, site } = siteAt(sent?.at ?? ''),
    // The same condition as Run::result_json, independent of whether anyone made it home.
    primary = over.exit.phase !== 'locked',
    all = {
      ...({ kind: 'outcome', how, primary, world, site, level: sent?.level ?? 0, seconds: over.t } as const),
      ...{ team: teamOf(run, how), revives: squad ? ([squad.charges, squad.given] as const) : null },
      ...(front?.sites.length && {
        field: { ours: front.ours, sites: front.sites.map(({ kind, state }) => ({ kind, state })) },
      }),
      ...paidFor(run, over, primary),
    };
  if (run.expedition) {
    const { powered, opened, shortcut, recovered, incident, contract } = run.expedition;
    return {
      ...all,
      expedition: {
        powered,
        opened,
        shortcut,
        ...(contract && {
          contract: {
            kind: contract.kind,
            action: contract.action,
            survivor: contract.survivor,
            power: contract.power,
            depth: contract.depth,
          },
        }),
        ...(incident && { job: incident.job, copied: recovered, circuit: incident.isolated }),
      },
    };
  }
  if (hold) return { ...all, machine: Math.ceil((hold.core.hp / hold.core.full) * 100) };
  if (sortie) return { ...all, jobs: jobsOf(sortie), ...(sortie.order && { order: sortie.order }) };
  const { posts, armies } = conquest!,
    army = ({ strength, full }: (typeof armies)[number]) => ({ left: Math.ceil(strength), full: Math.ceil(full) });
  return { ...all, posts: posts.map(({ holder }) => holder), armies: [army(armies[0]), army(armies[1])] };
}
