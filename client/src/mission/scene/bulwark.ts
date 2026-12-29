// Keep advice in lockstep with the actual rounded lanes and the feet test in foes.rs.
import { TICK_HZ } from '../../../../generated/messages/ts/rules.ts';
import type { VehicleState } from '../../rules/vehicles.ts';
import { hullHalf } from '../repairs.ts';
import type { Host, Player, Volley } from '../run.ts';
import { feetAt } from './signals.ts';
import { areaDist, bulwarkTime, bulwarkPose, clamp, ease, max, min, pi, sin, cos } from './shared.ts';

// Keep the room's stride clock local to the guardian and its effects. The authored
// windup, hit and collapse take priority, even when the last locomotion was a walk.
export function guardianClock(foe: Host, time: number): [string, number] {
  if (foe.hp > 0 && foe.assault) {
    // Mirror Cast::boss_pose for both the Vault billboard and the articulated field rig.
    // Scoop and hold, raise and slam, or recoil between individual debris impacts.
    const { age, wind, active, end, move, hits } = foe.assault;
    const { contact, windup, recover } = bulwarkTime;
    const start = wind - contact;
    if (age < start) {
      const u = clamp(age / start);
      const lift = move === 'throw' ? ease(u) : move === 'stomp' ? u * (2 - u) : move === 'debris' ? u * u : u;
      return ['windup', windup * lift];
    }
    const elapsed = age - wind;
    if (elapsed < 0) {
      const u = clamp((age - start) / contact);
      const strike = move === 'throw' ? ease(u) : move === 'stomp' ? u * u : move === 'debris' ? u * (2 - u) : u;
      return ['attack', contact * strike];
    }
    const restore = ease((elapsed - active) / (end - wind - active));
    let follow: number;
    if (move === 'throw') follow = 0.23 * ease(elapsed / active) + 0.77 * restore;
    else if (move === 'stomp') follow = ease(elapsed / (end - wind));
    else if (move === 'debris') {
      const beat = clamp(elapsed / active) * hits;
      const u = beat - Math.floor(beat);
      follow = u * (1 - u) + restore;
    } else return ['attack', age - start];
    return ['attack', contact + (recover - contact) * follow];
  }
  const sample = bulwarkPose(foe, time);
  return sample[0] === 'walk' && foe.stride !== undefined ? ['walk', foe.stride * 0.8] : sample;
}

// Phase identifiers remain the room's mechanical contract. The same family of
// lanes can have very different spacing and recovery depending on its caster.
const casts: Partial<Record<NonNullable<Host['form']>, Readonly<Record<number, string>>>> = {
  ravager: { 1: 'SICKLE', 5: 'PINCERS' },
  amalgamation: { 0: 'ERUPTION', 3: 'LOW BLOOM', 5: 'EMBRACE' },
  tyrant: { 2: 'TRIDENT', 3: 'LOW SWEEP', 5: 'CROWN' },
};
const names = ['STRIKE', 'RUPTURE', 'TRIPLE RIFT', 'LOW WAVE', 'CHARGE', 'CROSSCUT'];

/** How long before a strike lands to step out of it, or to jump a low wave, seconds. */
export const STEP_WINDOW = 0.45;

const title = (v: Volley, form?: Host['form']) => (form && casts[form]?.[v.phase]) ?? names[v.phase] ?? 'STRIKE';

