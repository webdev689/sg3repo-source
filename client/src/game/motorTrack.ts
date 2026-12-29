// What a vehicle that was called down sounds like beyond the motor and the ground every vehicle has: its belts, its
// turret's drive and its bent panels for as long as they move; and each knock, gear, breech and landing as it happens.
import type { HeldSound, StrikeSound } from '../platform/strikeSounds.ts';
import type { MissionEvent, MissionState } from '../rules/mission.ts';
import { MASTIFF_PLANTED, type VehicleState } from '../rules/vehicles.ts';
import { beltLow, gunned, mastiffPace, mastiffStep, withGear, stationGun, loadSeconds } from '../mission/mount.ts';
import { meerkatBelt, SHOE_PITCH } from '../mission/field/meerkatMotion.ts';
import { LANDS, LEAVES } from '../mission/vehicles/dropFrame.ts';

export type MotorRun = Pick<MissionState, 't' | 'vehicles' | 'falls' | 'ride' | 'conquest' | 'front'>;
type Place = (x: number, z: number) => Pick<StrikeSound, 'far' | 'pan'>;

/** Seconds after the Meerkat fires that its breech runs back, and that it closes on the next shell. */
const [BACK, CLOSES] = [0.42, 1.72];
/** The tank's top speed, metres a second, and the turret's fastest swing, radians a second. */
const [BELT, SWING] = [11.2, 2.3];
/** A motor worked this hard, and then let go to this, sighs. */
const [WORKED, EASED] = [0.69, 0.22];
/** Seconds a wheel strike rings. The springs can reach the stops several ticks after touchdown. */
const SHOCK = 0.16;
const unit = (value: number) => Math.max(0, Math.min(1, value));

/** Load can peak before the motor revs. The tank still works in a neutral turn, with no forward throttle. */
export function motorLoad(car: VehicleState): number {
  const gas = Math.abs(car.throttle);
  const { roam } = car;
  if (!roam) return gas;
  const pull = unit((((roam.felt?.[0] ?? 0) + 9.81 * roam.grade[0]) * Math.sign(car.throttle)) / 8);
  const turn = car.frame === 'meerkat' ? unit(Math.abs(car.yawRate) / 1.28) : 0;
  return unit((0.33 + 0.67 * roam.contact) * (gas * (0.77 + 0.23 * pull) + 0.82 * turn));
}

/** Fast compression through the bump rubber (springs.rs). All wheels that bottom together make a single knock.
 * A landing has its own event and cannot also be an ordinary road shock. */
function compression(car: VehicleState, was: VehicleState, dt: number): number {
  const { roam } = car;
  const last = was.roam;
  if (!roam?.contact || !last?.contact || dt <= 0 || dt > 0.15 || roam.tumbles || roam.tipped) return 0;
  let speed = 0;
  for (const [wheel, lift] of roam.springs.entries()) {
    if (roam.down !== undefined && !(roam.down & (1 << wheel))) continue;
    const before = last.springs[wheel] ?? lift;
    if (before < 0.074 && lift >= 0.074) speed = Math.max(speed, (lift - before) / dt);
  }
  return unit((speed - 0.55) / 2.6);
}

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
  if (roam.braced && !was.roam?.braced) said.push({ voice: 'mastiff.lock', ...place, gap: 0.21 });
  return said;
}

