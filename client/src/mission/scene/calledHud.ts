// What the player reads in a vehicle that was called down: where the look and the gun point, how fast it goes and in
// which gear, each of its four sides, its gun's heat or load, and what can be done about any of it.
import { fieldKeys } from '../../platform/keyBindings.ts';
import { takesRows } from '../dialogue.ts';
import { fieldMotion } from '../hudMotion.ts';
import {
  called,
  gunned,
  hullPercent,
  loadSeconds,
  mountOf,
  withGear,
  worn,
  stationGun,
  type Mount,
  type Seat,
} from '../mount.ts';
import { MASTIFF_RECHARGE, type RoamState, type VehicleState } from '../../rules/vehicles.ts';
import { C } from '../arms/painter.ts';
import { fieldLayout } from '../arms/hud.ts';
import { ARMORY } from '../arms/sheets.ts';
import { mastiffStride } from '../vehicles/mastiffRig.ts';
import { ballisticSight, sightRange } from './gunSight.ts';
import { drawCompass } from './compass.ts';
import { calledNames } from './calledVehicles.ts';
import { foesOf } from './conquestArmour.ts';
import { drawPosts } from './conquestHud.ts';
import { gold, rect, red, text } from './draw.ts';
import { damageFilm, damageNumbers, feedback } from './feedback.ts';
import { ctx, edge, padMode, prefs, run, touchMode } from './frame.ts';
import { fieldPen } from './gear.ts';
import { hint } from './hud.ts';
import { toolUp } from '../repairs.ts';
import { toolPrompt } from '../repairPrompts.ts';
import { missionPins, missionStrips } from './missionHud.ts';
import { drawMates, squadPins } from './squadHud.ts';
import { bracket, crosshair, foePin, gunPanel, hull, rackPanel } from './rideHud.ts';
import { clamp, hypot, max } from './shared.ts';
import { strikeWarnings } from './strikeHud.ts';
import { strikeFlash } from './strikeScene.ts';

type Car = VehicleState & { readonly roam: RoamState };

/** How long a first word about the controls stays, and a landing's time in the air. */
const [WORDS, FLOWN] = [6, 1.6];
const SIDES = ['Front', 'Right', 'Rear', 'Left'] as const;
/** What each side reads: beaten in, marked, or sound. */
const tone = (bent: number) => (bent > 0.54 ? C.warn : bent > 0.04 ? C.gold : '#75bea9');

/** When the player took this seat, and since when the vehicle has been off the ground, or how long it last was. */
const since = { id: -1, chair: '', at: 0, last: 0, up: -1, flew: 0, down: -99 };
function note(ride: Seat, car: Car) {
  const { t } = run;
  if (since.id !== ride.id || since.chair !== ride.chair || t < since.last)
    Object.assign(since, { id: ride.id, chair: ride.chair, at: t, up: -1, flew: 0, down: -99 });
  since.last = t;
  const flying = car.roam.contact === 0;
  if (flying && since.up < 0) since.up = t;
  if (flying || since.up < 0) return;
  [since.flew, since.down, since.up] = [t - since.up, t, -1];
}

