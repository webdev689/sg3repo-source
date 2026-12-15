// Everyone else in the room as the testground draws them: each in the dress and sight their page sent, its weapons
// stowed, posed by what their body reads as, and standing where the room's link draws them. Each keeps its own card,
// so one whose strips are loading holds its last frame, and its own beat for the moves that loop; one gone from the
// room is let go.
import { BODY_VZ } from '../../../generated/messages/ts/walkerLayout.ts';
import { type CardDraw, CardSlot } from '../forge/cardDraw.ts';
import type { CardLit } from '../forge/cardLight.ts';
import { type Figure, layersOf, mirroredLayers } from '../forge/figure.ts';
import { type ForgeIndex, framesOf } from '../forge/looks.ts';
import type { SkinSwap } from '../forge/stack.ts';
import type { StripStore } from '../forge/strips.ts';
import { Loop, viewOf } from '../forge/views.ts';
import type { Skin } from '../platform/testground.ts';
import { type Body, readBody } from '../rules/walker.ts';
import { KeptCard } from './figureCard.ts';
import { shownMove } from './moves.ts';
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

/** What the others are drawn with this frame: the forge's index and strips, the weapons every figure carries, the
 *  skin swap for each skin, the eye they are seen from, and how they are lit. */
export interface OthersLook {
  readonly index: ForgeIndex;
  readonly strips: StripStore;
  readonly carried: Figure['carried'];
  readonly skinOf: (skin: Skin) => SkinSwap;
  readonly eye: readonly [number, number];
  readonly lit: CardLit;
}

/** The move and frame `body` shows `landing` seconds into a landing, the moves having as many frames as `frames` says,
 *  a looping move's frame kept by `loop` `seconds` on: its pose's own, with no weapon in hand. */
export function otherMove(body: Body, landing: number, frames: (move: string) => number, loop: Loop, seconds: number) {
  const { pose, progress, speed } = readBody(body);
  const rising = body[BODY_VZ] ?? 0;
  const doing = { pose, progress, rising, speed, landing, ready: 'none', arming: null, act: null } as const;
  const shown = shownMove({ ...doing, blow: null, shot: null, reload: null }, frames);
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

  /** Draws each of `bodies`, by player, into `pass` as `look` has them, each in what `dresses` says its page sent,
   *  `seconds` after the last frame. */
  draw(
    pass: GPURenderPassEncoder,
    bodies: ReadonlyMap<number, Body>,
    dresses: ReadonlyMap<number, string>,
    seconds: number,
    look: OthersLook,
  ): void {
    for (const player of this.drawn.keys()) if (!bodies.has(player)) this.drawn.delete(player);
    const { index, strips, eye } = look;
    const carried = look.carried.map((held) => ({ ...held, carry: 'stowed' as const }));
    for (const [player, body] of bodies) {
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
      const { x, y, z, facing, pose } = readBody(body);
      other.landing = pose === 'land' ? other.landing + seconds : 0;
      const { move, frame } = otherMove(body, other.landing, frames, other.loop, seconds);
      const { view, mirrored } = viewOf(facing, x, y, eye[0], eye[1]);
      const figure = { body: dress.body, outfit: dress.outfit, helmet: dress.helmet, carried, sight };
      const stacked = layersOf(figure, move, index);
      const layers = mirrored ? mirroredLayers(stacked, move, index, dress.body) : stacked;
      const picture = { body: dress.body, layers, move, frame, view, mirrored };
      const job = other.card.now(index, strips, picture, look.skinOf(dress.skin));
      if (job) other.slot.drawn(pass, job, { kind: 'world', feet: [x, y, z], eye }, look.lit);
    }
  }
}
