import { crewSheets } from '../../client/src/mission/render/roadFilm.ts';
// Juniper's world-space adapter. The survey supplies a timed local roster. All meshes,
// sockets, barrel travel, ground contacts, smoke, glass and dynamic lighting are mission code.
import { scale, pivot, width, height } from '../../client/src/mission/crew/native.ts';
import { barrelPoint, facing, lightYaw, sideFrom } from '../../client/src/mission/field/fronts.ts';
import { abs, cl, cos, hypot, lerpPoint, min, rgba, sin, sm } from '../../client/src/mission/field/kit.ts';
import { gauge, SCALE } from '../../client/src/mission/field/meerkatGauge.ts';
import { decodeMeerkat, type MeerkatRig } from '../../client/src/mission/field/meerkatRig.ts';
import { hubs } from '../../client/src/mission/field/pantherDrive.ts';
import { Brush, STYLE, type V } from '../../client/src/mission/ordnance/kit.ts';
import type { Camera, FieldG, Picture } from '../../client/src/mission/render/g.ts';
import { barrelWake, battleView, hullWake } from '../../client/src/mission/scene/conquestEffects.ts';
import { insideOf } from '../../client/src/mission/vehicles/cabin.ts';
import { distanceRig, distantHull } from '../../client/src/mission/vehicles/vehicleLod.ts';
import { drawVehicle, type Floor } from '../../client/src/mission/vehicles/vehicle.ts';
import type { VehicleState } from '../../client/src/rules/vehicles.ts';
import type { Assets } from './messages.ts';
import { surveyRig } from './panther.ts';
import type { skirmish } from './skirmish.ts';

type Fight = ReturnType<typeof skirmish>;
type Unit = Fight['units'][number];
let tank: MeerkatRig | undefined;
let distance: { panther: typeof surveyRig; meerkat: MeerkatRig } | undefined;
let teams: Picture[] = [];

// Source sheet, not a second pose set. Each cell is still the original 96 x 80.
// Tint the cloth by faction and move the painted flash to its light's palette once on import.
const colours = [
  [0.41, 0.81, 1],
  [1, 0.54, 0.24],
] as const;
function uniform(sheet: ImageBitmap, team: number) {
  const skin = rgba(sheet.width, sheet.height);
  const ctx = skin.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(sheet, 0, 0);
  const ink = ctx.getImageData(0, 0, sheet.width, sheet.height);
  const pixels = ink.data;
  for (let i = 0; i < pixels.length; i += 4) {
    if (!pixels[i + 3]) continue;
    const r = pixels[i]!,
      g = pixels[i + 1]!,
      b = pixels[i + 2]!;
    const x = (i / 4) % sheet.width;
    if (x >= width * 7 && x < width * 10 && r > 230 && g < 110) {
      const tint = colours[team]!;
      pixels[i] = 255 * tint[0];
      pixels[i + 1] = 255 * tint[1];
      pixels[i + 2] = 255 * tint[2];
    } else if (g > 0.71 * r && b < r * 1.15) {
      // Keep straps, hands, the rifle and visor. Colour the warm plate and weave.
      pixels[i] = team ? r * 1.29 : r * 0.84;
      pixels[i + 1] = team ? g * 0.92 : g * 1.17;
      pixels[i + 2] = team ? b * 0.83 : b * 1.5;
    }
  }
  ctx.putImageData(ink, 0, 0);
  return skin;
}

export async function loadConvoy(assets: Assets, bytes: (encoded: string) => Uint8Array<ArrayBuffer>) {
  tank = assets.meerkat ? decodeMeerkat(bytes(assets.meerkat).buffer, surveyRig.hull.texture) : undefined;
  distance = tank ? { panther: distanceRig(surveyRig, 0.14), meerkat: distanceRig(tank, 0.14 / SCALE) } : undefined;
  teams = [];
  if (!assets.actors) return;
  const sheet = await createImageBitmap(new Blob([bytes(assets.actors)], { type: 'image/png' }));
  try {
    if (sheet.width !== width * 21 || sheet.height !== height * 8)
      throw new Error('Expected the eight-heading infantry sheet');
    teams = [uniform(sheet, 0), uniform(sheet, 1)];
    for (const texture of teams) crewSheets.add(texture);
  } finally {
    sheet.close();
  }
}

