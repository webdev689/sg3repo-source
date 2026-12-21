import { courtTan } from '../gpu/courtFigures.ts';
import type { Person } from '../gpu/raumData.ts';
import { lens, type View } from '../gpu/raumPath.ts';

/** Frame the speaking sprite at its real desk. The first track pose faces the
 * approach. Later turns are head gestures and must never move the camera. */
export function envoyView(person: Person, aspect: number): View {
  const [x, z, heading] = person.track[0]!;
  const portrait = aspect < 1;
  const eyeHeight = 1.58;
  // Measure the frame in metres at the speaker's eyes. Fit the shoulders
  // between the edges of the left column, even on square tablet layouts.
  const height = portrait ? 2.32 : Math.max(1.08, 2.04 / aspect);
  const left = portrait ? 0 : 0.265 * height * aspect;
  const above = portrait ? 0.4 * height : 0.435 * height - 0.16;
  const distance = Math.max(2.18, 2 * left);
  const turn = Math.asin(left / distance);
  const forward = distance * Math.cos(turn);
  const pitch = -Math.asin(above / forward);
  const depth = forward * Math.cos(pitch);
  const view = lens(
    [x + distance * Math.sin(heading), eyeHeight, z + distance * Math.cos(heading)],
    turn - heading,
    pitch,
    0,
    Math.PI / 2,
  );
  // A 90-degree lens gives the renderer's vertical expansion on narrow screens.
  view.fov = 2 * Math.atan(height / (2 * depth * courtTan(view, aspect)));
  return view;
}
