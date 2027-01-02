// Runs the small planning talks of `planTalks.ts`: what stands agreed after each line, as text, and what is wrong with
// the plan or the answer.
import { choose } from './choose.ts';
import { hear } from './hear.ts';
import { plan } from './plan.ts';
import { whenText } from './planTime.ts';
import { type Plan, planned } from './planState.ts';
import { commander, momentAs } from './talkForTests.ts';
import type { HeardTurn, Offer } from './types.ts';
import { voice } from './voice.ts';

interface Row {
  readonly say: string;
  readonly state?: string;
  readonly yes?: string;
  readonly no?: string;
}
interface Talk {
  readonly name: string;
  readonly nerve: number;
  readonly rows: readonly Row[];
}

const MARKS = { '=': 'state', '>': 'yes', '!': 'no' } as const;

export function talksIn(text: string): Talk[] {
  return text
    .trim()
    .split(/\n\s*\n/)
    .map((block) => {
      const [title, ...lines] = block.split('\n');
      const [, name, nerve] = /^@ (.+) (\d+)$/.exec(title!)!;
      const rows: Record<string, string>[] = [];
      for (const line of lines) {
        if (line.startsWith('- ')) rows.push({ say: line.slice(2) });
        else rows.at(-1)![MARKS[line[0] as keyof typeof MARKS]] = line.slice(2).trim();
      }
      return { name: name!, nerve: Number(nerve), rows: rows as unknown as Row[] };
    });
}

/** The plan as text, a part for each thing agreed. */
export function told(plan: Plan): Record<string, string> {
  const jobs = Object.entries(plan.jobs).map(([who, list]) => [who, list.join('; ') || 'none'] as const);
  const { share, choice } = plan;
  const parts = share?.parts.map(({ to, count }) => `${to} ${count}`) ?? [];
  return {
    me: 'none',
    you: 'none',
    ...Object.fromEntries(jobs),
    choice: choice?.options.join(' / ') ?? 'none',
    pick: plan.pick ?? 'none',
    who: plan.order.join(', ') || 'none',
    what: plan.steps.join(', ') || 'none',
    share: share ? [`of ${share.total}`, ...parts].join(', ') : 'none',
    if: plan.ifs.map(({ when, then }) => `${when} > ${then}`).join('; ') || 'none',
    rule: plan.rules.join('; ') || 'none',
    when: whenText(plan) ?? 'none',
  };
}

/** What of a wanted state does not stand. Who goes in which order must stand so, and no more. */
export function missing(wanted: string, plan: Plan): string[] {
  const has = told(plan);
  return wanted.split(' | ').filter((part) => {
    const [, key, value] = /^([\w' ]+): (.+)$/.exec(part)!;
    const text = (has[key!] ?? 'none').toLowerCase();
    if (key === 'who') return text !== value!.toLowerCase();
    const wants = value!.toLowerCase().split(key === 'what' ? /, | & / : ' & ');
    const spots = wants.map((one) => text.indexOf(one.replace(/^.*\?\s*/, '')));
    return spots.some((place, index) => place < 0 || (key === 'what' && index > 0 && place < spots[index - 1]!));
  });
}

interface Checked {
  readonly row: Row;
  readonly says: readonly string[];
  readonly plan: Plan;
  readonly wrong: readonly string[];
}

/** One talk, each line answered by the part alone and the first answer said. Every way to say it must be right. */
export function run({ nerve, rows }: Talk, seed = 1): Checked[] {
  const self = { ...commander, nerve };
  const past: HeardTurn[] = [];
  return rows.map((row, index) => {
    const heard = hear(row.say);
    const moment = momentAs(heard, [], past.slice(), { self, line: row.say, seed: seed * 31 + index });
    const now = planned(moment).plan;
    const offers = plan(moment);
    const best = Math.max(0, ...offers.map(({ sure }) => sure));
    const near = offers.filter(({ sure }) => sure >= best - 0.1);
    const says = near.map(({ say }) => voice(say, self).replace(/’/g, "'"));
    const wrong = [
      ...(row.state ? missing(row.state, now).map((part) => `not agreed: ${part}`) : []),
      ...(row.yes && !says.length ? ['no answer'] : []),
      ...says.filter((say) => row.yes && !new RegExp(row.yes, 'i').test(say)).map((say) => `misses: ${say}`),
      ...says.filter((say) => row.no && new RegExp(row.no, 'i').test(say)).map((say) => `is wrong: ${say}`),
    ];
    past.push({ by: 'you', text: row.say, at: moment.ask.scene.now - 60_000, heard, reads: [] });
    if (near.length) {
      const offer: Offer = choose(near, moment);
      const text = voice(offer.say, self);
      past.push({ by: 'me', text, at: moment.ask.scene.now - 50_000, mark: offer.mark, heard: hear(text), reads: [] });
    }
    return { row, says, plan: now, wrong };
  });
}
