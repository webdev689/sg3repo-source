// The still scenes built ahead behind the title, whose poster covers the world until it shows. A scene first built as
// it comes into view holds that frame up, so they are built in the order the story shows them.
import type { Footprints } from '../mission/field/fringes.ts';
import { Raum } from '../mission/field/raum.ts';
import type { Camera, G } from '../mission/render/g.ts';
import { glide, pathIn } from '../mission/scene/camera.ts';
import { drawConduit } from '../mission/wreck/conduit.ts';
import { Wreck } from '../mission/wreck/wreck.ts';
import { stageOf } from '../platform/introStage.ts';

type Scene = (world: G, asked: Asked) => void;

const from = (z: number): Camera => ({ x: 0, y: 1.6, z, yaw: 0, pitch: 0 });

/** The wreck as a run walks it, `cam` standing in it. Its hangars wait for the run's own walls and ramps. */
function hull(world: G, cam: Camera) {
  world.begin(cam, false);
  Wreck.ship(world, 0, [], false, [], 430, 0, true);
}

/** Raum's outside, as the survey first shows it, its yard grown round the run's own `panels`: with any others it would
 *  be built again as it comes into view. */
function outside(world: G, { panels }: Asked) {
  world.begin(Raum.survey(0), true);
  Raum.draw(world, 0, -1, [], undefined, [], false, undefined, -1, panels);
}

/** The way in, in the order the story shows it, down to the intake where the first weapon is taken. */
const wayIn: readonly Scene[] = [
  (world) => hull(world, glide(pathIn, 0)),
  (world) => {
    hull(world, glide(pathIn, 1));
    drawConduit(world, { step: 'descent', t: 0 }, false);
  },
  (world) => hull(world, from(300)),
];

/** Who is about to play, and from where. */
export interface Asked {
  readonly step: string;
  /** Whether that commander is past the intro. */
  readonly cleared: boolean;
  /** The panels that stand in the yard outside. */
  readonly panels: Footprints;
}

/** Builds the scenes that whoever is about to play has yet to see, each in a frame of its own while nothing in play is
 *  held up: at the title, from the moment a new commander's slot is chosen there, and at the account form. The next is
 *  timed from the end of the last: where a build is slow, what the player asked for meanwhile is answered between. */
export function warmUp(world: G, ask: () => Asked): void {
  const ahead: Scene[] = [outside, ...wayIn];
  const look = (delay: number): void => {
    setTimeout(() => {
      const asked = ask(),
        { screen, form } = stageOf(asked.step),
        waits = !asked.cleared && (screen === 'title' || form === 'account'),
        scene = waits ? ahead.shift() : undefined;
      if (scene) {
        scene(world, asked);
        world.end();
      }
      if (ahead.length) look(scene ? 730 : 420);
    }, delay);
  };
  look(420);
}
