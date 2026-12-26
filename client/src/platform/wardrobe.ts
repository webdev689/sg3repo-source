// What a commander has to wear, as the rules read their saved file (`Profile::has_outfit` and `has_headwear`,
// crates/mission/src/profile.rs): the outfit they start in, no hat, and what they bought.
import { defaults, options } from '../../../shared/crew/look.ts';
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
export const officer: readonly string[] = ['boarding', 'create', 'history', 'foundries', 'orbit'];
const uniform = ({ intro, save }: Dressed) => (intro && officer.includes(save) ? 0 : defaults.outfit);

export function wardrobeOf(file: Dressed): Wardrobe {
  const has = (piece: Piece, first: number) =>
    options[piece]
      .map((_name, id) => id)
      .filter((id) => id === first || (((file.wardrobe?.[piece] ?? 0) >> id) & 1) === 1);
  return { outfit: has('outfit', uniform(file)), headset: has('headset', 0) };
}

/** Their look without what they do not have, which a file from when every piece was free may name. */
export function lookOf(file: Dressed): Look {
  const { outfit, headset } = wardrobeOf(file);
  const { look } = file;
  return {
    ...look,
    headset: headset.includes(look['headset'] ?? 0) ? (look['headset'] ?? 0) : 0,
    outfit: outfit.includes(look['outfit'] ?? -1) ? (look['outfit'] ?? 0) : uniform(file),
  };
}
