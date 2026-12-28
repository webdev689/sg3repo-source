import { pilot, roadBook, wrap, type Journey } from './crossing.ts';
import type { Region } from '../../client/src/mission/operations/regions.ts';
import type { movement } from './movement.ts';
import type { Draw } from './messages.ts';
type Pose = ReturnType<ReturnType<typeof movement>>;
// Match the display refresh between steering samples. Only the rendered pose is
// blended. Contacts, odometry and handover all use the latest physics result.
export function present(previous: Pose | undefined, latest: Pose, t: number): Pose {
  if (!previous || previous.motion.driving !== latest.motion.driving || t >= 1) return latest;
  const a = previous.state,
    b = latest.state,
    u = Math.max(0, t);
  const mix = (x: number, y: number) => x + (y - x) * u;
  type Place = Pick<Pose['cam'], 'x' | 'y' | 'z' | 'yaw' | 'pitch'>;
  const between = <T extends Place>(from: T, to: T): T => ({
    ...to,
    x: mix(from.x, to.x),
    y: mix(from.y, to.y),
    z: mix(from.z, to.z),
    yaw: from.yaw + wrap(to.yaw - from.yaw) * u,
    pitch: mix(from.pitch, to.pitch),
  });
  const state = { ...b, t: mix(a.t, b.t), p: between(a.p, b.p) };
  const old = a.vehicles?.[0],
    car = b.vehicles?.[0];
  if (b.driving && old && car && car.id === old.id) {
    state.vehicles = [{ ...between(old, car), roll: mix(old.roll, car.roll), steer: mix(old.steer, car.steer) }];
  }
  return { ...latest, cam: between(previous.cam, latest.cam), state };
}
// One continuous series of control inputs. Never seek, respawn or call the recovery action.
// Use 1/20 s steering decisions with the mission's normal 60 Hz tick, independent of the display.
export function convoyRun(region: Region, walk: ReturnType<typeof movement>, option: number) {
  const plan = roadBook(region, option);
  if (!plan) return;
  const drive = pilot(plan);
  let previous: Pose | undefined,
    last: Pose | undefined,
    elapsed = 0,
    info: Journey | undefined,
    front = 0.04;
  return (request: Draw) => {
    elapsed += Math.max(0, Math.min(0.2, request.motion?.dt ?? 0));
    while ((!last || elapsed >= 0.05 - 1e-7) && !info?.done) {
      const dt = last?.motion ? 0.05 : 0;
      elapsed -= dt;
      const leg = drive(last?.cam ?? plan.start, last?.motion, dt);
      info = leg.info;
      front = leg.weather;
      previous = last;
      last = walk(
        leg.cam,
        !last,
        leg.input,
        false,
        request.steady,
        { time: request.time, missionSeed: request.missionSeed, weather: front },
        true,
      );
    }
    request.weather = front;
    request.cockpit = true;
    request.aim = false;
    request.gun = true;
    return { actor: present(previous, last!, info!.done ? 1 : elapsed / 0.05), info: info! };
  };
}
