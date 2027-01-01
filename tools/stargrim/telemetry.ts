// Offline, opt-in cohorts only. The input producer must send one mutually exclusive
// choice per consenting player per context. No account database is opened here.
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import type { Priors } from '../../server/accounts/commandTelemetry.ts';
import { visibleScene } from '../../shared/commandPlan.ts';

const names = {
  mission: ['open', 'hold', 'expedition', 'conquest'],
  market: ['save', 'buy'],
  session: ['short', 'regular', 'long'],
  failure: ['rest', 'retry'],
} as const;
type Kind = keyof typeof names | 'combat';
const limit = 1024 * 1024;
const minimum = 25;
interface Cell {
  domain: Kind;
  context: number;
  choice: string | number;
  players: number;
  successes: number;
}

function valid(raw: unknown): raw is Cell {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  if (Object.keys(raw).sort().join(',') !== 'choice,context,domain,players,successes') return false;
  const { domain, context, choice, players, successes } = raw as Cell;
  if (
    !Number.isSafeInteger(players) ||
    players < minimum ||
    players > 10_000_000 ||
    !Number.isSafeInteger(successes) ||
    successes < 0 ||
    successes > players
  )
    return false;
  if (domain === 'combat')
    return (
      visibleScene(context) && typeof choice === 'number' && Number.isInteger(choice) && choice >= 0 && choice < 25
    );
  if (typeof domain !== 'string' || !Object.hasOwn(names, domain) || typeof choice !== 'string') return false;
  if (domain === 'failure' ? context !== 1 : context !== 0 && context !== 1) return false;
  return names[domain].some((name) => name === choice);
}

function cells(lines: string) {
  if (Buffer.byteLength(lines) > limit) throw Error('Use an aggregate file up to 1 MiB.');
  const groups = new Map<string, Cell[]>();
  for (const [index, line] of lines.split('\n').entries()) {
    if (!line.trim()) continue;
    if (line.length <= 256) {
      let value: unknown;
      try {
        value = JSON.parse(line);
      } catch {
        // Never echo data in a parser error.
      }
      if (valid(value)) {
        const key = value.domain + '/' + value.context;
        const group = groups.get(key) ?? [];
        const choice = value.choice;
        if (!group.some((cell) => cell.choice === choice)) {
          group.push(value);
          groups.set(key, group);
          continue;
        }
      }
    }
    throw Error('Invalid aggregate on line ' + (index + 1));
  }
  if (!groups.size) throw Error('No aggregates supplied.');
  return groups;
}

// Shrink towards an even split and a neutral success rate. Both what a player
// chose and how it went matter. Missing cells carry no implied votes.
function weights(group: Cell[]) {
  const votes = group.reduce((sum, cell) => sum + cell.players, 0);
  const rank = new Map<string | number, number>();
  for (const { players, successes, choice } of group) {
    const frequency = (players + minimum) / (votes + minimum * group.length);
    const success = (successes + minimum / 2) / (players + minimum);
    rank.set(choice, frequency * (0.5 + success));
  }
  return rank;
}

export function fitTelemetry(lines: string): Priors {
  const result: Priors = {};
  const market: [number, number] = [0, 0];
  const session: [number, number] = [0, 0];
  const missions: [Record<string, number>, Record<string, number>] = [{}, {}];
  const combat: Record<number, number> = {};
  for (const group of cells(lines).values()) {
    const { domain, context } = group[0]!;
    if (group.length < 2) throw Error('An aggregate needs at least two alternatives.');
    const rank = weights(group);
    const score = (choice: string | number) => rank.get(choice) ?? 0;
    const contrast = (low: string, high: string) => {
      const sum = score(high) + score(low);
      return Math.max(-1, Math.min(1, (score(high) - score(low)) / sum));
    };
    switch (domain) {
      case 'market':
        market[context] = Math.round(4 * contrast('save', 'buy'));
        result.market = market;
        break;
      case 'failure':
        result.failure = Math.round(6 * contrast('rest', 'retry'));
        break;
      case 'session': {
        const total = score('long') + score('short') + score('regular');
        session[context] = Math.round((score('long') - score('short')) / total);
        result.session = session;
        break;
      }
      case 'mission': {
        const average = [...rank.values()].reduce((a, b) => a + b, 0) / group.length;
        for (const name of names.mission)
          if (rank.has(name))
            missions[context]![name] = Math.max(-4, Math.min(4, Math.round(6 * (score(name) / average - 1))));
        result.missions = missions;
        break;
      }
      case 'combat': {
        const best = group
          .slice()
          .sort((a, b) => score(b.choice) - score(a.choice) || Number(a.choice) - Number(b.choice));
        const winner = best[0]!;
        // Avoid learning a frequent failure or changing the table on near ties.
        if (winner.successes > winner.players / 2 && score(winner.choice) > 1.1 * score(best[1]!.choice)) {
          combat[context] = Number(winner.choice);
          result.combat = combat;
        }
        break;
      }
    }
  }
  return result;
}

function exportTable(table: Priors) {
  return [
    '// Only bounded preferences from tools/stargrim/telemetry.ts.',
    "import type { Priors } from './commandTelemetry.ts';",
    '// prettier-ignore',
    'export const priors: Priors = ' + JSON.stringify(table) + ';',
    '',
  ].join('\n');
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const write = args.at(-1) === '--write';
  if (write) args.pop();
  if (args.length !== 2 || args[0] !== '--input') throw Error('Expected --input aggregates.jsonl [--write].');
  const path = args[1]!;
  const stat = statSync(path);
  if (!stat.isFile() || stat.size > limit) throw Error('Use an aggregate file up to 1 MiB.');
  const table = fitTelemetry(readFileSync(path, 'utf8'));
  if (write)
    writeFileSync(new URL('../../server/accounts/commandTelemetryData.ts', import.meta.url), exportTable(table));
  console.log(JSON.stringify(table, null, 2));
}
