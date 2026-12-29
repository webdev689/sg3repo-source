// The vehicles commanders called down, on any mission's ground: on their way in their drop frame, standing, driven and
// wrecked, their rounds in the air, and what is said of them to whoever is on foot.
import { handOf } from '../../platform/fieldIdentity.ts';
import { ordnance } from '../../platform/ordnance.ts';
import type { ArmourState, Arms, DropState, RoundState } from '../../rules/vehicles.ts';
import { lerpPoint, max, min, mix, type V } from '../field/kit.ts';
import { wisp } from '../field/paint.ts';
import { SCALE } from '../field/meerkatGauge.ts';
import { mastiffArmFor } from '../ordnance/clock.ts';
import { stationGun } from '../mount.ts';
import { LANDS } from '../vehicles/dropFrame.ts';
import { cabinReady, loadCabin, loadWheel } from '../vehicles/cabin.ts';
import { JetWash } from '../vehicles/mastiffJets.ts';
import { Brass } from '../vehicles/mastiffBrass.ts';
import { readyMastiff } from '../vehicles/mastiffRig.ts';
import { loadMotors, motors } from '../vehicles/motorPool.ts';
import type { Point } from '../render/g.ts';
import { CLEAR_BORE, drawFall, launchTail, sightWidth } from '../vehicles/rounds.ts';
import { battleView } from './conquestEffects.ts';
import { fieldVehicle, rangeOf } from './fieldVehicle.ts';
import { gold, groundLabel, rect, red, text, white } from './draw.ts';
import { ctx, edge, g, near, prefs, profile, run } from './frame.ts';
import { relief, soil } from './level.ts';
import { opticsReady, warmOptics } from './vehicleOpticsCase.ts';

/** Metres past which one is not drawn, and seconds from the call until its frame is out of sight. */
const [SEEN, GONE] = [520, 8];
/** Metres round where one comes down that it lands on. */
const RING = 3.2;
const NAMES: Readonly<Record<Arms, string>> = {
  roof: 'panther',
  rack: 'pantherSupply',
  auto: 'meerkatAuto',
  cannon: 'meerkatCannon',
  launcher: 'meerkatLauncher',
  machine: 'mastiff',
  repeater: 'mastiffAuto',
  siege: 'mastiffCannon',
  salvo: 'mastiffLauncher',
};
/** How long each round's tracer is and half how wide, metres, and how fast it drops, as the rules have it. */
export const ROUND = {
  machine: [2.4, 0.032, 6],
  repeater: [3.6, 0.043, 4],
  siege: [4.8, 0.11, 6],
  salvo: [1.2, 0.073, 16],
  auto: [3.4, 0.055, 4],
  cannon: [4.6, 0.1, 6],
  launcher: [1.1, 0.055, 16],
} as const;

/** The numbers the rules know the vehicles by begin here, and the seconds until a load that failed is asked again. */
const [VEHICLES, AGAIN] = [14, 5];
let asked = -AGAIN;

/** Has the models come as soon as anyone may need them, and not before. The Mastiff's are built here, not loaded. */
function ready(): boolean {
  // Build the gun in front of the player first, then drops in flight, then the calls still on the wrist.
  const kits: Arms[] = [];
  for (const car of run.vehicles ?? []) {
    if (car.frame !== 'mastiff') continue;
    const arms = stationGun(car);
    if (car.id === run.ride?.id) kits.unshift(arms);
    else kits.push(arms);
  }
  for (const fall of falls) if (fall.frame === 'mastiff') kits.push(fall.arms ?? 'machine');
  for (const { slot } of run.brought ?? []) {
    const arms = mastiffArmFor(slot);
    if (arms) kits.push(arms);
  }
  if (kits.length) readyMastiff(kits);
  // Start the driver's small atlas during delivery or while approaching a parked Panther.
  // The cabin can stream independently. One active tone is shared across both variants.
  if (
    falls.some((fall) => fall.frame === 'panther' && (!('side' in fall) || fall.side === 'ours')) ||
    run.vehicles?.some(
      (car) =>
        !car.hostile &&
        car.frame === 'panther' &&
        car.wrecked === null &&
        (car.id === run.ride?.id || near(car.x, car.z) < 12),
    )
  ) {
    void loadWheel(handOf(run, profile));
  }
  if (motors && cabinReady()) return true;
  const { t, brought, vehicles } = run;
  const due =
    brought?.some(({ slot }) => slot >= VEHICLES && !mastiffArmFor(slot)) ||
    // The army already loads its hulls. Only its Panthers need the additional cabin and crew.
    falls.some((fall) => fall.frame === 'panther' || (!('side' in fall) && fall.frame === 'meerkat')) ||
    vehicles?.some(({ frame, roam }) => frame === 'panther' || (roam && frame === 'meerkat'));
  if (due && Math.abs(t - asked) >= AGAIN) {
    asked = t;
    loadMotors()
      .then(() => loadCabin(motors.panther))
      .catch((error: unknown) => console.warn('The vehicles did not load', error));
  }
  return Boolean(motors);
}

