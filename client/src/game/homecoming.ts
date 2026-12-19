import { courtObstructed } from '../gpu/courtSight.ts';
import { captionRows } from '../mission/captions.ts';
import { CourtGuide, wardAt } from './courtGuide.ts';
import { avenues, courtBoundary } from '../gpu/districts.ts';
import { CourtActors } from './courtActors.ts';
import { CommanderPlates } from './commanderPlates.ts';
import { canAddress, courtResident } from './courtResidents.ts';
import { Photograph, photoFrame } from './photograph.ts';
import { RAUM_LOCATION, RAUM_SYSTEM } from '../platform/skyCatalog.ts';
import { Passage } from '../gpu/passage.ts';
import { resident, type City, type Person } from '../gpu/raumData.ts';
import { raumDraw } from '../gpu/raumDraw.ts';
import { approach, fade, lens, type View } from '../gpu/raumPath.ts';
import { HOME_TIMING, type HomeFrame } from './homeInput.ts';

type Ink = OffscreenCanvasRenderingContext2D;

/** Sol Court's authored obstructions. The room still owns the commander's persistent location. */
export function clear(blocks: City['blocks'], x: number, z: number) {
  if (!courtBoundary(x, z)) return false;
  return !blocks.some((b) => {
    const alongX = x - b.x,
      alongZ = z - b.z;
    return (
      Math.abs(alongX * b.c - alongZ * b.s) < b.w / 2 + 0.34 && Math.abs(alongX * b.s + alongZ * b.c) < b.d / 2 + 0.34
    );
  });
}
const arrival = () => ({ x: 0, z: 20, yaw: 0, pitch: 0.16, bob: 0 });
const points = [
  { x: 0, z: 20, yaw: 0, name: 'Arrivals' },
  { x: 0, z: -22, yaw: 0, name: 'North lookout' },
  { x: 8, z: 0, yaw: Math.PI / 2, name: 'East market' },
  { x: -8, z: 0, yaw: -Math.PI / 2, name: 'West market' },
];
function title(ctx: Ink, w: number, h: number, alpha: number, small: string, big: string, touch = false) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const x = touch ? Math.max(143, w * 0.075) : w * 0.075,
    y = h * 0.739;
  const shade = ctx.createLinearGradient(0, y, 0, y + 78);
  shade.addColorStop(0, '#07111b00');
  shade.addColorStop(1, '#07111baa');
  ctx.fillStyle = shade;
  ctx.fillRect(0, y, w, h - y);
  ctx.fillStyle = '#f8bd78';
  ctx.fillRect(x, y + 15, 21, 1.5);
  ctx.font = '10px DM, monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff2d8';
  ctx.shadowColor = '#10131a';
  ctx.shadowBlur = 6;
  ctx.fillText(small, x + 29, y + 19);
  ctx.font = '38px Barlow, sans-serif';
  ctx.fillText(big, x, y + 56);
  ctx.restore();
}
export function headings(ctx: Ink, w: number, h: number, t: number, touch = false) {
  title(
    ctx,
    w,
    h,
    fade(8.76, 9.49, t) * (1 - fade(11.36, 11.94, t)),
    RAUM_SYSTEM + ' SYSTEM     /     HIGH ORBIT',
    'RAUM',
  );
  title(
    ctx,
    w,
    h,
    fade(56.06, 56.76, t) * (1 - fade(59.24, 59.91, t)),
    RAUM_LOCATION + ' / ARRIVALS',
    'SOL COURT',
    touch,
  );
}
function caption(ctx: Ink, w: number, h: number, label: string, line: string) {
  const x = w / 2,
    y = h - 73;
  ctx.save();
  ctx.font = '12px Space,sans-serif';
  ctx.textAlign = 'center';
  const cardWidth = Math.min(434, w - 24);
  const lines = captionRows(ctx, line, cardWidth - 32);
  const top = y - 17 * (lines.length - 1);
  ctx.fillStyle = '#060c16ed';
  ctx.fillRect(x - cardWidth / 2, top - 15, cardWidth, y - top + 44);
  ctx.fillStyle = '#f4bc76';
  ctx.fillRect(x - cardWidth / 2, top - 15, 2, y - top + 44);
  ctx.font = '10px DM, monospace';
  ctx.fillText(label.toUpperCase(), x, top, cardWidth - 22);
  ctx.fillStyle = '#f4f0dd';
  ctx.font = '12px Space,sans-serif';
  lines.forEach((text, i) => ctx.fillText(text, x, top + 18 + i * 17));
  ctx.restore();
}
type Body = (look: HomeFrame['look'], time: number, pose: string) => OffscreenCanvas;
type Feet = ReturnType<typeof arrival>;
const cover = HOME_TIMING.skip + 1.5;
const blinkAt = 3.12;

