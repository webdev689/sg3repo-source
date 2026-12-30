// Vehicle sights use the room’s eye height and the latest local look. Older rooms still supply an external boom.
import { stageOf } from '../../platform/introStage.ts';
import { MASTIFF_RECHARGE, type RideState, type VehicleState } from '../../rules/vehicles.ts';
import {
  called,
  firstPersonGun,
  gunned,
  mastiffBlow,
  mastiffPace,
  mastiffStep,
  type Mount,
  withGear,
} from '../mount.ts';
import type { Camera } from '../render/g.ts';
import { basis } from '../render/geometry.ts';
import type { Run } from '../run.ts';
import { cabinReady } from '../vehicles/cabin.ts';
import { spanAt } from '../vehicles/roadBreaks.ts';
import { pantherSeat } from '../vehicles/pantherSeat.ts';
import type { Floor } from '../vehicles/vehicle.ts';
import { groundClearance } from './cameraClearance.ts';
import { DriveCamera, lens } from './driveCamera.ts';
import { edge, field, prefs, rearView, vehicleThirdPerson } from './frame.ts';
import { abs, clamp, cos, ease, hypot, max, min, mix, sin } from './shared.ts';

/** External eye for a room that still casts its aim ray from a boom. */
function hung(car: VehicleState, { boom }: Mount, yaw: number, pitch: number, floor: Floor) {
  const [arm, side, high, tip] = boom,
    out = arm * cos(pitch - tip),
    x = car.x + cos(yaw) * side - sin(yaw) * out,
    z = car.z + sin(yaw) * side + cos(yaw) * out;
  return { x, y: max(car.y + high - arm * sin(pitch - tip), floor(x, z) + 0.55), z };
}

const driving = new DriveCamera();
/** A called vehicle's lens by how far it is tipped up over the roof, from the hip, and down the sights. */
const LENS = { panther: [1.76, 1.45, 2.9], meerkat: [1.72, 1.42, 2.7], mastiff: [1.55, 1.31, 2.55] } as const;
/** How far under the look a boom runs that is not tipped up at all. */
const UNDER = 0.055;

/** How much of their shake a ride and a swing of the blade give the view. */
export const SOFT = 0.25;

/** One sharp impulse and a much smaller rebound. Both ends meet the resting pose. */
const pulse = (phase: number) => 1.8 * sin(4 * Math.PI * phase) * Math.exp(-5.5 * phase);

/** The feet and the booster move the eye along the sight line and roll it about that line.
 * The room leaves 25 cm behind the eye. Stay inside that allowance and ease off over a wall. */
function mastiffRide(
  view: Camera & { fov: number },
  car: VehicleState,
  mount: Mount,
  look: Run['p'],
  strength: number,
  floor: Floor,
) {
  const { roam } = car;
  const gain = strength * (1 - mount.close) ** 2;
  if (!roam || !gain) return;
  const step = mastiffStep(car);
  const side = Math.floor(step) % 2 ? 1 : -1;
  const pace = mastiffPace(car);
  const sprint = ease((pace - 0.65) / 0.31);
  const age = MASTIFF_RECHARGE - (roam.jet ?? 0);
  const lift = ease(age / 0.13) * ease((0.78 - age) / 0.58);
  const left = roam.settle ?? 0;
  const landing = left && mastiffBlow(roam) * pulse(1 - left);
  const charge = max(ease(roam.windup ?? 0), 1 - ease(age / 0.115));
  const strike = roam.contact * (1 - charge) * (1 - left) * pace ** 2 * pulse(step % 1);
  view.roll = gain * (side * 0.021 * strike + 0.026 * landing - 0.009 * lift);
  view.fov += gain * (0.048 * sprint + 0.012 * strike + 0.104 * lift - 0.027 * charge - 0.046 * landing);
  // A periscope cannot slide through a low ceiling. Keep its feedback in the lens and roll.
  if (mount.boom[0] === 0) return;
  const clear = 1 - ease((mount.boom[3] - UNDER) / 0.3);
  const pull = gain * clear * clamp(0.085 * strike + 0.18 * lift - 0.05 * charge - 0.15 * landing, -0.16, 0.18);
  if (!pull) return;
  const back = pull * cos(look.pitch);
  const x = view.x - back * sin(look.yaw);
  const y = view.y - pull * sin(look.pitch);
  const z = view.z + back * cos(look.yaw);
  if (y >= floor(x, z) + 0.55) Object.assign(view, { x, y, z });
}