/** From above: its running gear going by, its four sides and the way its gun points. */
export function vehiclePlan(x: number, y: number, car: Car) {
  const { roam, turret, frame } = car,
    pen = fieldPen(ctx, ARMORY),
    { box } = pen;
  const sideOf = (i: number) => (roam.shows > 0 && roam.side === i ? C.hot : tone(roam.sides[i]!));
  const belts = frame === 'meerkat';
  const wheels = roam.springs.length / 2;
  const walks = frame === 'mastiff';
  for (const s of [-1, 1]) {
    if (walks) {
      const { across, back, lift } = mastiffStride(car, s);
      const down = lift < 0.04 && roam.contact;
      const toe = y - 5 + back * 5;
      const foot = x + s * 5 + 8 * across;
      box(foot - 3, toe, 7, 12, down ? C.teal : C.steel);
      box(foot - 3, toe + 3, 7, 2, C.night);
      continue;
    }
    const run = Math.floor((s < 0 ? car.left : car.right) * 9);
    if (belts) {
      box(x + s * 11 - 2, y - 17, 5, 35, '#33413f');
      for (let k = 0; k < 7; k++) box(x + s * 11 - 2, y - 17 + ((((k * 5 - run) % 35) + 35) % 35), 5, 1, '#74857f');
    }
    for (let i = 0; i < wheels; i++) {
      // A wheel its spring lets hang reads thin, and one it is squeezed on thick.
      const up = roam.springs[2 * i + (s > 0 ? 1 : 0)] ?? 0,
        load = roam.contact ? clamp(4 + up * 26, 2, 8) : 2;
      const at = y - 12 + (i * 24) / (wheels - 1);
      if (belts) box(x + s * 17 - 1, at - load / 2, 2, load, load > 6 ? C.gold : '#9aa7a3');
      else box(x + s * 10 - 2, at - 4, 4, 8, load > 6 ? C.gold : load < 3 ? '#4b3a36' : '#74857f');
    }
  }
  if (walks) {
    box(x - 7, y - 7, 15, 15, '#8d9d99');
    box(x - 4, y - 10, 9, 4, C.gold);
  } else box(x - 7, y - 15, 15, 31, '#8d9d99');
  box(x - 7, y - 21, 15, 2, sideOf(0));
  box(x + 21, y - 12, 2, 25, sideOf(1));
  box(x - 7, y + 20, 15, 2, sideOf(2));
  box(x - 22, y - 12, 2, 25, sideOf(3));
  ctx.save();
  ctx.translate(x, y);
  const supplies = roam.supplies ?? car.supplies;
  if (stationGun(car) !== 'rack') ctx.rotate(turret.yaw - car.yaw);
  if (stationGun(car) === 'rack') rect(-5, 7, 10, 6, supplies?.[0] ? C.teal : C.night);
  else {
    rect(-4.5, -4.5, 9, 9, C.night);
    rect(-1, -18, 2, 14, C.night);
  }
  ctx.restore();
}

/** What the legs are doing now. Both the charge and the touchdown come from the room. */
function stance({ roam, braking }: Car, pace: number) {
  if (roam.windup) return 'LAUNCH';
  if (!roam.contact) return (roam.vy ?? 0) > 0 ? 'ASCEND' : 'DESCEND';
  if (roam.impact) return 'LANDING';
  if (roam.braced) return 'BRACED';
  if (braking > 0.5) return 'BRACING';
  return pace === 0 ? 'IDLE' : roam.hand ? 'SPRINT' : 'WALK';
}

/** Its panel, where a soldier's weapon is on foot, and its gun's over it for whoever has that. */
export function drivePanel(car: Car, ride: Seat | Mount) {
  fieldMotion.draw(ctx, 'weapon', () => dash(car, ride));
}
function dash(car: Car, ride: Seat | Mount) {
  const pen = fieldPen(ctx, ARMORY),
    { bevel, box, text: write } = pen;
  const { x, foot, hub: wide } = fieldLayout(edge);
  const y = foot - 47,
    { roam } = car;
  bevel(x, y, wide, 47, 6, C.ink, C.glass, true);
  box(x + 1, y + 8, 2, 31, roam.braced ? C.teal : car.braking > 0.45 ? C.warn : C.gold);
  vehiclePlan(x + 28, y + 23, car);
  const pace = Math.round(hypot(car.speed, car.slip) * 3.6);
  write(String(pace), x + 58, y + 7, C.hot, 2);
  write('KM/H', x + 62 + String(pace).length * 12, y + 14, C.cloud);
  if (car.frame === 'mastiff') {
    write(stance(car, pace), x + wide - 9, y + 14, roam.braced ? C.teal : C.gold, 1, 1);
    const jet = roam.jet ?? 0;
    const charge = clamp(1 - jet / MASTIFF_RECHARGE);
    const label = jet ? (Math.ceil(jet * 10) / 10).toFixed(1) + ' S' : 'BOOST';
    write(label, x + 58, y + 25, jet ? C.cloud : C.teal);
    for (let i = 0; i < 10; i++) box(x + 93 + i * 6, y + 26, 4, 5, i < Math.floor(10 * charge) ? C.teal : '#394649');
  } else {
    bevel(x + wide - 23, y + 6, 16, 16, 2, C.ink, car.gear < 0 ? C.warn : C.gold);
    write(car.gear < 0 ? 'R' : String(car.gear || 1), x + wide - 15, y + 11, C.night, 1, 0.5);
    for (let i = 0; i < 16; i++) {
      const lit = i < 16 * max(0.135, car.rpm);
      box(x + 58 + i * 6, y + 26, 4, 4, !lit ? '#394649' : i >= 14 ? C.warn : i >= 11 ? C.gold : C.teal);
    }
  }
  const whole = hullPercent(car);
  write(`HULL ${whole}%`, x + 58, y + 35, whole < 50 ? C.warn : whole < 96 ? C.gold : C.teal);
  if (roam.dirt > 0.6) write('MUD', x + wide - 8, y + 35, '#a5815b', 1, 1);
  if (stationGun(car) === 'rack') {
    const left = roam.supplies ?? car.supplies;
    if (left) rackPanel(left, y - 2);
  } else if (gunned(ride)) gunPanel(car, ride, y - 2);
}

