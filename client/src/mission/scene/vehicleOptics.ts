// The tank's periscope, the Mastiff canopy and the Panther gunner's sight sit behind the field HUD.
// Only the hardware moves here. The room supplies gun elevation and traverse, including sight lag.
import { fontFamily } from '../../platform/fonts.ts';
import { frameName, MASTIFF_RECHARGE, type Arms, type VehicleState } from '../../rules/vehicles.ts';
import { C, type Painter } from '../arms/painter.ts';
import { loadSeconds, stationGun, type Mount } from '../mount.ts';
import { mastiffStride } from '../vehicles/mastiffRig.ts';
import type { Edges } from './screen.ts';
import { angle, clamp, cos, ease, pi, sin } from './shared.ts';
import { caseOf } from './vehicleOpticsCase.ts';
import { casePen } from './vehicleOpticsMetal.ts';

type Pen = OffscreenCanvasRenderingContext2D;
type Viewport = Pick<Edges, 'w' | 'h'>;

const stamps: Record<Arms, string> = {
  roof: 'TWIN',
  rack: 'RACK',
  auto: 'AUTO',
  cannon: 'GUN',
  launcher: 'GL',
  machine: 'MG',
  repeater: 'AC',
  siege: 'SIEGE',
  salvo: 'GL',
};

/** Bearings are relative to the driver. A reverse look passes through 180 degrees, never 360. */
export function instrumentReadings(car: VehicleState, mount: Mount, t: number, steady: boolean) {
  const { turret } = car;
  const az = angle(turret.yaw - car.yaw);
  const degrees = 180 / pi;
  const age = turret.fired === null ? Infinity : t - turret.fired;
  const spent = mount.rounds?.[0] === 0;
  const arms = stationGun(car);
  const seconds = loadSeconds(arms);
  const load = seconds > 0 && turret.wait > 0;
  return {
    azimuth: Math.round(az * degrees),
    elevation: Math.round(turret.pitch * degrees),
    serial: stamps[arms],
    feed: spent ? 0 : 1 - clamp(seconds ? turret.wait / seconds : turret.heat),
    telltale: spent ? 'OUT' : turret.locked ? 'HOT' : load ? 'LOAD' : undefined,
    tone: spent || turret.locked ? C.warn : load ? C.gold : C.teal,
    flash: steady || age < 0 ? 0 : 1 - ease(age / (seconds ? 0.24 : 0.09)),
    zoom: ease(mount.close),
  };
}

type Readings = ReturnType<typeof instrumentReadings>;
function gauge(p: Painter, x: number, y: number, reading: number, colour: string) {
  const a = 2.3 * clamp(reading, -1, 1);
  p.line(x, y, x + sin(a) * 11, y - cos(a) * 11, colour);
  p.line(x, y, x - sin(a) * 3, y + cos(a) * 3, colour);
  p.circle(x, y, 2, C.lip);
  p.dot(x, y, C.ice);
}

function indicators(p: Painter, car: VehicleState, m: Readings) {
  const { roam, frame } = car;
  if (frame === 'meerkat') {
    // The little brass carriage on the azimuth scale travels with the actual breech.
    const x = 190 + Math.round((80 * m.azimuth) / 180);
    p.box(x - 3, 13, 7, 6, C.ink);
    p.box(x - 2, 14, 5, 4, C.gold);
    p.box(x, 12, 1, 5, C.hot);
    gauge(p, 63, 64, car.roll / 0.7, C.gold);
    gauge(p, 317, 64, car.pitch / 0.7, C.teal);
  }
  if (frame === 'panther') {
    for (const x of [75, 305]) {
      const heat = clamp(car.turret.heat);
      for (let i = 0; i < Math.ceil(7 * heat); i++) {
        p.box(x + i * 4 - 13, 68, 3, 10, i < 4 ? C.teal : i < 6 ? C.gold : C.warn);
      }
    }
  }
  if (frame === 'mastiff' && roam) {
    const charge = clamp(1 - (roam.jet ?? 0) / MASTIFF_RECHARGE);
    for (const side of [-1, 1]) {
      const { lift, back } = mastiffStride(car, side);
      const touch = roam.contact && lift < 0.04;
      const colour = roam.braced ? C.ice : touch ? C.teal : C.gold;
      gauge(p, 190 + side * 127, 42, back, colour);
      for (let i = 0; i < 8; i++) {
        const x = side < 0 ? 164 - i * 5 : 214 + i * 5;
        if (i < Math.floor(charge * 8)) p.box(x, 22, 3, 9, charge === 1 ? C.teal : C.gold);
      }
      p.box(190 + side * 5 - 3, 24, 6, 3, colour);
    }
  }
}

