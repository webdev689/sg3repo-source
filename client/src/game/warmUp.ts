// The still scenes built ahead behind the title, whose poster covers the world until it shows. A scene first built as
// it comes into view holds that frame up, so they are built in the order the story shows them.
import { Raum } from '../mission/field/raum.ts';
import type { Camera, G } from '../mission/render/g.ts';
import { glide, pathIn } from '../mission/scene/camera.ts';
import { drawConduit } from '../mission/wreck/conduit.ts';
import { Wreck } from '../mission/wreck/wreck.ts';
import { stageOf } from '../platform/introStage.ts';
import type { MissionState } from '../rules/mission.ts';

const from = (z: number): Camera => ({ x: 0, y: 1.6, z, yaw: 0, pitch: 0 });

/** The wreck as a run walks it, `cam` standing in it. Its hangars wait for the run's own walls and ramps. */
function hull(world: G, cam: Camera) {
  world.begin(cam, false);
  Wreck.ship(world, 0, [], false, [], 430, 0, true);
}

/** The scenes of the intro, in the order it shows them. */
const story: readonly ((world: G) => void)[] = [
  (world) => {
    world.begin(Raum.survey(0), true);
    Raum.draw(world, 0, -1);
  },
  (world) => hull(world, glide(pathIn, 0)),
  (world) => {
    hull(world, glide(pathIn, 1));
    drawConduit(world, { step: 'descent', t: 0 }, false);
  },
  // The intake, where the first weapon is taken.
  (world) => hull(world, from(300)),
];

/** The title's own drills. */
function drills(world: G) {
  world.begin(from(-46), false);
  Wreck.draw(world, 0);
}

/** What each run made calls, which builds the scenes its commander has yet to see, each in a frame of its own, for as
 *  long as they stay at the title. The next is timed from the end of the last: where a build is slow, what the player
 *  asked for meanwhile is answered between the two. */
export function warmUp(world: G, run: () => Pick<MissionState, 'step' | 'saved'> | null): () => void {
  const ahead = [...story, drills];
  let waiting = false;
  const next = (delay: number): void => {
    waiting = true;
    setTimeout(() => {
      waiting = false;
      const { step, saved } = run() ?? { step: '', saved: null };
      const { screen, form } = stageOf(step);
      // A new commander crosses to the account form, where there is time again.
      if (screen === 'crossing') return next(730);
      if (screen !== 'title' && form !== 'account') return;
      // One past the intro never sees its scenes again.
      const place = saved?.cleared ? ahead.indexOf(drills) : 0;
      const scene = ahead[place];
      if (!scene) return;
      ahead.splice(place, 1);
      scene(world);
      world.end();
      next(730);
    }, delay);
  };
  return () => {
    if (!waiting) next(420);
  };
}