/** What Use and the other seats' keys do beside one, for whoever is on foot. */
export function hatchHint(hideUtility = false): Parameters<typeof hint> | undefined {
  const { hatch } = run;
  if (!hatch || hatch.does === 'out') return;
  const car = run.vehicles?.find(({ id }) => id === hatch.id);
  if (!car?.roam) return;
  const rack = stationGun(car) === 'rack';
  const keys = fieldKeys(prefs);
  const use = touchMode ? 'USE' : padMode ? 'A' : keys.interact;
  const does = {
    wheel: car.frame === 'mastiff' ? 'Pilot the Mastiff' : car.frame === 'meerkat' ? 'Climb in' : 'Drive the Panther',
    gun: rack ? 'Ride along' : 'Take the gun',
    left: 'Ride along',
    right: 'Ride along',
  }[hatch.does];
  // A damaged one can be mended first.
  const tool = hideUtility || toolUp(run) ? undefined : toolPrompt(run, touchMode, padMode, prefs);
  // The pad's left takes the tool out before it takes a seat.
  const left = hatch.left && !(tool && padMode && !touchMode);
  const gun = hatch.gun && hatch.does !== 'gun',
    rear = (left || hatch.right) && hatch.does === 'wheel';
  const [front, behind] = touchMode
    ? ['FRONT', 'RIDE']
    : padMode
      ? ['RB', left ? (hatch.right ? 'D-pad ← →' : 'D-pad ←') : 'D-pad →']
      : [keys.grenade, left ? (hatch.right ? keys.fire + ' ' + keys.aim : keys.fire) : keys.aim];
  // With no turret the gunner's seat is one more to ride in.
  const rides = [gun && rack ? front : '', rear ? behind : ''].filter(Boolean).join(' ');
  const others = [
    ...(gun && !rack ? [`${touchMode ? 'GUN' : front}   Gun`] : []),
    ...(rides ? [`${rides}   Ride`] : []),
    ...(tool ? [tool.prompt] : []),
  ];
  return [
    [`Hold ${use}   ${does}`, ...others].join('     '),
    hatch.held ? { progress: hatch.held / hatch.seconds } : {},
  ];
}

function loading(car: Car) {
  return loadSeconds(stationGun(car)) > 0 && car.turret.wait > 0;
}

/** The same predicted hit and usable zoom as the live sight. A loaded gun has no firing prompt while locked. */
export function sightGuide(car: Car, ride: Seat, time: number, mode: 'keys' | 'pad' | 'touch') {
  if (!gunned(ride) || stationGun(car) === 'rack' || time < WORDS / 2 || time >= WORDS + 7) return;
  const touch = mode === 'touch',
    pad = mode === 'pad';
  if (ride.rounds?.[0] === 0) return;
  if (car.turret.locked) return 'Release the trigger to cool the gun';
  const zoom = touch ? 'Hold AIM' : pad ? 'Hold LT' : 'Hold right click';
  if (time < WORDS) {
    if (loading(car)) return 'Wait for the breech to load';
    if (car.frame === 'mastiff') return;
    return zoom + '   Zoom     ' + (touch ? 'FIRE' : pad ? 'RT' : 'Left click') + '   Shoot';
  }
  if (time < WORDS + 3 || car.frame === 'panther') return;
  if (sightRange(car, ride)?.short) return 'Short · The round will land before your target';
  if (ride.close <= 0.05) return zoom + '   Show the pitch scale';
  return 'Each pitch mark is five degrees';
}

