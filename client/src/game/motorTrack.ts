// What a vehicle that was called down sounds like beyond the motor and the ground every vehicle has: its belts, its
// turret's drive and its bent panels for as long as they move; and each knock, gear, breech and landing as it happens.
import type { HeldSound, StrikeSound } from '../platform/strikeSounds.ts';
import type { MissionEvent, MissionState } from '../rules/mission.ts';
import { MASTIFF_PLANTED, type VehicleState } from '../rules/vehicles.ts';
import { beltLow, gunned, mastiffPace, mastiffStep, withGear } from '../mission/mount.ts';
import { LANDS, LEAVES } from '../mission/vehicles/dropFrame.ts';

export type MotorRun = Pick<MissionState, 't' | 'vehicles' | 'falls' | 'ride' | 'conquest'>;
type Place = (x: number, z: number) => Pick<StrikeSound, 'far' | 'pan'>;

/** Seconds after the cannon fires that its breech runs back, and that it closes on the next shell. */
const [BACK, CLOSES] = [0.42, 1.72];
/** A belt's pace when its loop runs at 1.85 times its own speed, metres a second; and a turret's fastest, radians. */
const [BELT, SWING] = [11.2, 2.3];
/** A motor worked this hard, and then let go to this, sighs. */
const [WORKED, EASED] = [0.69, 0.22];
const unit = (value: number) => Math.max(0, Math.min(1, value));

/** The suspension draws in, the boosters fire, then the knees lock and vent after the ground takes the weight. */
function mastiffHeard(car: VehicleState, was: VehicleState, place: ReturnType<Place>): StrikeSound[] {
  const { roam } = car;
  if (!roam || !car.running) return [];
  const said: StrikeSound[] = [];
  if (car.turret.locked !== was.turret.locked)
    said.push({ voice: car.turret.locked ? 'mastiff.vent' : 'mastiff.ready', ...place, gap: 0.08 });
  if (roam.windup && !was.roam?.windup) said.push({ voice: 'mastiff.preload', ...place, exact: true });
  if ((roam.jet ?? 0) > (was.roam?.jet ?? 0)) said.push({ voice: 'mastiff.jet', ...place, exact: true });
  if (!roam.contact && roam.jet && (roam.vy ?? 0) < -7 && (was.roam?.vy ?? 0) >= -7)
    said.push({ voice: 'mastiff.brake', ...place, exact: true });
  if (!roam.contact || roam.windup) return said;
  const impact = roam.impact ?? 0;
  if (impact && !was.roam?.impact) {
    if (roam.jet)
      said.push(
        { voice: 'mastiff.touch', ...place, gain: impact, gap: 0.08 },
        { voice: 'mastiff.lock', ...place, gain: 0.62 * impact, rate: 0.82, after: 0.062 },
        { voice: 'mastiff.vent', ...place, gain: 0.52 * impact, rate: 0.89, after: 0.128 },
      );
  } else if ((roam.settle ?? 0) < MASTIFF_PLANTED) {
    const beat = Math.floor(mastiffStep(car));
    if (beat > Math.floor(mastiffStep(was)))
      said.push({
        voice: 'mastiff.step',
        ...place,
        gain: 0.63 + 0.37 * mastiffPace(car),
        rate: beat % 2 ? 0.93 : 1.02,
        gap: 0.055,
      });
  }
  if (roam.braced && !was.roam?.braced && roam.crew) said.push({ voice: 'mastiff.lock', ...place, gap: 0.21 });
  return said;
}

/** The gears, breech and motor of one that has moved on from `was`, and whether it is among those `worked` hard. */
function works(car: VehicleState, was: VehicleState, place: ReturnType<Place>, worked: Set<number>): StrikeSound[] {
  if (car.frame === 'mastiff') return mastiffHeard(car, was, place);
  const said: StrikeSound[] = [];
  const { fired } = car.turret;
  if (car.roam?.arms === 'cannon' && fired !== null && fired !== was.turret.fired)
    said.push(
      { voice: 'called.breech', ...place, after: BACK, gap: 0 },
      { voice: 'called.shut', ...place, after: CLOSES, gap: 0 },
    );
  const load = Math.abs(car.throttle);
  if (car.gear > 0 && was.gear > 0 && car.gear !== was.gear && Math.abs(car.speed) > 1.5)
    said.push({ voice: 'called.shift', ...place, gain: 0.5 + 0.5 * load, gap: 0.18 });
  if (load > WORKED && car.rpm > 0.55) worked.add(car.id);
  else if (load < EASED && worked.delete(car.id) && car.rpm > 0.43 && Math.abs(car.speed) > 4)
    said.push({ voice: 'called.lift', ...place, gain: car.rpm, gap: 0.71 });
  return said;
}

