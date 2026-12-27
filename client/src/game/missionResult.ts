// A mission that is over, as the results screen shows it: each thing it asked, what became of everyone, and what its
// room pays the player.
import { creditsFor, type FindKind } from '../../../shared/missionPay.ts';
import { siteAt } from '../../../shared/rooms/rally.ts';
import { missionOf } from '../mission/scene/missionHud.ts';
import { fieldIdentity } from '../platform/fieldIdentity.ts';
import type { Asked, Outcome, Returned } from '../platform/outcome.ts';
import type { SortieState } from '../rules/operation.ts';
import type { FieldRun } from './menuState.ts';

type Over = Pick<FieldRun, 'company' | 'squad' | 'sortie' | 'hold' | 'conquest' | 'expedition' | 'members' | 'sent'> &
  Pick<FieldRun, 'p' | 'kills' | 'profile'>;

/** What a mission that is over paid the player, as its room works it out (`server/rooms/missionPay.ts`), for one that a
 *  room ran. */
function paidFor({ company, squad }: Over, over: NonNullable<ReturnType<typeof missionOf>>, primary: boolean) {
  if (!company) return {};
  const won = over.outcome === 'out',
    found = (kind: FindKind) =>
      over.finds.reduce((sum, one) => sum + (one.kind === kind && one.taken !== null ? one.count : 0), 0);
  // Somebody of the player's own has to bring a weapon out.
  const own = (pad: number) => company.owners[pad] === company.seat,
    out = !!squad && ((squad.out && own(squad.me)) || squad.mates.some((mate) => mate.out && own(mate.slot)));
  return {
    shared: true,
    paid: {
      credits: creditsFor(company.level, { primary, won }) + (won ? (over.credits ?? 0) : 0),
      ...{ alloy: won ? found('alloy') : 0, shards: found('shards'), weapon: won && out ? found('weapon') : 0 },
    },
  };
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
        owner = company?.owners[slot] ?? 0;
      return {
        ...{ record, name, call, kills, you: slot === own },
        status: !out ? 'left' : up ? 'standing' : 'carried',
        of: company && owner !== company.seat ? company.names[owner]! : '',
      };
    });
}

const jobsOf = ({ jobs, camps }: SortieState) =>
  jobs.map((job): Asked => {
    const done = job.state === 'done';
    if (job.task === 'machine') return { task: job.task, done, started: job.state !== 'open' };
    if (job.task === 'carry') return { task: job.task, done };
    const { nests } = camps[job.camp]!;
    return { task: job.task, done, left: nests.filter((nest) => nest.left > 0).length, nests: nests.length };
  });

/** How the mission of `run` ended; nothing while it goes on. */
export function resultOf(run: Over): Outcome | null {
  const { hold, sortie, conquest, squad, sent } = run,
    over = missionOf(run),
    how = over?.outcome;
  if (!over || !how) return null;
  const { world, site } = siteAt(sent?.at ?? ''),
    // The same condition as Run::result_json, independent of whether anyone made it home.
    primary = over.exit.phase !== 'locked',
    all = {
      ...({ kind: 'outcome', how, primary, world, site, level: sent?.level ?? 0, seconds: over.t } as const),
      ...{ team: teamOf(run, how), revives: squad ? ([squad.charges, squad.given] as const) : null },
      ...paidFor(run, over, primary),
    };
  if (run.expedition) {
    const { powered, opened, shortcut } = run.expedition;
    return { ...all, recovery: { powered, opened, shortcut } };
  }
  if (hold) return { ...all, machine: Math.ceil((hold.core.hp / hold.core.full) * 100) };
  if (sortie) return { ...all, jobs: jobsOf(sortie) };
  const { posts, armies } = conquest!,
    army = ({ strength, full }: (typeof armies)[number]) => ({ left: Math.ceil(strength), full: Math.ceil(full) });
  return { ...all, posts: posts.map(({ holder }) => holder), armies: [army(armies[0]), army(armies[1])] };
}