/** What can be done now, said at the foot of the screen. */
function advice(car: Car, ride: Seat): Parameters<typeof hint> | undefined {
  const { hatch } = run,
    { roam } = car;
  const wheel = ride.chair === 'wheel',
    pace = hypot(car.speed, car.slip);
  const key = (keys: string, pad: string, touch: string) => (touchMode ? touch : padMode ? pad : keys);
  if (hatch?.does === 'out' && hatch.held) return ['Climbing out', { progress: hatch.held / hatch.seconds }];
  if (roam.tumbles && !roam.tipped) return;
  if (wheel && (roam.tipped || ride.stuck >= 2)) return [key('R', 'R3', 'STUCK') + '   Recover'];
  const out = `Hold ${key('E', 'Y', 'OUT')}   Get out`;
  if (wheel && pace < 0.25 && worn(car) > 0) {
    return [out + (run.tool ? '     Use Repair Tool on foot' : '     Repair Tool required')];
  }
  const time = run.t - since.at;
  if (time >= WORDS && time < WORDS + 3) return [`${key('V', 'D-pad →', 'VIEW')}   Camera     ${out}`];
  if (!takesRows(run.note) && !run.returnToArea) {
    const sight = sightGuide(car, ride, time, touchMode ? 'touch' : padMode ? 'pad' : 'keys');
    if (sight) return [time < WORDS ? sight + '     ' + out : sight];
  }
  if (car.frame === 'mastiff' && run.t - since.at < WORDS) {
    const first =
      run.t - since.at < WORDS / 2
        ? key(
            'WASD   Move     Shift   Sprint',
            'Left stick   Move     X   Sprint',
            'Left thumb   Move     RUN   Sprint',
          )
        : key('Space   Boost     C   Brace', 'A   Boost     B   Brace', 'BOOST   Jump     BRACE   Steady');
    const fire =
      time >= WORDS / 2 && gunned(ride) && ride.rounds?.[0] !== 0 && !car.turret.locked && !loading(car)
        ? '     ' + key('Left click', 'RT', 'FIRE') + '   Shoot'
        : '';
    return [`${first}${fire}     ${out}`];
  }
  if (run.t - since.at < WORDS) {
    const first =
      car.frame === 'meerkat'
        ? key(
            'W A S D   Drive     Mouse   Aim',
            'Left stick   Drive     Right stick   Aim',
            'Left thumb   Drive     Right thumb   Aim',
          )
        : wheel
          ? key('W A S D   Drive     Q   Look behind', 'Left stick   Steer     RT LT   Drive', 'Left thumb   Drive')
          : gunned(ride)
            ? key(
                'Mouse   Aim     Hold right click   Zoom',
                'Right stick   Aim     Hold LT   Zoom',
                'Drag   Aim     Hold AIM   Zoom',
              )
            : key('Mouse   Look', 'Right stick   Look', 'Drag   Look');
    return [`${first}     ${out}`];
  }
  return pace < 1 ? [out] : undefined;
}

/** The side just struck, and the time in the air. */
function knocks({ roam }: Car) {
  const [x, y] = [384 + edge.x, 266 + edge.y];
  if (roam.shows > 0) {
    const label = SIDES[roam.side]! + ' hit';
    fieldMotion.draw(ctx, 'sideHit', () => {
      rect(x - 38, y - 12, 76, 16, '#07131ee0');
      text(label, x, y, 11, red, 'center');
    });
  }
  const flown = since.up >= 0 ? run.t - since.up : run.t - since.down < FLOWN ? since.flew : 0;
  if (flown > 0.35)
    fieldMotion.draw(ctx, 'airTime', () => text(`Air ${flown.toFixed(2)} s`, x, y + 15, 11, gold, 'center'), 4);
}

/** The display of whoever is in a called vehicle, whatever the mission. */
export function calledRide(target: number) {
  const ride = mountOf(run);
  const frame = run.vehicles?.find(({ id }) => id === ride?.id);
  if (!ride || !called(ride) || !frame) return;
  const car = withGear(frame, run.conquest);
  if (!car.roam) return;
  const own = car as Car;
  note(ride, own);
  damageFilm();
  drawPosts();
  drawMates(run, () => undefined);
  damageNumbers(false);
  const foes = run.conquest ? foesOf(run.conquest, 160) : [];
  for (const foe of foes) bracket(foe, gunned(ride) && ride.marked === foe.car.id, false);
  if (!run.dead && gunned(ride) && stationGun(own) !== 'rack' && !own.roam.tumbles) {
    if (own.frame !== 'panther') ballisticSight(own, ride);
    else crosshair(own, ride);
  }
  strikeFlash();
  feedback();
  calledNames();
  hull(own);
  drivePanel(own, ride);
  if (run.dead) return;
  knocks(own);
  strikeWarnings();
  drawCompass(ctx, edge, run.p.yaw, [...missionPins(run, target), ...squadPins(run), ...foes.map(foePin)]);
  missionStrips(run, target);
  const said = advice(own, ride);
  if (said) hint(...said);
}
