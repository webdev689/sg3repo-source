// Articulation from the Bulwark v3.3 hands and feet. A hook's local axes roll with
// the wrist. During stance its tip is pinned in the same space as its contact shadow.
import type { BossForm } from '../../rules/enemies.ts';
import { clamp } from '../scene/shared.ts';
import { basalt, bone, frost, gold, horn, iron, marrow, red, scar } from './bossInk.ts';
import type { Anatomy } from './guardianPose.ts';
import { type Ramp, type V, type Sculpt, add, cross, lerp, mul, shade, sub, unit } from './guardianSculpt.ts';

type Arm = Anatomy['arms'][number];
type Leg = Anatomy['legs'][number];

const { cos, sin, max, min, abs } = Math;
const smooth = (a: number, b: number, x: number) => {
  const mix = clamp((x - a) / (b - a));
  return mix * mix * (3 - 2 * mix);
};

function wristFrame(m: Anatomy, a: Arm) {
  const { s, wrist, opening, drive, footfall, give, reach, twitch } = a;
  const climb = smooth(0.02, 0.98, opening);
  // A knuckle under load cannot follow the free hand's wrist rotation.
  const free = m.walk ? smooth(0, 0.66, footfall) : smooth(25.5, 38, wrist[1]);
  const twistOffset = free * a.twist;
  const spread = min(1.9, max(-1.35, a.spread)) * free;
  const fist = max(0, -spread);
  const slash = m.form === 'ravager',
    high = m.form === 'tyrant',
    twisted = m.form === 'amalgamation';
  const flick = twisted ? sin(m.cycle * 4 + s) * footfall : 0;
  const rake = high ? 0.39 : slash ? 0.27 : 0.142;
  // Cant the Ravager's blades across its reach. A straight wrist would
  // point the cutting edges down the arm and bury them behind the palm.
  const slashArc = slash && (m.action === 'attack' || m.action === 'windup') ? smooth(32, 54, wrist[1]) : 0;
  const tilt = 2.57 * opening + rake * footfall + 0.38 * reach + 0.33 * give + 0.15 * flick - 0.43 * slashArc;
  const pitch = cos(tilt),
    rise = sin(tilt);
  const yaw =
    -0.05 -
    0.16 * climb +
    (slash ? -0.42 : high ? 0.11 : -0.07) * footfall -
    0.18 * reach -
    0.1 * drive +
    0.17 * give +
    0.16 * twistOffset -
    0.47 * slashArc;
  const ca = cos(yaw),
    sa = sin(yaw);
  const twist =
    0.12 + (high ? 0.51 : 0.125) * footfall + 0.21 * climb + 0.11 * reach + 0.46 * give + twistOffset + 0.32 * flick;
  const roll = cos(twist),
    bank = sin(twist);
  const push = clamp((25.5 - wrist[1]) / 7),
    rest = 1 - smooth(26, 32, wrist[1]);
  const lift = smooth(0, 0.39, footfall);
  const weak = Number(m.mask === (s < 0 ? 1 : 2));
  const force = a.impact * (1 - 0.84 * weak);
  const grasp = reach * smooth(29, 36, m.f);
  const press = clamp(0.18 * m.damage(s) + 0.51 * a.brace + force + 0.16 * drive);
  function palm(x: number, h: number, z: number, floor = 1): V {
    const lateral = x * roll + (z - 8) * bank,
      depth = z * roll - x * bank;
    const drop = h * pitch - depth * rise,
      forward = h * rise + depth * pitch;
    const settle = 1.87 * rest * (1 - give) * (1 - push * 0.8) * smooth(-2, 11, h);
    return [
      wrist[0] + s * (lateral * ca + forward * sa),
      max(floor, wrist[1] - drop + push * min(1, h / 17) * 4.15 + give * 2 * twitch - settle),
      wrist[2] + (forward * ca - lateral * sa) * (1 - 0.26 * drive),
    ];
  }
  return {
    palm,
    slashArc,
    climb,
    spread,
    fist,
    step: rest * (1 - give) * (1 - lift),
    force,
    grasp,
    fold: clamp(0.53 * press + 0.55 * lift + 0.46 * give + 0.15 * climb + 0.4 * grasp - 0.46 * spread),
  };
}

