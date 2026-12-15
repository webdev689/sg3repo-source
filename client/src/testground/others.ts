// Everyone else in the room as the testground draws them: each in the dress and sight their page sent, holding,
// swinging, firing and aiming their weapons as their arms read, posed by what their body reads as, facing where they
// look while they strike, shoot or aim, and standing where the room's link draws them. Each keeps its own card,
// so one whose strips are loading holds its last frame, and its own beat for the moves that loop; one gone from the
// room is let go.
import { BODY_VZ } from '../../../generated/messages/ts/walkerLayout.ts';
import { type CardDraw, CardSlot } from '../forge/cardDraw.ts';
import type { CardLit } from '../forge/cardLight.ts';
import { layersOf, mirroredLayers } from '../forge/figure.ts';
import { type ForgeIndex, framesOf } from '../forge/looks.ts';
import type { SkinSwap } from '../forge/stack.ts';
import type { StripStore } from '../forge/strips.ts';
import { Loop, viewOf } from '../forge/views.ts';
import type { Skin } from '../platform/testground.ts';
import { type Fighter, readArms } from '../rules/combat.ts';
import { readBody } from '../rules/walker.ts';
import { armsOf, carriedBy } from './arms.ts';
import { KeptCard } from './figureCard.ts';
import { handsDoing, shownMove } from './moves.ts';
import { FIRST_WORN, type Worn, readWorn } from './worn.ts';

/** Another player's figure as it is drawn from frame to frame. */
interface Other {
  readonly card: KeptCard;
  readonly slot: CardSlot;
  readonly loop: Loop;
  /** How long it has been landing, seconds. */
  landing: number;
  /** What it wears, read from the text its page sent. */
  text: string;
  worn: Worn;
}

/** What the others are drawn with this frame: the forge's index and strips, the skin swap for each skin, the eye they
 *  are seen from, and how they are lit. */
export interface OthersLook {
  readonly index: ForgeIndex;
  readonly strips: StripStore;
  readonly skinOf: (skin: Skin) => SkinSwap;
  readonly eye: readonly [number, number];
  readonly lit: CardLit;
}

/** The move and frame `fighter` shows `landing` seconds into a landing, the moves having as many frames as `frames`
 *  says, a looping move's frame kept by `loop` `seconds` on: its pose's own, with what its hands are doing. */
export function otherMove(
  fighter: Fighter,
  landing: number,
  frames: (move: string) => number,
  loop: Loop,
  seconds: number,
) {
  const { pose, progress, speed } = readBody(fighter);
  const rising = fighter[BODY_VZ] ?? 0;
  const doing = { pose, progress, rising, speed, landing, act: null, ...handsDoing(readArms(fighter)) };
  const shown = shownMove(doing, frames);
  const count = frames(shown.move);
  const frame = shown.frame ?? loop.frame(count, seconds, shown.frameSeconds);
  return { move: shown.move, frame: Math.max(0, Math.min(count - 1, frame)) };
}

export class Others {
  private readonly cards: CardDraw;
  private readonly drawn = new Map<number, Other>();

  constructor(cards: CardDraw) {
    this.cards = cards;
  }

  /** Draws each of `fighters`, by player, into `pass` as `look` has them, each in what `dresses` says its page sent,
   *  `seconds` after the last frame. */
  draw(
    pass: GPURenderPassEncoder,
    fighters: ReadonlyMap<number, Fighter>,
    dresses: ReadonlyMap<number, string>,
    seconds: number,
    look: OthersLook,
  ): void {
    for (const player of this.drawn.keys()) if (!fighters.has(player)) this.drawn.delete(player);
    const { index, strips, eye } = look;
    for (const [player, fighter] of fighters) {
      const other = this.drawn.get(player) ?? {
        card: new KeptCard(),
        slot: new CardSlot(this.cards),
        loop: new Loop(),
        landing: 0,
        text: '',
        worn: FIRST_WORN,
      };
      this.drawn.set(player, other);
      const text = dresses.get(player) ?? '';
      if (text !== other.text) [other.text, other.worn] = [text, text ? readWorn(text) : FIRST_WORN];
      const { dress, sight } = other.worn;
      const frames = (move: string) => framesOf(index, dress.body, move);
      const { x, y, z, facing, pose } = readBody(fighter);
      other.landing = pose === 'land' ? other.landing + seconds : 0;
      const { move, frame } = otherMove(fighter, other.landing, frames, other.loop, seconds);
      const arms = readArms(fighter);
      const acting = arms.swing !== null || arms.rifle.firing || arms.aim.holding;
      const { view, mirrored } = viewOf(acting ? arms.aim.yaw : facing, x, y, eye[0], eye[1]);
      const carried = carriedBy(armsOf(arms));
      const figure = { body: dress.body, outfit: dress.outfit, helmet: dress.helmet, carried, sight };
      const stacked = layersOf(figure, move, index);
      const layers = mirrored ? mirroredLayers(stacked, move, index, dress.body) : stacked;
      const picture = { body: dress.body, layers, move, frame, view, mirrored };
      const job = other.card.now(index, strips, picture, look.skinOf(dress.skin));
      if (job) other.slot.drawn(pass, job, { kind: 'world', feet: [x, y, z], eye }, look.lit);
    }
  }
}
