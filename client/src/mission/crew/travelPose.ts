// Traversal v5 plays at 20 Hz. The room advances at 60 Hz and already
// supplies height and travel, so consume local poses only, once per frame.
import { guns } from '../arms/guns.ts';
import { jumpFrame } from '../arms/jump.ts';
import { cycle, pose as hands } from '../arms/pose.ts';
import { grabDuration } from '../arms/traversal.ts';
import type { Run } from '../run.ts';
import { clamp } from '../scene/shared.ts';
import { scale, type FieldFrame } from './fieldPose.ts';
import type { TravelAction, TravelAtlas } from './travelAtlas.ts';

type State = Pick<Run, 'aim' | 'action' | 'act' | 'ammo' | 't'> & { p: Pick<Run['p'], 'bob' | 'motion'> };

export function travelPose(
  atlas: Pick<TravelAtlas, 'frames'> | undefined,
  f: FieldFrame,
  state: State,
  steady: boolean,
  lowering = false,
) {
  // On the vessel, before the first deployment loads traversal, keep the fitted combat pose.
  if (!atlas) return;
  const { gun, look, dir } = f;
  const { aim, act, action, p } = state;
  const m = p.motion;
  if (f.cast || f.kneel) return;
  const pose = (clip: TravelAction, frame: number, d = dir) => {
    const count = atlas.frames(gun, clip);
    const index = Math.floor(clamp(frame, 0, count - 1));
    return { gun, clip, index, dir: d };
  };
  // Sample the same draw/return window as the first-person hands. Traversal
  // predates Sentry and Furrow, so never borrow another rifle's sling.
  if (gun && (!m || m.kind === 'ground') && (action === 'equip' || action === 'throw' || action === 'frag')) {
    const hand = hands({ gun, action, age: act, aim });
    if (hand && (hand[0] === 'Lower' || hand[0] === 'Raise')) {
      const stow = hand[0] === 'Lower';
      const low = (m?.crouch ?? 0) > 0.5;
      const clip = stow ? (low ? 'lowStow' : 'stow') : low ? 'lowDraw' : 'draw';
      const count = atlas.frames(gun, clip);
      if (count) return pose(clip, (hand[1] * count) / (stow ? 0.16 : 0.2), look);
    }
  }
  if (!m) return;
  const tick = m.tick / 3;
  if (m.kind === 'mantle' || m.kind === 'climb') {
    const count = atlas.frames(gun, m.kind);
    const total = grabDuration(m);
    // Armed clips frame the grip with 14-frame stow and draw tracks.
    // They overlap the first five and last six simulation ticks.
    const transfer = count > 48;
    if (transfer && m.tick < 5) return pose(m.kind, (14 * m.tick) / 5, look);
    if (transfer && m.tick >= total - 6) return pose(m.kind, count - 14 + ((m.tick - total + 6) * 14) / 6, look);
    const frame = transfer ? 14 + ((count - 28) * (m.tick - 5)) / (total - 11) : (count * m.tick) / total;
    return pose(m.kind, frame, look);
  }
  if (m.kind === 'slide') return pose('slide', tick, look);
  const move = jumpFrame(m);
  if (move && (m.kind !== 'ground' || (!steady && m.crouch <= 0.02 && action === 'idle' && aim < 0.02)))
    return pose(move.clip, move.index, look);
  if (m.kind === 'fall') return pose('jump', 13 + Math.min(4, tick), look);
  if (m.crouch <= 0.02) {
    if (!steady && m.impact > 0.05 && action === 'idle' && aim < 0.02) return pose('jump', 23 - 6 * m.impact, look);
    return;
  }
  const moving = f.clip === 'walk';
  const step = Math.floor(p.bob / (2.35 * 1.2 * scale)) % 20;
  const level = clamp(m.crouch);
  if (gun) {
    if (action === 'reload') return pose('reload', act * 20);
    if (action === 'fire' && act < guns[gun]!.interval) {
      if (steady) return moving ? pose('aimWalk', step, look) : pose('ads', 0, look);
      // A jet of fuel has no shots to time: its fire goes round for as long as it burns.
      if (gun === 'Flamethrower')
        return moving ? pose('aimWalkFire', step, look) : pose('fire', Math.floor(state.t * 20) % 8, look);
      const elapsed = cycle({ gun, ammo: state.ammo[gun] ?? guns[gun]!.mag - 1 }, act);
      return moving ? pose('aimWalkFire', 3 + elapsed * 20, look) : pose('fire', elapsed * 20, look);
    }
  }
  if (level < 0.96) return m.low ? pose('crouch', level * 12) : pose('stand', (1 - level) * 12);
  if (gun && aim > 0.022) {
    if (aim < 0.976 && lowering) return pose(moving ? 'walkLower' : 'release', Math.round((1 - aim) * 6), look);
    if (aim < 0.976) return pose(moving ? 'walkRaise' : 'aim', Math.round(aim * 6), look);
    return moving ? pose('aimWalk', step, look) : pose('ads', 0, look);
  }
  return moving ? pose('creep', step) : pose('low', 0);
}