function digit(m: Anatomy, a: Arm, frame: ReturnType<typeof wristFrame>, j: number) {
  const { s, footfall, opening, reach, give, twitch, wrist } = a;
  const { palm, step, climb, force, grasp, fist, spread } = frame;
  const odd = abs(j),
    ext = 2.57 * odd + 0.76 * j;
  const phase = m.cycle * 2 + 1.14 * j + s * 0.82;
  const curl = clamp(
    0.56 * footfall +
      0.47 * climb +
      0.5 * a.brace +
      0.44 * grasp +
      0.21 * twitch +
      0.055 * (1 + sin(phase)) * (m.walk ? footfall : 1) -
      0.31 * spread +
      0.15 * m.wilt * m.damage(s),
  );
  const fan = 1 + 0.075 * force + 0.15 * opening + 0.23 * reach + 0.125 * twitch - 0.09 * curl + 0.16 * spread;
  // Curl the nail back under the knuckle as the wrist drives through.
  // At full extension the centre tip bites at z=42 on the damage tick.
  const pin = wrist[0] + s * (j * (14.13 + force * 1.5) - 1.84 - 0.41 * odd);
  const z = wrist[2] + 24 - odd * 6.9 + force * 0.92 - j * 2.6 - (10.17 - 3.1 * odd) * a.drive;
  // Three successive hinges lower behind the nail. A collapsed wrist unpins
  // each finger in turn as the weight transfers to the forearm.
  function finger(pt: V, h: number, k = 0, x = 0, y = 0, depth = 0): V {
    const p = lerp(pt, [pin + s * x, y, z + depth], step * k);
    p[1] += give * (h + twitch * (4.8 - j * 1.45) - p[1]);
    p[0] += s * give * (j - 3.8 * twitch);
    return p;
  }
  const joint = finger(
    palm(j * 10.26 * fan, 11.6 - 1.03 * ext - 1.48 * curl, 11.82 + 2.31 * curl - odd * 1.66, 5.68),
    6.7,
  );
  const base = finger(
    palm(j * 12 * fan, 15.65 - 0.44 * ext - 1.16 * curl, 17.31 - odd * 2.28 + curl * 3.84, 4.54),
    5.68,
  );
  const curve = finger(
    palm(
      j * 12.83 * fan - 0.43,
      17.43 - 0.35 * ext - 1.2 * curl + 1.6 * fist,
      21.54 - odd * 2.86 + curl * 3.61 - 3.1 * fist,
      3.8,
    ),
    4.74,
    0.71,
    1.96 - j * 1.96,
    7.47 - 0.92 * force - 0.71 * odd,
    -1.12,
  );
  const edge = finger(
    palm(j * 13.18 * fan - 0.86, 20.79 - 0.29 * ext - 1.39 * curl, 24.15 - odd * 3.72 + curl * 2.7 - 7.4 * fist, 2.44),
    2.95,
    0.78,
    2.5 - j * 1.61,
    4.81 - 0.53 * odd,
    1.28 + 1.78 * a.drive,
  );
  const tip = finger(
    palm(
      j * 14.41 * fan - 3.25,
      25.53 - 0.48 * ext - 2.1 * curl - 4.85 * fist + 5.41 * frame.slashArc,
      24.12 - odd * 4.24 - 1.2 * curl - 10.13 * fist + 2.2 * frame.slashArc,
      0.15,
    ),
    0.25,
    1,
    0,
    0,
    0,
  );
  return { joint, base, curve, edge, tip };
}

export function handPrint(m: Anatomy, a: Arm): V {
  return digit(m, a, wristFrame(m, a), 0).tip;
}

