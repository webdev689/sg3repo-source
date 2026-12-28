// One private Operations run, controlled by the page. The worker lends it a fresh square of the live ground as it
// travels. Its contacts, travel clips, stamina, seats and vehicle motion are all resolved in the mission's Rust.
import { takeOut, type HandsOver } from '../../shared/doors.ts';
import type { Player } from '../../client/src/mission/run.ts';
import type { FieldDamage } from '../../client/src/mission/operations/fieldDamage.ts';
import { distance, type XZ } from '../../client/src/mission/operations/land.ts';
import type { Region } from '../../client/src/mission/operations/regions.ts';
import type { Camera } from '../../client/src/mission/render/g.ts';
import { EYE_FOV } from '../../client/src/mission/render/geometry.ts';
import type { Field } from '../../client/src/mission/scene/frame.ts';
import type { VehicleState } from '../../client/src/rules/vehicles.ts';
import { refresh } from './walkGround.ts';
import { walker } from './walker.ts';

export type MotionAction = 'jump' | 'slide' | 'vehicle' | 'recover';
export interface MotionInput {
  dt: number;
  x: number;
  z: number;
  sprint: boolean;
  brake: boolean;
  actions: readonly MotionAction[];
}

export interface MotionState extends XZ {
  yaw: number;
  driving: boolean;
  near: boolean;
  speed: number;
  gear: number;
  mode: string;
  stamina: number;
  sprint: boolean;
  low: boolean;
  tick: number;
  walk: number;
  bob: number;
  travel: NonNullable<Player['motion']>;
}

export interface SurveyRun {
  t: number;
  p: Pick<Player, 'x' | 'y' | 'z' | 'yaw' | 'pitch' | 'vx' | 'vz' | 'bob'> & { motion: MotionState['travel'] };
  driving: boolean;
  walk: number;
  sprint: boolean;
  stamina: number;
  vehicles?: VehicleState[];
  hatch?: { does: string };
}

interface Door extends HandsOver {
  reserve(length: number): number;
  survey_ground(address: number, length: number, start: number, x: number, z: number): number;
  survey_panther(x: number, z: number, yaw: number): number;
  survey_motion(x: number, z: number, yaw: number, pitch: number, buttons: number, ticks: number): bigint;
}

const bits = { jump: 1, slide: 2, vehicle: 4, recover: 8 };
const idle: MotionInput = { dt: 0, x: 0, z: 0, sprint: false, brake: false, actions: [] };

/** The operations feature exposes just these additional calls. The campaign run in the module is never touched. */
export function controller(instance: WebAssembly.Instance) {
  const door = instance.exports as unknown as Door,
    decoder = new TextDecoder();
  let owed = 0;
  return {
    ground(bytes: Uint8Array, at: XZ, start: boolean) {
      const address = door.reserve(bytes.length);
      try {
        new Uint8Array(door.memory.buffer, address, bytes.length).set(bytes);
        if (!door.survey_ground(address, bytes.length, Number(start), at.x, at.z))
          throw new Error('The survey ground did not fit the mission');
        if (start) owed = 0;
      } finally {
        door.release(address, bytes.length);
      }
    },
    call: (at: XZ, yaw: number) => !!door.survey_panther(at.x, at.z, yaw),
    advance(look: Pick<Camera, 'yaw' | 'pitch'>, input: MotionInput, aim: boolean, steady: boolean): SurveyRun {
      owed += Math.max(0, Math.min(0.2, input.dt)) * 60;
      const ticks = Math.floor(owed + 1e-8);
      owed -= ticks;
      const buttons =
        input.actions.reduce((held, key) => held | bits[key], 0) |
        (input.sprint ? 16 : 0) |
        (input.brake ? 32 : 0) |
        (aim ? 64 : 0) |
        (steady ? 128 : 0);
      const packed = door.survey_motion(input.x, input.z, look.yaw, look.pitch, buttons, ticks);
      if (!packed) throw new Error('No surveyor on the ground');
      return JSON.parse(decoder.decode(takeOut(door, packed))) as SurveyRun;
    },
  };
}

