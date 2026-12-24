// The readings of a player in a vehicle's turret: the crosshair and where the barrel truly points, the hull and the
// heat, and who is about to fire.
import { fullHealth } from '../../platform/fieldSoldier.ts';
import type { PursuitState, RaiderState, VehicleState } from '../../rules/vehicles.ts';
import { fieldLayout, fieldNameplate, fieldRail, fieldVitals } from '../arms/hud.ts';
import { C } from '../arms/painter.ts';
import { ARMORY } from '../arms/sheets.ts';
import { SCALE } from '../field/meerkatGauge.ts';
import { drawCompass, type Waypoint } from './compass.ts';
import { gold, ice, ink, rect, red, text, white } from './draw.ts';
import { damageFilm, damageNumbers, feedback } from './feedback.ts';
import { pilot } from './fieldArms.ts';
import { ctx, edge, g, padMode, prefs, run, touchMode } from './frame.ts';
import { fieldPen } from './gear.ts';
import { hint } from './hud.ts';
import { angle, atan2, clamp, cos, ease, hypot, min, mix, pi, sin } from './shared.ts';

const chasers = (chase: PursuitState) =>
  chase.raiders.flatMap((raider) => {
    const car = run.vehicles?.find((each) => each.id === raider.id);
    return car && car.wrecked === null ? [{ raider, car }] : [];
  });

/** Corner brackets round a chaser: its hull, how far off it is, and how near it is to firing. */
function bracket(car: VehicleState, raider: RaiderState, marked: boolean) {
  const [tall, wide] = car.frame === 'meerkat' ? [2 * SCALE, 2.2] : [2.7, 1.5];
  const mid = g.project(car.x, car.y + tall / 2, car.z);
  const far = hypot(car.x - g.cam.x, car.z - g.cam.z);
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
  if (car.frame !== 'meerkat') {
    const long = Math.max(30, w * 1.5);
    rect(-long / 2 - 1, -h - 9, long + 2, 5, ink);
    rect(-long / 2, -h - 8, long * clamp(car.hp / car.full), 3, warned ? red : gold);
  }
  if (marked) text(Math.ceil(far) + ' M', 0, h + 12, 9, white, 'center');
  ctx.restore();
  if (raider.duty !== 'open') return;
  // The way in: its breech.
  const breech = g.project(car.x, car.y + 1.62 * SCALE, car.z);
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
}

/** The tank's own meter: its armour is closed until its breech opens to load. */
function tankMeter(car: VehicleState, raider: RaiderState) {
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

/** The crosshair is where a round is meant to go, and the ring round a dot is where the barrel points now. */
function crosshair(car: VehicleState, chase: PursuitState) {
  const x = 384 + edge.x,
    y = 216 + edge.y;
  const { turret } = car;
  const hot = turret.locked;
  const tone = hot ? red : chase.marked === null ? white : gold;
  const far = hypot(chase.target[0] - car.x, chase.target[2] - car.z);
  const lay = g.project(
    car.x + sin(turret.yaw) * cos(turret.pitch) * far,
    car.y + 2.52 + sin(turret.pitch) * far,
    car.z - cos(turret.yaw) * cos(turret.pitch) * far,
  );
  ctx.save();
  if (lay.depth > 0 && hypot(lay.x - x, lay.y - y) > 5) {
    ctx.beginPath();
    ctx.arc(lay.x, lay.y, 4.5, 0, 2 * pi);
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
  if (hot) text('OVERHEATED', 0, 44, 9, '#ffb09a', 'center', 'Space');
  ctx.restore();
}

/** The hull is the player's health while they ride, and the gun's cool its second rail. */
function hull({ turret }: VehicleState) {
  fieldVitals(
    ctx,
    fieldPen(ctx, ARMORY),
    fieldLayout(edge),
    {
      hp: run.p.hp,
      maxHp: fullHealth(run),
      lagHp: run.p.lag ?? run.p.hp,
      hurt: run.hurt,
      stamina: 100 * (1 - clamp(turret.heat)),
      maxStamina: 100,
      exhausted: turret.locked,
      hideStamina: true,
      turret: true,
    },
    { ...pilot(), callsign: 'Panther' },
  );
}

export function rideHud(chase: PursuitState) {
  const car = run.vehicles?.find((each) => each.id === chase.ride);
  if (!car) return;
  damageFilm();
  const live = chasers(chase),
    tank = live.find(({ car }) => car.frame === 'meerkat');
  damageNumbers(!!tank);
  if (!run.dead) {
    for (const { raider, car } of live) bracket(car, raider, chase.marked === car.id);
    crosshair(car, chase);
  }
  feedback();
  hull(car);
  if (tank) tankMeter(tank.car, tank.raider);
  if (run.dead) return;
  const pins: Waypoint[] = live.map(({ car, raider }) => ({
    id: 0,
    focus: false,
    progress: 0,
    threat: raider.charge > 0 ? 'boss' : 'contact',
    bearing: atan2(car.x - g.cam.x, g.cam.z - car.z),
    distance: Math.ceil(hypot(car.x - g.cam.x, car.z - g.cam.z)),
  }));
  drawCompass(ctx, edge, run.p.yaw, pins);
  // As the chase begins, and wherever a saved run starts on the road.
  if (run.age > 1 && run.age < 8 && !chase.raiders.length && (chase.pace > 15 || run.t < 12))
    hint(
      touchMode
        ? 'FIRE   Hold to shoot     AIM   Steady the gun'
        : padMode
          ? 'RT   Hold to shoot     LT   Steady the gun'
          : 'Click   Hold to shoot     Right click   Steady the gun',
    );
}
