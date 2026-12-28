// The vehicles commanders called down, on any mission's ground: on their way in their drop frame, standing, driven and
// wrecked, their rounds in the air, and what is said of them to whoever is on foot.
import { ordnance, pieceOf } from '../../platform/ordnance.ts';
import type { ArmourState, Arms, DropState, RoundState, VehicleState } from '../../rules/vehicles.ts';
import { max, min, mix, type V } from '../field/kit.ts';
import { wisp } from '../field/paint.ts';
import { SCALE } from '../field/meerkatGauge.ts';
import { mastiffDue } from '../mount.ts';
import type { Point } from '../render/g.ts';
import { LANDS } from '../vehicles/dropFrame.ts';
import { cabinReady, insideOf, loadCabin } from '../vehicles/cabin.ts';
import { JetWash } from '../vehicles/mastiffJets.ts';
import { Brass } from '../vehicles/mastiffBrass.ts';
import { readyMastiff } from '../vehicles/mastiffRig.ts';
import { distantMotors, loadMotors, motors } from '../vehicles/motorPool.ts';
import { drawFall, landing, tracer } from '../vehicles/rounds.ts';
import { drawVehicle } from '../vehicles/vehicle.ts';
import { distantArmour } from '../vehicles/vehicleLod.ts';
import { barrelWake, battleView, hullWake } from './conquestEffects.ts';
import { gold, groundLabel, rect, red, text, white } from './draw.ts';
import { ctx, edge, g, near, prefs, run } from './frame.ts';
import { relief, soil } from './level.ts';

/** Metres past which one is not drawn, and seconds from the call until its frame is out of sight. */
const [SEEN, GONE] = [520, 8];
/** Metres past which a Panther's windows are dark. */
const CLEAR = 70;
/** Metres round where one comes down that it lands on. */
const RING = 3.2;
/** How far a roof gun's tracer is drawn where nobody says what it hit. */
const OUT = 95;
const NAMES: Readonly<Record<Arms, string>> = {
  roof: 'panther',
  rack: 'pantherSupply',
  auto: 'meerkatAuto',
  cannon: 'meerkatCannon',
  launcher: 'meerkatLauncher',
  machine: 'mastiff',
};
/** How long each round's tracer is and half how wide, metres, and how fast it drops, as the rules have it. */
export const ROUND = {
  machine: [2.4, 0.032, 6],
  auto: [3.4, 0.055, 4],
  cannon: [4.6, 0.1, 6],
  launcher: [1.1, 0.055, 16],
} as const;

/** The numbers the rules know the vehicles by begin here, and the seconds until a load that failed is asked again. */
const [VEHICLES, AGAIN] = [14, 5];
let asked = -AGAIN;

