// What the player reads in a vehicle that was called down: where the look and the gun point, how fast it goes and in
// which gear, each of its four sides, its gun's heat or load, and what can be done about any of it.
import { called, gunned, mountOf, type Mount, type Seat } from '../mount.ts';
import type { RoamState, VehicleState } from '../../rules/vehicles.ts';
import { C } from '../arms/painter.ts';
import { fieldLayout } from '../arms/hud.ts';
import { ARMORY } from '../arms/sheets.ts';
import { worn } from '../vehicles/vehicle.ts';
import { drawCompass } from './compass.ts';
import { calledNames } from './calledVehicles.ts';
import { foesOf } from './conquestArmour.ts';
import { drawPosts } from './conquestHud.ts';
import { gold, ink, rect, red, text, white } from './draw.ts';
import { damageFilm, damageNumbers, feedback } from './feedback.ts';
import { ctx, edge, g, padMode, run, touchMode } from './frame.ts';
import { fieldPen } from './gear.ts';
import { hint } from './hud.ts';
import { missionPins, missionStrips } from './missionHud.ts';
import { drawMates } from './squadHud.ts';
import { bracket, crosshair, foePin, hull } from './rideHud.ts';
import { abs, clamp, cos, hypot, max, pi, sin } from './shared.ts';
import { strikeFlash } from './strikeScene.ts';

type Car = VehicleState & { readonly roam: RoamState };

/** Seconds between two rounds of the gun that is loaded by hand, as the rules have it. */
const LOADS = 2.1;
const mint = '#9bf5c4';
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

/** Where a place in the world is on the screen, if it is in front of the camera. */
function seen([x, y, z]: readonly [number, number, number]) {
  const at = g.project(x, y, z);
  return at.depth > 0 ? at : undefined;
}
function circle(x: number, y: number, r: number, hue: string, wide: number, from = 0, to = 2 * pi) {
  ctx.strokeStyle = hue;
  ctx.lineWidth = wide;
  ctx.beginPath();
  ctx.arc(x, y, r, from, to);
  ctx.stroke();
}

