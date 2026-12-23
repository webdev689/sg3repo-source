// Map a room snapshot onto the original HipFire actor's independent action,
// facing and stride tracks. No private shot clock or camera-specific weapon.
import { loadActorIndex } from './actorBank.ts';
import { cycle } from '../arms/pose.ts';
import { guns } from '../arms/guns.ts';
import type { ArtName } from '../../platform/art.ts';
import { travelAtlas, type TravelAtlas } from './travelAtlas.ts';
import { artBytes } from '../fetch.ts';
import type { Gun, Run } from '../run.ts';
import { fieldAtlas, type FieldAction, type FieldAtlas } from './fieldAtlas.ts';
import type { FieldFrame } from './fieldPose.ts';

export let combat: FieldAtlas;
export let travel: TravelAtlas;
let pending: Promise<void> | undefined;
async function inflate(name: ArtName) {
  const stream = new Blob([await artBytes(name)]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Response(stream).arrayBuffer();
}
async function loadField() {
  combat = fieldAtlas(await inflate('mission/crew/field'));
}
export function loadCombat() {
  return (pending ??= loadField());
}
/** What a soldier drawn from the player's own run needs besides: the travel clips and the fitted actors' index. */
export async function loadTravel() {
  const [movement] = await Promise.all([inflate('mission/crew/travel'), loadActorIndex(), loadCombat()]);
  travel = travelAtlas(movement);
}

export function frameAt(ms: readonly number[], age: number) {
  let at = age + 1e-6;
  for (let i = 0; i < ms.length - 1; i++) {
    if (at < ms[i]!) return i;
    at -= ms[i]!;
  }
  return ms.length - 1;
}

type Snapshot = Pick<Run, 'act' | 'action' | 'aim' | 'trace' | 't' | 'ammo'>;
type Sight = Pick<Run, 'gun' | 'aim' | 't'> & {
  shot: number | undefined;
  hip: boolean;
  lifting: boolean;
  lowering: boolean;
};
const hold = 0.24;

// The room freezes aim during each shot. Remember which stance fired it so
// releasing ADS cannot trigger the hip hold. Repainting a paused frame must
// retain the direction of the transition, including the walking lower track.
export function sightSample(
  { gun, aim, t, trace, action }: Pick<Run, 'gun' | 'aim' | 't' | 'trace' | 'action'>,
  last?: Sight,
): Sight {
  const prior = last && last.gun === gun && last.t <= t && t - last.t <= 0.5 ? last : undefined;
  const lowering = prior && action !== 'fire' ? (aim === prior.aim ? prior.lowering : aim < prior.aim) : false;
  const shot = trace?.kind === gun ? trace.born : undefined;
  const firedLow = prior && prior.shot === shot ? prior.hip : aim < 0.022;
  const hip =
    shot !== undefined && (action === 'fire' ? aim <= 0.5 : action === 'idle' && firedLow && !lowering && aim < 0.976);
  const lifting =
    hip && action === 'idle' && aim > 0.022 && !!gun && (t - shot < guns[gun]!.interval + hold || !!prior?.lifting);
  return { gun, aim, t, shot, hip, lifting, lowering };
}

export function combatPose(atlas: FieldAtlas, f: FieldFrame, run: Snapshot, steady: boolean, sight?: Sight) {
  const gun = f.gun;
  if (!gun || f.cast || f.grab || f.kneel) return;
  const { action, act, aim, trace, ammo } = run;
  const step = f.clip === 'walk' && !f.tuck ? f.frame : -1;
  function pose(weapon: Gun, clip: FieldAction, index: number, dir = f.look) {
    const moving = atlas.clip(weapon, clip).moving;
    return { gun: weapon, clip, index, dir, step: moving ? step : -1 };
  }
  const stats = guns[gun]!;
  const age = 1000 * act;
  if (action === 'reload' && act < stats.reload)
    return pose(gun, 'Reload', frameAt(atlas.clip(gun, 'Reload').ms, age), f.dir);
  if (action === 'fire' && act < stats.interval) {
    const aimed = aim > 0.5;
    if (steady) return pose(gun, aimed ? 'ADS' : 'Hip', 0);
    const clip = aimed ? 'AimFire' : 'Fire';
    // Both cameras sample the same shot age, including the current
    // barrel in the nine-shot rotary strip.
    const { ms } = atlas.clip(gun, clip);
    const index = frameAt(ms, 1000 * cycle({ gun, ammo: ammo[gun] ?? stats.mag - 1 }, act));
    return pose(gun, clip, index);
  }
  if (f.clip === 'sprint') return pose(gun, 'Sprint', f.frame, f.dir);
  const stance = sight ?? sightSample({ ...run, gun });
  const since = trace?.kind === gun && stance.hip ? run.t - trace.born - stats.interval : Infinity;
  const lowerMs = (since - hold) * 1000;
  const hip = action === 'idle' && since >= -1e-9 && lowerMs < -1e-6;
  if (aim >= 0.976) return pose(gun, 'ADS', 0);
  if (aim > 0.022) {
    const clip = stance.lifting ? 'HipToAim' : 'Raise';
    const { ms } = atlas.clip(gun, clip);
    return pose(gun, clip, Math.round(aim * (ms.length - 1)));
  }
  if (hip) return pose(gun, 'Hip', 0);
  if (action === 'idle' && Number.isFinite(lowerMs) && lowerMs >= -1e-6) {
    const { ms } = atlas.clip(gun, 'HipLower');
    const index = frameAt(ms, lowerMs);
    if (index < ms.length - 1) return pose(gun, 'HipLower', index);
  }
  return pose(gun, 'Ready', 0, f.dir);
}