// Native muzzle exposures, in screen-facing pixels from the cell's upper left.
const sockets = [
  [38, 27],
  [67, 28],
  [79, 24],
  [74, 20],
  [58, 16],
  [29, 18],
  [17, 22],
  [22, 26],
] as const;
export function convoyCell(unit: Pick<Unit, 'death' | 'fired' | 'speed' | 'travel'>, t: number) {
  if (unit.death >= 0) return 15 + min(5, Math.floor(10 * Math.max(0, t - unit.death)));
  const age = unit.fired < 0 ? Infinity : t - unit.fired;
  if (age < 0.16) return 7 + min(3, Math.floor(age * 32));
  if (abs(unit.speed) < 0.1) return 11;
  return Math.floor(((abs(unit.travel) / (36 * scale)) % 1) * 7);
}

function infantry(g: FieldG, unit: Unit, at: V, yaw: number, t: number, grade: Floor, steady: boolean) {
  const [x, y, z] = at,
    sheet = teams[unit.team];
  if (!sheet) return;
  const cel = convoyCell(unit, t);
  const dx = sin(yaw),
    dz = -cos(yaw);
  const dir = facing(dx, dz, sideFrom(g.cam, x, z));
  const crop = (row: number) => [cel / 21, row / 8, (cel + 1) / 21, (row + 1) / 8] as const;
  const radius = (width * scale) / 2,
    top = pivot[1] * scale,
    bottom = (pivot[1] - height) * scale;
  const sx = cos(g.cam.yaw) * radius,
    sz = sin(g.cam.yaw) * radius;
  g.tile(
    sheet,
    [x - sx, y + top, z - sz],
    [x + sx, y + top, z + sz],
    [x + sx, y + bottom, z + sz],
    [x - sx, y + bottom, z - sz],
    crop(dir),
  );
  if (g.casts) g.cast(sheet, x, y + bottom, z, 2 * radius, height * scale, crop(facing(dx, dz, lightYaw)));
  const down = cel >= 18;
  g.contact(
    x,
    y + 0.021,
    z,
    down ? 0.91 : 21 * scale,
    down ? 0.42 : 0.29,
    down ? 0.68 : 1,
    down ? undefined : [sheet, cel * width + pivot[0], dir * height + pivot[1]],
    (u, v) => grade(u, v) - y,
  );
  if (cel >= 7 && cel < 10 && !steady) {
    const muzzle = barrelPoint(at, g.cam.yaw, scale, sockets[dir]!);
    const shade = unit.team ? 0xffad58 : 0x96dfff;
    const flash = cl(1 - (t - unit.fired) / 0.104);
    g.glow(...muzzle, 0.48, shade, 1.7 * flash);
    g.light(...muzzle, shade, 1.15 * flash, 7.3, 'muzzle');
  }
}

// Every suspension contact follows its actual footprint. No free-running wheel animation.
// Positive local z points forward in this exercise, unlike the mesh's negative z.
export function convoyCar(u: Unit, at: V, baseYaw: number, grade: Floor, wet: number, t: number): VehicleState {
  const [x, y, z] = at,
    yaw = baseYaw + u.yaw,
    cc = cos(yaw),
    ss = sin(yaw);
  const heavy = u.kind === 'meerkat',
    dead = u.death >= 0;
  const half = heavy ? gauge.track * SCALE : hubs[1][1];
  const rise = (side: number, forward: number) => grade(x + cc * side + ss * forward, z + ss * side - cc * forward) - y;
  const along = Math.tan(u.slope),
    across = Math.tan(u.roll);
  const lift = (side: number, forward: number) =>
    Math.max(-0.21, min(0.21, rise(side, forward) - side * across - forward * along));
  const springs = heavy
    ? gauge.stations.flatMap((f) => [lift(-half, f * SCALE), lift(half, f * SCALE)])
    : hubs.map(([, side, back]) => lift(side, -back));
  const pitch = u.slope,
    roll = u.roll;
  const hit = cl(1 - u.hp / u.maxHp),
    speed = dead ? 0 : u.speed;
  const hurt = u.struck >= 0 ? cl(1 - (t - u.struck) / 0.3) : 0;
  const heat = u.fired >= 0 ? cl(1 - (t - u.fired) / 0.31) : 0;
  return {
    x,
    y,
    z,
    yaw,
    pitch,
    roll,
    id: u.id,
    frame: heavy ? 'meerkat' : 'panther',
    side: u.team ? 'Crimson' : 'Jovian',
    hp: u.hp,
    full: u.maxHp,
    running: !dead,
    speed,
    slip: 0,
    yawRate: 0,
    steer: u.steer,
    throttle: cl(abs(speed) / 12),
    braking: 0,
    gear: 1,
    rpm: 900 + abs(speed) * 152,
    skid: 0,
    left: u.left,
    right: u.right,
    turret: {
      yaw: baseYaw + u.aim,
      pitch: u.pitch - pitch * cos(u.aim - u.yaw) - roll * sin(u.aim - u.yaw),
      heat,
      locked: false,
      wait: 0,
      fired: dead || u.fired < 0 ? null : u.fired,
    },
    struck: u.struck >= 0 ? u.struck : null,
    wrecked: dead ? u.death : null,
    roam: {
      arms: heavy ? 'cannon' : 'roof',
      by: u.id,
      crew: dead ? 0 : 3,
      sides: [hit * 0.83, hit * 0.55, hit * 0.37, hit * 0.62],
      dirt: cl(0.14 + abs(u.travel) * (0.0024 + wet * 0.006)),
      service: 0,
      side: 0,
      shows: hurt,
      contact: 1,
      springs,
      grade: [along, across],
      rough: 0,
      traverse: 0,
      hand: false,
      tumbles: false,
      tipped: false,
    },
  };
}

