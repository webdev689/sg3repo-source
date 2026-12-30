// What a commander has to wear, as the rules read their saved file (`Profile::has_outfit` and `has_headwear`,
// crates/mission/src/profile.rs): the outfit they start in, no hat, and what they bought.
import { canonicalOutfit, officer, options, outfitBits, uniformOf } from '../../../shared/crew/look.ts';
import type { Look } from './messages.ts';

export type Piece = 'outfit' | 'headset';
/** The pieces of each kind they have, by index. */
export type Wardrobe = Readonly<Record<Piece, readonly number[]>>;

interface Dressed {
  readonly save: string;
  readonly look: Look;
  readonly intro?: object;
  /** The pieces bought, a bit each. */
  readonly wardrobe?: Readonly<Record<Piece, number>>;
}

/** The checkpoints past the ring, where a commander starts in the officer's uniform (`officer`, `steps.rs`). */
export { officer };
const uniform = ({ intro, save }: Dressed) => uniformOf(save, intro);

export function wardrobeOf(file: Dressed): Wardrobe {
  const has = (piece: Piece, first: number, bits: number) =>
    options[piece].map((_name, id) => id).filter((id) => id === first || ((bits >> id) & 1) === 1);
  return {
    outfit: has('outfit', uniform(file), outfitBits(file.wardrobe?.outfit)),
    headset: has('headset', 0, file.wardrobe?.headset ?? 0),
  };
}

/** Their look without what they do not have, which a file from when every piece was free may name. */
export function lookOf(file: Dressed): Look {
  const { outfit, headset } = wardrobeOf(file);
  const { look } = file;
  const worn = canonicalOutfit(look['outfit'] ?? -1);
  return {
    ...look,
    headset: headset.includes(look['headset'] ?? 0) ? (look['headset'] ?? 0) : 0,
    outfit: outfit.includes(worn) ? worn : uniform(file),
  };
}
