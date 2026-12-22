// The still scenes built ahead behind the title, whose poster covers the world until it shows. A scene first built as
// it comes into view holds that frame up, so they are built in the order the story shows them.
import { Raum } from '../mission/field/raum.ts';
import type { Camera, G } from '../mission/render/g.ts';
import type { Step } from '../mission/run.ts';
import { glide, pathIn } from '../mission/scene/camera.ts';
import { drawConduit } from '../mission/wreck/conduit.ts';
import { Wreck } from '../mission/wreck/wreck.ts';

const from = (z: number): Camera => ({ x: 0, y: 1.6, z, yaw: 0, pitch: 0 });

/** The wreck as a run walks it, `cam` standing in it. Its hangars wait for the run's own walls and ramps. */
function hull(world: G, cam: Camera) {
  world.begin(cam, false);
  Wreck.ship(world, 0, [], false, [], 430, 0, true);
}

const scenes: readonly ((world: G) => void)[] = [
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
  // The title's own drills.
  (world) => {
    world.begin(from(-46), false);
    Wreck.draw(world, 0);
  },
];

/** Builds each scene in a frame of its own for as long as the player stays at the title. The next is timed from the end
 *  of the last: where a build is slow, what the player asked for meanwhile is answered between the two. */
export function warmUp(world: G, step: () => Step | undefined): void {
  const build = (place: number, delay: number): void => {
    setTimeout(() => {
      const scene = scenes[place];
      if (!scene || !['title', 'account'].includes(step() ?? '')) return;
      scene(world);
      world.end();
      build(place + 1, 730);
    }, delay);
  };
  build(0, 420);
}
