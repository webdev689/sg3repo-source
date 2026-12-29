// Only the introductory gunner ride. The driving rule owns landings, repairs and how close the Axis is.
// The rattle, grit and spray follow the same stretches of ground that the wheels and the road picture use.
import { resonance } from '../mission/scene/axisSound.ts';
import { clamp } from '../mission/scene/shared.ts';
import { roughAt, wetAt } from '../mission/vehicles/road.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import type { HeldSound } from '../platform/strikeSounds.ts';
import type { MissionState } from '../rules/mission.ts';

type Run = Pick<MissionState, 't' | 'p' | 'dead' | 'vehicles' | 'pursuit'>;

export function pursuitSounds(run: Run, last: Run | null, send: (command: ScoreCommand) => void): HeldSound[] {
  const chase = run.pursuit;
  if (!chase || run.dead) return [];
  const car = run.vehicles?.find(({ id }) => id === chase.ride);
  if (!car?.running || car.wrecked !== null) return [];
  const speed = clamp(Math.abs(car.speed) / 22);
  const rough = roughAt(car.z),
    wet = wetAt(car.z);
  const slip = clamp(Math.max(car.skid, Math.abs(car.slip ?? 0) / 6));
  // The gunner can turn all the way round, reversing the cabin's left and right.
  const yaw = (car.yaw ?? 0) - run.p.yaw;
  const across = Math.cos(yaw),
    ahead = Math.sin(yaw);
  const lean = clamp((car.roll ?? 0) * 7, -1, 1) * across;
  const sounds: HeldSound[] = [];
  if (last && !last.dead && last.pursuit?.ride === car.id && run.t > last.t && run.t - last.t < 0.5) {
    const hit = chase.landing;
    if (hit !== null && hit !== undefined && hit > last.t && hit <= run.t && hit !== last.pursuit.landing) {
      send({ kind: 'fx', voice: 'doorHit2', pan: -0.4 * lean, gain: 1.08, rate: 0.75 });
      send({ kind: 'fx', voice: 'looseGlass', pan: 0.55 * across, gain: 0.59, rate: 1.16 });
    }
    if (chase.repairing && !last.pursuit.repairing)
      send({ kind: 'fx', voice: 'repair', gain: 0.74, pan: 0.52 * across });
  }
  // The road continues under a jump. Keep the same loops, but drop the tyre sounds until the
  // springs load again. Earlier recordings of the drive have no suspension telemetry.
  const contact = car.roam?.contact ?? 1;
  const force = speed * (0.83 * rough + 0.32 * slip);
  if (force > 0.02) {
    sounds.push({
      id: 'rattle' + car.id,
      voice: 'called.rattle',
      gain: force * contact,
      rate: 0.81 + 0.47 * speed,
      pan: -0.48 * lean,
    });
    const dirt = force * (1 - 0.89 * wet);
    sounds.push({
      id: 'gravel',
      voice: 'axis.wave',
      gain: 0.27 * dirt * contact,
      rate: 0.93 + 0.51 * speed,
      pan: -0.33 * ahead - 0.26 * lean,
      cut: 1050 + 1740 * slip,
    });
  }
  const wash = speed * wet;
  if (wash > 0.01) {
    // Spray over the windscreen and the wake behind the vehicle come from opposite directions.
    sounds.push(
      {
        id: 'spray',
        voice: 'air.rain',
        gain: 0.97 * wash * contact,
        rate: 0.91 + 0.45 * speed,
        pan: 0.58 * ahead - 0.31 * across,
      },
      {
        id: 'wake',
        voice: 'air.surf',
        gain: 1.16 * wash * contact,
        rate: 1.21 + 0.44 * speed,
        pan: -0.56 * ahead + 0.4 * across,
      },
    );
  }
  const strength = clamp(chase.omen ?? 0);
  if (strength > 0.01) sounds.push(resonance(0.37 * strength, 0.51 * ahead, 0.12 * strength));
  return sounds;
}
