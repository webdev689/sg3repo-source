import { pairedTracks, postTrack, type Stop } from './courtShift.ts';
import type { City, Person } from './raumData.ts';

/** The concourse draws from the original worker wardrobe. The eight additional
 * residents have their own routes and voices, separate from the counter staff. */
export function squareLife(city: City): void {
  const add = (job: string, outfit: number, track: Person['track'], line?: string) => {
    const id = 'square-' + job;
    city.people.push({ id, name: id, role: job, outfit, track, lines: line ? [line] : [] });
  };
  const loop = (phase: number, ...stops: Stop[]) => postTrack(city, -1, stops, phase);

  // The fitter checks the memorial drive while the runner collects parts.
  // They meet on the eastern side of the memorial walk once per trip.
  // Market customers stop at the inner ends, clear of both counter sightlines.
  const [fitter, runner] = pairedTracks(
    city,
    -1,
    [
      [2.07, 6.51, 'right', 'talk', 'glanceLeft', 'listen'],
      [1.52, 3.91, 'near', 'work', 'read', 'work'],
      [0, 4.91, 'via'],
      [-1.42, 4.54, 'near', 'glanceRight', 'read'],
      [-1.53, 3.92, 'near', 'work', 'glanceLeft', 'work'],
      [-0.19, 5.08, 'via'],
      [1.52, 4.81, 'near', 'point', 'read'],
      [2.08, 3.67, 'near', 'work', 'glanceRight'],
    ],
    [
      [3.81, 6.51, 'left', 'listen', 'glanceRight', 'talk'],
      [5.72, 4.18, 'via'],
      [11.07, 3.72, 'via'],
      [14.84, -0.95, 'right', 'wave', 'read', 'load'],
      [11.62, 3.07, 'via'],
      [5.58, 3.47, 'via'],
      [3.75, 5.44, 'left', 'unload', 'read'],
    ],
    179,
  );
  add('fitter', 11, fitter, 'Did they have any short bolts?');
  add('parts', 8, runner, 'I took these off a spare mount.');

  // Leave the sightline from Arrivals open between crossings.
  add(
    'gardener',
    16,
    loop(
      141,
      [-2.12, 8.16, 'left', 'glanceRight', 'read'],
      [0.91, 9.65, 'via'],
      [5.49, 8.67, 'right', 'work', 'read'],
      [5.34, 10.67, 'via'],
      [8.47, 10.42, 'near', 'work', 'glanceRight', 'work'],
      [6.72, 12.66, 'via'],
      [-1.82, 12.14, 'left', 'wave'],
    ),
  );

  // The medic picks up supplies on the way back from the Black Market.
  add(
    'medic',
    14,
    loop(
      152,
      [-14.81, 0.94, 'left', 'wave', 'talk', 'read'],
      [-12.71, 0.87, 'via'],
      [-11.43, -1.35, 'near', 'glanceLeft'],
      [-13.28, -0.83, 'via'],
      [-14.86, -0.93, 'left', 'read', 'glanceRight'],
      [-14.01, -0.12, 'via'],
    ),
    'Two packs for the night shift, please.',
  );

  // Bring a tray from one nursery bed to the next and return empty.
  add(
    'courier',
    10,
    loop(
      161,
      [-5.53, -8.23, 'left', 'read', 'load'],
      [-2.68, -7.43, 'via'],
      [5.46, -8.3, 'right', 'unload', 'glanceLeft'],
      [4.37, -10.06, 'near', 'wave'],
      [-4.35, -9.78, 'via'],
    ),
  );

  // The relay team count the flashes from the incoming ships. One checks
  // the western rail while the other tends the signal by the arrival pad.
  const [spotter, operator] = pairedTracks(
    city,
    -1,
    [
      [-10.65, 16.36, 'right', 'listen', 'glanceRight', 'talk'],
      [-15.66, 15.06, 'via'],
      [-20.11, 16.87, 'left', 'point', 'read'],
      [-18.58, 19.32, 'far', 'glanceRight', 'wave'],
      [-14.12, 18.11, 'via'],
    ],
    [
      [-8.93, 16.36, 'left', 'talk', 'glanceLeft', 'listen'],
      [-7.9, 17.28, 'right', 'work', 'glanceLeft', 'work'],
      [-8.45, 19.01, 'near', 'read'],
      [-9.26, 21.92, 'right', 'glanceRight', 'point', 'read'],
      [-8.35, 19.55, 'via'],
    ],
    89,
  );
  add('spotter', 31, spotter, 'Three flashes. She made it.');
  add('relay', 24, operator, 'Did you catch her signal?');

  // Log the fittings on the way to the eastern flower beds.
  add(
    'inspector',
    25,
    loop(
      135,
      [10.76, -7.88, 'left', 'work', 'glanceLeft'],
      [15.23, -8.84, 'near', 'point', 'read'],
      [20.44, -9.68, 'right', 'glanceRight', 'work'],
      [20.36, -7.23, 'right', 'read', 'work'],
      [15.81, -7.28, 'via'],
    ),
  );

  // The spotter stays on the starboard wing. Their partner checks the
  // approach under the tram line, then returns with the next arrival.
  if (city.parts.some((part) => part.id === 'North lookout')) {
    // The two maintenance runs leave the middle of the span open. One checks
    // the lamps under the tram while a porter delivers a replacement fitting.
    add(
      'lamplighter',
      26,
      loop(
        109,
        [-1.71, -27.19, 'left', 'work', 'read'],
        [-1.53, -35.35, 'near', 'glanceLeft'],
        [-1.72, -38.8, 'left', 'read', 'work', 'work'],
        [-1.68, -44.07, 'left', 'point', 'glanceRight'],
        [-1.78, -56.2, 'left', 'work', 'glanceLeft', 'read'],
        [-1.49, -45.44, 'via'],
      ),
    );
    add(
      'delivery',
      21,
      loop(
        57,
        [1.84, -26.41, 'right', 'read', 'load'],
        [1.48, -32.23, 'via'],
        [1.8, -38.8, 'right', 'unload', 'work', 'glanceRight'],
        [1.56, -42.85, 'near', 'glanceLeft', 'read'],
        [1.51, -34.13, 'via'],
      ),
    );
    const [observer, signal] = pairedTracks(
      city,
      -1,
      [
        [7.89, -77.07, 'left', 'talk', 'glanceLeft', 'listen'],
        [8.17, -81.98, 'near', 'point', 'idle', 'read', 'glanceRight', 'idle'],
        [5.28, -82.15, 'near', 'read', 'idle', 'glanceLeft', 'point', 'idle'],
        [8.11, -81.57, 'right', 'glanceRight', 'read', 'idle'],
      ],
      [
        [6.18, -77.07, 'right', 'listen', 'glanceRight', 'talk'],
        [1.63, -75.74, 'via'],
        [1.58, -66.78, 'right', 'read', 'glanceLeft'],
        [1.65, -53.82, 'right', 'work', 'read', 'glanceRight'],
        [1.63, -75.39, 'via'],
      ],
      44,
    );
    add('observer', 19, observer, 'See her? Just under the clouds.');
    add('signal', 30, signal, 'Aye. I’ve got her light.');
  }
}