/** What was heard of every called vehicle since `last`. `worked` keeps those whose motors would be heard let go. */
export function motorsHeard(
  run: MotorRun,
  last: MotorRun,
  events: readonly MissionEvent[],
  from: Place,
  worked: Set<number>,
): StrikeSound[] {
  const said: StrikeSound[] = [];
  for (const hull of run.vehicles ?? []) {
    const car = withGear(hull, run.conquest);
    const was = car.roam && last.vehicles?.find(({ id }) => id === car.id);
    if (was && car.wrecked === null) said.push(...works(car, was, from(car.x, car.z), worked));
  }
  // The belt indicator is local to the pilot. Mounting another chassis must not replay a warning.
  const { ride } = run;
  const before = last.ride;
  if (
    ride &&
    before &&
    ride.id === before.id &&
    gunned(ride) &&
    gunned(before) &&
    ride.rounds &&
    before.rounds &&
    run.vehicles?.some((car) => car.id === ride.id && car.frame === 'mastiff' && car.running && car.wrecked === null)
  ) {
    if (!ride.rounds[0] && before.rounds[0]) said.push({ voice: 'mastiff.empty', far: 0, pan: 0, after: 0.075 });
    else if (beltLow(ride.rounds) && !beltLow(before.rounds))
      said.push({ voice: 'mastiff.low', far: 0, pan: 0, after: 0.038 });
  }
  // The frame it came down in lets go of it, and flies off.
  const left = (x: number, z: number, started: number) => {
    const after = LEAVES - (run.t - started - LANDS);
    if (after >= 0 && after <= LEAVES + 1 / 60) said.push({ voice: 'called.jets', ...from(x, z), after, gap: 0.2 });
  };
  for (const { x, z, at } of last.falls ?? [])
    if (!run.falls?.some((fall) => fall.at === at && fall.x === x && fall.z === z)) left(x, z, at);
  if (run.conquest)
    for (const { x, z, at } of last.conquest?.armour.falls ?? [])
      if (!run.conquest.armour.falls.some((fall) => fall.at === at && fall.x === x && fall.z === z)) left(x, z, at);
  for (const event of events) {
    if (event.kind !== 'ordnance') continue;
    const { what, x, z, size } = event;
    const [place, hard] = [from(x, z), unit(size / 14) ** 0.76];
    if (what === 'ram') said.push({ voice: 'called.ram', ...place, gain: 0.3 + 0.7 * hard, gap: 0.083 });
    else if (what === 'bump') said.push({ voice: 'called.knock', ...place, gain: 0.25 + 0.75 * hard, gap: 0.145 });
    else if (what === 'landed') {
      // One contact, one thump. A drop frame and ordinary vehicles still use the generic impact.
      const boosted = run.vehicles?.some(
        (car) =>
          car.frame === 'mastiff' &&
          car.roam?.jet &&
          car.roam.impact &&
          car.running &&
          car.wrecked === null &&
          Math.hypot(car.x - x, car.z - z) < 1.6,
      );
      if (!boosted) said.push({ voice: 'called.land', ...place, gain: 0.3 + 0.7 * hard, gap: 0.115 });
    } else if (what === 'crush') said.push({ voice: 'strike.thud', ...place, rate: 0.72, gap: 0.09 });
  }
  return said;
}

/** What goes on in one now, `near` the share of it that reaches the player and `pan` its side. */
export function gearBeds(car: VehicleState, was: VehicleState | undefined, dt: number, near: number, pan: number) {
  const { roam } = car;
  if (!roam) return [];
  const beds: HeldSound[] = [];
  if (car.frame === 'mastiff' && car.running && car.wrecked === null) {
    const pace = mastiffPace(car);
    beds.push({
      id: 'turbine' + car.id,
      voice: 'mastiff.drive',
      gain: near * (0.66 + 0.32 * pace + 0.12 * car.turret.heat),
      rate: 0.89 + 0.26 * pace + 0.09 * car.turret.heat,
      pan,
    });
  }
  const share = 0.35 + 0.65 * roam.contact;
  if (car.frame === 'meerkat' && was && dt > 0)
    for (const side of ['left', 'right'] as const) {
      const pace = unit(Math.abs(car[side] - was[side]) / dt / BELT);
      if (pace < 0.005) continue;
      beds.push({
        ...{ id: `belt${side}${car.id}`, voice: 'called.belt', rate: 0.1 + 1.75 * pace },
        gain: near * (0.35 + 0.65 * pace) * (0.72 + 0.28 * Math.min(1, roam.rough)) * share,
        pan: unit(Math.abs(pan) + 0.2) * (side === 'left' ? -0.3 : 0.3) + pan * 0.7,
      });
    }
  if (
    car.frame === 'mastiff' &&
    was &&
    dt > 0 &&
    roam.contact &&
    !roam.windup &&
    (roam.settle ?? 0) < MASTIFF_PLANTED
  ) {
    // The pistons work hardest as a foot lifts. Their pitch and load follow distance, including a sidestep.
    const pace = unit((car.left - was.left) / dt / 10);
    const lift = Math.sin((mastiffStep(car) % 1) * Math.PI);
    if (pace > 0.01)
      beds.push({
        id: 'legs' + car.id,
        voice: 'called.servo',
        rate: 0.24 + 0.34 * pace + 0.08 * lift,
        gain: near * (0.19 + pace * 0.37) * (0.43 + 0.57 * lift),
        pan,
      });
  }
  const swing = unit(Math.abs(roam.traverse) / SWING);
  if (swing > 0.02)
    beds.push({
      ...{ id: 'servo' + car.id, voice: 'called.servo', rate: 0.34 + 0.66 * swing },
      ...{ gain: near * (0.34 + 0.66 * swing), pan },
    });
  const bent = Math.max(...roam.sides) * Math.sqrt(unit(Math.hypot(car.speed, car.slip) / 24)) * roam.contact;
  if (bent > 0.03)
    beds.push({
      ...{ id: 'rattle' + car.id, voice: 'called.rattle', rate: 0.78 + 0.31 * unit(Math.abs(car.speed) / 24) },
      ...{ gain: near * bent * (0.55 + Math.min(1, roam.rough)), pan },
    });
  return beds;
}