function wake(
  g: FieldG,
  car: VehicleState,
  brush: Brush | undefined,
  t: number,
  wet: number,
  distance: number,
  steady: boolean,
  grade: Floor,
) {
  if (car.wrecked !== null) return;
  const tank = car.frame === 'meerkat',
    side = tank ? gauge.track * SCALE : hubs[1][1],
    nose = tank ? 1.72 * SCALE : 2.676;
  const s = sin(car.yaw),
    c = cos(car.yaw),
    pace = abs(car.speed),
    facing = car.speed < 0 ? -1 : 1;
  const lamp = car.side === 'Jovian' ? 0xdceeff : 0xffc781;
  const key = car.side === 'Jovian' ? ([0.74, 0.88, 1] as const) : ([1, 0.66, 0.29] as const);
  const cast = (u: number, y: number, v: number): V => [car.x + s * v + c * u, car.y + y, car.z - c * v + s * u];
  const beam = cast(0, 0, nose + 5.5);
  const direct = cl((car.hp / car.full - 0.25) * 1.5);
  // Rank each moving headlight pool with the other dynamic lights. The
  // untagged fixture slot is overwritten by the last vehicle in draw order.
  g.light(beam[0], grade(beam[0], beam[2]) + 1.08, beam[2], lamp, 0.74 * direct, 6.5, 'muzzle');
  if (!brush || distance > 65) return;
  const detail = g.cam.visualTier ?? 2;
  const power = sm(pace / 8) * wet;
  for (const sign of [-1, 1]) {
    // Depth-tested haze runs down to the road, stopping at the nearest light pool.
    const u = sign * (tank ? 0.74 * SCALE : 0.953);
    const lampAt = cast(u, (tank ? 0.86 * SCALE : 1.14) + car.pitch * nose + car.roll * u, nose);
    const tip = cast(u * 1.57, 0, nose + 8.2);
    const end: V = [tip[0], grade(tip[0], tip[2]) + 0.1, tip[2]];
    brush.ribbon(lampAt, end, 0.13, 1.34, key, direct * (0.1 + 0.22 * wet));
    if (steady || !detail || distance > 40) continue;
    const phase = (t * 1.61 + car.id * 0.17 + (sign > 0 ? 0.5 : 0)) % 1;
    const exhaust = cast(u * 0.75, (tank ? 1.24 : 0.61) + phase * 0.56, -nose - 0.31 - phase * (0.74 + pace * 0.32));
    brush.haze(
      exhaust,
      0.19 + phase * 0.43,
      0.13 + phase * 0.32,
      [0.43, 0.45, 0.49],
      (1 - phase) * (0.33 + 0.1 * car.throttle),
      car.id,
      phase,
    );
    if (power < 0.02) continue;
    const count = detail === 2 ? 7 : 3;
    for (let i = 0; i < count; i++) {
      const k = (t * 2.2 + i / count + car.id * 0.37) % 1;
      const x = sign * (side + k * (0.69 + 0.22 * sin(car.id + i * 2.39)));
      const z = -facing * ((tank ? 2.38 : 1.78) + k * (1.15 + pace * 0.34));
      const h = cast(x, 0, z),
        py = grade(h[0], h[2]) + 0.04 + k * (1 - k) * (1.13 + power);
      const drop: V = [h[0], py, h[2]],
        tint: V = [0.68, 0.79, 0.85];
      const alpha = (1 - k) * power;
      brush.haze(drop, 0.22 + 0.6 * k, 0.1 + 0.34 * k, tint, alpha * 0.46, i + car.id, k);
      brush.streak(
        drop,
        [h[0] + s * 0.16 * facing, py + 0.27 * (k - 0.52), h[2] - c * 0.16 * facing],
        0.013,
        alpha * 0.62,
        STYLE.streak,
        i,
        1,
        tint,
      );
    }
  }
}

