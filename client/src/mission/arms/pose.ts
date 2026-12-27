// Which cel of which weapon clip the hands show, and where the muzzle is, as The Hollow Orbit's `arms/arms.js` reads
// them from the game's snapshot. The host owns all firing and inventory; this only presents its snapshot.
import { artSight } from '../../platform/armory.ts';
import { lookup } from './firearmAtlas.ts';
import { equip, firearmPort, firing } from './firearmMotion.ts';
import { guns, type Clip, type WeaponState } from './guns.ts';
import { usesJumpGrip } from './jump.ts';
import { grip, stow } from './traversal.ts';
import { isOwn } from './ordnanceArt.ts';
import { ordnanceMouth } from './ordnanceHeld.ts';
import { reloadTime } from './reload.ts';

/** The cel of `clip` at `t` seconds: a loop wraps, a one-shot holds its last cel. */
export function frame(clip: Clip, t: number): number {
  let elapsed = Math.max(0, t * 1000 + 1e-7);
  if (clip.loop) elapsed %= clip.durationMs;
  let i = 0;
  while (i < clip.ms.length - 1 && elapsed >= clip.ms[i]!) elapsed -= clip.ms[i++]!;
  return i;
}

/** The clip the hands play and the seconds into it, or null while they are off screen throwing. */
export function pose(s: WeaponState): [string, number] | null {
  const gun = guns[s.gun!]!,
    age = Math.max(0, s.age || 0),
    aim = s.aim > 0.5;
  if (s.motion?.kind === 'climb' || s.motion?.kind === 'mantle') return stow(s.motion);
  if (s.action === 'frag') {
    if (age < 0.16) return ['Lower', age];
    if (age < 0.92) return null;
    if (age < 1.12) return ['Raise', age - 0.92];
  }
  if (s.action === 'throw') {
    if (age < 0.16) return ['Lower', age];
    if (age < 0.98) return null;
    if (age < 1.18) return ['Raise', age - 0.98];
  }
  if (s.action === 'equip' && age < 0.2) return ['Raise', age];
  // Both hands go to the pack to fill the spares. The weapon comes back up as one is drawn.
  if (s.action === 'fill') return age < 0.16 ? ['Lower', age] : null;
  const own = isOwn(s.gun);
  if (s.action === 'reload') {
    const duration = equip(s.gun, s.armory)?.reload ?? gun.reload;
    if (age < duration) {
      const at = reloadTime(age, duration);
      // The last free exposure puts the rim under the catch. Sampling 40 ms drawings at 15 Hz would skip it.
      return ['Reload', own && at === 28 / 15 ? 1.88 : at];
    }
  }
  if (s.action === 'fire' && age < gun.interval && !own) {
    // Controller sends a fresh shot each 120 ms. Begin on the first live
    // Gatling exposure, alternating its nine recorded bore and flame poses.
    const t = cycle(s, age);
    return [aim ? 'AimFire' : 'Fire', t];
  }
  if (usesJumpGrip(s)) return ['Idle', 0];
  if (s.walk! > 0.05) {
    const a = aim ? 'AimWalk' : s.sprint ? 'Sprint' : 'Walk';
    return [
      a,
      Number.isFinite(s.stepPhase) ? (((s.stepPhase! % 1) + 1) % 1) * gun.clips[a]!.durationMs * 0.001 : s.time || 0,
    ];
  }
  // A stopped shot settles on frame zero of the ready pose. No global timer
  // should switch the hand to an unrelated breathing frame at that boundary.
  if (own) return [aim ? 'ADS' : 'Idle', s.time ?? 0];
  return [aim ? 'ADS' : 'Idle', s.action === 'idle' ? age : 0];
}

/** Each gun's muzzle: logical emitter centres at rest in the same 192 × 108 grid as the sheet, its flash's
 *  colours and radius. Recoil lives in the registered cel. It is never applied to the grip twice. */
export const ports: Record<string, { hip: [number, number]; aim: [number, number]; colors: string[]; radius: number }> =
  {
    Crimson: {
      hip: [110, 62],
      aim: [96, 59],
      colors: ['255,58,40', '#ffb495', '#ff7863', '#d8353c'],
      radius: 26,
    },
    Jovian: {
      hip: [111, 64],
      aim: [96, 51],
      colors: ['232,177,108', '#fff9da', '#f9b15f', '#ed7c41'],
      radius: 22,
    },
    Saturnian: {
      hip: [110, 68],
      aim: [96, 59],
      colors: ['79,225,170', '#baffeb', '#73f9b4', '#428a78'],
      radius: 22,
    },
    Dorset: {
      hip: [109, 66],
      aim: [96, 58],
      colors: ['255,149,63', '#fff0aa', '#f19b41', '#bc5026'],
      radius: 27,
    },
    Gatling: {
      hip: [107, 64],
      aim: [111, 68],
      colors: ['255,153,71', '#fff5ce', '#ffb459', '#ce5e2e'],
      radius: 33,
    },
  };

/** Rotate once per snapshot of a new shot. The first shot has just spent round one. */
export function rotaryIndex(ammo = guns['Gatling']!.mag - 1) {
  return (guns['Gatling']!.mag - ammo + 8) % 9;
}

/** The fire clip's time for a shot `age` seconds old: the Gatling's shots step through its nine bore poses. */
export function cycle(s: WeaponState | Pick<WeaponState, 'gun' | 'ammo'>, age: number): number {
  if (s.gun !== 'Gatling') return age;
  return 0.24 + 0.12 * rotaryIndex(s.ammo) + age;
}

/** The gun as it stood when it went off, before its kick lifted it. */
export function ignition<S extends WeaponState>(s: S): S {
  return { ...s, action: 'fire', age: 0, ...(s.armory ? { armory: { ...s.armory, shot: 0 } } : {}) };
}

/** The muzzle on the 768×432 view, four of its pixels to a cel pixel; the view's centre without a gun. */
export function muzzle(s: WeaponState): [number, number] {
  if (isOwn(s.gun)) {
    const [clip, t] = pose(s) ?? ['Idle', 0];
    const [x, y] = ordnanceMouth(s, clip, frame(guns[s.gun]!.clips[clip]!, t)) ?? [96, 54];
    const [mx, my] = grip(s);
    return [(x + mx) * 4, (y + my) * 4];
  }
  const h = ports[s.gun!];
  if (!h) return [384, 216];
  const arm = equip(s.gun, s.armory);
  const view = lookup(arm?.weapon ?? guns[s.gun!]!.name, artSight(arm));
  if (view) {
    const port = firearmPort(firing(s, view), view);
    if (port) {
      const [mx, my] = grip(s);
      return [(port[0] + mx) * 4, (port[1] + my) * 4];
    }
  }
  const aim = s.aim > 0.5,
    clip = guns[s.gun!]!.clips[aim ? 'AimFire' : 'Fire']!;
  const cel = frame(clip, cycle(s, Math.max(0, s.age || 0)));
  const [x, y] = aim ? h.aim : h.hip,
    [dx, dy] = clip.recoilPx![cel]!;
  const [mx, my] = grip(s);
  return [(x + dx + mx) * 4, (y + dy + my) * 4];
}
