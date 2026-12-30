// The tank's periscope, the Mastiff canopy and the Panther gunner's sight sit behind the field HUD.
// Only the hardware moves here. The room supplies gun elevation and traverse, including sight lag.
import { fontFamily } from '../../platform/fonts.ts';
import { type Arms, type VehicleState } from '../../rules/vehicles.ts';
import { C, type Painter } from '../arms/painter.ts';
import { loadSeconds, stationGun, type Mount } from '../mount.ts';
import { REF, type Edges } from './screen.ts';
import { angle, clamp, cos, ease, pi, sin } from './shared.ts';
import { caseOf } from './vehicleOpticsCase.ts';
import { black, casePen, finishes } from './vehicleOpticsMetal.ts';

type Pen = OffscreenCanvasRenderingContext2D;
type Viewport = Pick<Edges, 'w' | 'h'> & Partial<Pick<Edges, 'l' | 'r' | 'b'>>;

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
// Hull direction and gun elevation have one home. Heat, ammunition, boost, speed and
// damage already have live gauges in the field HUD, outside the player's sightline.
function glass(ctx: Pen, p: Painter, m: Readings, car: VehicleState) {
  const signed = (n: number) => (n > 0 ? '+' : '') + n + '°';
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.font = '10px ' + fontFamily.Space;
  ctx.fillStyle = C.cloud;
  ctx.fillText('AZ', 31, 19);
  ctx.fillText('EL', 108, 19);
  ctx.font = '11px ' + fontFamily.DM;
  ctx.textAlign = 'right';
  ctx.fillStyle = car.frame === 'meerkat' ? '#ffda8f' : car.frame === 'mastiff' ? '#a9eeff' : '#aff9da';
  ctx.fillText(signed(m.azimuth), 80, 19);
  ctx.fillText(signed(m.elevation), 158, 19);
  const a = (m.azimuth * pi) / 180;
  p.line(94, 15, 94 - sin(a) * 6, 15 - cos(a) * 6, C.gold);
  p.box(93, 14, 3, 3, C.hot);
  p.box(92, 8, 5, 1, m.tone);
  if (m.flash) {
    ctx.globalAlpha *= m.flash;
    p.box(36, 6, 116, 1, '#ffd5a5');
  }
}

export function vehicleOptics(
  ctx: Pen,
  { w, h, b = h - REF.height, r = w - REF.width, l = 0 }: Viewport,
  car: VehicleState,
  mount: Mount,
  t: number,
  steady: boolean,
) {
  const { brow, post, chin, top, bottom, control, console: panel } = caseOf(car.frame);
  const m = instrumentReadings(car, mount, t, steady);
  // Steel fills the physical frame. Keep live readings and flank alerts out of screen cutouts.
  const inset = Math.max(0, h - REF.height - b);
  const slide = Math.round(m.zoom * 38);
  const shift = Math.round(14 * m.zoom);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (let x = 0; x < w; x += top.width) {
    ctx.drawImage(top, x, -Math.min(top.height - 2, slide));
    ctx.drawImage(bottom, x, h - bottom.height + Math.min(bottom.height - 2, slide));
  }
  const p = casePen(ctx);
  for (const side of [0, 1]) {
    ctx.save();
    ctx.translate(side ? w : 0, 0);
    ctx.scale(side ? -1 : 1, 1);
    ctx.translate(-shift, 0);
    ctx.drawImage(post, 0, 0, post.width, h);
    ctx.drawImage(brow, 0, -slide);
    ctx.drawImage(chin, 0, h - chin.height + slide);
    if (!side) ctx.drawImage(control, 0, h - 89 + slide);
    if (car.roam && car.roam.shows > 0 && car.roam.side === (side ? 1 : 3)) {
      const start = shift + (side ? w - REF.width - r : l);
      p.box(start + 2, h / 2 - 15, 4, 30, C.alert);
      p.box(start + 6, h / 2 - 11, 1, 22, C.gold);
    }
    ctx.restore();
  }
  const travel = Math.round(m.zoom * (38 + inset));
  const y = h - inset - panel.height + travel;
  if (y < h) {
    ctx.translate(Math.round((w - panel.width) / 2), y);
    if (travel < inset) {
      // Extend the foot of the cassette beneath the home indicator.
      const foot = inset - travel;
      const { low, plate } = finishes[car.frame];
      p.box(0, panel.height, panel.width, foot, black);
      p.box(3, panel.height, panel.width - 6, foot, low);
      for (const u of [9, 164]) {
        p.box(u, panel.height, 15, foot, plate);
        p.box(u + 2, panel.height, 11, foot, low);
        p.box(u + 4, panel.height + 2, 7, foot, black);
      }
    }
    ctx.drawImage(panel, 0, 0);
    // Extinguish the whole display before the bottom edge can cut through the numerals.
    const light = 1 - clamp((travel - 1) / 6);
    if (light) {
      ctx.globalAlpha *= light;
      glass(ctx, p, m, car);
    }
  }
  ctx.restore();
}