export { distantHull };

export function drawConvoy(g: FieldG, sim: Fight, eye: Camera, grade: Floor, steady: boolean, wet: number, r4 = true) {
  if (!tank || !distance || !surveyRig || !teams.length)
    throw new Error('Juniper needs the approved Panther, Meerkat and infantry packets');
  const s = sin(eye.yaw),
    c = cos(eye.yaw),
    t = sim.time;
  const point = (u: number, y: number, v: number): V => [eye.x + c * u + s * v, y, eye.z + s * u - c * v];
  const see = battleView(g),
    brush = g.strikes ? new Brush(g.strikes) : undefined;
  if (brush) brush.wind = g.cam.atmosphere?.weather?.wave;
  for (const unit of sim.units) {
    const [x, , z] = point(unit.x, 0, unit.z);
    const pos: V = [x, grade(x, z), z],
      d = hypot(g.cam.x - x, g.cam.z - z);
    if (unit.kind === 'rifle') {
      if (!see(pos, 2.55, 185)) continue;
      const heading = (unit.fired >= 0 && t - unit.fired < 0.16) || abs(unit.speed) < 0.1 ? unit.aim : unit.yaw;
      infantry(g, unit, pos, eye.yaw + heading, t, grade, steady);
      continue;
    }
    const dead = unit.death >= 0;
    if (!see(pos, dead ? 15 : 13, 220)) continue;
    const car = convoyCar(unit, pos, eye.yaw, grade, wet, t),
      heavy = car.frame === 'meerkat';
    // Use the reduced copy only once 14 cm spans roughly one or two screen pixels.
    const lod = r4 && distantHull(d, g.project(...pos).k, g.cam.visualTier ?? 2);
    const { muzzle } = drawVehicle(g, car, t, steady, grade, undefined, {
      panther: lod ? distance.panther : surveyRig,
      meerkat: lod ? distance.meerkat : tank,
      sceneFire: r4 && !!brush,
      foe: unit.team === 1,
      inside: !heavy && !dead && d < 18 ? insideOf(g, car, t) : undefined,
    });
    if (!steady) {
      hullWake(g, car, t, see, grade);
      barrelWake(g, car, muzzle, t, false, see);
      const age = unit.fired < 0 ? Infinity : t - unit.fired;
      if (!dead && age < 0.14)
        g.light(...muzzle, 0xffad54, (heavy ? 2.1 : 1.31) * sm(1 - age / 0.14), heavy ? 15.5 : 9.6, 'muzzle');
    }
    if (r4) wake(g, car, brush, t, wet, d, steady, grade);
  }
  if (brush && !steady)
    for (const shot of sim.shots) {
      const heavy = shot.kind === 'meerkat',
        roof = shot.kind === 'panther';
      const head = point(shot.x, shot.y, shot.z);
      const tail = point(shot.u, shot.v, shot.w);
      const tint = colours[shot.team];
      if (shot.owner === 0 && shot.age < 0.015) continue;
      if (!heavy) {
        // The mission's Panther and rifles report impact rays, not projectile samples.
        const clock = shot.age / 0.092;
        if (clock > 1.35) continue;
        const tip = lerpPoint(tail, head, cl(clock));
        const rear = lerpPoint(tail, head, cl(clock - 0.36));
        brush.streak(rear, tip, roof ? 0.026 : 0.014, 0.89, STYLE.streak, shot.id, 1, tint);
        brush.glow(tip, roof ? 0.16 : 0.087, tint, 0.88);
        continue;
      }
      brush.streak(tail, head, 0.095, 0.97, STYLE.streak, shot.id, 1, tint);
      brush.glow(head, 0.63, tint, 1.3);
      brush.haze(tail, 0.21, 0.19, [0.57, 0.53, 0.51], 0.31, shot.id);
    }
}
