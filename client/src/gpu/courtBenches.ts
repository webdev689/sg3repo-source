import { postTrack, type Stop } from './courtShift.ts';
import type { City } from './raumData.ts';

// Heights come from the top slats of the published Gardens mesh and the
// promenade seats, and the upper face of the orchard's stone rim.
const garden = 0.4955;
const promenade = 0.4685;
const orchard = 0.56;

/** Each seat stop is the point on the pavement where the boots stay planted
 * through both transitions. A walker completes the return turn before sitting. */
export function benchLife(city: City): void {
  if (!city.parts.some((part) => part.id === 'Gardens')) return;
  function rest(place: string, outfit: number, height: number, phase: number, ...stops: Stop[]) {
    const id = 'bench-' + place;
    const track = postTrack(city, -1, stops, phase);
    city.people.push({ id, name: id, role: '', outfit, seat: { height }, lines: [], track });
  }

  const left = ['sitLeft', 'sit'] as const;
  const right = ['sitRight', 'sit'] as const;
  const read = ['sitRead', 'sit'] as const;

  // Feet stay forward of the slats. Stagger the two passengers' breaks so
  // one keeps their place while the other stretches by the southwest planter.
  rest('passenger', 26, garden, 75, [
    -6.32,
    7.47,
    'right',
    'sitDown',
    'sit',
    'sitRead',
    ...left,
    'sitRight',
    ...read,
    'getUp',
    'idle',
    'glanceLeft',
  ]);
  rest('porter', 20, garden, 176, [
    -6.32,
    8.68,
    'right',
    'sitDown',
    ...read,
    ...right,
    'sitRead',
    ...left,
    'getUp',
    'glanceRight',
    'idle',
  ]);

  // The archivist and the grower alternate a second, longer cycle. The
  // archivist faces the market, clear of the north freight lane.
  rest('archive', 28, garden, 86, [
    -7.49,
    -6.32,
    'far',
    'sitDown',
    'sitLeft',
    'sitRead',
    ...read,
    ...right,
    ...read,
    'sitLeft',
    'getUp',
    'read',
    'glanceLeft',
  ]);

  // Take the end by the armrest on each promenade. The existing pedestrians
  // stop at the middle of these benches to look out over the rail.
  rest('east', 29, promenade, 182, [
    21.25,
    12.28,
    'left',
    'sitDown',
    'sit',
    'sitRight',
    'sitRead',
    ...read,
    'sitLeft',
    ...read,
    'getUp',
    'glanceRight',
    'idle',
  ]);
  rest(
    'west',
    12,
    promenade,
    193,
    [-21.25, -12.28, 'right', 'sitDown', 'sit', ...read, ...left, ...read, ...right, ...read, 'getUp'],
    [-21.18, -11.23, 'via'],
    [-21.69, -10.84, 'far', 'glanceLeft', 'read'],
    [-21.1, -11.25, 'via'],
  );

  // Step from the shaded lip of the Terraces orchard to the fountain.
  rest(
    'fountain',
    9,
    orchard,
    75,
    [
      -20.63,
      55.56,
      'near',
      'sitDown',
      'sit',
      'sit',
      'sitLeft',
      ...read,
      'sit',
      'sitRight',
      ...read,
      'sitRead',
      ...left,
      'getUp',
    ],
    [-21.05, 52.68, 'near', 'glanceRight', 'idle'],
  );
}
