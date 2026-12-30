import { courtHeight } from './courtAnnex.ts';
import { incoming, shiftLights, vapour } from './courtFlights.ts';
import { arrivalBeam, packingBench, transferCut } from './courtTransfers.ts';
import { COURT_LIMIT, courtFrustum, type PlacedFigure } from './courtFigures.ts';
import { hemRow, sitting, seatPanels, residentPixel, type ActorCut } from './courtSeat.ts';
import { wake } from './raumWake.ts';
import {
  courierName,
  localPoint,
  pair,
  position,
  resident,
  type City,
  type Rect,
  type ResidentFrame,
} from './raumData.ts';
import { diff, dot, plus, scaled, type Pose, type V, type View } from './raumPath.ts';
import { courtSun } from './raumShaders.ts';

// Preserve the city budget alongside each commander, the watch, concurrent
// transfers (16 lights per person), and the quartermaster's moving parcel.
export const CARD_LIMIT = 5000 + 256 + 2 * COURT_LIMIT;
const white: V = [1, 1, 1],
  sky: V = [0, 1, 0],
  full: Rect = [-1, -1, 2, 2];
/** An upright card's normal, along `axis`. It has no rise of its own: that holds how far along the axis the body
 *  stands, so each cropped strip can turn toward the sun around the same pair of boots. */
const facingEye = (axis: V, pivot: V): V => [-axis[2], dot(pivot, axis), axis[0]];

export function residentFrame(data: City['cutData'], style: number, action: string, dir: number, t: number) {
  const clips = data.clips[style]!;
  let key = data.aliases[action] ?? action;
  if (!clips[key]) key = 'idle';
  const period = data.periods[key] || 1;
  let phase = t / period;
  if (phase >= 1 && data.once.includes(key)) {
    key = 'idle';
    phase = (t - period) / (data.periods.idle || 1);
  }
  const list = clips[key]!,
    n = list.length / 8;
  return list[(dir & 7) * n + Math.floor((phase % 1) * n)]!;
}

function crop(data: City['cutData'], pose: number, draw: (rect: ActorCut) => void) {
  const samples = data.samples;
  for (let i = 0; i < 6; i++) {
    const k = (pose * 6 + i) * 2,
      index = data.poses.charCodeAt(k) + 256 * data.poses.charCodeAt(k + 1) - 1;
    if (index < 0) break;
    const j = index * 7,
      packed = samples.charCodeAt(j) + 256 * samples.charCodeAt(j + 1) + 65536 * samples.charCodeAt(j + 2);
    draw([
      packed & 4095,
      packed >> 12,
      samples.charCodeAt(j + 3),
      samples.charCodeAt(j + 4),
      samples.charCodeAt(j + 5) - 48,
      samples.charCodeAt(j + 6) - 8,
    ]);
  }
}

export function seatFabric(data: City['cutData'], outfit: number): [ActorCut, ActorCut] {
  const trouser = (direction: number) => {
    const pieces: ActorCut[] = [];
    crop(data, residentFrame(data, outfit, 'idle', direction, 0), (part) => pieces.push(part));
    const strip = pieces.find((part) => part[5] === hemRow);
    if (!strip) throw new Error('Missing seat fabric for resident outfit ' + outfit);
    return strip;
  };
  return [trouser(0), trouser(2)];
}