const brass = new Brass();
const wash = new JetWash();
/** How far open each hatch is, by vehicle number, and when it was last drawn. */
const lids = new Map<number, number>();
let seen = 0;

/** A hatch lifts for whoever stands by it and shuts behind whoever gets in, as on the Meerkat's page. */
function lidOf(id: number, since: number): number {
  const open = run.hatch?.id === id && run.hatch.does !== 'out';
  const lid = mix(lids.get(id) ?? 0, open ? 1 : 0, 1 - Math.exp(-since * (open ? 6 : 3.4)));
  lids.set(id, lid);
  return lid;
}

/** The falls seen, so that a frame flies off after the rules are done with it. */
type Delivery = DropState | ArmourState['falls'][number];
let falls: Delivery[] = [];

/** The vehicle by the name its row on the vessel has. */
export const nameOf = (arms: Arms) => ordnance.find(({ id }) => id === NAMES[arms])!.name;

function round({ arms, at, speed, born }: RoundState, tip?: Point) {
  if (arms === 'roof' || arms === 'rack') return;
  const [long, wide, drop] = ROUND[arms];
  const age = run.t - born;
  if (age < 0) return;
  /** Where it was `ago` seconds since. */
  const was = (ago: number): V => [
    at[0] - speed[0] * ago,
    at[1] - speed[1] * ago - 0.5 * drop * ago * ago,
    at[2] - speed[2] * ago,
  ];
  const fast = max(1, Math.hypot(...speed));
  const lobbed = arms === 'launcher' || arms === 'salvo';
  const [hue, core] = lobbed ? ['#ff6b1f', '#ffd29a'] : ['#ffa83d', '#fff3c4'];
  // The room advances the head on the firing tick. Only the streak behind it needs to meet the sight.
  const back = min(age, long / fast);
  const tail = launchTail(g.cam, tip, was(back), age);
  const radius = tip ? sightWidth(g.cam, tail, wide) : wide;
  const inner = tip && age < CLEAR_BORE ? lerpPoint(tail, at, 0.55) : was(back * 0.45);
  g.rod(tail, at, radius, hue, 5);
  g.rod(inner, at, radius * 0.6, core, 4);
  g.glow(...at, tip ? sightWidth(g.cam, at, wide) * 14 : wide * 22, hue, 1.3);
  const trail = lobbed ? 30 : arms === 'machine' ? 0 : 5;
  for (let i = 1; i <= trail; i++) {
    const ago = lobbed ? i * 0.03 : (i * 0.6 * long) / fast;
    // Smoke belongs to the field. Leave a gap at the hidden exterior muzzle instead of dragging it with the camera.
    if (ago > age || (tip && age - ago < CLEAR_BORE)) break;
    const [x, y, z] = was(ago);
    const wide = lobbed ? 0.16 + i * 0.026 : 0.2 + i * 0.05;
    g.sprite(wisp(lobbed ? 1 : 3), x, y - wide / 2 + (lobbed ? ago * 0.3 : 0), z, wide * 1.1, wide);
  }
}

