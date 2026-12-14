// The layers a figure stacks in a move: its bare body, the head, hair and brows the forge draws, the outfit and helmet
// it wears, and each weapon it carries, stowed where it hangs, in hand, or between the two through a draw or a
// holster.
// Only the layers the forge draws in that move are stacked; a view drawn mirrored wears each side's twin where the
// forge draws one, so the mirror lays it back on its own side.
import type { Hair, Outfit } from '../platform/testground.ts';
import { draws, type ForgeIndex, movesOf, PARTS, stripPair } from './looks.ts';

/** Each outfit's layer and its helmet's (none for none), and the head parts the forge may draw apart from the body. */
export const OUTFIT_LAYERS: Readonly<Record<Outfit, { readonly outfit: string; readonly helmet: string } | null>> = {
  none: null,
  usc_patrol: { outfit: 'outfit_usc_patrol', helmet: 'helmet_usc_patrol' },
  meridian: { outfit: 'outfit_meridian', helmet: 'helmet_meridian' },
};
const HEAD = /^head(_|$)/;
const SKULL = 1 << (PARTS.indexOf('skull') + 1);

/** The layer of hair style `hair`: hung clear of the outfit where one is worn and the forge hangs the style so. */
function hairLayer(hair: Hair, suited: boolean, index: ForgeIndex, body: string): string {
  const layer = `hair_${hair}`;
  return suited && `${layer}_suited` in (index.bodies[body]?.layers ?? {}) ? `${layer}_suited` : layer;
}

/** Where a carried weapon is: stowed where it hangs, between hand and hanger through a draw or a holster, or held. */
export type Carry = 'stowed' | 'moving' | 'held';

/** A weapon's layers: held in hand, the ones that may show it through a draw or a holster (the first the move draws),
 *  and where it hangs stowed. */
export interface WeaponLayers {
  readonly held: string;
  readonly moving: readonly string[];
  readonly stowed: string;
}

/** The blade: drawn and lit in hand, folded in hand through its draw and holster, and folded away on the hip. */
export const BLADE: WeaponLayers = { held: 'blade', moving: ['blade_folded', 'blade'], stowed: 'blade_hip' };
/** The rifle: in hand, carried by the hand through its draw and holster, and slung across the back. */
export const RIFLE: WeaponLayers = { held: 'rifle', moving: ['rifle'], stowed: 'rifle_back' };

/** A figure: its body, its hair, the outfit it wears and whether it wears that outfit's helmet, each weapon it carries
 *  and where, and the sight fitted on the rifle's rail. */
export interface Figure {
  readonly body: string;
  readonly hair: Hair;
  readonly outfit: Outfit;
  readonly helmet: boolean;
  readonly carried: readonly { readonly weapon: WeaponLayers; readonly carry: Carry }[];
  readonly sight?: string;
}

/** The layers a fitted `sight` adds over the rifle's `layer`: its own on the rifle in hand, its slung twin on the
 *  rifle across the back; none over any other layer. */
export function sightOver(layer: string, sight: string | undefined): string[] {
  if (!sight) return [];
  if (layer === RIFLE.held) return [`sight_${sight}`];
  return layer === RIFLE.stowed ? [`sight_${sight}_back`] : [];
}

/** Pieces that hang at one hip, whose twin (`<layer>_l`) hangs at the other; what a fist holds; and pieces off the
 *  body's middle that have no twin, slung across the back. */
const HIP = new Set([BLADE.stowed]);
const HELD = new Set([BLADE.held, ...BLADE.moving, RIFLE.held]);
const ONE_SIDE = new Set([RIFLE.stowed]);
const twin = (layer: string): string => `${layer}_l`;

/** The layers a weapon shows in `move` where it is. */
function weaponLayers(index: ForgeIndex, body: string, weapon: WeaponLayers, carry: Carry, move: string): string[] {
  if (carry === 'stowed') return [weapon.stowed];
  if (carry === 'held') return [weapon.held];
  const shown = weapon.moving.find((layer) => draws(index, body, layer, move));
  return shown ? [shown] : [];
}

/** The layers `figure` stacks in `move`, bottom first: the body, its head parts, its hair unless its outfit's helmet
 *  is on, its brows unless that helmet hides the face, the outfit, the helmet, and its weapons, the rifle's fitted
 *  sight over it; only those the forge draws in `move`. */
export function layersOf(figure: Figure, move: string, index: ForgeIndex): string[] {
  const { body } = figure;
  const head = Object.keys(index.bodies[body]?.layers ?? {}).filter((layer) => HEAD.test(layer));
  const worn = OUTFIT_LAYERS[figure.outfit];
  const helmet = worn && figure.helmet ? [worn.helmet] : [];
  const face = helmet.every((layer) => !((index.hides[layer] ?? 0) & SKULL));
  const stacked = [
    'body',
    ...head.sort(),
    ...(helmet.length ? [] : [hairLayer(figure.hair, worn !== null, index, body)]),
    ...(face ? ['brows'] : []),
    ...(worn ? [worn.outfit] : []),
    ...helmet,
    ...figure.carried
      .flatMap(({ weapon, carry }) => weaponLayers(index, body, weapon, carry, move))
      .flatMap((layer) => [layer, ...sightOver(layer, figure.sight)]),
  ];
  return stacked.filter((layer) => draws(index, body, layer, move));
}

/**
 * The layers of a view drawn mirrored. The forge draws a right-handed body, so a mirror hangs each hip piece at the
 * other hip and puts what the fist holds in the other fist. Each side's pieces are swapped together for their twins,
 * where every one of them has its twin drawn in `move`, so the mirror lays them back where they were; with a piece
 * slung across the back, which has no twin, the hips keep the plain mirror. A layer with a twin of its own beside these
 * (a style shaved on one side) is swapped alone.
 */
export function mirroredLayers(layers: readonly string[], move: string, index: ForgeIndex, body: string): string[] {
  const drawn = (layer: string) => draws(index, body, layer, move);
  const lopsided = layers.some((layer) => ONE_SIDE.has(layer));
  const sides = [lopsided ? [] : layers.filter((layer) => HIP.has(layer)), layers.filter((layer) => HELD.has(layer))];
  const swapped = new Set<string>();
  for (const side of sides) if (side.every((layer) => drawn(twin(layer)))) for (const layer of side) swapped.add(layer);
  const own = (layer: string) => !HIP.has(layer) && !HELD.has(layer) && drawn(twin(layer));
  return layers.map((layer) => (swapped.has(layer) || own(layer) ? twin(layer) : layer));
}

/** Every strip `figure` may show, colour and depth: each move's layers with each weapon stowed, on its way or in hand,
 *  and their mirrored twins; the moves named from `first` (`blade_`) first. What a dress fetches ahead of need. */
export function stripsOf(figure: Figure, index: ForgeIndex, first: string): string[] {
  const { body } = figure;
  const carries: readonly Carry[] = ['stowed', 'moving', 'held'];
  const moves = movesOf(index, body).sort((one, other) => +other.startsWith(first) - +one.startsWith(first));
  return moves.flatMap((move) => {
    const layers = new Set(
      carries.flatMap((carry) =>
        layersOf({ ...figure, carried: figure.carried.map((held) => ({ ...held, carry })) }, move, index),
      ),
    );
    for (const layer of [...layers]) if (draws(index, body, twin(layer), move)) layers.add(twin(layer));
    return [...layers].flatMap((layer) => stripPair(body, layer, move));
  });
}