/** The tank's sight. The small cross is where the player looks, and the ring where the gun would hit now. */
function tankSight(car: Car, mount: Mount & Seat) {
  const { cam } = g,
    { yaw, pitch } = run.p,
    { turret, roam } = car;
  const far = 60;
  // The camera tips down as it climbs over a hull, so the look is over the middle of the screen then.
  const look = seen([
    cam.x + sin(yaw) * cos(pitch) * far,
    cam.y + sin(pitch) * far,
    cam.z - cos(yaw) * cos(pitch) * far,
  ]);
  const [x, y] = look ? [look.x, look.y] : [384 + edge.x, 216 + edge.y];
  const jammed = turret.locked;
  ctx.save();
  for (const [wide, hue] of [
    [3.6, ink],
    [1.6, jammed ? red : white],
  ] as const) {
    ctx.strokeStyle = hue;
    ctx.lineWidth = wide;
    ctx.beginPath();
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      ctx.moveTo(x + a * 5, y + b * 5);
      ctx.lineTo(x + a * 12, y + b * 12);
    }
    ctx.stroke();
  }
  rect(x - 1, y - 1, 2, 2, jammed ? red : white);
  const falls = 'falls' in mount ? mount.falls : undefined;
  const hit = falls && seen(falls);
  if (hit) {
    const off = hypot(hit.x - x, hit.y - y),
      hue = jammed ? red : off < 14 ? mint : gold;
    circle(hit.x, hit.y, 9, ink, 4);
    circle(hit.x, hit.y, 9, hue, 1.8);
    if (off > 18) {
      const near = 1 - 9 / off;
      ctx.strokeStyle = hue;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(x + (hit.x - x) * 0.22, y + (hit.y - y) * 0.22);
      ctx.lineTo(x + (hit.x - x) * near, y + (hit.y - y) * near);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  const ready = readiness(car);
  circle(x, y, 27, '#0d1416aa', 4.5, pi * 0.65, pi * 1.35);
  circle(x, y, 27, jammed ? red : ready < 0.35 ? gold : mint, 2.6, pi * 0.65, pi * (0.65 + 0.7 * ready));
  text(falls ? Math.round(hypot(falls[0] - car.x, falls[2] - car.z)) + ' M' : '--', x + 32, y + 3.5, 9, white);
  if (jammed) text(roam.arms === 'cannon' ? 'LOADING' : 'OVERHEATED', x, y + 42, 9, '#ffb09a', 'center', 'Space');
  ctx.restore();
}

/** How ready the gun is, 0 to 1: how cool, or how far its next shell is in. */
const readiness = ({ turret, roam }: Car) =>
  roam.arms === 'cannon' ? 1 - clamp(turret.wait / LOADS) : 1 - clamp(turret.heat);

/** From above: its running gear going by, its four sides and the way its gun points. */
function plan(x: number, y: number, car: Car) {
  const { roam, turret, frame } = car,
    pen = fieldPen(ctx, ARMORY),
    { box } = pen;
  const sideOf = (i: number) => (roam.shows > 0 && roam.side === i ? C.hot : tone(roam.sides[i]!));
  const belts = frame === 'meerkat';
  const wheels = roam.springs.length / 2;
  for (const s of [-1, 1]) {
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
  box(x - 7, y - 15, 15, 31, '#8d9d99');
  box(x - 7, y - 21, 15, 2, sideOf(0));
  box(x + 21, y - 12, 2, 25, sideOf(1));
  box(x - 7, y + 20, 15, 2, sideOf(2));
  box(x - 22, y - 12, 2, 25, sideOf(3));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turret.yaw - car.yaw);
  rect(-4.5, -4.5, 9, 9, C.night);
  rect(-1, -18, 2, 14, C.night);
  ctx.restore();
}

/** Its panel, where a soldier's weapon is on foot, and its gun's over it for whoever has that. */
function panel(car: Car, guns: boolean) {
  const pen = fieldPen(ctx, ARMORY),
    { bevel, box, text: write } = pen;
  const { x, foot, hub: wide } = fieldLayout(edge);
  const y = foot - 47,
    { roam, turret } = car;
  bevel(x, y, wide, 47, 6, C.ink, C.glass, true);
  box(x + 1, y + 8, 2, 31, car.braking > 0.45 ? C.warn : C.gold);
  plan(x + 28, y + 23, car);
  const pace = Math.round(hypot(car.speed, car.slip) * 3.6);
  write(String(pace), x + 58, y + 7, C.hot, 2);
  write('KM/H', x + 62 + String(pace).length * 12, y + 14, C.cloud);
  bevel(x + wide - 23, y + 6, 16, 16, 2, C.ink, car.gear < 0 ? C.warn : C.gold);
  write(car.gear < 0 ? 'R' : String(car.gear || 1), x + wide - 15, y + 11, C.night, 1, 0.5);
  for (let i = 0; i < 16; i++) {
    const lit = i < 16 * max(0.135, car.rpm);
    box(x + 58 + i * 6, y + 26, 4, 4, !lit ? '#394649' : i >= 14 ? C.warn : i >= 11 ? C.gold : C.teal);
  }
  const whole = Math.round(100 * (1 - worn(car)));
  write(`HULL ${whole}%`, x + 58, y + 35, whole < 50 ? C.warn : whole < 96 ? C.gold : C.teal);
  if (roam.dirt > 0.6) write('MUD', x + wide - 8, y + 35, '#a5815b', 1, 1);
  if (!guns) return;
  const top = y - 31,
    loads = roam.arms === 'cannon',
    share = loads ? 1 - clamp(turret.wait / LOADS) : clamp(turret.heat);
  bevel(x, top, wide, 29, 5, C.ink, '#101b29ef', true);
  write({ roof: 'Twin guns', auto: 'Autocannon', cannon: 'Cannon', launcher: 'Launcher' }[roam.arms], x + 9, top + 6);
  const said = loads ? (share < 1 ? 'LOADING' : 'READY') : turret.locked ? 'COOLING' : 'HEAT';
  write(said, x + wide - 9, top + 6, turret.locked ? C.warn : C.cloud, 1, 1);
  for (let i = 0; i < 18; i++) {
    const lit = i < 18 * share - 0.01;
    box(x + 9 + i * 8, top + 17, 6, 6, !lit ? '#394649' : loads ? C.teal : i > 13 ? C.warn : C.gold);
  }
}

/** What Use and the other seats' keys do beside one, for whoever is on foot. */
export function hatchHint(): Parameters<typeof hint> | undefined {
  const { hatch } = run;
  if (!hatch || hatch.does === 'out') return;
  const car = run.vehicles?.find(({ id }) => id === hatch.id);
  if (!car?.roam) return;
  const use = touchMode ? 'USE' : padMode ? 'A' : 'E';
  const does = {
    wheel: car.frame === 'meerkat' ? 'Climb in' : 'Drive the Panther',
    gun: 'Take the gun',
    left: 'Ride along',
    right: 'Ride along',
  }[hatch.does];
  const others = [
    ...(hatch.gun && hatch.does !== 'gun' ? [`${touchMode ? 'GUN' : padMode ? 'RB' : 'G'}   Gun`] : []),
    ...((hatch.left || hatch.right) && hatch.does === 'wheel'
      ? [`${touchMode ? 'RIDE' : padMode ? 'D-pad ← →' : 'J K'}   Ride`]
      : []),
  ];
  return [
    [`Hold ${use}   ${does}`, ...others].join('     '),
    hatch.held ? { progress: hatch.held / hatch.seconds } : {},
  ];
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
  const mends = `Hold ${key('X', car.frame === 'panther' ? 'RB' : 'LB', 'FIX')}   Repair`;
  if (wheel && roam.service > 0) return ['Repairing', { progress: roam.service }];
  if (wheel && pace < 0.25 && roam.sides.some((bent) => bent > 0.02)) return [mends];
  const out = `Hold ${key('E', 'Y', 'OUT')}   Get out`;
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
          : ride.chair === 'gun'
            ? key(
                'Mouse   Aim     Z   Aim closer',
                'Right stick   Aim     LT   Aim closer',
                'Drag   Aim     AIM   Closer',
              )
            : key('Mouse   Look', 'Right stick   Look', 'Drag   Look');
    return [`${first}     ${out}`];
  }
  return pace < 1 ? [out] : undefined;
}