/** The map tracks the controlled actor, even while its camera swings behind it. */
export function motionOf(run: SurveyRun): MotionState {
  const { p, driving, walk, sprint, stamina } = run,
    car = driving ? run.vehicles?.[0] : undefined;
  const { x, z, yaw } = car ?? p;
  return {
    x,
    z,
    yaw,
    driving,
    walk,
    sprint,
    stamina,
    near: !driving && !!run.hatch,
    speed: car?.speed ?? Math.hypot(p.vx, p.vz),
    gear: car?.gear ?? 0,
    low: p.motion.low,
    bob: p.bob,
    tick: p.motion.tick,
    mode: p.motion.kind,
    travel: p.motion,
  };
}

/** Prefer a clear departure at the player. A cliff or a city alley may need the nearest stretch of road. */
function roadStarts(region: Region, at: XZ, yaw: number) {
  const candidates: { x: number; z: number; yaw: number; far: number }[] = [];
  for (const road of region.roads) {
    if (road.street) continue;
    for (let i = 2; i < road.line.length - 2; i += 3) {
      const p = road.line[i]!,
        to = road.line[i + 2]!;
      if (p.bridge) continue;
      const angle = Math.atan2(to.x - p.x, p.z - to.z);
      candidates.push({ x: p.x, z: p.z, yaw: angle + (Math.cos(yaw - angle) < 0 ? Math.PI : 0), far: distance(p, at) });
    }
  }
  return candidates.sort((a, b) => a.far - b.far);
}

export function movement(
  region: Region,
  damage: FieldDamage,
  engine: WebAssembly.Instance,
  mission: WebAssembly.Module,
) {
  const world = walker(region, damage, mission),
    run = controller(engine);
  let centre: XZ | undefined,
    version = -1,
    last: SurveyRun | undefined,
    field: Pick<Field, 'height' | 'solids' | 'stands'>;
  const load = (at: XZ, start = false) => {
    if (!start && centre && distance(at, centre) < refresh && damage.version === version) return;
    const { land, solids } = world.patch(at);
    run.ground(land, at, start);
    // DriveCamera's sweep reads only the local standing solids and the height at the eye.
    field = { solids, height: world.height, stands: () => true };
    centre = { x: at.x, z: at.z };
    version = damage.version;
  };
  const summon = (at: Camera) => {
    for (const shift of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) {
      const yaw = at.yaw + shift;
      if (run.call(at, yaw)) return yaw;
    }
    for (const p of roadStarts(region, at, at.yaw).slice(0, 48)) {
      load(p);
      if (run.call(p, p.yaw)) return p.yaw;
    }
    load(at);
    return undefined;
  };
  return (eye: Camera, start: boolean, request: MotionInput | undefined, aim: boolean, steady: boolean) => {
    if (start || !last) {
      last = undefined;
      eye = world.place(eye);
      load(eye, true);
    } else load(last.p);
    let input = request ?? idle,
      notice = '';
    const vehicle = input.actions.includes('vehicle'),
      was = last?.driving;
    if (vehicle && !was && !last?.hatch) {
      const yaw = summon(eye);
      if (yaw !== undefined) eye = { ...eye, yaw, pitch: -0.235 };
      else notice = 'No clear road for the Panther';
      input = { ...input, actions: input.actions.filter((key) => key !== 'vehicle') };
    }
    last = run.advance(eye, input, aim, steady);
    const { x, y, z, yaw, pitch } = last.p;
    const cam: Camera = { x, y, z, yaw, pitch, fov: EYE_FOV };
    if (vehicle && was && last.driving) notice = 'Stop beside clear ground to exit';
    return { cam, motion: motionOf(last), state: last, field, notice };
  };
}