/** The Mastiff is built in code and can land while other hulls are still loading. */
export function drawCalled(armyTip?: Point) {
  let tip = armyTip;
  const { t, vehicles = [], rounds = [] } = run,
    { steady } = prefs;
  if (t < seen) {
    lids.clear();
    falls = [];
  }
  // Both kinds leave the rules on touchdown. Keep the frame until its slings withdraw and the jets carry it clear.
  const incoming: Delivery[] = [...(run.falls ?? []), ...(run.conquest?.armour.falls ?? [])];
  const released = falls.filter(
    ({ at, x, z, ...fall }) =>
      t - at >= LANDS &&
      t - at < GONE &&
      (!('side' in fall) || run.conquest) &&
      !incoming.some((e) => e.at === at && e.x === x && e.z === z),
  );
  falls = [...released, ...incoming.filter(({ at }) => t >= at && t - at < GONE)];
  const loaded = ready();
  const since = max(0, t - seen);
  seen = t;
  const see = !steady && (run.front || run.conquest) && vehicles.length ? battleView(g) : undefined;
  let warmed = false;
  for (const car of vehicles) {
    // All three frames pass here, including Conquest's crewed armour, before their drawing paths split.
    if (
      !warmed &&
      !car.hostile &&
      car.wrecked === null &&
      stationGun(car) !== 'rack' &&
      !opticsReady(car.frame) &&
      near(car.x, car.z) < 12
    ) {
      warmOptics(car.frame);
      warmed = true;
    }
    if (!car.roam || (!loaded && car.frame !== 'mastiff')) continue;
    const off = rangeOf(car);
    if (off > SEEN) continue;
    const fall =
      car.frame === 'mastiff' &&
      falls.find(
        ({ frame, at, x, z }) => frame === car.frame && t - at >= LANDS && Math.hypot(car.x - x, car.z - z) < 1,
      );
    const landed = fall ? t - fall.at - LANDS : undefined;
    const crew = run.conquest?.armour.crews.find(({ id }) => id === car.id),
      section = run.front?.crews.find(({ id }) => id === car.id);
    const foe = crew ? crew.side === 'theirs' : !!car.hostile;
    // The engine can be quiet while the hull is still serviceable and available to board.
    const parked = section?.order && ['park', 'watch', 'supply', 'blocked'].includes(section.order);
    const hull = parked ? { ...car, running: false } : car;
    const mount = fieldVehicle(hull, off, crew ?? section, foe, crew || section || car.side ? see : undefined, {
      lid: lidOf(car.id, since),
      landed,
      brass,
    });
    if (car.id === run.ride?.id) tip = mount.tip;
    if (car.frame === 'mastiff' && hull.running && car.wrecked === null && off < 80) wash.note(car, t);
  }
  wash.draw(g, t, soil, steady);
  if (!steady) brass.draw(g, t, soil);
  for (const one of rounds) round(one, one.car === g.cam.gunner ? tip : undefined);
  for (const fall of falls) {
    const { frame, x, z, yaw, at } = fall;
    if (!loaded && frame !== 'mastiff') continue;
    if ('side' in fall) {
      if (!run.conquest) continue;
      const which = { ...fall, side: run.conquest[fall.side] };
      drawFall(g, which, [x, relief(x, z), z], yaw, t - at, t, steady, relief, { foe: fall.side === 'theirs' });
    } else drawFall(g, { ...fall, side: null }, [x, fall.y, z], yaw, t - at, t, steady, relief);
  }
}

/** What is over them on the screen of whoever is on foot: where one comes down and how soon, and each one's name. */
export function calledNames() {
  const { t, vehicles = [], ride, hatch } = run;
  for (const { x, y, z, at } of run.falls ?? []) {
    const left = LANDS - (t - at);
    const spot = g.project(x, y + 0.1, z);
    if (left <= 0 || spot.depth <= 0) continue;
    const under = near(x, z) < RING + 1.5,
      tone = under ? red : gold;
    const top = max(90 + edge.t, spot.y - 34);
    ctx.save();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#07131ecc';
    ctx.beginPath();
    ctx.arc(spot.x, top, 17, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.strokeStyle = tone;
    ctx.beginPath();
    ctx.arc(spot.x, top, 17, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * mix(0, 1, left / LANDS));
    ctx.stroke();
    ctx.restore();
    text(left.toFixed(1), spot.x, top + 4, 11, white, 'center');
    if (!under) continue;
    rect(spot.x - 38, top + 22, 76, 15, '#07131eef');
    text('Stand clear', spot.x, top + 33, 10, tone, 'center');
  }
  if (ride) return;
  for (const { id, x, y, z, roam, frame, wrecked, hostile, side } of vehicles) {
    if (!roam || hostile || wrecked !== null || near(x, z) > 90) continue;
    // Army vehicles already carry the allied marker or enemy brackets. Never give a hostile a friendly nameplate.
    if (run.conquest?.armour.crews.some((crew) => crew.id === id) || (run.front && side)) continue;
    const at = g.project(x, y + (frame === 'mastiff' ? 5.55 : frame === 'meerkat' ? 2.6 * SCALE : 3.4), z);
    if (at.depth <= 0) continue;
    const name = nameOf(roam.arms);
    const shown = run.aim <= 0.5 && hatch?.id !== id;
    groundLabel('vehicle-' + id, name, at.x, at.y, shown);
  }
}
