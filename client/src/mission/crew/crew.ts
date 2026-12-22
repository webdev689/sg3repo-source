// Commander v5 actors and a separate channel for comms portraits.
import { loadCombat } from './combat.ts';
import { loadRack } from './rack.ts';
import { load } from './atlas.ts';
import { body } from './body.ts';
import { portrait } from './head.ts';
import { commander, defaults, options } from './look.ts';
import { anonymous } from './silhouette.ts';
import { meet, aboard } from './meet.ts';

/** The crew: the look's `options` and `defaults` a profile is saved with, the officer's look, the comms
 *  `portrait`, the standing `body`, the officer's on-deck performance, and `ready`, which loads the atlas the
 *  pictures need. */
export const Crew = Object.freeze({
  meet,
  aboard,
  anonymous,
  options,
  defaults,
  commander,
  portrait,
  body,
  get ready() {
    return Promise.all([load(), loadCombat(), loadRack()]).then(() => undefined);
  },
});