/** Feel the sprung mass rather than the slope. Roll around the sight ray and change the lens
 * slightly under compression. Do not move the muzzle, turn the eye or change the player's aim. */
function chassis(car: VehicleState, strength: number) {
  const { roam } = car;
  if (!roam || !strength || roam.tipped || roam.tumbles || !roam.contact || car.wrecked !== null)
    return { roll: 0, focus: 0 };
  const tank = car.frame === 'meerkat';
  const roll = car.roll - roam.grade[1];
  const pitch = car.pitch - roam.grade[0];
  const travel = roam.springs?.length ? roam.springs.reduce((sum, v) => sum + v, 0) / roam.springs.length : 0;
  const gain = strength * roam.contact;
  return {
    roll: gain * clamp(roll * (tank ? 0.59 : 0.37), -0.036, 0.036),
    focus: gain * clamp(pitch * (tank ? 0.64 : 0.43) - 0.14 * travel, -0.042, 0.042),
  };
}

/** Vertical field of view at the wide and magnified stops. Zoom never translates a sight through cover. */
const OPTICS = { panther: [1.09, 0.64], meerkat: [1.04, 0.54], mastiff: [1.16, 0.66] } as const;

/** Distance behind and above each station in metres. Leave room for the whole hull at the wide stop. */
const TRAIL = { panther: [9, 2.35], meerkat: [11.5, 2.95], mastiff: [11.4, 3.1] } as const;

/** Ease the outside camera under a bridge before the arm reaches the parapet. */
export function roadDrop(
  run: Pick<Run, 'pursuit' | 't'>,
  eye: Pick<Camera, 'x' | 'y' | 'z'>,
  end: Pick<Camera, 'x' | 'y' | 'z'>,
) {
  const chase = run.pursuit;
  if (!chase?.hazards) return 0;
  let drop = 0;
  for (const hazard of chase.hazards) {
    if (hazard.kind !== 'support') continue;
    const { x, z, y, broken } = hazard;
    const gap = max(0, max(min(eye.z, end.z) - z, z - max(eye.z, end.z)));
    if (gap > 16) continue;
    const { left, right } = spanAt(chase.road, x, z);
    if (min(eye.x, end.x) > right + 1 || max(eye.x, end.x) < left - 1) continue;
    const near = 1 - ease(clamp((gap - 3.25) / 12));
    const settled = broken === null ? 0 : ease(clamp((run.t - broken - 0.68) / 0.45));
    drop = max(drop, near * (1 - settled) * max(0, end.y - (y + 4.34)));
  }
  return drop;
}

/** Keep the boom on the local look, independent of hull yaw, turret lag and aim assist. A change of
 * target range moves the projected sight on the glass without whipping the camera up or down. */