/** `ground` is how high the ground is under them. The vault gives none: only a low wave passes under anybody there. */
export function lockAdvice(v: Volley, p: Player, t: number, jump: string | null, ground?: number, form?: Host['form']) {
  const low = v.phase === 3,
    remaining = v.finish - t,
    ready = remaining <= STEP_WINDOW,
    m = p.motion,
    inFlight = m && (m.kind === 'jump' || m.kind === 'boost' || m.kind === 'fall'),
    floor = ground ?? 0,
    height = m?.height ?? floor;
  // The vault's tall attacks cannot be jumped. In the field a boost can
  // carry the feet over a tall strike. Check both the blow and the next tick.
  const level = floor + (low ? 0.25 : ground === undefined ? Infinity : 1.55),
    clears = (rest: number) => feetAt(p, rest, floor) >= level;
  const rising = ready && inFlight && clears(remaining) && clears(remaining + 1 / TICK_HZ);
  // It passes under feet this high as it lands: those of a jump, or of whoever stands on a floor above it.
  const above = (!inFlight || rising) && height >= level;
  // The deck blocks the shock for a soldier standing more than 1.2 m below it.
  const beneath = ground !== undefined && !inFlight && height < floor - 1.2;
  const safe = beneath || above || v.tracks.every(([a, b]) => areaDist(p, a, b) > v.radius);
  // Allow three ticks to clear the wave and one for input. At a ledge the
  // same button climbs, and a second press in flight cannot start a jump.
  const blocked = !jump || p.tired || p.stam < 10 || m?.kind === 'climb' || m?.kind === 'mantle' || (m?.ledge ?? 0) > 0;
  let action = 'MOVE';
  if (safe) action = 'CLEAR';
  else if (rising) action = 'RISING';
  else if (low && !inFlight && !blocked && remaining >= 4 / TICK_HZ) action = ready ? jump : 'JUMP SOON';
  const name = title(v, form);
  return { safe, name, action, label: name + '   /   ' + action };
}

/** The same for a hull, which field.rs tests by three discs along it, whatever the blow. A hull clears one from out of
 *  its lanes, or off the ground as it lands. `floor` is the ground's level under it, before any crater. */
export function hullAdvice(v: Volley, hull: VehicleState, t: number, floor: number, form?: Host['form']) {
  const [half, long] = hullHalf[hull.frame],
    nose = max(0, long - half),
    out = [-nose, 0, nose].every((back) => {
      const at = { x: hull.x - back * sin(hull.yaw), z: hull.z + back * cos(hull.yaw) };
      return v.tracks.every(([a, b]) => areaDist(at, a, b) > v.radius + half);
    }),
    remaining = max(0, v.finish - t),
    up = hull.y - floor,
    { contact, vy } = hull.roam ?? {},
    // Where it stands it stays. In the air it falls at 16 metres a second squared (springs.rs), and only a Mastiff's
    // state says how fast it goes, so another hull there is told to move. Below the floor it is under a bridge.
    off = up < 0 ? -up : contact ? up : vy === undefined ? 0 : up + remaining * (vy - 8 * remaining),
    safe = out || off >= 1.25;
  return { safe, name: title(v, form), action: safe ? 'CLEAR' : 'MOVE' };
}

// Shared with foes::CARAPACE. This window reduces incoming damage without closing the socket.
export const carapace = 1.2;
/** The core's full health and each shoulder's, as foes::BULWARK_HEALTH has them: what their meters fill to. */
export const bulwarkHealth = { core: 54, shoulder: 33 } as const;
export const braced = (e: Host, t: number) =>
  e.hp > 0 && typeof e.shattered === 'number' && t >= e.shattered && t - e.shattered < carapace;

/** Project a normal sidestep with the vault's 60 Hz acceleration and current momentum.
 * Stop one stride beyond the widest lane so we point to a nearby gap, not through it.
 * All lanes must clear. A 4 cm tie keeps the cue steady across small look changes. */
export function escape(v: Volley, p: Player, remaining: number, aiming: boolean) {
  if (p.motion && p.motion.kind !== 'ground') return null;
  const speed = p.motion?.low ? 1.84 : aiming ? 2.32 : 3.95;
  const ticks = Math.floor(60 * clamp(remaining, 0, 2.55 / speed));
  // Summing the velocity recurrence in tick.rs gives the distance due to
  // the current velocity and the distance due to the new stick direction.
  const coast = (1 - Math.exp((-15 * ticks) / 60)) / (60 * Math.expm1(15 / 60));
  const reach = (ticks / 60 - coast) * speed;
  const x = p.x + p.vx * coast;
  const z = p.z + p.vz * coast;
  let best: number | null = null;
  let far = 0.04;
  for (const step of [1, -1, 2, 0, 1.5, -1.5, 0.5, -0.5]) {
    const dir = (step * pi) / 2;
    const yaw = dir + p.yaw;
    const at = { x: clamp(x + sin(yaw) * reach, -7.45, 7.45), z: clamp(z - cos(yaw) * reach, -79.2, -52.9) };
    const space = min(...v.tracks.map(([a, b]) => areaDist(at, a, b))) - v.radius;
    if (space > far + 0.04) {
      far = space;
      best = dir;
    }
  }
  return best;
}