export function sprites(city: City, atlasWidth: number, atlasHeight: number) {
  const buffer = new Float32Array(12 * 6 * CARD_LIMIT);
  let k = 0;
  function rect(name: string): Rect {
    const [x, y, w, h] = city.tex[name]!;
    return [x / 2048, y / 2048, w / 2048, h / 2048];
  }
  // The knee fabric comes from the native idle cells, identical for
  // each visit to a bench. Decode each wardrobe's two swatches once.
  const trousers = new Map<number, [ActorCut, ActorCut]>();
  for (const { seat, outfit } of city.people) {
    if (!seat || trousers.has(outfit)) continue;
    trousers.set(outfit, seatFabric(city.cutData, outfit));
  }
  const litter: { at: V; across: V; along: V; region: Rect; radius: number }[] = [];
  // The original workshops have rows of cuttings at a shared lip height and no explicit rail angles.
  // Read their axis once after relocation. An isolated cutting keeps its original free-facing mount.
  const cuttings = city.flora.filter((plant) => plant[5].startsWith('trailing.') && plant[6] === undefined);
  function railOf(x: number, high: number, z: number, width: number): V | undefined {
    for (const [otherX, low, otherZ, , h] of cuttings) {
      if (Math.abs(low + h - high) > 0.001) continue;
      const across = Math.abs(otherX - x),
        along = Math.abs(otherZ - z);
      const gap = Math.max(across, along);
      if (gap > width * 0.5 && gap < width * 1.2 && Math.min(across, along) < gap * 0.12)
        return across > along ? [1, 0, 0] : [0, 0, 1];
    }
    return undefined;
  }
  const plants = city.flora.flatMap(([x, y, z, w, h, name, angle]) => {
    const region = rect(name);
    const phase = x * 3.71 + z * 5.38 + y * 1.13;
    if (name.startsWith('litter.')) {
      // Fallen leaves lie flat. Their rotation and footprint belong to the pavement.
      const cosine = Math.cos(phase),
        sine = Math.sin(phase);
      const halfWidth = w * 0.5,
        halfDepth = (halfWidth * region[3]) / region[2];
      litter.push({
        at: [x, y, z],
        across: [halfWidth * cosine, 0, halfWidth * sine],
        along: [halfDepth * sine, 0, -halfDepth * cosine],
        region,
        radius: Math.hypot(halfWidth, halfDepth),
      });
      return [];
    }
    const trailing = name.startsWith('trailing.');
    const copper = name.startsWith('copper.');
    const still = name.startsWith('fruit.');
    const travel = h * (still ? 0 : copper ? 0.012 : trailing ? 0.052 : 0.036);
    const warmth = 0.055 * Math.sin(phase);
    // Light the whole clump from a single world direction. Facing the camera must not turn it toward the sun.
    const normal: V = [0.28 * Math.sin(phase), 0.96, 0.28 * Math.cos(phase)];
    const rail: V | undefined =
      angle !== undefined ? [Math.cos(angle), 0, Math.sin(angle)] : trailing ? railOf(x, y + h, z, w) : undefined;
    const tip: V = still ? white : [1.03 + warmth, 1.02, 1 - warmth];
    const root: V = still ? white : [0.71 + warmth, 0.76, 0.8 - warmth];
    const bottom = trailing ? tip : root,
      top = trailing ? root : tip;
    // Split on a native row. The trunk stays rigid, and a hanging stem bends less at the rail than at its tip.
    let joint: { height: number; lower: Rect; upper: Rect; tint: V } | undefined;
    if (h > 1 && (copper || trailing)) {
      const [left, first, width, rows] = region;
      const upper = Math.round(rows * 2048 * (copper ? 2 / 3 : 0.36)) / 2048;
      const height = 1 - upper / rows;
      joint = {
        height,
        upper: [left, first, width, upper],
        lower: [left, first + upper, width, rows - upper],
        tint: plus(scaled(bottom, 1 - height), scaled(top, height)),
      };
    }
    return [
      {
        x,
        y,
        z,
        w,
        h,
        region,
        trailing,
        copper,
        phase,
        travel,
        bottom,
        top,
        normal,
        rail,
        joint,
        wave: x * 0.63 + z * 0.34,
      },
    ];
  });
  // Gusts roll through a row together, with a faster ripple in individual fronds.
  const bend = ({ travel, wave, phase }: (typeof plants)[number], time: number) =>
    travel *
    (city.pulse ? 0.45 + city.pulse.wind * 1.12 : 1) *
    (0.76 * Math.sin(1.54 * time - wave) + 0.24 * Math.sin(3.49 * time - phase));
  const copper = plants.filter((plant) => plant.copper);
  function quad(
    a: V,
    b: V,
    third: V,
    fourth: V,
    region: Rect,
    mat: number,
    colour = white,
    normal = sky,
    upper = colour,
  ) {
    if (k === buffer.length) return;
    const [left, top, w, h] = region;
    // Residents use one grey multiplier. Carry their strip's first and last columns, then
    // rows, in the free channels: its neighbours on the sheet touch it.
    const strip = mat === 14;
    const ends = (start: number, length: number, size: number) =>
      Math.round(start * size) * 4096 + Math.round((start + length) * size) - 1;
    const green = strip ? ends(left, w, atlasWidth) : colour[1];
    const blue = strip ? ends(top, h, atlasHeight) : colour[2];
    function point(centre: V, horizontal: number, t: number, tint = colour) {
      buffer[k] = centre[0];
      buffer[k + 1] = centre[1];
      buffer[k + 2] = centre[2];
      buffer[k + 3] = normal[0];
      buffer[k + 4] = normal[1];
      buffer[k + 5] = normal[2];
      buffer[k + 6] = tint[0];
      buffer[k + 7] = strip ? green : tint[1];
      buffer[k + 8] = strip ? blue : tint[2];
      buffer[k + 9] = horizontal;
      buffer[k + 10] = t;
      buffer[k + 11] = mat;
      k += 12;
    }
    point(a, left, top + h);
    point(b, left + w, top + h);
    point(third, left + w, top, upper);
    point(third, left + w, top, upper);
    point(fourth, left, top, upper);
    point(a, left, top + h);
  }
  function card(centre: V, x: V, y: V, region: Rect, material: number, col = white, n = sky, upper = col) {
    quad(
      diff(diff(centre, x), y),
      diff(plus(centre, x), y),
      plus(plus(centre, x), y),
      plus(diff(centre, x), y),
      region,
      material,
      col,
      n,
      upper,
    );
  }
  // The street projection uses the very same split, wind displacement and crop as the tree in the solid pass.
  function plantCard(plant: (typeof plants)[number], base: V, across: V, rise: V, lean: number, material: 23 | 24) {
    const { bottom, top, normal, rail, region, trailing, joint } = plant;
    const wind: V = rail ? scaled(rail, lean * (0.8 * rail[0] + 0.6 * rail[2])) : [0.8 * lean, 0, 0.6 * lean];
    const lower = trailing ? plus(base, wind) : base;
    const upper = plus(trailing ? base : plus(base, wind), rise);
    const left = diff(lower, across),
      right = plus(lower, across);
    const farLeft = diff(upper, across),
      farRight = plus(upper, across);
    if (!joint) {
      quad(left, right, farRight, farLeft, region, material, bottom, normal, top);
      return;
    }
    const pivot = plus(base, scaled(rise, joint.height));
    const arc = trailing ? plus(pivot, scaled(wind, 0.14)) : pivot;
    const inner = diff(arc, across),
      outer = plus(arc, across);
    quad(left, right, outer, inner, joint.lower, material, bottom, normal, joint.tint);
    quad(inner, outer, farRight, farLeft, joint.upper, material, joint.tint, normal, top);
  }
  return function build(
    cam: View,
    t: number,
    poses: Map<string, Pose>,
    speaking: string,
    players: readonly PlacedFigure[] = [],
    aspect = 16 / 9,
    conversationStart = 0,
    crowd?: readonly ResidentFrame[],
    steady = false,
  ) {
    k = 0;
    const { eye, right, up, front } = cam,
      ground = t >= 52.5;
    const inFrame = courtFrustum(cam, aspect);
    function glow(centre: V, radius: number, col: V, ratio = 1) {
      const reach = radius * Math.hypot(1, ratio) + Math.min(0.2, radius * 0.28);
      if (!inFrame(centre[0], centre[1], centre[2], reach, reach)) return;
      const offset = diff(centre, eye),
        len = Math.hypot(...offset);
      if (dot(offset, front) < 0 || len < 0.15) return;
      card(
        diff(centre, scaled(offset, Math.min(0.2, radius * 0.28) / len)),
        scaled(right, radius * ratio),
        scaled(up, radius),
        full,
        16,
        col,
      );
    }
    if (ground) {
      for (const a of city.movers) {
        const [first, n, fraction] = pair(a.track, t * 10);
        const centre = plus(first, scaled(diff(n, first), Math.hypot(...diff(first, n)) > 20 ? 0 : fraction));
        const [lowerLeft, lowerRight, upperRight, upperLeft] = a.pts;
        quad(
          plus(centre, lowerLeft!),
          plus(centre, lowerRight!),
          plus(centre, upperRight!),
          plus(centre, upperLeft!),
          rect(a.name),
          a.skyward ? 17 : a.lit ? 12 : 13,
        );
      }
      for (const { at, across, along, region, radius } of litter) {
        if (inFrame(...at, radius, 0)) card(at, across, along, region, 23);
      }
      for (const plant of plants) {
        const { x, y, z, w, h, rail, travel } = plant;
        if (!inFrame(x, y + h * 0.5, z, w * 0.5 + travel, h * 0.5)) continue;
        let axis = rail;
        if (!axis) {
          const offsetX = eye[0] - x,
            offsetZ = eye[2] - z;
          const distance = Math.hypot(offsetX, offsetZ);
          if (distance < 0.08) continue;
          axis = [offsetZ / distance, 0, -offsetX / distance];
        }
        plantCard(plant, [x, y, z], scaled(axis, w * 0.5), [0, h, 0], steady ? 0 : bend(plant, t), 23);
      }
    }
    // Leave the transfer volume clear in the reverse shot. Walkers keep their clocks.
    const subject = cam.figure;
    const occludes = (x: number, z: number) => {
      if (!subject) return false;
      const direction: V = [x - eye[0], 0, z - eye[2]];
      const ahead = dot(direction, cam.front);
      const limit = dot(diff(subject.at, eye), cam.front);
      return (
        Math.hypot(x - subject.at[0], z - subject.at[2]) < 2.1 ||
        (ahead < limit + 1.3 && Math.abs(dot(direction, cam.right)) < 1.15)
      );
    };
    if (ground && crowd) {
      for (const { packing } of crowd) if (packing) packingBench(packing, card, steady);
    }
    // Cast the body range itself.
    const cut = k / 12;
    const cell: ActorCut = [0, 0, 48, 64, 24, 64];
    const contacts: { origin: V; axis: V; size: number; strength: number; layer: number; sole: ActorCut }[] = [];
    if (subject) {
      const axis: V = [right[0], 0, right[2]];
      const origin = subject.at;
      contacts.push({ origin, axis, size: 1.864 / 64, strength: subject.formed, layer: 0, sole: cell });
      card(
        plus(origin, [0, 0.932, 0]),
        scaled(axis, 0.699),
        [0, 0.932, 0],
        [0, 0, 1, 1],
        25,
        white,
        facingEye(axis, origin),
      );
    }
    if (ground) {
      const people: readonly ResidentFrame[] =
        crowd ?? city.people.map((person) => ({ person, pose: resident(person, t) }));
      for (const { person: npc, pose: a, transfer, wounded, packing } of people) {
        const { outfit } = npc;
        if (occludes(a.x, a.z)) continue;
        const seat = npc.seat && sitting({ person: npc, pose: a });
        const alongX = eye[0] - (seat?.hip[0] ?? a.x),
          alongZ = eye[2] - (seat?.hip[2] ?? a.z),
          distance = Math.hypot(alongX, alongZ);
        // An offscreen walker can still shade the pavement ahead of the camera.
        if (distance < 0.55 || -alongX * front[0] - alongZ * front[2] < -4.5) continue;
        const axis: V = [alongZ / distance, 0, -alongX / distance];
        const dir = Math.round(((a.yaw - Math.atan2(alongX, alongZ)) * 4) / Math.PI);
        const talk = npc.id === speaking && !packing;
        const pose = residentFrame(
          city.cutData,
          outfit,
          talk ? 'talk' : (seat?.clip ?? a.action),
          talk ? 0 : dir,
          talk ? t - conversationStart : a.age,
        );
        const texels = ([x, y, w, h]: ActorCut): Rect => [
          x / atlasWidth,
          y / atlasHeight,
          w / atlasWidth,
          h / atlasHeight,
        ];
        const origin: V = [a.x, courtHeight(a.x, a.z) + 0.021, a.z];
        const cuts: ActorCut[] = [];
        crop(city.cutData, pose, (strip) => {
          const shown = transfer === undefined ? strip : transferCut(strip, transfer);
          if (shown) cuts.push(shown);
        });
        // The strip that reaches the floor holds both boots, seated or standing.
        for (const sole of cuts)
          if (sole[5] <= sole[3] + 1)
            contacts.push({ origin, axis, size: residentPixel, strength: 1, layer: -1, sole });
        if (seat) {
          const [frontCut, sideCut] = trousers.get(outfit)!;
          for (const panel of seatPanels(seat, axis, cuts, frontCut, sideCut, eye)) {
            const { centre, across, up, shade = 1 } = panel;
            const [, , w, , pivotX, pivotY] = panel.texels;
            // A strip of the body turns about its own middle line, and a piece of cloth about its centre.
            const hub = pivotY ? plus(centre, scaled(axis, (pivotX - w * 0.5) * residentPixel)) : centre;
            card(centre, across, up, texels(panel.texels), 14, [shade, shade, shade], facingEye(axis, hub));
          }
          continue;
        }
        for (const strip of cuts) {
          const [, , w, h, pivotX, pivotY] = strip;
          const centre = plus(origin, scaled(axis, (w * 0.5 - pivotX) * residentPixel));
          centre[1] += (pivotY - h * 0.5) * residentPixel;
          // A casualty favours one leg, with the shoulder dipping under weight.
          const halfHeight = h * residentPixel * 0.5;
          const rise: V = [0, halfHeight, 0];
          if (wounded) {
            const slope = steady ? 0.05 : 0.065 + 0.024 * Math.sin(a.age * 6.54);
            // Adjacent strips use the very same offset at their shared row.
            const lean = (height: number) => Math.max(0, height - 0.87) * slope;
            const low = lean(centre[1] - halfHeight);
            const high = lean(centre[1] + halfHeight);
            centre[0] += axis[0] * (high + low) * 0.5;
            centre[2] += axis[2] * (high + low) * 0.5;
            rise[0] = axis[0] * (high - low) * 0.5;
            rise[2] = axis[2] * (high - low) * 0.5;
          }
          card(centre, scaled(axis, w * residentPixel * 0.5), rise, texels(strip), 14, white, facingEye(axis, origin));
        }
      }
    }
    // A full 48×64 cell with the boot pivot at floor height. Material 33 carries its array layer in red.
    for (const { x, z, layer, y = 0 } of players) {
      const alongX = eye[0] - x,
        alongZ = eye[2] - z;
      const distance = Math.hypot(alongX, alongZ);
      if (distance <= 0.55 || -alongX * front[0] - alongZ * front[2] < -1.1) continue;
      const axis: V = [alongZ / distance, 0, -alongX / distance];
      const origin: V = [x, y + 0.02, z];
      contacts.push({ origin, axis, size: 1.96 / 64, strength: 1, layer, sole: cell });
      const normal = facingEye(axis, origin);
      card(plus(origin, [0, 0.98, 0]), scaled(axis, 0.735), [0, 0.98, 0], [0, 0, 1, 1], 33, [layer, 0, 0], normal);
    }
    const solid = k / 12;
    // Only the soft contact remains a decal. Sample the bottom of the very same
    // boot strip across the camera-facing axis. Store its pixel bounds and layer
    // in the unused normal so a lifted foot cannot sample a neighbouring sprite.
    for (const { origin, axis, size, strength, layer, sole } of contacts) {
      const [x, y, w, h, pivotX, pivotY] = sole;
      card(
        plus(origin, [0, 0.001, 0]),
        scaled(axis, 21 * size),
        [-axis[2] * 0.27, 0, axis[0] * 0.27],
        full,
        15,
        [pivotY > h ? strength * 0.7 : strength, x + pivotX, y + h - 1],
        [x, x + w, layer],
      );
    }
    if (ground) {
      // The copper trees start on raised soil. Project both ends onto the street, even with the trunk offscreen.
      const [sunX, sunY, sunZ] = courtSun;
      const length = Math.hypot(sunX, sunZ);
      for (const plant of copper) {
        const { x, y, z, w, h, travel } = plant;
        const pavement = 0.043;
        const footX = x - (sunX * (y - pavement)) / sunY,
          footZ = z - (sunZ * (y - pavement)) / sunY;
        const castX = -(sunX * h) / sunY,
          castZ = -(sunZ * h) / sunY;
        if (
          inFrame(footX + castX / 2, pavement, footZ + castZ / 2, Math.hypot(w, (h * length) / sunY) * 0.5 + travel, 0)
        ) {
          plantCard(
            plant,
            [footX, pavement, footZ],
            [(-sunZ * w) / (2 * length), 0, (sunX * w) / (2 * length)],
            [castX, 0, castZ],
            steady ? 0 : bend(plant, t),
            24,
          );
        }
      }
    }
    const rescue = poses.get(incoming);
    if (ground && city.pulse && !steady) vapour(cam, t, city.pulse, rescue, inFrame, card);
    const shadow = k / 12;
    if (ground && crowd) arrivalBeam(crowd, cam, card, steady);
    if (t >= 30.3 || cam.shuttle) {
      for (const [loc, radius, col, strength, id] of city.glows) {
        if (!ground && id !== courierName && !id?.startsWith('Flight')) continue;
        const centre = localPoint(poses, loc, id);
        if (!centre) continue;
        glow(centre, radius, scaled(col, strength * (ground ? 0.76 : 1.12)));
      }
    }
    if (subject) {
      const { at, formed, energy } = subject;
      const frontHeight = 0.015 + formed * 1.885;
      const tint: V = [0.28, 0.887, 1];
      card(plus(at, [0, 0.043, 0]), [1.15, 0, 0], [0, 0, 1.15], full, 27);
      glow(plus(at, [0, 0.052, 0]), 0.81, scaled(tint, energy * 0.34));
      const lightPosition = plus(at, [0, frontHeight, 0]);
      glow(lightPosition, 0.59, scaled(tint, energy * 0.43));
      card(
        plus(lightPosition, scaled(front, -0.04)),
        scaled(right, 0.81),
        scaled(up, 0.029),
        full,
        16,
        scaled(tint, energy * 0.8),
      );
      // A set of narrow shafts and falling motes in cylindrical coordinates, on both sides of the subject.
      for (let i = 0; i < 30; i++) {
        const phi = i * 2.39996;
        const radius = 0.39 + 0.32 * Math.abs(Math.cos(i * 27.4));
        const height = 1.19 + 0.57 * Math.sin(i * 72.065 + t * 3.1);
        const pos = plus(at, [radius * Math.cos(phi), height, radius * Math.sin(phi)]);
        card(
          pos,
          scaled(right, 0.012 + 0.019 * Math.abs(Math.sin(i * 3.451))),
          [0, height, 0],
          full,
          28,
          scaled(tint, energy * 0.33),
        );
      }
      for (let i = 0; i < 228; i++) {
        const cycle = (t * (0.31 + (i % 9) * 0.041) + i * 0.618034) % 1;
        const angle = 2.39996 * i + 0.73 * t;
        const radius = (0.16 + 0.66 * (1 - cycle)) * Math.abs(Math.sin(1.12 * i));
        const y = i % 3 ? 1.99 * cycle : Math.max(0.01, frontHeight + (cycle - 0.5) * 0.42);
        const centre = plus(at, [Math.sin(angle) * radius, y, Math.cos(angle) * radius]);
        const size = 0.005 + (0.009 * (i % 7)) / 6;
        const gain = energy * Math.sin(cycle * Math.PI);
        card(
          centre,
          scaled(right, size),
          [0, size * (1 + (i % 3)), 0],
          full,
          20,
          scaled(i % 11 ? tint : [1, 0.76, 0.41], gain * 1.55),
        );
        if (i % 6 === 0) glow(centre, 0.084, scaled(tint, gain * 0.26));
      }
    }
    if (cam.hull) {
      // Dorsal running lights, bow lamps and paired drive bells on the actual Keel mesh.
      const hull = cam.hull;
      for (const side of [-1, 1]) {
        const bow = position(hull, [-167.6, 19, 19 * side]);
        const sideLamp = position(hull, [-155.3, 36.5, side * 17]);
        glow(bow, 8.4, [0.94, 0.65, 0.34]);
        glow(bow, 17.5, [0.13, 0.093, 0.056]);
        glow(position(hull, [-167.5, -25.5, 20 * side]), 6.4, [0.22, 0.56, 0.83]);
        glow(sideLamp, 5.8, side < 0 ? [0.15, 0.66, 0.79] : [0.98, 0.18, 0.07]);
        const load = 0.91 + Math.sin(t * 13 + side * 4) * 0.035;
        for (const [height, offset, radius, length] of [
          [8.4, 16.3, 11.3, 159.4],
          [-15.9, 12.5, 5.1, 156.2],
        ] as const) {
          const jet = position(hull, [length, height, offset * side]);
          glow(jet, radius * 3.4, scaled([0.082, 0.32, 0.715], load));
          glow(jet, radius * 1.51, scaled([0.36, 0.84, 1.18], load));
          for (let j = 1; j <= 10; j++) {
            const ratio = j / 11;
            const rim = position(hull, [length + radius * ratio * 3.5, height, offset * side]);
            glow(rim, radius * (1.28 - ratio * 0.75), scaled([0.04, 0.115, 0.185], load * (1 - ratio)));
          }
        }
      }
    }
    if (cam.shuttle) wake(cam, cam.shuttle, t, quad, glow);
    if (ground && city.pulse) {
      if (rescue) wake(cam, rescue, t, quad, glow, city.pulse.damage);
      shiftLights(cam, t, city.pulse, rescue, inFrame, card, glow, steady);
    }
    if (ground) {
      for (let j = 0; j < 130; j++) {
        const centre: V = [
          ((j * 37.61 + t * 0.25) % 50) - 25,
          0.54 + ((j * 9.7 + 0.18 * t) % 8) + 0.35 * Math.sin(j + t),
          ((j * 17.53 + t * 0.12) % 50) - 25,
        ];
        glow(centre, 0.046, [0.91, 0.69, 0.34]);
      }
      for (let j = 0; j < 52; j++) {
        const fraction = ((t + j * 2.65) % (6 + j * 0.063)) / (6 + j * 0.063),
          a = t * 2.73 + j;
        const x = (j % 2 ? 8 : -8) + Math.sin(j * 6.47) * 1.1 + fraction * (1.66 + 0.63 * Math.sin(a));
        const z = (j % 4 < 2 ? 8 : -8) + Math.cos(j * 2.71) * 1.2 + fraction * Math.cos(a);
        const centre: V = [x, Math.max(0.06, 3.89 - fraction * 4 + 0.14 * Math.sin(a)), z];
        if (!inFrame(x, centre[1], z, 0.08, 0.08)) continue;
        card(centre, scaled(right, 0.041 + 0.023 * Math.sin(a)), scaled(up, 0.023), full, 20, [0.73, 0.31, 0.056]);
      }
    }
    return { data: buffer.subarray(0, k), cut, solid, shadow, total: k / 12 };
  };
}
