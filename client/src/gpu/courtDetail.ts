import type { City, Person } from './raumData.ts';
import { pairedTracks, postTrack, type Stop } from './courtShift.ts';

interface Duty {
  gate: number;
  hall: number;
  patrol: Stop[];
  rounds: Stop[];
  report: string;
  reply: string;
}

// Coordinates are in each workshop's own street frame. Keep the two uniforms
// at the hall on the opposite side from the machine operator or delivery lane.
const duties: Duty[] = [
  {
    gate: -2.05,
    hall: 2.08,
    patrol: [
      [2.04, 5.33, 'near', 'glanceRight', 'idle'],
      [2.1, 9.49, 'via'],
      [4.1, 11.48, 'right', 'read', 'glanceLeft'],
      [2.17, 13.01, 'via'],
      [2.02, 16.07, 'right', 'wave', 'idle'],
      [1.89, 10.47, 'near', 'read'],
    ],
    rounds: [
      [1.91, 35.03, 'via'],
      [4.59, 35.02, 'via'],
      [5.13, 36.93, 'far', 'read', 'glanceLeft'],
      [4.64, 35.13, 'via'],
      [2.27, 34.94, 'via'],
      [2.81, 32.65, 'near', 'idle', 'read'],
      [1.89, 35.12, 'via'],
    ],
    report: 'The second press is running hot.',
    reply: 'Let it cool. I’ll tell Kade.',
  },
  {
    gate: 2.07,
    hall: 2.05,
    patrol: [
      [-2.07, 3.92, 'near', 'idle', 'glanceLeft'],
      [-1.84, 9.53, 'via'],
      [-3.91, 11.64, 'left', 'read', 'glanceRight'],
      [-2.02, 12.86, 'via'],
      [-1.72, 16.3, 'far', 'wave', 'read'],
      [-1.92, 11.15, 'near', 'glanceLeft'],
    ],
    rounds: [
      [1.8, 35.02, 'near', 'glanceRight', 'read'],
      [1.68, 34.57, 'left', 'idle'],
      [2.17, 36.13, 'right', 'read', 'glanceRight'],
    ],
    report: 'They’ve sealed the intake.',
    reply: 'Good. Open the return line.',
  },
  {
    gate: 2.1,
    hall: -2.09,
    patrol: [
      [-2.1, 6.22, 'near', 'read', 'glanceRight'],
      [-2.05, 9.57, 'via'],
      [-3.67, 11.04, 'left', 'wave', 'idle'],
      [-1.74, 14.36, 'via'],
      [-1.68, 18.82, 'left', 'read', 'glanceRight'],
      [-1.93, 12.08, 'near', 'glanceRight'],
    ],
    rounds: [
      [-1.79, 35.38, 'left', 'glanceLeft'],
      [-3.61, 35.13, 'via'],
      [-4.19, 34.56, 'near', 'read', 'glanceRight'],
      [-4.03, 35.22, 'via'],
      [-1.9, 35.44, 'via'],
    ],
    report: 'The lower trays took root.',
    reply: 'Save two flats for the nursery.',
  },
  {
    gate: -2.09,
    hall: -2.08,
    patrol: [
      [2.07, 4.94, 'near', 'glanceLeft', 'idle'],
      [2.16, 11.32, 'right', 'read'],
      [2.12, 18.1, 'left', 'glanceLeft'],
      [1.84, 21.93, 'via'],
      [3.77, 23.4, 'right', 'wave'],
      [3.46, 29.58, 'left', 'read', 'idle'],
      [1.9, 28.39, 'via'],
      [1.84, 17.14, 'near', 'glanceRight'],
    ],
    rounds: [
      [-1.88, 35.56, 'via'],
      [-4.73, 35.6, 'near', 'read'],
      [-6.75, 34.9, 'left', 'idle', 'glanceLeft'],
      [-4.32, 35.02, 'via'],
      [-1.75, 35.4, 'near', 'glanceRight'],
    ],
    report: 'South tower’s got the watch.',
    reply: 'Send the last pair in for chow.',
  },
];

// The city atlas already carries four complete uniform sets in faction order.
// The original envoy occupies 0–3. No uniform here borrows a civilian's work clip.
export function factionDetails(city: City) {
  for (const [index, duty] of duties.entries()) {
    const phase = 37 + index * 61;
    const post = (job: string, uniform: number, track: Person['track'], line?: string) => {
      const id = 'detail-' + index + '-' + job;
      city.people.push({ id, outfit: uniform + index, name: id, role: job, lines: line ? [line] : [], track });
    };
    const gate = duty.gate;
    post(
      'gate',
      36,
      postTrack(
        city,
        index,
        [[gate, 1.36, 'near', 'idle', 'glanceLeft', 'read', 'idle', 'glanceRight', 'idle']],
        phase,
      ),
    );
    post('patrol', 44, postTrack(city, index, duty.patrol, phase + 19));
    // The duty officer stays at the counter while a runner brings reports
    // back from the floor. Face each other until both have finished speaking.
    const x = duty.hall;
    const [officer, runner] = pairedTracks(
      city,
      index,
      [
        [
          Math.sign(x) * 1.7,
          39.66,
          'near',
          'listen',
          'glanceRight',
          'talk',
          'read',
          'idle',
          'glanceLeft',
          'read',
          'idle',
        ],
      ],
      [[x, 37.81, 'far', 'talk', 'glanceLeft', 'listen'], ...duty.rounds],
      phase + 7,
    );
    post('officer', 4, officer, duty.reply);
    post('runner', 40, runner, duty.report);
  }
}