/** Find space for a reverse angle ahead of the commander. Side lanes are useful near the stalls. */
function reverseAngle(player: Feet, blocks: City['blocks']) {
  for (const offset of [0, 0.52, -0.52, 1.04, -1.04, 1.57, -1.57, 2.1, -2.1, 2.62, -2.62, Math.PI]) {
    const angle = player.yaw + offset;
    let safe = true;
    for (let k = 1; k <= 12; k++) {
      const step = k * 0.265;
      if (!clear(blocks, player.x + Math.sin(angle) * step, player.z - Math.cos(angle) * step)) {
        safe = false;
        break;
      }
    }
    if (safe) return angle;
  }
  return player.yaw;
}

/** Keep the body fixed in the world as the shot settles, then cut to the player's eyes on a blink. */
export function arrivalView(
  player: Feet,
  age: number,
  leaving: boolean,
  steady: boolean,
  body: Body,
  look: HomeFrame['look'],
  heading: number,
): View {
  const entry = !leaving;
  const pace = steady ? 0.52 : fade(0, blinkAt, age);
  const apron = Math.hypot(player.x, player.z - 20) < 0.25;
  const phi =
    heading + (apron ? (steady ? 0.38 : 0.55 - 0.33 * pace) : steady ? 0 : entry ? 0.095 - 0.12 * pace : 0.025 * age);
  const distance = entry ? 3.14 - 0.54 * pace : 2.74;
  const height = entry ? 0.91 - 0.21 * pace : 0.84;
  const aim = Math.atan2(0.944 - height, distance);
  const view = lens(
    [player.x + Math.sin(phi) * distance, height, player.z - Math.cos(phi) * distance],
    phi + Math.PI,
    aim,
    0,
    0.884,
  );
  const formed = entry ? fade(0.46, 2.4, age) : 1 - fade(0.12, 1.2, age);
  const energy = entry
    ? fade(0.08, 0.55, age) * (1 - fade(2.29, 3.08, age))
    : fade(0, 0.22, age) * (1 - fade(1.15, 1.5, age));
  // Use the crew rig's last weight shift so the feet are planted before the face resolves.
  const pose = entry && !steady ? 1.38 + 0.56 * fade(0.8, 2.1, age) + 0.36 * fade(2.1, 3.12, age) : 5;
  view.figure = {
    at: [player.x, 0.032, player.z],
    portrait: body(look, pose, 'rise'),
    formed,
    energy,
  };
  if (entry) view.blink = fade(blinkAt - 0.14, blinkAt, age);
  return view;
}
export function arrivalShot(
  t: number,
  steady: boolean,
  body: Body,
  look: HomeFrame['look'],
  player = arrival(),
  heading = 0,
) {
  if (t < cover) return approach(t, steady);
  const age = t - cover;
  if (age < blinkAt) return arrivalView(player, age, false, steady, body, look, heading);
  const open = fade(blinkAt, 4, age);
  const cam = lens(
    [player.x, 1.65 - (steady ? 0 : 0.1 * (1 - open)), player.z],
    player.yaw,
    player.pitch - (steady ? 0 : 0.11 * (1 - open)),
    0,
    1.095,
  );
  cam.blink = 1 - fade(blinkAt, blinkAt + 0.24, age);
  return cam;
}
export function landingSignal(t: number) {
  const elapsed = t - HOME_TIMING.skip;
  if (elapsed < 0) return -1;
  if (elapsed < 1.5) return elapsed;
  return elapsed < 2.28 ? 1.5 + (elapsed - 1.5) * (2 / 0.78) : -1;
}
export interface CourtPresence {
  readonly selfId: string;
  roster(): Parameters<CourtActors['figures']>[0];
}
export async function createHomecoming(device: GPUDevice, body: Body, presence?: CourtPresence) {
  const actors = new CourtActors();
  const plates = new CommanderPlates();
  const scene = await raumDraw(device);
  const city = { ...scene.city, people: scene.city.people.map(courtResident) };
  const guide = new CourtGuide((x, z) => clear(city.blocks, x, z));
  let readyToBoard = false,
    player = arrival(),
    district = 4,
    entered = -Infinity,
    photo = new Photograph(),
    passage = new Passage(),
    talking: Person | undefined,
    line = 0,
    last = -1,
    stop = 0,
    bearing = 0,
    arrived = -1;
  function reset() {
    readyToBoard = false;
    player = arrival();
    district = 4;
    entered = -Infinity;
    photo = new Photograph();
    passage = new Passage();
    talking = undefined;
    line = 0;
    last = -1;
    stop = 0;
    bearing = 0;
    arrived = -1;
  }
  function draw(target: GPUTexture, ctx: Ink, frame: HomeFrame) {
    const { time: t, dt, steady } = frame,
      w = target.width,
      h = target.height;
    if (t < last) {
      frame.speech?.stop();
      reset();
    }
    last = t;
    readyToBoard = false;
    ctx.clearRect(0, 0, w, h);
    const start = t < HOME_TIMING.control;
    let transfer = start ? landingSignal(t) : passage.sample(t);
    const awake = !start && transfer < 0 && frame.departure === undefined;
    if (awake) {
      player.yaw += frame.turn;
      player.pitch = Math.min(1.37, Math.max(-1.32, player.pitch + frame.tilt));
      const distance = Math.min(0.1, dt) * (frame.sprint ? 6.45 : 3.34),
        cosine = Math.cos(player.yaw),
        sine = Math.sin(player.yaw);
      const n = Math.ceil(distance / 0.085);
      for (let i = 0; i < n; i++) {
        const x = player.x + ((frame.x * cosine + frame.z * sine) * distance) / n;
        const z = player.z + ((frame.x * sine - frame.z * cosine) * distance) / n;
        if (clear(city.blocks, x, player.z)) player.x = x;
        if (clear(city.blocks, player.x, z)) player.z = z;
      }
      player.bob += distance * 3.16 * Math.hypot(frame.x, frame.z);
    }
    const people = city.people.map((person) => ({ person, pose: resident(person, t) }));
    const near = people
      .flatMap(({ person, pose }) => {
        if (!canAddress(person)) return [];
        const x = pose.x - player.x,
          z = pose.z - player.z;
        const distance = Math.hypot(x, z),
          aim = (Math.sin(player.yaw) * x - Math.cos(player.yaw) * z) / Math.max(0.001, distance);
        return distance < 3.9 && aim > 0.72 && !courtObstructed(scene.sight, player.x, player.z, pose.x, pose.z)
          ? [{ person, dist: distance * (1.4 - aim) }]
          : [];
      })
      .sort((a, b) => a.dist - b.dist)[0]?.person;
    const station = points.findIndex((point) => Math.hypot(point.x - player.x, point.z - player.z) < 2.75);
    const destination = (station + 1) % points.length;
    if (talking && (frame.back || near !== talking)) talking = undefined;
    if (awake && frame.use) {
      if (near) {
        if (talking === near) {
          if (++line >= near.lines.length) talking = undefined;
        } else {
          talking = near;
          line = 0;
        }
      } else if (station !== -1) {
        const point = points[destination]!;
        if (
          clear(city.blocks, point.x, point.z) &&
          passage.begin(t, () => {
            player = { ...arrival(), ...point };
            arrived = last;
            bearing = reverseAngle(player, city.blocks);
            stop = destination;
          })
        ) {
          bearing = reverseAngle(player, city.blocks);
          transfer = 0;
          frame.transmit();
        }
      }
    }
    const eye = 1.65 + (steady ? 0 : Math.sin(player.bob) * 0.027);
    // Avoid the ultrawide horizontal framing of the arrival film in a portrait viewport.
    // Use the same lens in the GPU projection and nameplates.
    const walkFov = 2 * Math.atan(Math.tan(1.095 / 2) * Math.min(1, Math.max(0.62, w / h)));
    let cam: View;
    if (frame.departure !== undefined) {
      cam = arrivalView(player, frame.departure, true, steady, body, frame.look, reverseAngle(player, city.blocks));
      transfer = -1;
    } else if (start) cam = arrivalShot(t, steady, body, frame.look, player, bearing);
    else if (transfer >= 0) {
      const leaving = transfer < 1.5;
      const local = leaving ? transfer : (transfer - 1.5) * 1.79;
      if (leaving || local < blinkAt) cam = arrivalView(player, local, leaving, steady, body, frame.look, bearing);
      else {
        cam = lens([player.x, eye, player.z], player.yaw, player.pitch, 0, walkFov);
        cam.blink = 1 - fade(blinkAt, blinkAt + 0.23, local);
      }
      if (!leaving) transfer = local < 0.78 ? 1.5 + local * (2 / 0.78) : -1;
    } else cam = lens([player.x, eye, player.z], player.yaw, player.pitch, 0, walkFov);
    const cycle =
      fade(75, 162, t) * (1 - fade(214, 280, t)) + (t >= 280 ? 0.5 - 0.5 * Math.cos(((t - 280) * Math.PI) / 108) : 0);
    const night = frame.lightOverride ?? cycle;
    const visitors = awake && presence ? presence.roster() : [];
    const selfId = presence?.selfId ?? '';
    const figures = actors.figures(visitors, selfId, t, cam.eye, cam, w / h, scene.sight);
    scene.draw(target, t, cam, transfer, steady, talking?.id ?? '', night, figures);
    if (presence && awake && !cam.figure && !talking) {
      const print = photoFrame(w, h, frame.touch);
      const avoid =
        frame.photoClick && Math.abs(player.x) < 5.5 && player.z >= 9
          ? [{ x: print.x, y: print.y, w: 351 * print.scale, h: 72 * print.scale }]
          : [];
      plates.draw(
        ctx,
        w,
        h,
        cam,
        scene.sight,
        figures.map((figure) => figure.person),
        selfId,
        t,
        { touch: frame.touch, avoid, ...(frame.safe ? { safe: frame.safe } : {}) },
      );
    }
    if (!talking && arrived < 0 && !cam.figure) headings(ctx, w, h, t, frame.touch);
    if (!awake || cam.figure) {
      frame.speech?.stop();
      return;
    }
    readyToBoard = !talking && !frame.use && !frame.back && transfer < 0;
    const current = wardAt(player.x, player.z);
    if (current !== district) {
      district = current;
      entered = t;
    }
    const age = t - entered;
    if (!talking && !frame.locationShown && age < 3.1 && (arrived < 0 || t - arrived > 4.02)) {
      const ward = avenues[district];
      title(
        ctx,
        w,
        h,
        fade(0, 0.34, age) * (1 - fade(2.2, 3.1, age)),
        ward?.faction.toUpperCase() ?? 'RAUM / NEUTRAL GROUND',
        ward?.name.toUpperCase() ?? 'SOL COURT',
        frame.touch,
      );
    }
    const words = talking?.lines[line] ?? '';
    frame.speech?.follow(people, player, t, talking, words);
    photo.draw(ctx, w, h, frame, player, station, !!near || !!talking);
    if (talking) {
      caption(ctx, w, h, talking.name + '    /    ' + talking.role, words);
    } else if (t > 59.95 || arrived >= 0) {
      title(
        ctx,
        w,
        h,
        arrived < 0 ? 0 : 1 - fade(3.36, 4.02, t - arrived),
        RAUM_LOCATION + ' / SOL COURT',
        points[stop]!.name.toUpperCase(),
        frame.touch,
      );
      const action = near
        ? 'Speak with ' + near.name
        : station !== -1
          ? 'Transmit to ' + points[destination]!.name
          : '';
      if (action && (arrived < 0 || t - arrived > 4.02)) {
        const text = (frame.touch ? 'TAP' : frame.padMode ? 'A' : 'E') + '    /    ' + action.toUpperCase();
        ctx.save();
        ctx.font = '11px DM, monospace';
        ctx.textAlign = 'center';
        const halfWidth = ctx.measureText(text).width * 0.5 + 13;
        ctx.fillStyle = '#081322df';
        ctx.fillRect(w / 2 - halfWidth, h - 52, 2 * halfWidth, 26);
        ctx.fillStyle = '#bbe5e2';
        ctx.fillText(text, w / 2, h - 35);
        ctx.restore();
      }
    }
  }
  function visit(x: number, z: number, yaw: number, pitch: number) {
    if (!clear(city.blocks, x, z) || !Number.isFinite(yaw + pitch)) return false;
    reset();
    player = { x, z, yaw, pitch, bob: 0 };
    return true;
  }
  return {
    reset,
    draw,
    visit,
    canBoard: () => readyToBoard,
    feet: () => ({ ...player }),
    district: () => wardAt(player.x, player.z),
    guide: (target: number) => guide.follow(player, target),
  };
}