function behindGun(run: Run, car: VehicleState, mount: Mount, eye: Camera, floor: Floor): Camera {
  const { yaw, pitch } = run.p;
  const { F, U } = basis({ yaw, pitch, x: 0, y: 0, z: 0 });
  const [arm, lift] = TRAIL[car.frame];
  let lower = 0;
  const back = (portion: number) => ({
    x: eye.x + (U[0] * lift - F[0] * arm) * portion,
    y: eye.y + (U[1] * lift - F[1] * arm - lower) * portion,
    z: eye.z + (U[2] * lift - F[2] * arm) * portion,
  });
  lower = roadDrop(run, eye, back(1));
  const reach = hypot(arm, lift);
  let free = 1;
  if (field && !run.pursuit) free = groundClearance(field, eye, reach)(run, eye, back(1));
  else {
    // On the scripted road the surface comes from the chase instead of a mission field.
    const steps = Math.ceil(reach * 2);
    for (let step = 1; step <= steps; step++) {
      const { x, y, z } = back(step / steps);
      const blocked = run.pursuit?.hazards?.some((item) => {
        if (item.broken !== null) return false;
        const pier = item.kind === 'support';
        return (
          abs(z - item.z) < (pier ? 1.42 : 1.82) &&
          abs(x - item.x) < (pier ? 1.42 : 1.97) &&
          y < item.y + (pier ? 5.3 : 3)
        );
      });
      if (blocked || y < floor(x, z) + 0.35) {
        free = (step - 1) / steps;
        break;
      }
    }
  }
  // A bridge or wall can leave the camera inside the turret. Use the clear optic until there is room.
  if (free * arm < 5.4) return eye;
  const [x, y, z] = mount.target;
  const range = hypot(x - eye.x, y - eye.y, z - eye.z);
  return {
    ...back(free),
    yaw: eye.yaw,
    pitch: eye.pitch - Math.atan2((lift - lower) * free, arm * free + 30),
    fov: eye.fov!,
    roll: eye.roll!,
    look: [yaw, pitch],
    // The room supplies range and impact. Keep unsent mouse motion on the same ray as the optic.
    focus: [eye.x + range * F[0], eye.y + range * F[1], eye.z + range * F[2]],
  };
}