/** The gears, breech and motor of one that has moved on from `was`, and whether it is among those `worked` hard. */
function works(
  car: VehicleState,
  was: VehicleState,
  place: ReturnType<Place>,
  worked: Set<number>,
  dt: number,
  settling: Map<number, number>,
  now: number,
): StrikeSound[] {
  const walker = car.frame === 'mastiff';
  const said: StrikeSound[] = walker ? mastiffHeard(car, was, place) : [];
  const { fired } = car.turret;
  const arm = stationGun(car);
  const cycle = loadSeconds(arm);
  if (cycle && fired !== null && fired !== was.turret.fired) {
    // A field crew can be between shots when its update arrives. Do not replay a missed stroke.
    const age = Math.max(0, now - fired);
    const back = (arm === 'siege' ? cycle * 0.2 : BACK) - age;
    const shut = (arm === 'siege' ? cycle - 0.38 : CLOSES) - age;
    if (back >= 0) said.push({ voice: 'called.breech', ...place, after: back, gap: 0 });
    if (shut >= 0) said.push({ voice: 'called.shut', ...place, after: shut, gap: 0 });
  }
  if (walker) return said;
  if (!car.running) {
    worked.delete(car.id);
    return said;
  }
  const load = motorLoad(car);
  const tank = car.frame === 'meerkat';
  if (place.far < 32 && was.running && was.frame === car.frame) {
    const hard = settling.has(car.id) ? 0 : compression(car, was, dt);
    if (hard > 0) {
      // A spring hitting its stop is a small ground impact, even when cannon recoil drove it there.
      // Only this hull takes time to settle. The next one can hit its stops on the same tick.
      settling.set(car.id, now + SHOCK);
      said.push({ voice: 'called.land', ...place, rate: tank ? 0.58 : 0.77, gain: 0.15 + 0.3 * hard, gap: 0 });
    }
    if (!tank && car.roam?.contact && car.braking > 0.55 && was.braking <= 0.55 && Math.abs(car.speed) > 6)
      said.push({ voice: 'drive.brake', ...place, rate: 0.9, gain: 0.51 * unit(Math.abs(car.speed) / 18), gap: 0.82 });
  }
  if (car.gear > 0 && was.gear > 0 && car.gear !== was.gear && Math.abs(car.speed) > 1.5)
    said.push({ voice: 'called.shift', ...place, gain: 0.5 + 0.5 * load, gap: 0.18 });
  if (load > WORKED && (car.rpm > 0.55 || tank)) worked.add(car.id);
  else if (load < EASED && worked.delete(car.id) && (tank || (car.rpm > 0.43 && Math.abs(car.speed) > 4)))
    said.push({
      voice: 'called.lift',
      ...place,
      gain: tank ? 0.57 + 0.39 * car.rpm : car.rpm,
      rate: tank ? 0.78 : 1,
      gap: 0.71,
    });
  return said;
}

/** What was heard of every called vehicle since `last`. `worked` keeps those whose motors would be heard let go. */
export function motorsHeard(
  run: MotorRun,
  last: MotorRun,
  events: readonly MissionEvent[],
  from: Place,
  worked: Set<number>,
  settling = new Map<number, number>(),
): StrikeSound[] {
  const said: StrikeSound[] = [];
  for (const id of worked) if (!run.vehicles?.some((car) => car.id === id)) worked.delete(id);
  for (const [id, until] of settling)
    if (run.t >= until || !run.vehicles?.some((car) => car.id === id)) settling.delete(id);
  // Resolve landings before road shocks and collision tails, independent of the order of a tick's events.
  for (const event of events)
    if (event.kind === 'ordnance' && event.what === 'landed' && event.vehicle !== undefined)
      settling.set(event.vehicle, run.t + SHOCK);
  for (const hull of run.vehicles ?? []) {
    const car = withGear(hull, run.conquest);
    const was = (car.roam || car.arms) && last.vehicles?.find(({ id }) => id === car.id);
    if (was && car.wrecked === null) {
      const previous = withGear(was, last.conquest);
      said.push(...works(car, previous, from(car.x, car.z), worked, run.t - last.t, settling, run.t));
    } else worked.delete(car.id);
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
    if (what === 'ram' || what === 'bump') {
      // The initial metal strike stays immediate. The chassis takes the load a few milliseconds later.
      const broke = what === 'ram';
      const heavy =
        hard > 0.34 &&
        place.far < 36 &&
        event.vehicle !== undefined &&
        run.vehicles?.find((car) => car.id === event.vehicle && car.frame !== 'mastiff');
      said.push({
        voice: broke ? 'called.ram' : 'called.knock',
        ...place,
        gain: broke ? 0.3 + 0.7 * hard : 0.25 + 0.75 * hard,
        gap: broke ? 0.083 : 0.145,
        ...(heavy && { rate: 1 - 0.24 * hard }),
      });
      if (heavy && !settling.has(heavy.id))
        said.push({ voice: 'called.land', ...place, gain: 0.61 * hard, rate: 0.78, after: 0.029, gap: 0.14 });
    } else if (what === 'landed') {
      // One contact, one thump. A drop frame and ordinary vehicles still use the generic impact.
      const boosted = run.vehicles?.some(
        (car) =>
          car.id === event.vehicle &&
          car.frame === 'mastiff' &&
          car.roam?.jet &&
          car.roam.impact &&
          car.running &&
          car.wrecked === null,
      );
      // A collision tail borrows this recording. Its mixer cooldown belongs to every hull sharing the
      // sound, so only the rules' own landing event decides when a real touchdown is heard.
      if (!boosted) said.push({ voice: 'called.land', ...place, gain: 0.3 + 0.7 * hard, gap: 0 });
    } else if (what === 'crush') said.push({ voice: 'strike.thud', ...place, rate: 0.72, gap: 0.09 });
  }
  return said;
}