// Transport the ridge across both bends of the nail. The pale cutting edge
// must stay on the same side as the claw rotates over the elbow.
function hook(g: Sculpt, axis: V, root: V, curve: V, edge: V, tip: V, width: number, material: Ramp) {
  let side = axis;
  function ring(at: V, forward: V, w: number) {
    const up = unit(cross(forward, side));
    side = unit(cross(up, forward));
    return [add(at, mul(side, w)), add(at, mul(up, w)), sub(at, mul(side, w)), sub(at, mul(up, w))];
  }
  const a = ring(root, sub(curve, root), width);
  const b = ring(curve, sub(edge, root), width * 0.82);
  const c = ring(edge, sub(tip, curve), width * 0.52);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const light = [3.5, 4.5, 6.5, 5.5][i]!;
    g.tri(a[i]!, a[j]!, b[i]!, shade(material, light - 1));
    g.tri(b[i]!, a[j]!, b[j]!, shade(material, light));
    g.tri(b[i]!, b[j]!, c[i]!, shade(material, light));
    g.tri(c[i]!, b[j]!, c[j]!, shade(material, light + 0.5));
    g.tri(c[i]!, c[j]!, tip, shade(material, light + 0.8));
  }
}

export function hand(g: Sculpt, m: Anatomy, a: Arm, plate: Ramp, cut: Ramp, form: BossForm) {
  const { s, wrist, opening, give } = a;
  const flesh = form === 'amalgamation',
    sharp = form === 'ravager',
    crown = form === 'tyrant';
  const nail = flesh ? bone : sharp ? frost : crown ? gold : horn;
  const frame = wristFrame(m, a),
    { palm, fold } = frame;
  const grip = unit(sub(palm(3, 3, 3), palm(-3, 3, 3)));
  const tint = 0.13 * opening - 0.46 * give - 0.24 * m.damage(s);
  const center = palm(-0.2, 6.86, 5.6, 8.26);
  g.rod(wrist, center, 9.5, 11.8, basalt, tint);
  g.gem(center, 13.36, 8.66, 9.2, flesh ? scar : plate, tint);
  g.rod(palm(-9.7, 7, 3, 6), palm(10.7, 6, 3, 6), 6.35, 5.76, plate, tint);
  // The thumb folds against the heel while the three longer hooks lash out.
  const heel = palm(-6.48, 1.26, 4, 6),
    thumb = palm(-13.2, 4.84, 7.14, 6);
  const root = palm(-17.13 + 1.36 * fold, 8.04, 9.2, 5.1);
  g.rod(heel, thumb, 5.55, 4.8, plate, tint);
  g.rod(thumb, root, 4.8, 3.93, horn, tint);
  g.gem(thumb, 4.66, 5.2, 4.88, plate, tint, 4);
  hook(
    g,
    grip,
    root,
    palm(-18.86 + 1.47 * fold, 11.37, 11.2, 4.2),
    palm(-17.89 + fold, 14.6 - 1.3 * fold, 13.52, 3.66),
    palm(-13.93 + 2.42 * fold, 17.49 - 3.3 * fold, 14.09, 2.23),
    3.33,
    crown || sharp ? nail : bone,
  );
  for (let j = -1; j <= 1; j++) {
    const odd = abs(j);
    const { joint, base, curve, edge, tip } = digit(m, a, frame, j);
    const knuckle = palm(j * 7.24, 6.22, 7.48 - odd, 6.08);
    g.rod(center, knuckle, 6.64, 5.86, flesh ? marrow : plate, tint, 4);
    g.rod(knuckle, joint, 5.86, 5.44, plate, 0.33 + tint);
    g.rod(joint, base, 5.2, 4.83, horn, 0.16 + tint);
    g.gem(joint, 5.45, 5.35, 5.16, flesh ? scar : crown ? cut : iron, 0.34 + tint, 4);
    const spur = sharp ? 6 - 2 * odd : crown ? 4 * (1 - odd) : 0;
    const ridge = palm(8.17 * j, 5 - 1.21 * odd - spur, 14.73 - 1.21 * odd + spur, 7.2);
    g.shard(knuckle, ridge, 5.78, plate, 0.25 + tint, 4);
    g.line(palm(5.17 * j, -1, 10.5, 6), ridge, 1.05, shade(cut, 5.6));
    g.gem(base, 4.84, 4.31, 4.39, flesh ? red : basalt, tint, 4);
    hook(g, grip, base, curve, edge, tip, (sharp ? 3.68 : 4.67) - 0.56 * odd, nail);
  }
}

