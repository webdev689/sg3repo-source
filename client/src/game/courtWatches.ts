// Timed duties run alongside the permanent cast. Each person keeps a single
// native track and voice. Arrivals share a transfer clock with the whole party.
import type { CourtPulse } from '../platform/courtPulse.ts';
import { pairedTracks, postTrack, type Stop } from '../gpu/courtShift.ts';
import { resident, residentHz, type City, type Person, type ResidentFrame } from '../gpu/raumData.ts';
import { fade } from '../gpu/raumPath.ts';
import { courtResident } from './courtResidents.ts';

type Crew = { person: Person; injury?: boolean };
interface Journey {
  crew: Crew[];
  call: (pulse: CourtPulse) => boolean;
  next: number;
  start: number | null;
  duration: number;
  rest: number;
}
function walker(id: string, outfit: number, track: Person['track'], line = '') {
  return courtResident({ id: 'watch-' + id, name: id, role: '', outfit, track, lines: line ? [line] : [] });
}

/** Crossings and shift relief. Keep the pads for the parties that transfer.
 * The two long routes run even on a quiet front, between opposite districts. */
function workday(city: City) {
  const people: Person[] = [];
  const add = (name: string, suit: number, stops: Stop[], phase: number, line = '') => {
    people.push(walker(name, suit, postTrack(city, -1, stops, phase), line));
  };
  for (const [index, side] of ([-1, 1] as const).entries()) {
    const post = 37.7 * side;
    const lane = (side === 1 ? 14.1 : 14.65) * side;
    add(
      'relief-' + index,
      11 + index,
      [
        [-15.04, post, 'left', 'work', 'idle', 'read', 'work', 'wave'],
        [-15.04, side * 23, 'via'],
        [-11.61, lane, 'via'],
        [11.93, lane, 'via'],
        [15.05, side * 23, 'via'],
        [15.05, post, 'right', 'wave', 'read', 'work', 'idle', 'work', 'idle'],
        [15.05, side * 23, 'via'],
        [11.93, lane + side * 0.91, 'via'],
        [-11.61, lane + side * 0.91, 'via'],
        [-15.04, side * 23, 'via'],
      ],
      236 + index * 341,
    );
  }
  // Leave the handrails, telescope, all player seats and the centre through
  // lane free. The two workers meet at the galley before returning to duty.
  if (city.parts.some((part) => part.id === 'Watch Mess and east gallery')) {
    const [first, second] = pairedTracks(
      city,
      -1,
      [
        [-22.65, -76.1, 'right', 'talk', 'glanceRight', 'listen'],
        [-23.84, -75.87, 'far', 'work', 'read', 'idle', 'idle', 'glanceLeft'],
        [-23.72, -77.65, 'right', 'glanceLeft', 'read'],
        [-16.4, -77.23, 'via'],
        [-6.95, -77.23, 'via'],
        [-0.52, -75.21, 'via'],
        [-0.52, -57, 'left', 'read', 'work', 'idle', 'work'],
        [-0.52, -75.21, 'via'],
        [-7.11, -77.23, 'via'],
        [-16.4, -77.23, 'via'],
        [-22.65, -77.23, 'via'],
      ],
      [
        [-21.03, -76.1, 'left', 'listen', 'glanceLeft', 'talk'],
        [-19.49, -75.92, 'far', 'work', 'idle', 'read', 'idle'],
        [-16.4, -76.18, 'via'],
        [-7.2, -76.18, 'via'],
        [0.52, -74.74, 'via'],
        [0.52, -40.8, 'right', 'read', 'work', 'work'],
        [0.52, -74.74, 'via'],
        [-7.2, -76.18, 'via'],
        [-16.4, -76.18, 'via'],
      ],
      20,
    );
    people.push(
      walker('galley', 21, first, 'Any stew left for the late shift?'),
      walker('break', 24, second, 'I put a bowl aside for you.'),
    );
  }
  return people;
}