/** Has the models come as soon as anyone may need them, and not before. The Mastiff's are built here, not loaded. */
function ready(): boolean {
  if (mastiffDue(run)) readyMastiff();
  if (motors && cabinReady()) return true;
  const { t, brought, falls, vehicles } = run;
  const due =
    brought?.some(({ slot }) => slot >= VEHICLES && pieceOf(slot)?.id !== 'mastiff') ||
    falls?.some(({ frame }) => frame !== 'mastiff') ||
    vehicles?.some(({ roam, frame }) => roam && frame !== 'mastiff');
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

function round({ arms, at, speed, born }: RoundState) {
  if (arms === 'roof' || arms === 'rack') return;
  const [long, wide, drop] = ROUND[arms];
  const age = run.t - born;
  /** Where it was `ago` seconds since. */
  const was = (ago: number): V => [
    at[0] - speed[0] * ago,
    at[1] - speed[1] * ago - 0.5 * drop * ago * ago,
    at[2] - speed[2] * ago,
  ];
  const fast = max(1, Math.hypot(...speed));
  const lobbed = arms === 'launcher';
  const [hue, core] = lobbed ? ['#ff6b1f', '#ffd29a'] : ['#ffa83d', '#fff3c4'];
  const tail = was(min(age, long / fast));
  g.rod(tail, at, wide, hue, 5);
  g.rod(was(min(age, long / fast) * 0.45), at, wide * 0.6, core, 4);
  g.glow(...at, wide * 22, hue, 1.3);
  const trail = lobbed ? 30 : arms === 'machine' ? 0 : 5;
  for (let i = 1; i <= trail; i++) {
    const ago = lobbed ? i * 0.03 : (i * 0.6 * long) / fast;
    if (ago > age) break;
    const [x, y, z] = was(ago);
    const wide = lobbed ? 0.16 + i * 0.026 : 0.2 + i * 0.05;
    g.sprite(wisp(lobbed ? 1 : 3), x, y - wide / 2 + (lobbed ? ago * 0.3 : 0), z, wide * 1.1, wide);
  }
}

/** The Panther's tracers, from its barrels to what the shot of whoever is at them hit. */
function roofShot(
  car: VehicleState,
  { muzzle, gun }: ReturnType<typeof drawVehicle>,
  steady: boolean,
  crew?: readonly [number, number, number],
) {
  const { fired } = car.turret;
  if (fired === null) return;
  const { t, ride, squad } = run;
  const age = t - fired;
  const theirs = squad?.mates.find(({ aboard, trace }) => aboard === car.id && trace && trace.born >= fired - 0.01);
  const trace = (ride?.id === car.id && 'boom' in ride && run.trace) || theirs?.trace;
  const far = muzzle.map((from, i) => from - gun[2][i]! * OUT) as unknown as Point;
  tracer(g, muzzle, trace ? [trace.x, trace.y, trace.z] : (crew ?? far), age, '#ffd27a', '#ffffff', 0.05);
  if (!trace) return;
  landing(g, [trace.x, trace.y, trace.z], t - trace.born, trace.impact, trace.born * 7, steady);
}

/** The Mastiff is built in code and can land while other hulls are still loading. */
export function drawCalled() {
  const { t, vehicles = [], rounds = [] } = run,
    { steady } = prefs;
  if (t < seen) {
    lids.clear();
    falls = [];
  }
  // Both kinds leave the rules on touchdown. Keep the frame until its slings withdraw and the jets carry it clear.
  const incoming: Delivery[] = [...(run.falls ?? []), ...(run.conquest?.armour.falls ?? [])];
  const fresh = incoming.filter(({ at, x, z }) => !falls.some((e) => e.at === at && e.x === x && e.z === z));
  falls = [...falls, ...fresh].filter((fall) => t >= fall.at && t - fall.at < GONE && ('arms' in fall || run.conquest));
  const loaded = ready();
  const since = max(0, t - seen);
  seen = t;
  const { ride } = run,
    see = !steady && run.front && vehicles.length ? battleView(g) : undefined;
  for (const car of vehicles) {
    if (!car.roam || (!loaded && car.frame !== 'mastiff') || near(car.x, car.z) > SEEN) continue;
    const sight = ride?.id === car.id && 'target' in ride ? ride.target : undefined;
    const inside = car.frame === 'panther' && near(car.x, car.z) < CLEAR ? insideOf(g, car, steady ? 0 : t) : undefined;
    const fall =
      car.frame === 'mastiff' &&
      falls.find(
        ({ frame, at, x, z }) => frame === car.frame && t - at >= LANDS && Math.hypot(car.x - x, car.z - z) < 1,
      );
    const landed = fall ? t - fall.at - LANDS : undefined;
    const crew = run.conquest?.armour.crews.find(({ id }) => id === car.id),
      section = run.front?.crews.find(({ id }) => id === car.id);
    const mount = drawVehicle(g, car, t, steady, soil, crew ?? section, {
      ...((crew || section) && distantArmour(g, car, ride?.id) && distantMotors),
      foe: crew ? crew.side === 'theirs' : !!car.hostile,
      lid: lidOf(car.id, since),
      sight,
      inside,
      landed,
      brass,
    });
    if (see && car.side) {
      hullWake(g, car, t, see, soil);
      barrelWake(g, car, mount.muzzle, t, ride?.id === car.id, see);
    }
    if (car.frame === 'mastiff' && car.running && near(car.x, car.z) < 80) wash.note(car, t);
    if (car.wrecked !== null || car.turret.fired === null) continue;
    if (car.roam.arms === 'roof') roofShot(car, mount, steady, section?.pad === null ? section.tracer : undefined);
    if (!steady && t - car.turret.fired < 0.05) g.light(...mount.muzzle, '#ffb863', 0.28, 5, 'muzzle');
  }
  wash.draw(g, t, soil, steady);
  if (!steady) brass.draw(g, t, soil);
  for (const one of rounds) round(one);
  for (const fall of falls) {
    const { frame, x, z, yaw, at } = fall;
    if (!loaded && frame !== 'mastiff') continue;
    if ('arms' in fall) {
      const { arms, supplies, y } = fall;
      drawFall(g, { frame, side: null }, [x, y, z], yaw, t - at, t, steady, relief, { arms, supplies });
    } else if (run.conquest) {
      const side = run.conquest[fall.side];
      drawFall(g, { frame, side }, [x, relief(x, z), z], yaw, t - at, t, steady, relief, {
        foe: fall.side === 'theirs',
      });
    }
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
