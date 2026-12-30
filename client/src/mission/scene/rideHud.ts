// The readings of a player in a vehicle's turret, in the chase and on a battlefield alike: the crosshair and where the
// barrel truly points, the hull and the heat, and who is about to fire.
import { fieldMotion } from '../hudMotion.ts';
import { fullHealth } from '../../platform/fieldSoldier.ts';
import {
  frameName,
  type Arms,
  type GunSeatState,
  type PursuitState,
  type Supplies,
  type VehicleState,
} from '../../rules/vehicles.ts';
import type { Point } from '../render/g.ts';
import { beltLow, bracketSize, loadSeconds, stationGun, worn, type Mount } from '../mount.ts';
import { fieldLayout, fieldNameplate, fieldRail, fieldVitals } from '../arms/hud.ts';
import { C } from '../arms/painter.ts';
import { ARMORY } from '../arms/sheets.ts';
import { gauge, SCALE } from '../field/meerkatGauge.ts';
import { bank, compose, move, tilt, turn } from '../field/pantherRig.ts';
import { fighting, type Foe } from './conquestArmour.ts';
import { drawCompass, type Waypoint } from './compass.ts';
import { gold, ice, ink, rect, red, text, white } from './draw.ts';
import { damageFilm, damageNumbers, feedback } from './feedback.ts';
import { pilot } from './fieldArms.ts';
import { ctx, edge, g, padMode, prefs, run, touchMode } from './frame.ts';
import { fieldPen } from './gear.ts';
import { hint } from './hud.ts';
import { gunNotice, impactArrow, impactInView } from './gunSight.ts';
import { angle, atan2, clamp, cos, ease, hypot, min, mix, pi, sin } from './shared.ts';

/** On the road the range belongs to the gunner's vehicle, independent of the camera arm. */
export function rangeFrom(car: Pick<VehicleState, 'x' | 'z'>, eye: Pick<VehicleState, 'x' | 'z'>) {
  return hypot(car.x - eye.x, car.z - eye.z);
}

/** The bright diamond travels with the breech around the ring, including hull pitch and roll. */
export function breechAt(car: VehicleState): Point {
  const body = compose(turn(car.yaw), compose(tilt(car.pitch), bank(car.roll)));
  const [x, y, z] = gauge.ring;
  const pivot = move(body, [x * SCALE, y * SCALE, z * SCALE], [car.x, car.y, car.z]);
  const gun = compose(body, turn(car.turret.yaw - car.yaw));
  return move(gun, [0, (gauge.joint[1] - y) * SCALE, (gauge.joint[2] - z) * SCALE], pivot);
}

/** Corner brackets round an enemy's vehicle: its hull, how far off it is, and how near it is to firing. A tank's hull
 *  is on its own meter where there is one. */
