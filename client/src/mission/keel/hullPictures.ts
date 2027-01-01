import { sigilKey } from '../../platform/unionSigil.ts';
import type { Sigil } from '../../../../shared/union/types.ts';
// The pictures of other vessels in a sky: each is drawn once, as the hull is anywhere else, from where it is seen, into
// a picture of its own, and again only as its owner repaints it. So fifty cost little more than one, and none of them
// crawls as the eye moves.
import { levels, mipmapper } from '../../gpu/mipmaps.ts';
import { TEXTURE_USAGE } from '../../gpu/usage.ts';
import type { RecruitFaction } from '../../../../shared/crew/recruitRoster.ts';
import { type DeckCamera, look } from './frame.ts';

/** A commander vessel or one of the Foundry fleets in the same sky. */
export interface Neighbour {
  readonly unionSigil?: Sigil | undefined;
  /** What tells it from the rest, for as long as it is there. */
  readonly id: string;
  /** First Fleets and Union frigates share Foundry hulls. */
  readonly capital?: RecruitFaction;
  readonly paint?: number;
  /** Where it is from the middle of the bridge, metres: to the right, up, and astern. */
  readonly at: readonly [number, number, number];
  /** How far its bow is turned to the right of the player's own, radians. */
  readonly heading: number;
  readonly vessel: string;
  readonly livery: number;
  readonly modules: number;
  readonly pledge: RecruitFaction | null;
}

/** A vessel's picture, pixels, and how far from the hull's middle it reaches to each side, metres: its length, with
 *  room for its drives' glow. */
export const PICTURE = { width: 512, height: 256 };
export const REACH = 9.8;
/** From how far a vessel is drawn, at most, metres: past it the hull's far end is no smaller than its near one. */
const SITS_WITHIN = 90;
/** How long passes after one picture is drawn before the next, milliseconds, as each paints a hull's livery anew. */
const REST_MS = 50;

/** The camera that sees the hull, whose bow points to its own -x, as the bridge sees the vessel at `at`. */
export function sitting({ at: [x, y, z], heading }: Pick<Neighbour, 'at' | 'heading'>): DeckCamera {
  const far = Math.hypot(x, y, z);
  const near = Math.min(1, SITS_WITHIN / far);
  const [turn, along] = [Math.sin(heading) * near, Math.cos(heading) * near];
  return look({
    eye: [x * turn - z * along, -y * near, x * along + z * turn],
    target: [0, 0, 0],
    hfov: (Math.atan(REACH / (far * near)) * 360) / Math.PI,
  });
}

/** A vessel's picture, and what it was drawn of. */
interface Kept {
  readonly picture: GPUTexture;
  fit?: Neighbour;
}

export const far = ({ at }: Neighbour) => Math.hypot(...at);

export class HullPictures {
  private readonly kept = new Map<string, Kept>();
  /** When the next picture may be drawn. */
  private restsTill = -Infinity;
  private readonly device: GPUDevice;
  private readonly format: GPUTextureFormat;
  private readonly smaller: (encoder: GPUCommandEncoder, texture: GPUTexture) => void;

  static async prepare(device: GPUDevice, format: GPUTextureFormat) {
    return new HullPictures(device, format, await mipmapper(device, format));
  }

  private constructor(device: GPUDevice, format: GPUTextureFormat, smaller: HullPictures['smaller']) {
    [this.device, this.format, this.smaller] = [device, format, smaller];
  }

  /** An orbit berth can change hands while the painter is resting. Never show the previous
   *  hull under the new name. Drift and approach leave the same fit in the same berth. */
  of(ship: Neighbour): GPUTexture | undefined {
    const kept = this.kept.get(ship.id);
    if (!kept?.fit) return;
    const fit = kept.fit;
    if (fit.capital !== ship.capital || fit.paint !== ship.paint) return;
    if (
      fit.unionSigil !== ship.unionSigil &&
      (!fit.unionSigil || !ship.unionSigil || sigilKey(fit.unionSigil) !== sigilKey(ship.unionSigil))
    )
      return;
    if (
      ship.capital ||
      (fit.vessel === ship.vessel &&
        fit.livery === ship.livery &&
        fit.modules === ship.modules &&
        fit.pledge === ship.pledge)
    )
      return kept.picture;
    return undefined;
  }

  /** Each frame: lets go of the pictures of those gone, and has `paint` draw the nearest of `ships` that lacks its own,
   *  once it has rested, by `now`, since the last: `rests` times as long as that one took, where that is longer. */
  sit(
    ships: readonly Neighbour[],
    paint: (ship: Neighbour, picture: GPUTexture) => void,
    rests = 0,
    now = () => performance.now(),
  ): void {
    const there = new Set(ships.map(({ id }) => id));
    for (const [id, { picture }] of this.kept) {
      if (there.has(id)) continue;
      picture.destroy();
      this.kept.delete(id);
    }
    const began = now();
    if (began < this.restsTill) return;
    const lacking = ships.filter((ship) => !this.of(ship));
    const [next] = lacking.sort((one, other) => far(one) - far(other));
    if (!next) return;
    let kept = this.kept.get(next.id);
    if (!kept) {
      const picture = this.device.createTexture({
        size: PICTURE,
        format: this.format,
        mipLevelCount: levels(PICTURE.width, PICTURE.height),
        usage: TEXTURE_USAGE.textureBinding | TEXTURE_USAGE.renderAttachment,
      });
      kept = { picture };
      this.kept.set(next.id, kept);
    }
    paint(next, kept.picture);
    kept.fit = { ...next };
    const encoder = this.device.createCommandEncoder();
    this.smaller(encoder, kept.picture);
    this.device.queue.submit([encoder.finish()]);
    const ended = now();
    this.restsTill = ended + Math.max(REST_MS, rests * (ended - began));
  }
}
