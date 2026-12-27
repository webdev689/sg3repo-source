// Armory v13 R5 gunThird. Use the room's shot and reload clocks for both
// the animated crew sprite and the world-space tracer attachment.
import { artSight } from '../../platform/armory.ts';
import { clock, equip } from '../arms/firearmMotion.ts';
import { guns } from '../arms/guns.ts';
import type { Run } from '../run.ts';
import { actorBank, type ActorClip } from './actorBank.ts';
import { frameAt, sightSample } from './combat.ts';
import type { FieldFrame } from './fieldPose.ts';

type Snapshot = Pick<Run, 'act' | 'action' | 'aim' | 'trace' | 't' | 'armory'>;
export function actorKey(gun: string | null, armory?: Run['armory']) {
  if (!gun || gun === 'Gatling') return;
  const selected = equip(gun, armory);
  const weapon = selected?.weapon ?? guns[gun]?.name;
  if (!weapon) return;
  const quickdraw = selected?.tuning ? selected.variant === 9 : selected?.mag === 9;
  // A soldier's handgun has no drawing with glass, nor their Rouge with the dot: too small to tell from the irons.
  const drawn = (selected?.variant ?? 0) >= 8 ? 0 : artSight(selected);
  const option = weapon === 'Marshal' && quickdraw ? 1 : weapon === 'Rouge' && drawn === 3 ? 0 : drawn;
  return weapon + '/' + option;
}

export function actorPose(
  f: FieldFrame,
  run: Snapshot,
  steady: boolean,
  sight?: ReturnType<typeof sightSample>,
  bank = actorBank,
) {
  const { gun } = f;
  const key = actorKey(gun, run.armory);
  if (!gun || !key || f.cast || f.grab || f.kneel) return;
  const atlas = bank(key);
  if (!atlas) return;
  const arm = equip(gun, run.armory);
  const stats = arm ?? guns[gun]!;
  const { action, act, aim } = run;
  const step = f.clip === 'walk' && !f.tuck ? f.frame : -1;
  const pose = (clip: ActorClip, index = 0, dir = f.look) => ({
    gun,
    key,
    atlas,
    finish: arm?.skin,
    clip,
    index,
    dir,
    step: clip === 'Sprint' ? -1 : step,
  });
  const track = (clip: ActorClip) => {
    const { ms } = atlas.clip(key, clip);
    return { ms, total: ms.reduce((sum, d) => sum + d, 0) };
  };
  if (action === 'reload' && act < stats.reload) {
    const { ms, total } = track('Reload');
    return pose('Reload', frameAt(ms, (act * total) / stats.reload), f.dir);
  }
  const stance = sight ?? sightSample({ ...run, gun });
  const age = arm?.shot ?? (action === 'fire' ? act : stance.shot === undefined ? -1 : run.t - stance.shot);
  const fire = aim > 0.5 ? 'AimFire' : 'Fire';
  const clip = track(fire);
  const { active, phase } = clock(clip, age * 1000, stats.interval * 1000);
  if (active && (action === 'fire' || action === 'idle')) {
    if (steady) return pose(aim > 0.5 ? 'ADS' : 'Hip');
    return pose(fire, frameAt(clip.ms, phase));
  }
  if (f.clip === 'sprint') return pose('Sprint', f.frame, f.dir);
  if (aim >= 0.976) return pose('ADS');
  if (aim > 0.022) {
    const raise = stance.lifting ? 'HipToAim' : 'Raise';
    return pose(raise, Math.round(aim * (track(raise).ms.length - 1)));
  }
  if (age >= 0 && (action === 'fire' || stance.hip)) {
    const elapsed = age * 1000 - clip.total - 240;
    if (elapsed < 0) return pose('Hip');
    const lower = track('HipLower');
    if (elapsed < lower.total) return pose('HipLower', frameAt(lower.ms, elapsed));
  }
  return pose('Ready', 0, f.dir);
}