function journeys(city: City) {
  const trips: Journey[] = [];
  const run = (crew: Crew[], call: Journey['call'], next: number, rest: number) => {
    trips.push({ crew, call, next, start: null, duration: crew[0]!.person.track.length / residentHz, rest });
  };
  const solo = (name: string, suit: number, line: string, ...stops: Stop[]) => ({
    person: walker(name, suit, postTrack(city, -1, stops, 0), line),
  });

  // Field casualties leave the side pad in pairs. Both wait for the medic
  // before moving, with the shorter journey held at its endpoint.
  const [hurt, medic] = pairedTracks(
    city,
    -1,
    [
      [-7.25, 0, 'left', 'talk', 'glanceLeft', 'listen'],
      [-10.81, 3.74, 'via'],
      [-12.11, 5.58, 'left', 'read', 'idle', 'idle', 'read', 'idle'],
      [-10.81, 3.74, 'via'],
    ],
    [
      [-8.82, 0, 'right', 'listen', 'glanceRight', 'talk'],
      [-11.12, 1.98, 'via'],
      [-12.26, 3.42, 'far', 'work', 'read', 'work', 'work', 'idle'],
      [-11.12, 1.98, 'via'],
    ],
    0,
  );
  run(
    [
      { person: walker('casualty', 45, hurt, 'Easy. It’s my left leg.'), injury: true },
      { person: walker('orderly', 16, medic, 'Lean on me. Short steps.') },
    ],
    (pulse) => pulse.wounded,
    0,
    28,
  );

  // Families keep their cases until they have a berth. Return by the same
  // pad after the signal officer points them to the next transfer.
  const [family, clerk] = pairedTracks(
    city,
    -1,
    [
      [7.21, 0, 'right', 'talk', 'glanceLeft', 'listen', 'load'],
      [9.34, 3.03, 'via'],
      [10.62, 5.64, 'right', 'unload', 'read', 'glanceRight', 'idle', 'load'],
      [9.43, 3.48, 'via'],
      [7.21, 0, 'right', 'unload'],
    ],
    [
      [8.82, 0, 'left', 'listen', 'glanceRight', 'talk', 'read'],
      [11.22, 2.46, 'via'],
      [12.11, 5.64, 'left', 'read', 'point', 'read', 'idle', 'glanceLeft'],
      [11.23, 2.82, 'via'],
    ],
    0,
  );
  run(
    [
      { person: walker('evacuee', 9, family, 'Is our block still there?') },
      { person: walker('berths', 23, clerk, 'We can get you a bed tonight.') },
    ],
    (pulse) => pulse.refugees,
    2.7,
    36,
  );

  // Send the relief watch to both gates as the court lights come on or
  // go out. During an alert the detail keeps rotating all day and night.
  for (const side of [-1, 1] as const) {
    run(
      [
        solo(
          side < 0 ? 'picket-west' : 'picket-east',
          side < 0 ? 36 : 37,
          'Your relief is here. Go get some sleep.',
          [side * 0.72, -22, 'far', 'read', 'salute'],
          [side * 4.53, -19.75, 'via'],
          [side * 11.25, -19.55, 'via'],
          [side * 14.85, -22.25, 'far', 'talk', 'read', 'glanceRight', 'idle', 'glanceLeft', 'idle'],
          [side * 11.25, -19.55, 'via'],
          [side * 4.53, -19.75, 'via'],
        ),
      ],
      (pulse) => pulse.alert || (pulse.night > 0.38 && pulse.night < 0.62),
      5,
      21,
    );
  }
  // A quiet visit by one returning soldier happens even without losses.
  // On a personal loss the soldier stands beside the east terminal, clear of its approach.
  run(
    [
      solo(
        'honour',
        47,
        'I’ll take the first watch.',
        [8, 0, 'left', 'read'],
        [5.95, -1.54, 'left', 'salute', 'idle', 'idle', 'read', 'talk', 'idle', 'idle', 'salute'],
      ),
    ],
    (pulse) => pulse.mourning,
    8,
    42,
  );
  run(
    [
      solo(
        'shore-leave',
        42,
        'Save me a seat by the window.',
        [-8, 0, 'right', 'wave', 'talk'],
        [-6.36, -2.12, 'via'],
        [-4.65, -5.74, 'near', 'read', 'wave', 'glanceRight', 'idle', 'salute'],
        [-6.36, -2.12, 'via'],
      ),
    ],
    () => true,
    6,
    45,
  );
  return trips;
}

export class CourtWatches {
  private readonly visits: Journey[];
  private readonly commuters: Person[];
  private epoch: number | undefined;
  private shift = 0;
  constructor(city: City) {
    const ready = city.cutData.clips.length >= 48 && !!city.cutData.periods.walk;
    this.visits = ready ? journeys(city) : [];
    this.commuters = ready ? workday(city) : [];
  }

  /** Start and end only at a real transfer point. A campaign refresh never
   * removes a walker in the street. Two parties cannot occupy the same pad. */
  follow(frames: ResidentFrame[], t: number, pulse: CourtPulse) {
    if (this.epoch === undefined) {
      this.epoch = t;
      this.shift = pulse.clock % 720;
    }
    const time = t - this.epoch;
    for (const person of this.commuters) {
      const pose = resident(person, time + this.shift);
      frames.push({ person, pose, trackTime: time + this.shift });
    }
    const beam = 1.55;
    for (const visit of this.visits) {
      if (visit.start !== null && time - visit.start >= visit.duration + 2 * beam) {
        visit.start = null;
        visit.next = time + visit.rest;
      }
      if (visit.start !== null || time < visit.next || !visit.call(pulse)) continue;
      const x = visit.crew[0]!.person.track[0]![0];
      const pad = Math.round(x / 8);
      if (
        this.visits.some(
          (other) =>
            other.start !== null &&
            Math.round(other.crew[0]!.person.track[0]![0] / 8) === pad &&
            Math.abs(x - other.crew[0]!.person.track[0]![0]) < 1.3,
        )
      )
        continue;
      visit.start = time;
    }
    for (const { crew, start, duration } of this.visits) {
      if (start === null) continue;
      const age = time - start;
      const transfer = fade(0, beam, Math.min(age, duration + 2 * beam - age));
      const elapsed = age < beam || age >= duration + beam ? 0 : age - beam;
      for (const { person, injury } of crew) {
        const pose = resident(person, elapsed);
        if (transfer < 1) {
          pose.action = 'idle';
          pose.age = 0;
        }
        const report = person.id.startsWith('watch-picket-') && pose.action === 'talk' && pulse.alert;
        frames.push({
          person,
          pose,
          trackTime: elapsed,
          ...(report && {
            remark: pulse.wounded ? 'Keep a lane open for the medics.' : 'Double the watch on this gate.',
          }),
          ...(injury && { wounded: true }),
          ...(transfer < 1 && { transfer }),
        });
      }
    }
  }
}
