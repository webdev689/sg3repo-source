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

/** Raum's outside, as the survey first shows it and the title's vault practice comes out into it, its yard grown round
 *  the run's own `panels`: with any others it would be built again as it comes into view. */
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

/** The title's own drills. */
function drills(world: G) {
  world.begin(from(-46), false);
  Wreck.draw(world, 0);
}

/** Who is about to play, and from where. */
export interface Asked {
  readonly step: string;
  /** Whether that commander is past the intro. */
  readonly cleared: boolean;
  /** Whether the commander screen is up, over the title's drills. */
  readonly choosing: boolean;
  /** The panels that stand in the yard outside. */
  readonly panels: Footprints;
}

/** How many looks in a row must find the title's drills on offer before the outside is built for the vault practice
 *  alone: it is the longest build, and nobody past the intro sees it any other way. */
const LINGERS = 8;

/** Builds the scenes that whoever is about to play has yet to see, each in a frame of its own while nothing in play is
 *  held up: at the title, from the moment a new commander's slot is chosen there, and at the account form. The next is
 *  timed from the end of the last: where a build is slow, what the player asked for meanwhile is answered between. */
export function warmUp(world: G, ask: () => Asked): void {
  const ahead: Scene[] = [outside, ...wayIn, drills];
  let offered = 0;
  const due = ({ step, cleared, choosing }: Asked) => {
    const { screen, form } = stageOf(step);
    offered = screen === 'title' && !choosing ? offered + 1 : 0;
    if (screen !== 'title' && form !== 'account') return;
    if (!cleared) return ahead[0];
    return ahead.includes(drills) ? drills : ahead.find((scene) => scene === outside && offered > LINGERS);
  };
  const look = (delay: number): void => {
    setTimeout(() => {
      const asked = ask(),
        scene = due(asked);
      if (scene) {
        ahead.splice(ahead.indexOf(scene), 1);
        scene(world, asked);
        world.end();
      }
      if (ahead.length) look(scene ? 730 : 420);
    }, delay);
  };
  look(420);
}
