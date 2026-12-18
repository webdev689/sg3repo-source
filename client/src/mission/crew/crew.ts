// ChatGPT's crew for The Hollow Orbit: the recruit's and the officer's pictures, painted pixel for pixel as its crew
// module paints them, on 2D canvases the game's thread can hold. Every clock takes seconds and samples at 16 Hz.

import { load } from './atlas.ts';
import { body } from './body.ts';
import { portrait } from './head.ts';
import { commander, defaults, options } from './look.ts';
import { meet } from './meet.ts';

/** The crew: the look's `options` and `defaults` a profile is saved with, the officer's look, the comms
 *  `portrait`, the standing `body`, the officer's meeting close-up, and `ready`, which loads the atlas the
 *  pictures need. */
export const Crew = Object.freeze({
  meet,
  options,
  defaults,
  commander,
  portrait,
  body,
  get ready() {
    return load();
  },
});