function footFrame(m: Anatomy, leg: Leg) {
  const { s, i, ankle, flight, travel, legFall } = leg;
  const lift = max(0, ankle[1] - 12);
  const press = clamp((12 - ankle[1]) / 4 + 0.26 * m.impact + 0.14 * m.cock);
  // Toe-off banks about the heel in the direction of travel. During a pure
  // strafe the outside toe lifts first. All rotations end before the plant.
  const sweep = min(1, max(-1, travel / 10.73)) * flight;
  const roll = sweep * cos(m.gait);
  const side = sweep * sin(m.gait) * s;
  const held = m.form === 'tyrant';
  const low = m.form === 'ravager';
  const clench = m.form === 'amalgamation' ? 0.26 * sin(m.cycle * 5 + 2.2 * s + i) * flight : 0;
  const pitch = (held ? 0.38 : 0.224) * roll - (held ? 0.22 : 0.083) * flight + 0.046 * legFall;
  const yaw = (i ? 0.013 : -0.032) + (low ? -0.16 : 0.071) * flight + 0.4 * legFall + 0.2 * side + clench;
  const bank = 0.21 * side + 0.35 * clench;
  const a = cos(yaw),
    b = sin(yaw),
    c = cos(pitch),
    d = sin(pitch),
    e = sin(bank),
    f = cos(bank);
  const w = i ? 0.84 : 1,
    h = i ? 0.9 : 1;
  function foot(x: number, y: number, z: number): V {
    const offset = y * (1 - 0.32 * press) * h - 12;
    const lateral = x * w * f - offset * e;
    const altitude = offset * f + x * w * e;
    const dz = z * w * c - altitude * d;
    const dy = altitude * c + z * w * d;
    return [ankle[0] + s * (a * lateral + b * dz), max(0, 12 + lift + dy), ankle[2] + a * dz - b * lateral];
  }
  const curl = (held ? 0.93 : low ? 0.34 : 0.56) * flight - 0.24 * sweep + clench;
  const fan = 1 + (1 - clamp(lift / 9)) * 0.087 - 0.134 * flight + 0.095 * press - 0.14 * curl;
  return { w, h, foot, roll, fan, curl, side };
}

export function footPrint(m: Anatomy, leg: Leg): V {
  const { foot } = footFrame(m, leg);
  return foot(0, 0, 16.4);
}

export function foot(g: Sculpt, m: Anatomy, leg: Leg, plate: Ramp, trim: Ramp) {
  const { i, ankle, flight, legFall } = leg;
  const { foot: at, w, h, roll, fan, curl, side } = footFrame(m, leg);
  const light = (i ? -0.64 : 0.23) - 0.57 * legFall;
  const heel = at(0.1, 5.17, 4.95);
  g.rod(ankle, heel, 5.92, 6.41 * w, horn, light, 4);
  g.gem(heel, 8.45 * w, 4.95 * h, 6.7 * w, basalt, light, 4);
  g.shard(at(0, 8, 6), at(0, 16.7, 9.2), 6.64 * w, plate, light, 4);
  g.line(at(0, 8.1, 12.6), at(0, 14.2, 11), 1.5, shade(trim, 5.3 + light));
  for (let j = -1; j <= 1; j++) {
    const center = 6.5 * j * fan,
      edge = abs(j),
      outer = max(0, j);
    const front = 14.52 - edge * 1.46 - outer * 1.32;
    const width = (3.97 - 0.35 * edge - 0.16 * outer) * w;
    const bend = curl * (1.03 - edge * 0.21) + side * j * 0.12;
    const joint = at(center, 5.32 - 0.42 * outer + 2.15 * bend, front - 1.59 - 0.6 * bend);
    const root = at(4.42 * j, 6.67, 5.16);
    const tip = at(
      center + (0.48 - 0.24 * bend) * j * 6.4 - 0.31,
      0.18 * outer + 1.05 * flight - 0.36 * roll - 0.52 * bend,
      front + 7.27 - 0.84 * edge - 3.2 * bend * bend,
    );
    g.rod(root, joint, width * 1.14, width, basalt, light, 4);
    g.gem(joint, width * 1.16, 4.58 * h, 4.21 * w, plate, 0.24 + light, 4);
    g.shard(joint, tip, width, horn, 0.87 + light, 4);
  }
}