/** What goes on in one now, `near` the share of it that reaches the player and `pan` its side. */
export function gearBeds(car: VehicleState, was: VehicleState | undefined, dt: number, near: number, pan: number) {
  const { roam } = car;
  if (!roam || car.wrecked !== null) return [];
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
  if (car.frame === 'meerkat' && was && dt > 0 && dt <= 0.5 && roam.contact && !roam.tumbles && !roam.tipped) {
    // Tie each run independently to the shoes seen touching down, including reverse and counter-rotation.
    // The sheet carries twelve beats a second. At speed, hear groups of two shoes rather than a high buzz.
    for (const side of ['left', 'right'] as const) {
      const speed = Math.abs(car[side] - was[side]) / dt;
      if (speed < 0.05) continue;
      const sign = side === 'left' ? -1 : 1;
      const { load, scrub } = meerkatBelt(car, sign);
      if (!load) continue;
      const pace = unit(speed / BELT);
      beds.push({
        id: `belt${side}${car.id}`,
        voice: 'called.belt',
        rate: Math.max(0.19, Math.min(1.91, speed / (24 * SHOE_PITCH))),
        gain: near * (0.37 + 0.58 * pace + 0.28 * scrub) * (0.55 + 0.61 * load) * (0.87 + 0.13 * unit(roam.rough)),
        cut: 1080 + 1700 * scrub + 760 * pace,
        pan: 0.78 * pan + sign * near * 0.22,
      });
    }
    // Hydraulic pressure in the differential drive builds through a pivot and falls with the actual hull rate.
    const turn = unit(Math.abs(car.yawRate) / 1.4);
    if (turn > 0.04 && near > 0.2)
      beds.push({
        id: 'pump' + car.id,
        voice: 'called.servo',
        gain: near * (0.23 + 0.7 * turn) * roam.contact,
        rate: 0.21 + 0.16 * turn,
        cut: 880,
        pan,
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
  if (car.running && stationGun(car) !== 'rack' && swing > 0.02)
    beds.push({
      ...{ id: 'servo' + car.id, voice: 'called.servo', rate: 0.34 + 0.66 * swing },
      ...{ gain: near * (0.34 + 0.66 * swing), pan },
    });
  const bent = Math.max(...roam.sides) * Math.sqrt(unit(Math.hypot(car.speed, car.slip) / 24)) * roam.contact;
  const moving = unit((Math.abs(car.speed) + Math.abs(car.yawRate) * 2) / (car.frame === 'meerkat' ? BELT : 24));
  const strain =
    car.frame === 'mastiff' || near < 0.2
      ? 0
      : Math.sqrt(moving) * roam.contact * (0.14 + 0.33 * unit(roam.rough) + 0.19 * car.skid);
  const rattle = Math.max(strain, bent * (0.55 + Math.min(1, roam.rough)));
  if (bent > 0.03 || strain > 0.03)
    beds.push({
      ...{ id: 'rattle' + car.id, voice: 'called.rattle', rate: 0.78 + 0.31 * unit(Math.abs(car.speed) / 24) },
      ...{ gain: near * rattle, pan },
    });
  return beds;
}