export function bracket({ car, raider }: Foe, marked: boolean, metered: boolean) {
  const [tall, wide] = bracketSize(car);
  const mid = g.project(car.x, car.y + tall / 2, car.z);
  const ride = run.pursuit && run.vehicles?.find((v) => v.id === run.pursuit?.ride);
  const far = rangeFrom(car, ride ?? g.cam);
  if (mid.depth < 1 || mid.x < edge.l + 12 || mid.x > 756 + edge.r || mid.y < 30 || mid.y > edge.h - 20) {
    const turn = angle(atan2(car.x - g.cam.x, g.cam.z - car.z) - g.cam.yaw);
    const x = turn < 0 ? 34 + edge.l : 734 + edge.r,
      y = 216 + edge.y;
    text(turn < 0 ? '‹' : '›', x, y + 8, 28, raider.charge > 0 ? red : gold, 'center');
    rect(x - 17, y + 14, 34, 14, '#09111bcc');
    text(Math.ceil(far) + ' M', x, y + 24, 9, white, 'center');
    return;
  }
  const top = g.project(car.x, car.y + tall, car.z),
    low = g.project(car.x, car.y, car.z);
  const h = Math.max(12, low.y - top.y) / 2 + 5,
    w = Math.max(12, (h * wide * 2) / tall);
  const warned = raider.duty === 'warn' ? raider.charge : raider.duty === 'fire' ? 1 : 0;
  const tone = warned ? red : marked ? white : gold;
  ctx.save();
  ctx.translate(Math.round(mid.x), Math.round(mid.y));
  ctx.globalAlpha = marked || warned ? 1 : 0.72;
  const arm = min(9, w * 0.45);
  for (const pass of [ink, tone]) {
    ctx.strokeStyle = pass;
    ctx.lineWidth = pass === ink ? 3.4 : 1.6;
    ctx.beginPath();
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        ctx.moveTo(a * (w - arm), b * h);
        ctx.lineTo(a * w, b * h);
        ctx.lineTo(a * w, b * (h - arm));
      }
    ctx.stroke();
  }
  if (warned) {
    // Four marks close on the hull and meet it as the gun fires.
    const gap = prefs.steady ? 6 : mix(30, 3, ease(warned));
    ctx.fillStyle = red;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * (w + gap), 0);
      ctx.lineTo(s * (w + gap + 9), -5);
      ctx.lineTo(s * (w + gap + 9), 5);
      ctx.fill();
    }
  }
  if (!metered || car.frame !== 'meerkat') {
    const long = Math.max(30, w * 1.5);
    rect(-long / 2 - 1, -h - 9, long + 2, 5, ink);
    rect(-long / 2, -h - 8, long * clamp(car.hp / car.full), 3, warned ? red : gold);
  }
  if (marked) text(Math.ceil(far) + ' M', 0, h + 12, 9, white, 'center');
  ctx.restore();
  if (raider.duty !== 'open' || car.frame !== 'meerkat') return;
  // The way in: its breech.
  const breech = g.project(...breechAt(car));
  const beat = prefs.steady ? 0 : 2 * sin(run.t * 14);
  ctx.save();
  ctx.translate(breech.x, breech.y);
  ctx.rotate(pi / 4);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  ctx.strokeRect(-8 - beat, -8 - beat, 16 + 2 * beat, 16 + 2 * beat);
  ctx.strokeStyle = '#fff0b8';
  ctx.lineWidth = 2;
  ctx.strokeRect(-8 - beat, -8 - beat, 16 + 2 * beat, 16 + 2 * beat);
  ctx.restore();
  if (metered) return;
  const [x, y] = [Math.round(breech.x), Math.round(breech.y) + 19];
  rect(x - 36, y, 72, 13, '#09111bcc');
  text('BREECH OPEN', x, y + 9.5, 9, gold, 'center');
}

/** The tank's own meter: its armour is closed until its breech opens to load. */
function tankMeter({ car, raider }: Foe) {
  const wide = 250,
    x = Math.round(384 + (edge.l + edge.r) / 2 - wide / 2),
    y = edge.t + 37;
  const open = raider.duty === 'open',
    laying = raider.duty === 'warn';
  const tone = open ? C.gold : laying ? C.warn : C.ice;
  const pen = fieldPen(ctx, ARMORY);
  fieldNameplate(ctx, pen, x, y, wide, 'Meerkat', tone, 110);
  pen.text(open ? 'BREECH OPEN' : laying ? 'TAKING AIM' : 'ARMOR CLOSED', x + wide - 10, y + 7, tone, 1, 1);
  pen.bevel(x, y + 19, wide, 15, 4, C.ink, C.glass, true);
  const [fill, light, dark] = open ? [C.gold, C.hot, C.amber] : ['#ed554d', '#ff9980', '#ac2935'];
  fieldRail(pen, x + 6, y + 23, wide - 15, 7, clamp(car.hp / car.full), fill, light, dark);
}

type Sighted = Mount & Pick<GunSeatState, 'falls'>;
/** Where a round fired now would land: as the rules have it for a called vehicle, whose hull leans with the ground, and
 *  along the barrel for one that keeps to a road. */
export function layOf({ x, y, z, turret: { yaw, pitch } }: VehicleState, mount: Sighted): Point {
  if (mount.falls) return mount.falls;
  const far = hypot(mount.target[0] - x, mount.target[2] - z);
  return [x + sin(yaw) * cos(pitch) * far, y + 2.52 + sin(pitch) * far, z - cos(yaw) * cos(pitch) * far];
}

