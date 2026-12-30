import { benchLife } from './courtBenches.ts';
import { squareLife } from './courtSquare.ts';
import { factionDetails } from './courtDetail.ts';
import { pairedTracks, postTrack, type Stop } from './courtShift.ts';
import { shopLane } from './marketPlan.ts';
import type { City } from './raumData.ts';

/** All 24 original residents keep their own outfits, voice seeds and spoken lines.
 * Give each one a single place in the city, including during the arrival film. */
export function courtLife(city: City): void {
  const cast = new Map(city.people.map((person) => [person.id, person]));
  const route = (local: number, district: number, ...stops: Stop[]) => {
    const person = cast.get('local-' + local);
    if (person) person.track = postTrack(city, district, stops, 43 + local * 73);
  };

  // Cinder Ward. The press takes stock from the right-hand rack. A fitter works
  // the two ends of the lathe inside the barrier, away from the hot roller bed.
  route(
    0,
    0,
    [3.67, 17.4, 'right', 'read', 'load'],
    [3.34, 30.5, 'right', 'unload', 'glanceRight', 'read'],
    [2.34, 24, 'near', 'glanceLeft'],
  );
  route(
    6,
    0,
    [-6.72, 25.35, 'left', 'work', 'read', 'work'],
    [-6.36, 28, 'left', 'glanceRight'],
    [-6.72, 30.64, 'left', 'work', 'glanceLeft', 'work', 'read'],
  );
  route(
    11,
    0,
    [-3.34, 19.8, 'left', 'read', 'glanceLeft', 'work'],
    [-2.4, 16.4, 'far', 'point', 'read'],
    [-3.34, 13.96, 'left', 'work', 'glanceRight'],
  );
  // The welder checks the return vent, then reseals the left jaw on the
  // original foundry floor. Pass the gantry footing on the furnace side.
  route(
    8,
    0,
    [-6.44, 34.71, 'left', 'work', 'read'],
    [-2.14, 34.95, 'via'],
    [-2.13, 37.16, 'left', 'glanceLeft', 'read'],
    [-2.19, 39.13, 'left', 'work', 'read', 'work'],
    [-2.03, 34.89, 'via'],
  );

  // Slip Exchange. A runner brings a sealed load through the scales.
  // A technician checks the pump before opening the manifold handwheel.
  route(
    1,
    1,
    [2.52, 12.19, 'right', 'read', 'load'],
    [2.26, 14.1, 'via'],
    [5.91, 16.2, 'via'],
    [7.69, 21.82, 'right', 'unload', 'read', 'work'],
    [5.83, 19.44, 'near', 'glanceRight'],
    [5.71, 16.3, 'via'],
    [2.23, 14.41, 'via'],
  );
  route(
    7,
    1,
    [2.55, 30.52, 'right', 'work', 'glanceRight', 'work'],
    [2.37, 32.32, 'far', 'read'],
    [3.76, 33.38, 'far', 'work', 'glanceLeft', 'read', 'work'],
    [2.34, 32.13, 'via'],
  );
  // Carry the sealed water straight into the exchange, past the pump on
  // the left. Check the shed on the empty return trip.
  route(
    4,
    1,
    [-4.54, 13.92, 'left', 'load'],
    [-2.19, 20.91, 'via'],
    [-2.4, 34.02, 'via'],
    [-2.17, 39.57, 'left', 'unload', 'read', 'glanceLeft'],
    [-2.11, 32.55, 'via'],
    [-4.55, 29.52, 'left', 'read', 'glanceRight'],
    [-2.18, 20.84, 'left', 'work'],
  );
  route(
    15,
    1,
    [2.12, 22.19, 'near', 'wave', 'glanceLeft'],
    [3.11, 24.25, 'right', 'read', 'work'],
    [2.05, 28.43, 'far', 'glanceLeft', 'read'],
  );

  // The Terraces. Move harvest crates to the produce bins and tend the
  // lower trays. A grower inspects the orchard before checking the fountain.
  route(
    2,
    2,
    [4.59, 14.68, 'right', 'read', 'load'],
    [2.11, 17.32, 'via'],
    [2.22, 21.27, 'right', 'unload', 'glanceRight'],
    [1.89, 16.91, 'near', 'wave'],
  );
  route(
    14,
    2,
    [-6.12, 11.84, 'left', 'work', 'read', 'work'],
    [-6.1, 16.63, 'left', 'work', 'glanceRight'],
    [-3.56, 17.7, 'far', 'read'],
  );
  route(
    17,
    2,
    [-3.41, 23.12, 'left', 'read', 'work'],
    [-2.06, 26.12, 'via'],
    [-2.14, 29.31, 'left', 'read', 'glanceLeft', 'work'],
    [-2.09, 33.56, 'left', 'glanceRight', 'read'],
    [-1.93, 26.1, 'via'],
  );
  route(
    21,
    2,
    [2.27, 26.06, 'right', 'glanceRight', 'read'],
    [2.25, 28.86, 'via'],
    [2.79, 33.18, 'right', 'glanceLeft'],
    [2.05, 35.61, 'via'],
    [2.21, 39.18, 'right', 'read', 'work', 'glanceLeft'],
    [1.92, 34.82, 'near', 'wave'],
  );

  // Bastion Row. Check the range from its firing marks, inspect both
  // training posts, and relay the tower's signal from outside the keep.
  route(
    3,
    3,
    [-3.81, 15.63, 'left', 'load'],
    [-2.17, 20.97, 'via'],
    [-2.09, 32.74, 'left', 'unload', 'glanceLeft', 'read'],
    [-1.88, 24.31, 'near', 'glanceRight'],
  );
  route(
    23,
    3,
    [-4.72, 22.77, 'left', 'read', 'point'],
    [-4.63, 26.4, 'left', 'glanceLeft', 'read'],
    [-4.64, 30.03, 'left', 'point', 'read', 'glanceRight'],
  );
  route(
    12,
    3,
    [5.81, 24.62, 'near', 'work', 'read'],
    [7.54, 26.32, 'right', 'read', 'work'],
    [5.97, 28.19, 'far', 'work', 'glanceLeft', 'read'],
  );
  route(
    10,
    3,
    [4.63, 32.78, 'right', 'read', 'glanceRight'],
    [2.15, 35.27, 'via'],
    [2.19, 38.91, 'right', 'work', 'read'],
    [2.05, 36.24, 'near', 'point', 'glanceRight', 'wave'],
  );

  // Keep the delivery route across the open north apron, clear of the memorial.
  route(
    5,
    -1,
    [-14.36, -shopLane, 'left', 'load'],
    [-8.41, -4.84, 'via'],
    [-4.08, -5.69, 'via'],
    [4.08, -5.69, 'via'],
    [10.2, -4.85, 'via'],
    [14.42, -shopLane, 'right', 'unload', 'glanceRight', 'read'],
    [8.72, -5.18, 'via'],
    [4.08, -5.76, 'via'],
    [-4.08, -5.76, 'via'],
    [-8.18, -4.95, 'via'],
  );
  route(
    9,
    -1,
    [6.62, 18.79, 'near', 'work', 'read', 'work'],
    [5.51, 22.11, 'far', 'work', 'glanceRight'],
    [3.64, 16.55, 'near', 'read', 'glanceRight'],
  );
  route(
    22,
    -1,
    [-4.83, 22.05, 'far', 'read', 'glanceLeft'],
    [-2.88, 15.91, 'near', 'wave', 'read'],
    [-5.85, 12.38, 'right', 'point', 'glanceRight'],
  );
  // The dispatch clerk passes the bench to check the landing lane through
  // the observation glasses on the southeast promenade.
  route(
    20,
    -1,
    [12.45, 4.68, 'right', 'read', 'wave'],
    [12.45, 7.08, 'via'],
    [20.4, 13, 'right', 'read'],
    [20.32, 15.85, 'via'],
    [22.59, 16.05, 'right', 'glanceLeft', 'idle', 'glanceRight'],
    [11.21, 15.82, 'far', 'read', 'wave'],
    [11.42, 6.55, 'via'],
  );

  const meet = (a: number, b: number, phase: number, left: Stop[], right: Stop[]) => {
    const first = cast.get('local-' + a);
    const second = cast.get('local-' + b);
    if (first && second) [first.track, second.track] = pairedTracks(city, -1, left, right, phase);
  };
  // A resident and a passenger spot a hot-running tug over the north rail.
  // They watch from opposite overlooks before meeting near the lookout.
  meet(
    18,
    19,
    11,
    [
      [-0.86, -13.92, 'right', 'talk', 'glanceLeft', 'listen'],
      [-10.59, -11.32, 'via'],
      [-20.4, -13, 'left', 'point', 'glanceLeft', 'read'],
      [-10.83, -20.46, 'via'],
      [-4.63, -21.89, 'near', 'glanceLeft', 'read', 'idle'],
    ],
    [
      [0.86, -13.92, 'left', 'listen', 'glanceRight', 'talk'],
      [4.59, -21.89, 'near', 'point', 'idle', 'read'],
      [11.32, -19.82, 'via'],
      [20.44, -18.15, 'right', 'glanceRight', 'read'],
      [20.4, -13, 'right', 'glanceLeft'],
      [11.52, -11.47, 'via'],
    ],
  );
  // The baker and the steward discuss the bread before heading their own ways.
  meet(
    13,
    16,
    98,
    [
      [-11.98, 4.09, 'right', 'talk', 'glanceLeft', 'listen'],
      [-11.42, 11.4, 'far', 'wave'],
      [-20.4, 13, 'left', 'glanceRight', 'read', 'idle'],
      [-12.45, 7.12, 'via'],
    ],
    [
      [-10.33, 4.09, 'left', 'listen', 'glanceRight', 'talk'],
      [-5.14, 4.81, 'near', 'read', 'glanceLeft'],
      [-3.74, 11.03, 'far', 'wave', 'read'],
      [-5.32, 6.15, 'via'],
    ],
  );
  if (city.cutData.clips.length) {
    factionDetails(city);
    squareLife(city);
    benchLife(city);
  }
}
