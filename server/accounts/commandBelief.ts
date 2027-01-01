// The map is common. The account of how a fight went belongs to a particular crew.
import { PLANETS } from '../../shared/war/galaxy.ts';
import { fieldWon } from './commandExperience.ts';
import type { RecordOfService } from './commandPopulation.ts';
import { rating } from './commandTemper.ts';

export interface Belief {
  site: string;
  last: number;
  wins: number;
  losses: number;
  report?: { source: number; won: boolean; at: number };
  conflict: boolean;
  confidence: number;
  outlook: 'favorable' | 'dangerous' | 'uncertain';
  weight: number;
}

export function credibility(record: RecordOfService, source: number, hour: number) {
  const tie = record.temper?.peers.find((peer) => peer.id === source && peer.at <= hour);
  if (!tie) return 40;
  const mentor = record.campaign?.mentor === source;
  return rating(tie.trust * 0.55 + tie.respect * 0.3 + tie.affinity * 0.15 - tie.resentment + (mentor ? 8 : 0));
}

function world(place: string) {
  const split = place.indexOf('/');
  return split < 0 ? place : place.slice(0, split);
}

// A squad debrief, the wing ledger and a veteran's memory can all describe the same
// incident. Count one impression per watch per planet. More detail wins a tie.
// If two rooms returned during one hour, take the conservative, single-sample estimate.
export function belief(record: RecordOfService, hour: number, region?: string): Belief | undefined {
  const person = record.temper;
  if (!person) return;
  const selected = region === undefined ? undefined : world(region);
  let site = '';
  let latest = -Infinity;
  const visits: { site: string; at: number; won: boolean }[] = [];
  const remember = (place: string, tick: number, won: boolean, hearsay = false) => {
    const planet = world(place);
    if (selected !== undefined && selected !== planet) return;
    if (tick > hour || hour - tick >= (hearsay ? 72 : 24 * 14) || !PLANETS.has(planet)) return;
    if (tick > latest) {
      site = planet;
      latest = tick;
    }
    if (hearsay || visits.some((entry) => entry.site === planet && entry.at === tick)) return;
    visits.push({ site: planet, at: tick, won });
  };
  for (const [tick, place, , , flags] of person.field?.past ?? []) remember(place, tick, fieldWon(flags));
  const last = record.campaign?.last;
  if (last) remember(last[1], last[0], last[2]);
  for (const event of person.stories) {
    if (event.site && (event.kind === 'won' || event.kind === 'lost'))
      remember(event.site, event.at, event.kind === 'won');
  }
  const rumor = person.heard;
  const story = rumor?.story;
  const report =
    rumor && story?.site && (story.kind === 'won' || story.kind === 'lost') && story.at <= hour && hour - story.at < 72
      ? { source: rumor.source, won: story.kind === 'won', at: story.at }
      : undefined;
  if (report && story?.site) remember(story.site, report.at, report.won, true);
  if (!site) return;
  let wins = 0;
  let losses = 0;
  let balance = 0;
  let total = 0;
  for (const visit of visits) {
    if (visit.site !== site) continue;
    if (visit.won) wins++;
    else losses++;
    const weight = 2 ** (-(hour - visit.at) / (24 * 3));
    total += weight;
    balance += visit.won ? weight : -weight;
  }
  // Only the source's own account can enter the calculation. Repeated radio
  // messages neither refresh the incident nor become independent witnesses.
  const heard = report && story?.site && world(story.site) === site ? report : undefined;
  if (heard && !visits.some((entry) => entry.site === site && entry.at === heard.at)) {
    const weight = 0.65 * (1 - (hour - heard.at) / 72) * (credibility(record, heard.source, hour) / 100);
    balance += heard.won ? weight : -weight;
    total += weight;
  }
  const conflict = !!((wins && losses) || (heard && (heard.won ? losses : wins)));
  const confidence = rating(((100 * Math.abs(balance)) / (1 + total)) * (conflict ? 0.8 : 1));
  const outlook = confidence < 12 ? 'uncertain' : balance > 0 ? 'favorable' : 'dangerous';
  const weight = outlook === 'uncertain' ? 0 : Math.sign(balance) * Math.round(confidence * 0.08);
  return { site, last: latest, wins, losses, ...(heard && { report: heard }), conflict, confidence, outlook, weight };
}