/** The camera: the eye and the look are the rules', so the crosshair and the gun agree. */
export function rideCamera(run: Run, mount: RideState, steady: boolean, floor: Floor): Camera {
  const { p, t, shake, recoil } = run;
  const motion = steady ? 0 : (prefs.shake ?? 1);
  const strength = SOFT * motion;
  const car = withGear(
    run.vehicles!.find((each) => each.id === mount.id)!,
    run.conquest,
  );
  const kick = run.pursuit && gunned(mount) ? strength * (1 - mount.close) ** 2 : strength;
  const jolt = kick * shake * (sin(t * 83) * 0.03 + sin(t * 121) * 0.02);
  if (gunned(mount) && (firstPersonGun(mount) || run.pursuit?.ride === car.id)) {
    if (run.dead || car.hp <= 0 || car.wrecked !== null || car.roam?.tumbles || car.roam?.tipped) {
      const view = driving.view(run, car, { orbit: 0 }, field, edge.w / edge.h > 1.25, false, motion);
      return { ...view, roll: steady ? 0 : view.roll! };
    }
    const [wide, narrow] = OPTICS[car.frame];
    const gain = strength * (1 - mount.close) ** 2;
    const rumble = car.frame === 'mastiff' ? 0 : gain * clamp(abs(car.speed) / 20);
    const body = chassis(car, car.frame === 'mastiff' ? 0 : gain);
    // Field and chase both send a centred, zero-arm eye. Legacy chase packets start behind
    // the gun, so advance one arm on that packet's ray before drawing the sight.
    const arm = mount.boom[0];
    const eye = arm ? hung(car, mount, p.yaw, p.pitch, floor) : { x: car.x, y: car.y + mount.boom[2], z: car.z };
    // Suspension and recoil change the lens, leaving the aim line fixed between ticks.
    const view: Camera & { fov: number } = {
      gunner: car.id,
      x: eye.x + arm * sin(p.yaw) * cos(p.pitch),
      y: eye.y + arm * sin(p.pitch),
      z: eye.z - arm * cos(p.yaw) * cos(p.pitch),
      yaw: p.yaw + jolt,
      pitch: p.pitch + jolt * 0.7,
      roll: body.roll + rumble * (0.034 * clamp(car.roll, -0.5, 0.5) + 0.003 * sin(t * 37)),
      fov: mix(wide, narrow, ease(mount.close)) + body.focus + 0.03 * rumble + 0.018 * gain * recoil,
    };
    if (run.pursuit && jolt) {
      // The glass can kick without dragging the gunner's mark off the unsent look.
      const { F } = basis({ ...view, yaw: p.yaw, pitch: p.pitch });
      view.look = [p.yaw, p.pitch];
      view.focus = [view.x + F[0] * 30, view.y + F[1] * 30, view.z + F[2] * 30];
    }
    if (car.frame === 'mastiff') {
      view.mountMotion = motion;
      mastiffRide(view, car, mount, p, strength, floor);
    }
    if (vehicleThirdPerson && (!run.pursuit || stageOf(run.step).mounted))
      return behindGun(run, car, mount, view, floor);
    return view;
  }
  if (called(mount)) {
    const rolling = car.roam?.tumbles || car.roam?.tipped;
    const orbit = 'orbit' in mount ? mount.orbit : 0;
    const drive = () => driving.view(run, car, { orbit }, field, edge.w / edge.h > 1.25, rearView && !rolling, motion);
    const chase = vehicleThirdPerson && !gunned(mount) ? drive() : undefined;
    // Use the seat again when the chase arm is pressed inside the Panther. Recovery always stays outside.
    if (
      !gunned(mount) &&
      car.frame === 'panther' &&
      (!chase || hypot(chase.x - car.x, chase.y - car.y - 1.51, chase.z - car.z) < 3.5) &&
      car.roam &&
      !rolling &&
      !run.dead &&
      car.wrecked === null &&
      car.hp > 0 &&
      cabinReady()
    ) {
      const view = pantherSeat(car, p, mount.chair, rearView, edge.w / edge.h);
      const body = chassis(car, strength);
      return {
        ...view,
        cabin: car.id,
        roll: (view.roll ?? 0) + body.roll,
        fov: view.fov! + body.focus,
        yaw: view.yaw + jolt,
        pitch: view.pitch + 0.7 * jolt,
      };
    }
    if (!gunned(mount) || rolling) {
      const view = chase ?? drive();
      const body = chassis(car, strength);
      return {
        ...view,
        roll: steady ? 0 : (view.roll ?? 0) + body.roll,
        fov: view.fov! + body.focus,
        yaw: view.yaw + jolt,
        pitch: view.pitch + jolt * 0.7,
      };
    }
    const [, , , tip, down = 0] = mount.boom,
      [hip, over, sights] = LENS[car.frame];
    const view = {
      ...hung(car, mount, p.yaw, p.pitch, floor),
      roll: 0,
      yaw: p.yaw + jolt,
      pitch: p.pitch - down + jolt * 0.7,
      fov: lens(mix(mix(hip, over, min(1, tip - UNDER)), sights, mount.close)),
    };
    if (car.frame === 'mastiff') mastiffRide(view, car, mount, p, strength, floor);
    else {
      const body = chassis(car, strength * (1 - mount.close) ** 2);
      view.roll = body.roll;
      view.fov += body.focus;
    }
    return view;
  }
  if (!gunned(mount)) throw new Error('A seat without a gun is only in a called vehicle');
  const eye = hung(car, mount, p.yaw, p.pitch, floor);
  const pace = clamp(abs(car.speed) / 20);
  // The ground under the wheels, and what hits the hull.
  const body = chassis(car, strength * (1 - mount.close) ** 2);
  const rumble = car.roam ? 0 : strength * pace * (1 - 0.6 * mount.close) * 0.0017;
  return {
    ...eye,
    roll: body.roll,
    y: eye.y + rumble * 6 * sin(t * 37),
    yaw: p.yaw + jolt + rumble * sin(t * 53),
    pitch: p.pitch + jolt * 0.7 + rumble * sin(t * 71) + strength * recoil * 0.0035,
    fov: mix(1.14 + (steady ? 0 : 0.03 * pace), 0.72, ease(mount.close)) + body.focus,
  };
}