/** Lettering is drawn after scaling the case, at display resolution like other field readings. */
function glass(ctx: Pen, p: Painter, m: Readings, car: VehicleState) {
  const { azimuth, elevation, tone } = m;
  const signed = (n: number) => (n > 0 ? '+' : '') + n + '°';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '9px ' + fontFamily.DM;
  const tank = car.frame === 'meerkat',
    mech = car.frame === 'mastiff';
  ctx.fillStyle = tank ? '#231f19' : C.cloud;
  ctx.fillText(frameName[car.frame].toUpperCase(), 190, tank ? 36 : mech ? 21 : 44);
  ctx.fillStyle = C.blue;
  ctx.fillText('AZ', 145, 61);
  ctx.fillText('EL', 235, 61);
  ctx.fillStyle = tone;
  ctx.fillText(m.telltale ?? m.serial, 190, 62);
  ctx.font = '13px ' + fontFamily.DM;
  ctx.fillStyle = tank ? '#ffda8f' : mech ? '#97f3ff' : '#acf8de';
  ctx.fillText(signed(azimuth), 145, 77);
  ctx.fillText(signed(elevation), 235, 77);
  // A second pointer to the hull's nose stays legible when the two readouts are moving quickly.
  const a = (azimuth * pi) / 180;
  p.line(190, 72, 190 - sin(a) * 7, 72 - cos(a) * 7, C.gold);
  p.box(185, 72, 11, 1, '#57716d');
  p.box(189, 71, 3, 3, C.hot);
  for (const x of [167, 212]) p.box(x, 54, 1, 25, '#446265');
  // Fixed backlights behind a travelling loading bar or a thermal reserve. Still readable during a shot.
  if (tank || mech) {
    for (let i = 0; i < 10; i++) {
      const lit = i < Math.ceil(10 * m.feed);
      p.box(171 + i * 4, 78, 3, 2, lit ? tone : '#354143');
    }
  }
  if (m.flash) {
    ctx.globalAlpha *= m.flash;
    p.box(125, 51, 130, 1, '#ffd5a5');
    p.box(130, 52, 119, 3, '#ffbf7930');
  }
}

/** At full magnification the viewer leans past the instruments. The rim and the sights stay on the glass. */
export function vehicleOptics(
  ctx: Pen,
  { w, h }: Viewport,
  car: VehicleState,
  mount: Mount,
  t: number,
  steady: boolean,
) {
  const { brow, post, chin, top, bottom, control, console: panel } = caseOf(car.frame);
  const m = instrumentReadings(car, mount, t, steady);
  const slide = Math.round(m.zoom * 22);
  const left = Math.round((w - panel.width) / 2);
  const y = h - panel.height + Math.round(m.zoom * panel.height + m.flash * 2);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (let x = 0; x < w; x += top.width) {
    ctx.drawImage(top, x, -Math.min(top.height - 3, slide));
    ctx.drawImage(bottom, x, h - bottom.height + Math.min(bottom.height - 4, slide));
  }
  const p = casePen(ctx);
  for (const side of [0, 1]) {
    ctx.save();
    ctx.translate(side ? w : 0, 0);
    ctx.scale(side ? -1 : 1, 1);
    const shift = Math.round(slide * 0.45);
    ctx.translate(-shift, 0);
    ctx.drawImage(post, 0, 77, post.width, h - 150);
    ctx.drawImage(brow, 0, -slide);
    ctx.drawImage(chin, 0, h - chin.height + slide);
    if (car.roam && car.roam.shows > 0 && car.roam.side === (side ? 1 : 3)) {
      p.box(shift + 3, h / 2 - 15, 4, 30, C.alert);
      p.box(shift + 7, h / 2 - 11, 1, 22, C.gold);
    }
    ctx.restore();
  }
  ctx.drawImage(control, w - control.width - 12, h - control.height + Math.round(m.zoom * 43));
  if (y < h) {
    ctx.translate(left, y);
    ctx.drawImage(panel, 0, 0);
    indicators(p, car, m);
    glass(ctx, p, m, car);
  }
  ctx.restore();
}
