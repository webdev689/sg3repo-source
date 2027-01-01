import { observations, type Observation } from '../../shared/commandSample.ts';
import { challenges, type Connection, type Drill, validDrill } from '../../shared/commanders.ts';
import type { Sent, Sortie } from '../../shared/crew/sortie.ts';
import { crewRow } from '../../shared/crew/starfarer.ts';
import { type Assignment, assignment, battlefield, location, recognition } from './commandEncounter.ts';
import { HOUR } from './limits.ts';

const day = 24 * HOUR;

/** Only anonymized observations about that specific AI pad can affect a public career. */
export interface PilotResult {
  samples?: Observation[];
  regrouped?: boolean;
  drill?: Drill;
  level?: number;
  status: Sent['status'];
  aid: boolean;
  rescued: boolean;
  lastStand: boolean;
  region?: string;
  order?: Assignment;
  primary?: boolean;
}

export function pilotResult(raw: string | null): PilotResult | undefined {
  if (!raw) return;
  let report: unknown;
  try {
    report = JSON.parse(raw);
  } catch {
    return;
  }
  if (!crewRow(report)) return;
  const { level, status, aid, rescued, lastStand } = report;
  if (status !== 'standing' && status !== 'carried' && status !== 'left') return;
  if (typeof aid !== 'boolean' || typeof rescued !== 'boolean' || typeof lastStand !== 'boolean') return;
  const order = assignment(report.order);
  const { region, primary } = report;
  const samples = crewRow(report.payment) && observations(report.payment.samples);
  return {
    ...(order &&
      typeof region === 'string' &&
      location(region) &&
      typeof primary === 'boolean' && { order, region, primary }),
    ...(samples && { samples }),
    ...(crewRow(report.payment) &&
      typeof report.payment.regrouped === 'boolean' &&
      validDrill(report.drill) &&
      report.drill.act === 'regroup' &&
      report.drill.when === 'separated' && { regrouped: report.payment.regrouped }),
    ...(validDrill(report.drill) && { drill: report.drill }),
    status,
    aid,
    rescued,
    lastStand,
    ...(typeof level === 'number' && Number.isInteger(level) && challenges[level] && { level }),
  };
}

interface Moment {
  at: number;
  text: string;
  weight: number;
}

interface Tie {
  history: number;
  memory: string;
  seen: number;
  trust?: number;
  respect?: number;
  resentment?: number;
  episodes?: string;
  bond?: string;
  veterans?: string;
}

// The mission records aid by soldier, including aid during Last Stand or a loan. It cannot tell who was
// at the controls, or whether a failed extraction was avoidable. Never assign blame or infer a death.
export function impression(sortie: Sortie, soldier?: Sent) {
  const { team, primary, at } = sortie;
  const where = sortie.place.slice(0, 58);
  const job = sortie.objective.toLowerCase().slice(0, 28);
  const ours = team.filter((one) => !one.id.startsWith('other-'));
  const helped = ours.some((one) => one.rescued.length);
  const personal = soldier && ours.some((one) => one.rescued.includes(soldier.id));
  const returned = soldier && ours.some((one) => soldier.rescued.includes(one.id));
  const stand = ours.some((one) => one.lastStand);
  const all = team.every((one) => one.status !== 'left');
  const out = ours.some((one) => one.status !== 'left');
  const split = soldier?.status === 'left' && out;
  const hard = (sortie.level ?? 0) >= 3;
  const risk = hard ? 2 : 0;
  const trust = personal ? 16 : helped ? 9 : split ? -9 : all ? 5 : returned ? 3 : -1;
  const respect = (primary ? 3 + risk : -1) + (stand ? 9 : 0) + (helped ? 6 : 0);
  const resentment = personal ? -18 : helped ? -10 : split ? 16 : all ? -6 : 0;
  const result =
    soldier &&
    ({
      ...(sortie.level !== undefined && { level: sortie.level }),
      ...battlefield(sortie),
      status: soldier.status,
      aid: !!soldier.rescued.length,
      rescued: team.some((one) => one.rescued.includes(soldier.id)),
      lastStand: soldier.lastStand,
    } satisfies PilotResult);
  const note = (weight: number, text: string) => ({
    result,
    at,
    text,
    weight,
    trust,
    respect,
    resentment,
    level: sortie.level,
  });
  if (personal && returned) return note(100, 'Our crews saved each other at ' + where + '.');
  if (personal) return note(95, 'Your crew helped my soldier at ' + where + '.');
  if (returned) return note(85, 'My soldier helped yours at ' + where + '.');
  if (split) return note(80, 'My soldier missed extraction at ' + where + '.');
  if (helped) {
    const carried = ours.some((one) =>
      one.rescued.some((id) => team.find((mate) => mate.id === id)?.status === 'carried'),
    );
    return note(
      70,
      (carried ? 'Your crew helped a squadmate at ' : 'Your crew got someone back on their feet at ') + where + '.',
    );
  }
  if (stand) return note(75, 'Your crew held out in Last Stand at ' + where + '.');
  if (soldier?.status === 'carried') return note(65, 'They carried my soldier out of ' + where + '.');
  if (!all) {
    const any = team.some((one) => one.status !== 'left');
    const ending = any ? 'Somebody missed extraction.' : 'Nobody made it out.';
    return note(55, 'That ' + job + ' at ' + where + '. ' + ending);
  }
  if (!primary) return note(35, 'We left the ' + job + ' unfinished at ' + where + '.');
  if (hard) return note(48, challenges[sortie.level!] + ' ' + job + ' at ' + where + '. Everyone came home.');
  if (ours.some((one) => one.downs)) return note(42, 'Your crew went down at ' + where + ' and got out.');
  return note(20, 'We finished the ' + job + ' at ' + where + '. Everyone made it back.');
}

// Scores and the short list of specific events are private to this pair. Raw payment receipts, names
// and the private history never enter a pilot's public profile. Keep the freshest story on the card.
export function connection(tie: Tie | undefined, now: number): Connection | undefined {
  if (!tie?.history || tie.bond === 'blocked') return;
  const age = Math.max(0, (now - tie.seen) / day);
  const fade = (points: number, center: number, days: number) =>
    Math.round(center + (points - center) * Math.max(0, 1 - age / days));
  const moments = JSON.parse(tie.episodes ?? '[]') as Moment[];
  const rank = (note: Moment) => note.weight - Math.max(0, now - note.at) / (day * 5);
  const stories = moments
    .filter((moment) => rank(moment) > 0)
    .sort((a, b) => rank(b) - rank(a) || b.at - a.at)
    .map((note) => note.text);
  if (tie.memory && !stories.includes(tie.memory)) stories.push(tie.memory);
  const familiar = recognition(tie.veterans, tie.seen, now);
  // Keep the strongest incident first when recognising a repeated flight.
  if (familiar?.routine) stories.splice(1, 0, familiar.routine);
  return {
    ...familiar?.result,
    trust: Math.min(100, fade(tie.trust ?? 50, 50, 365) + (familiar?.bonus ?? 0)),
    respect: fade(tie.respect ?? 50, 50, 730),
    resentment: fade(tie.resentment ?? 0, 0, 45),
    episodes: stories.slice(0, 8),
  };
}
