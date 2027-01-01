// Aiming indicators and wounds all use the simulation clock. A pause, seek, or repeated
// frame must never apply an extra hit or restart a flash.
import { BOOST_RISE, GRAVITY } from '../../../../generated/messages/ts/flight.ts';
import { TICK_HZ } from '../../../../generated/messages/ts/rules.ts';
import { issues, REACH, STRIKE } from '../hostiles/soldierIssue.ts';
import type { Host, Player, Run } from '../run.ts';
import { angle, atan2, clamp, hypot } from './shared.ts';
import { pendingStrike, segment, threatens } from './assaultMark.ts';
import { contactTime } from '../hostiles/assaultPose.ts';
import { boots } from './level.ts';
import { stageOf } from '../../platform/introStage.ts';

type Confirm = 'guard' | 'hit' | 'kill' | 'weak' | 'break' | '';

/** Echoes only belong to the round that produced them. A later hit on an add is a normal hit. */
export function confirmed(s: Pick<Run, 't' | 'hit' | 'hitKind' | 'host'>): Confirm {
  if (s.hit <= 0) return '';
  if (s.hitKind !== 'hit') return s.hitKind;
  const boss = s.host.find((e) => e.kind === 'bulwark');
  if (!boss?.echo) return 'hit';
  const then = s.t - (1 - s.hit) / 5.2;
  if (!boss.echo.some((echo) => echo && Math.abs(echo.born - then) < 0.008)) return 'hit';
  return Math.abs((boss.shattered ?? -1) - then) < 0.008 ? 'break' : 'weak';
}

/** A world-space bearing swings with the camera. A second contact from the same
 * direction refreshes the arc and contributes to the health change exactly once. */
export function injuries(s: Pick<Run, 't' | 'hurt' | 'from' | 'incoming' | 'p'>) {
  const marks: { yaw: number; power: number; loss: number }[] = [];
  let loss = 0;
  if (s.hurt > 0) {
    for (const hit of s.incoming ?? []) {
      const age = s.t - hit.born;
      if (age < 0 || age >= 0.65 || hit.loss <= 0) continue;
      loss += hit.loss;
      const yaw = angle(hit.bearing - s.p.yaw);
      const power = clamp(1 - age / 0.65);
      const mark = marks.find((m) => Math.abs(angle(m.yaw - yaw)) < 0.56);
      if (!mark) marks.push({ yaw, power, loss: hit.loss });
      else {
        mark.loss += hit.loss;
        if (power >= mark.power) Object.assign(mark, { yaw, power });
      }
    }
    if (!s.incoming && typeof s.from === 'number') marks.push({ yaw: s.from, power: s.hurt, loss: 0 });
  }
  return { loss: Math.round(loss * 10) / 10, marks };
}

// Predict down to the `floor` under the player, using the same tick boundaries and boost samples as the room.
// A ceiling hit switches to a free fall. A midair ignition keeps the height it started with.
export function feetAt(p: Player, seconds: number, floor = 0): number {
  const m = p.motion;
  if (!m) return 0;
  if (m.velocity === undefined || !['jump', 'boost', 'fall'].includes(m.kind)) return m.height;
  let ticks = Math.ceil(Math.max(0, seconds) * TICK_HZ);
  let height = m.height;
  let velocity = m.velocity;
  const end = BOOST_RISE.length - 1;
  if (m.kind === 'boost' && !m.clipped && m.tick < end) {
    const until = Math.min(end, m.tick + ticks);
    height += BOOST_RISE[until]! - BOOST_RISE[m.tick]!;
    ticks -= until - m.tick;
    velocity = (BOOST_RISE[end]! - BOOST_RISE[end - 1]!) * TICK_HZ;
  }
  const dt = ticks / TICK_HZ;
  return Math.max(floor, height + dt * (velocity - 0.5 * GRAVITY * dt));
}

/** When each blow lands after it is begun, how far it reaches and how far above or below: a bite, a swing and the
 *  Honorblade, as foes.rs and swing.rs deal them. */
const blows = {
  skitter: { at: 0.45, reach: 1.7, tall: 0.7 },
  husk: { at: 0.45, reach: 2.18, tall: 1.52 },
  soldier: { at: STRIKE, reach: REACH, tall: 1.2 },
} as const;

/** Only telegraph a live blow during its windup. The target that will connect first owns a crowded bearing. A player
 *  in the air comes down on the `floor`. */
