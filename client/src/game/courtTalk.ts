import type { CourtPulse } from '../platform/courtPulse.ts';
import { pair, residentHz, type City, type ResidentFrame } from '../gpu/raumData.ts';

const responses = [
  ['They need the press all night.', 'I’ll bring the next crew in.'],
  ['The pumps are at capacity.', 'Run the bypass. I’ll watch it.'],
  ['We’re short of beds.', 'Clear the seed room. It’s warm.'],
  ['The south line wants another watch.', 'Give them my relief.'],
] as const;

const greetings = [
  'They still talk about your crew here.',
  'Good to see your colours again.',
  'The sentries know your colours.',
  'I know that service ribbon, Commander.',
];

// The second speaker listens through one line and a glance before
// answering. Keep that exchange coherent across a new campaign report.
const exchanges = [
  ['local-13', 'local-16'],
  ['local-18', 'local-19'],
  ['square-fitter', 'square-parts'],
  ['square-relay', 'square-spotter'],
  ...responses.map((_unused, i) => ['detail-' + i + '-runner', 'detail-' + i + '-officer']),
];
export function conversations(city: City) {
  const { talk, glanceLeft, glanceRight } = city.cutData.periods;
  const ticks = (duration = 0) => Math.ceil(duration * residentHz);
  const duration = (2 * ticks(talk) + Math.max(ticks(glanceLeft), ticks(glanceRight))) / residentHz;
  const turns = new Map<string, { start: number; pulse: CourtPulse }>();
  return (frame: ResidentFrame, t: number, pulse: CourtPulse) => {
    if (frame.pose.action !== 'talk') return pulse;
    const id = frame.person.id;
    const opening = exchanges.find((pair) => pair.includes(id))?.[0];
    if (!opening) return pulse;
    const turn = turns.get(opening);
    if (turn && t - turn.start < duration) return turn.pulse;
    if (opening === id) turns.set(opening, { start: t - frame.pose.age, pulse });
    return pulse;
  };
}

/** Keep both ends of each conversation on the authored beat. These lines
 * are local script only. No callsign, player input or network text is read. */
export function reaction(frame: ResidentFrame, pulse: CourtPulse, flyby: boolean, independent: boolean) {
  const { person, pose } = frame;
  const id = person.id;
  if (id.startsWith('detail-')) {
    const ward = Number(id[7]);
    if (pose.action === 'salute' && pulse.decorated) return greetings[ward];
    if (pose.action === 'talk' && (pulse.alert || (pulse.wards[ward] ?? 0) < -0.2))
      return responses[ward]?.[id.endsWith('runner') ? 0 : 1];
    if (pose.action === 'idle' && id.endsWith('patrol') && pulse.alert) pose.action = 'read';
  }
  if (id.startsWith('local-') || id.startsWith('square-')) {
    // Idle frames at a bend are shorter than a gesture. Keep the planted
    // feet and use only the authored glance or wrist check at the stop.
    if (independent && (pose.action === 'glanceRight' || pose.action === 'read')) {
      if (pulse.rain > 0.65) pose.action = 'glanceLeft';
      else if (flyby && Math.abs(pose.z) < 24) pose.action = id === 'local-9' ? 'point' : 'glanceRight';
      else if (pulse.victory && Math.abs(pose.z) < 24) pose.action = 'wave';
      else if (pulse.alert) pose.action = 'read';
    }
  }
  if (pose.action !== 'talk') return;
  switch (id) {
    case 'local-13':
      if (pulse.refugees) return 'How many more are coming in?';
      if (pulse.victory) return 'We can spare a loaf tonight.';
      if (pulse.night > 0.7) return 'Keep the oven going?';
      break;
    case 'local-16':
      if (pulse.refugees) return 'Two shuttles. Slice it thinner.';
      if (pulse.victory) return 'Take it down to the gate.';
      if (pulse.night > 0.7) return 'Yes. The late watch is hungry.';
      break;
    case 'local-18':
      if (pulse.axis) return 'The Axis again. How close?';
      if (pulse.damage > 0) return 'Look at the state of that hull.';
      if (pulse.fog > 0.45) return 'Can you see the lights?';
      break;
    case 'local-19':
      if (pulse.axis) return 'Close enough. Get inside.';
      if (pulse.damage > 0) return 'At least they got her back.';
      if (pulse.fog > 0.45) return 'Just the high ones. Stay by the rail.';
      break;
    case 'square-medic':
      if (pulse.wounded) return 'Another stretcher to the west pad.';
      break;
    case 'square-fitter':
      if (pulse.rain > 0.42) return 'Did you seal the junction?';
      break;
    case 'square-parts':
      if (pulse.rain > 0.42) return 'Yes. The water’s coming from below.';
      break;
    case 'square-relay':
      if (pulse.alert) return 'Where do you want the next watch?';
      break;
    case 'square-spotter':
      if (pulse.alert) return 'North entrance. Keep the pad clear.';
      break;
  }
  return;
}

export function flights(city: City) {
  const paths = city.parts.filter(
    (part) =>
      part.id.startsWith('Flight / ') && part.track.some(([x, y, z]) => y > 12 && y < 56 && x * x + z * z < 28 * 28),
  );
  return (time: number) =>
    paths.some((part) => {
      const [[x, y, z]] = pair(part.track, time * 10);
      return y > 12 && y < 56 && Math.hypot(x, z) < 28;
    });
}