/** The crosshair is where a round is meant to go, and the ring round a dot is where the barrel points now. */
export function crosshair(car: VehicleState, mount: Sighted) {
  const pin = g.cam.focus && g.project(...g.cam.focus);
  const x = pin ? pin.x : 384 + edge.x,
    y = pin ? pin.y : 216 + edge.y;
  const { turret } = car;
  const hot = turret.locked,
    spent = mount.rounds?.[0] === 0;
  const tone = hot || spent ? red : mount.marked === null ? white : gold;
  const lay = g.project(...layOf(car, mount));
  ctx.save();
  const error = hypot(lay.x - x, lay.y - y);
  if (!impactInView(car, lay.x, lay.y, lay.depth, mount.close))
    impactArrow(x, y, lay.x - x, lay.y - y, hot || spent ? red : gold);
  else if (error > 5) {
    ctx.beginPath();
    ctx.arc(lay.x, lay.y, clamp(error - 3.5, 2, 4.5), 0, 2 * pi);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = tone;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  ctx.translate(x, y);
  const gap = 7 + (prefs.steady ? 0 : 5 * run.recoil);
  for (const [w, colour] of [
    [3.6, ink],
    [1.6, tone],
  ] as const) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = w;
    ctx.beginPath();
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
    ] as const) {
      ctx.moveTo(a * gap, b * gap);
      ctx.lineTo(a * (gap + 8), b * (gap + 8));
    }
    ctx.stroke();
  }
  rect(-1.5, -1.5, 3, 3, ink);
  rect(-1, -1, 2, 2, tone);
  // The barrels' heat bends round the right of it, and the whole arc blinks while the gun is locked.
  if (hot || spent) gunNotice(spent ? 'NO AMMO' : 'OVERHEATED', 0, 0, lay.y >= y - 12, true);
  if (spent || (!hot && turret.heat < 0.01)) {
    ctx.restore();
    return;
  }
  const [from, to] = [-0.72, 0.72];
  ctx.lineWidth = 3.4;
  ctx.strokeStyle = '#07101ab0';
  ctx.beginPath();
  ctx.arc(0, 0, 31, from, to);
  ctx.stroke();
  if (turret.heat > 0.01) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = hot
      ? prefs.steady || sin(run.t * 18) > 0
        ? red
        : '#7d2a22'
      : turret.heat > 0.72
        ? '#ff9b48'
        : ice;
    ctx.beginPath();
    ctx.arc(0, 0, 31, to - (to - from) * clamp(turret.heat), to);
    ctx.stroke();
  }
  ctx.restore();
}

const GUNS: Readonly<Record<Exclude<Arms, 'rack'>, string>> = {
  roof: 'Twin guns',
  auto: 'Autocannon',
  cannon: 'Cannon',
  launcher: 'Launcher',
  machine: 'Machine gun',
  repeater: 'Autocannon',
  siege: 'Siege gun',
  salvo: 'Grenadier',
};
/** The belt belongs to the frame. Its caller's rank sets the capacity, even when a different pilot takes over. */
export function beltOf(rounds: NonNullable<Mount['rounds']>) {
  const [left, capacity] = rounds;
  const low = beltLow(rounds);
  return {
    low,
    label: !left ? 'EMPTY' : low ? 'LOW' : 'BELT',
    tone: !left ? C.warn : low ? C.gold : C.hot,
    bars: left ? Math.ceil((10 * left) / capacity) : 0,
  } as const;
}

/** A vehicle's gun, with its foot at `foot`: how hot it is, or how far its next shell is in, and its rounds left. */
export function gunPanel(car: VehicleState, { rounds }: Mount, foot: number) {
  const { turret } = car;
  const arms = stationGun(car);
  if (!rounds || arms === 'rack') return;
  const { bevel, box, text: write } = fieldPen(ctx, ARMORY);
  const { x, hub: wide } = fieldLayout(edge);
  const compact = g.cam.gunner === car.id;
  const height = compact ? 25 : 42;
  const loads = loadSeconds(arms),
    share = loads ? 1 - clamp(turret.wait / loads) : clamp(turret.heat),
    top = foot - height;
  const [left, all] = rounds;
  const belt = arms === 'machine' ? beltOf(rounds) : undefined;
  bevel(x, top, wide, height, 5, C.ink, '#101b29ef', true);
  write(GUNS[arms], x + 9, top + 6);
  // The last burst still has to cool even after the Mastiff runs dry.
  const said =
    !left && !belt ? 'EMPTY' : loads ? (share < 1 ? 'LOADING' : 'READY') : turret.locked ? 'COOLING' : 'HEAT';
  const tone = belt?.tone ?? (left < all / 4 ? (left ? C.gold : C.warn) : C.hot);
  if (compact) write(left ? `${left} / ${all}` : 'EMPTY', x + wide - 9, top + 6, tone, 1, 1);
  else write(said, x + wide - 9, top + 6, turret.locked || said === 'EMPTY' ? C.warn : C.cloud, 1, 1);
  for (let i = 0; i < 18; i++) {
    const lit = (belt || left) && i < 18 * share - 0.01;
    box(x + 9 + i * 8, top + 17, 6, compact ? 3 : 6, !lit ? '#394649' : loads ? C.teal : i > 13 ? C.warn : C.gold);
  }
  if (compact) return;
  if (belt) {
    write(belt.label, x + 9, top + 30, belt.tone);
    for (let i = 0; i < 10; i++) box(x + 44 + i * 5, top + 30, 3, 7, i < belt.bars ? belt.tone : '#394649');
  } else write('AMMO', x + 9, top + 30, C.cloud);
  write(`${left} / ${all}`, x + wide - 9, top + 30, tone, 1, 1);
}

