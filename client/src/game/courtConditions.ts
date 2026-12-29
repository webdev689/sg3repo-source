import { factions } from '../../../shared/crew/portrait.ts';
import type { Reported } from '../net/warLink.ts';
import type { CourtPulse } from '../platform/courtPulse.ts';
import { frontTitle, newsWords } from './frontWords.ts';

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => x * x * (3 - 2 * x);
const place = (id: string) =>
  id
    .split('/')
    .reverse()
    .map((part) =>
      part
        .split('-')
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' '),
    )
    .join(' on ');

// The sky and the water follow one clock across visits, even on a quiet front.
// Sample adjacent four-minute weather cells with zero slope at their join.
function weather(clock: number) {
  const day = clock / 1440;
  const night = smooth(clamp(0.5 - Math.cos(day * Math.PI * 2) * 0.78));
  const cell = Math.floor(clock / 240);
  const mix = smooth(clock / 240 - cell);
  function sample(n: number) {
    const value = Math.sin(n * 71.17 + 44.07) * 5311.83;
    return value - Math.floor(value);
  }
  const weatherAt = (offset: number) => (1 - mix) * sample(cell + offset) + mix * sample(cell + offset + 1);
  const rain = smooth(clamp((weatherAt(0) - 0.48) * 2.2));
  const fog = clamp(0.65 * weatherAt(31) ** 2 + 0.27 * rain + night * 0.08);
  const wind = clamp(0.12 + 0.54 * weatherAt(58) + rain * 0.34);
  return { clock, night, rain, fog, wind };
}

/** Public effects are a view of the last verified report. A day-old cable cannot
 * keep a district on alert. A missing service never simulates a victory or a loss. */
export function courtPulse(clock: number, report: Reported | null, mourning = false, decorated = false): CourtPulse {
  const hour = clock / 3600;
  const war = report && hour >= report.hour && hour < report.hour + 2 ? report : null;
  // The campaign stores news newest first, including ties within an hour.
  // Suppress superseded ground reports so a recaptured site no longer
  // announces its own loss or keeps the entire Court on alert.
  const latest = new Set<string>();
  const wires = (war?.news ?? []).filter((n) => {
    if (n.at > hour || hour - n.at >= 12 || latest.has(n.place)) return false;
    latest.add(n.place);
    return true;
  });
  const axis = !!war?.axis && hour < war.axis.until;
  const fronts = (war?.fronts ?? []).filter((front) => front.ends === null || hour < front.ends);
  const refugees = wires.some((n) => n.what === 'took' && n.by === 'Lattice');
  const alert = axis || refugees || fronts.some((front) => front.attacker === 'Lattice' && front.bar >= 0.7);
  const damage = Math.max(
    0,
    ...factions.map((faction) => 1 - Math.min(100, ...(war?.fleets?.[faction].hull ?? [])) / 100),
  );
  const wounded = damage > 0 || refugees || fronts.some((front) => front.bar > 0.6 && front.defender !== null);
  const victory =
    !alert &&
    wires.some(
      (n) => hour - n.at < 4 && (n.what === 'repelled' || (n.what === 'saved' && !!n.by && n.by !== 'Lattice')),
    );
  const wards = factions.map((faction) => {
    const news = wires.reduce(
      (n, report) => n + (report.by === faction ? 1 : report.from === faction ? -1 : 0) * (1 - (hour - report.at) / 12),
      0,
    );
    const pressure = fronts.reduce(
      (n, a) => n + (a.attacker === faction ? a.bar - 0.5 : a.defender === faction ? 0.5 - a.bar : 0),
      0,
    );
    return Math.max(-1, Math.min(1, news + pressure));
  });
  const stories = wires.slice(0, 4).map((n) => newsWords(n, place(n.place)));
  if (axis && war?.axis) stories.unshift('The Axis is over ' + place(war.axis.planet) + '.');
  for (const front of fronts)
    stories.push(
      place(front.region) + '. ' + frontTitle(front, axis && front.region.startsWith(war?.axis?.planet + '/')) + '.',
    );
  return {
    ...weather(clock),
    axis,
    refugees,
    wounded,
    victory,
    alert,
    damage,
    wards,
    decorated,
    mourning,
    bulletin: stories.length ? stories[Math.floor(clock / 45) % stories.length]! : '',
  };
}