/** The side just struck, and the time in the air. */
function knocks({ roam }: Car) {
  const [x, y] = [384 + edge.x, 266 + edge.y];
  if (roam.shows > 0) text(SIDES[roam.side]! + ' hit', x, y, 11, red, 'center');
  const flown = since.up >= 0 ? run.t - since.up : run.t - since.down < FLOWN ? since.flew : 0;
  if (flown > 0.35) text(`Air ${flown.toFixed(2)} s`, x, y + 15, 11, gold, 'center');
}

/** The display of whoever is in a called vehicle, whatever the mission. */
export function calledRide(target: number) {
  const ride = mountOf(run);
  const car = run.vehicles?.find(({ id }) => id === ride?.id);
  if (!ride || !called(ride) || !car?.roam) return;
  const own = car as Car;
  note(ride, own);
  damageFilm();
  drawPosts();
  drawMates(run, () => undefined);
  damageNumbers(false);
  const foes = run.conquest ? foesOf(run.conquest, 160) : [];
  for (const foe of foes) bracket(foe, gunned(ride) && ride.marked === foe.car.id, false);
  if (!run.dead && gunned(ride) && !own.roam.tumbles) {
    if (own.frame === 'meerkat') tankSight(own, ride);
    else crosshair(own, ride);
  }
  strikeFlash();
  feedback();
  calledNames();
  const left = own.full * (1 - worn(own));
  hull(own, max(0, left), own.full);
  panel(own, gunned(ride));
  if (run.dead) return;
  knocks(own);
  drawCompass(ctx, edge, run.p.yaw, [...missionPins(run, target), ...foes.map(foePin)]);
  missionStrips(run);
  const said = advice(own, ride);
  if (said) hint(...said);
}
/** Whether a side is bent enough to mend, or the vehicle caught fast, for the buttons a driver has. */
export function needs(): { mend: boolean; recover: boolean } {
  const ride = run.ride,
    car = run.vehicles?.find(({ id }) => id === ride?.id);
  if (!ride || !called(ride) || ride.chair !== 'wheel' || !car?.roam) return { mend: false, recover: false };
  const bent = car.roam.sides.some((side) => side > 0.02);
  return { mend: bent && abs(car.speed) < 3, recover: car.roam.tipped || ride.stuck >= 2 };
}