/** What is left on a Panther's rack, with its foot at `foot`: a crate for each. */
export function rackPanel([left, all]: Supplies, foot: number) {
  const { bevel, box, text: write } = fieldPen(ctx, ARMORY);
  const { x, hub: wide } = fieldLayout(edge);
  const top = foot - 28;
  bevel(x, top, wide, 28, 5, C.ink, '#101b29ef', true);
  write('SUPPLIES', x + 9, top + 5);
  write(`${left} / ${all}`, x + wide - 9, top + 5, left ? C.hot : C.warn, 1, 1);
  for (let i = 0; i < all; i++) {
    box(x + 9 + i * 12, top + 16, 10, 7, i < left ? C.teal : '#394649');
    if (i < left) box(x + 9 + i * 12, top + 18, 10, 1, C.ink);
  }
}

/** The hull in place of the player's health while they are in it, and the gun's cool its second rail. */
export function hull(car: VehicleState, hp = car.full * (1 - worn(car)), maxHp = car.full, lagHp = hp) {
  const { turret, frame } = car;
  const id = { ...pilot(), callsign: frameName[frame] };
  const { hurt } = run;
  fieldMotion.draw(
    ctx,
    'vitals',
    () =>
      fieldVitals(
        ctx,
        fieldPen(ctx, ARMORY),
        fieldLayout(edge),
        {
          hp,
          maxHp,
          lagHp,
          hurt,
          stamina: 100 * (1 - clamp(turret.heat)),
          maxStamina: 100,
          exhausted: turret.locked,
          hideStamina: true,
          turret: true,
        },
        id,
      ),
    0,
    -5,
  );
}

/** An enemy's vehicle on the compass. */
export const foePin = ({ car, raider }: Foe): Waypoint => ({
  id: 0,
  focus: false,
  threat: raider.charge > 0 ? 'boss' : 'contact',
  bearing: atan2(car.x - g.cam.x, g.cam.z - car.z),
  distance: Math.ceil(hypot(car.x - g.cam.x, car.z - g.cam.z)),
});

export function rideHud(chase: PursuitState, mount: Mount) {
  const car = run.vehicles?.find((each) => each.id === mount.id);
  if (!car) return;
  damageFilm();
  const live = fighting(chase.raiders),
    tank = live.find(({ car }) => car.frame === 'meerkat');
  damageNumbers(!!tank);
  if (!run.dead) {
    for (const foe of live) bracket(foe, mount.marked === foe.car.id, true);
    crosshair(car, mount);
  }
  feedback();
  hull(car, run.p.hp, fullHealth(run), run.p.lag);
  if (tank) fieldMotion.draw(ctx, 'tank', () => tankMeter(tank), -4);
  if (run.dead) return;
  drawCompass(ctx, edge, run.p.yaw, live.map(foePin));
  // As the chase begins, and wherever a saved run starts on the road.
  if (run.age > 1 && run.age < 8 && !chase.raiders.length && (chase.pace > 15 || run.t < 12))
    hint(
      touchMode
        ? 'Hold FIRE   Shoot     AIM   Steady     VIEW   Camera'
        : padMode
          ? 'Hold RT   Shoot     LT   Steady     D-pad →   Camera'
          : 'Hold click   Shoot     Right click   Steady     V   Camera',
    );
}