export function swipes(p: Player, enemies: readonly Host[], blocked: (enemy: Host) => boolean, floor = 0, slot = 0) {
  const marks: { yaw: number; progress: number }[] = [];
  for (const e of enemies) {
    if (e.hp <= 0 || e.t < 0 || e.shrike || e.status !== 'attack') continue;
    let progress: number, yaw: number;
    if (e.assault) {
      const a = e.assault;
      // Grips can only hit their original victim. A blast still threatens anyone in its footprint.
      if (a.victim !== slot && ['latch', 'grab', 'throw', 'tendril'].includes(a.move)) continue;
      if (!pendingStrike(a) || (!['detonate', 'trap', 'corruption'].includes(a.move) && blocked(e))) continue;
      let i = a.beat;
      for (; i < a.hits; i++) {
        const at = contactTime(a, i);
        if (threatens(a, p.x, p.z, i, feetAt(p, Math.max(0, at - a.age), floor))) break;
      }
      if (i === a.hits) continue;
      const start = i ? contactTime(a, i - 1) : 0;
      progress = clamp((a.age - start) / Math.max(0.001, contactTime(a, i) - start));
      const { from, shape } = segment(a, i);
      const source = shape === 'destination' && Math.hypot(from[0] - p.x, from[2] - p.z) < 0.35 ? a.origin : from;
      yaw = angle(atan2(source[0] - p.x, p.z - source[2]) - p.yaw);
    } else {
      if (e.kind !== 'skitter' && e.kind !== 'husk' && !(e.kind === 'soldier' && e.rifle?.blade)) continue;
      const { at, reach, tall } = blows[e.kind];
      if (e.dealt || e.age >= at) continue;
      const dx = e.x - p.x,
        dz = p.z - e.z;
      if (hypot(dx, dz) >= reach || blocked(e)) continue;
      const height = feetAt(p, at - e.age, floor);
      if (Math.abs(height - (e.lift ?? 0)) >= tall) continue;
      yaw = angle(atan2(dx, dz) - p.yaw);
      progress = clamp(e.age / at);
    }
    const existing = marks.find((m) => Math.abs(angle(m.yaw - yaw)) < 0.58);
    if (!existing) marks.push({ yaw, progress });
    else if (progress > existing.progress) Object.assign(existing, { yaw, progress });
  }
  return marks;
}

// A locked rifle fires down a fixed lane. The room cancels the lock behind cover,
// when suppressed or when the player moves three metres. A sideways step can leave
// the whole burst earlier. Keep the warning off the sights as soon as it does.
export function rifleLanes({
  p,
  host,
  step,
  dead,
  craters = [],
}: Pick<Run, 'p' | 'host' | 'step' | 'dead'> & Partial<Pick<Run, 'craters'>>) {
  const lanes: { yaw: number; progress: number; firing: boolean; remaining: number }[] = [];
  if (dead || !stageOf(step).riflemen) return lanes;
  for (const e of host) {
    const rifle = e.rifle;
    if (e.assault || !rifle || rifle.blade || e.kind !== 'soldier' || e.hp <= 0 || e.t < 0 || e.status !== 'attack')
      continue;
    if (rifle.reloading || rifle.suppressed > 0 || (!e.wind && !e.dealt)) continue;
    const ax = rifle.aim[0] - e.x,
      az = rifle.aim[2] - e.z,
      dx = p.x - e.x,
      dz = p.z - e.z;
    const range = hypot(ax, az);
    if (range < 0.001 || dx * ax + dz * az <= 0 || hypot(dx - ax, dz - az) > 3) continue;
    const { burst, spread } = rifle.drill ?? issues[rifle.class];
    const sent = rifle.burst ?? (e.wind ? 0 : 1);
    const remaining = Math.min(burst - sent, rifle.rounds ?? burst);
    if (remaining <= 0) continue;
    // A low slide and a boost can pass entirely underneath or above a fixed burst.
    // Use the same eye-to-body interval as the room, over the live crater surface.
    const muzzle = 1.438 + boots(e, craters);
    const along = (dx * ax + dz * az) / (range * range);
    // Every third round starts the climb again.
    const beats = Array.from({ length: Math.min(3, remaining) }, (_, i) => (sent + i) % 3);
    const height = (beat: number) => muzzle + along * (rifle.aim[1] - muzzle + spread * (beat * 0.105 - 0.08));
    if (height(Math.min(...beats)) >= p.y + 0.18) continue;
    if (height(Math.max(...beats)) < p.y - (p.motion?.low ? 0.82 : 1.58)) continue;
    // The two ranging rounds bracket the centre. Widen their envelope with
    // distance and include the pilot's body, just as the room does in rifle_shot.
    const bracket = spread * Math.max(0.4 + 0.012 * range, 0.25 + 0.017 * range);
    const width = 0.33 + (bracket * hypot(dx, dz)) / range;
    if (Math.abs(dx * az - dz * ax) > width * range) continue;
    const yaw = angle(atan2(-dx, dz) - p.yaw),
      progress = e.wind ? rifle.charge : 1,
      firing = !e.wind;
    const other = lanes.find((lane) => Math.abs(angle(lane.yaw - yaw)) < 0.47);
    if (!other) lanes.push({ yaw, progress, firing, remaining });
    else if (progress > other.progress || (firing && !other.firing))
      Object.assign(other, { yaw, progress, firing, remaining });
  }
  return lanes;
}
