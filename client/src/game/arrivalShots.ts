/** The shots that bring the commander into Sol Court and take them out, and where they land. */
import { courtHeight } from '../gpu/courtAnnex.ts';
import type { City } from '../gpu/raumData.ts';
import { approach, fade, lens, type View } from '../gpu/raumPath.ts';
import { LANDINGS, landing } from './courtActors.ts';
import { clear } from './courtGuide.ts';
import { HOME_TIMING, type HomeFrame } from './homeInput.ts';

const arrivals = { x: 0, z: 20 };
/** How far from their middle Arrivals reach, metres: past every spot a commander lands on. */
const APRON = 2.75;
/** A commander as they land: in the middle, unless others share the city and may land beside them. */
export function arrival(shared = false) {
  const { x, z } = landing(shared ? Math.floor(Math.random() * LANDINGS) : 0);
  return { x: arrivals.x + x, z: arrivals.z + z, yaw: 0, pitch: 0.16, bob: 0 };
}
const distanceToArrivals = (player: Feet) => Math.hypot(player.x - arrivals.x, player.z - arrivals.z);
export type Body = (look: HomeFrame['look'], time: number, pose: string) => OffscreenCanvas;
type Feet = ReturnType<typeof arrival>;
export const cover = HOME_TIMING.skip + 1.5;
export const blinkAt = 3.12;
export const TURN = 2 * Math.PI;

/** Find space for a reverse angle ahead of the commander. Side lanes are useful near the stalls. */
export function reverseAngle(player: Feet, blocks: City['blocks']) {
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

/** Keep the body fixed in the world as the shot settles, then change view on a blink. */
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
  const apron = distanceToArrivals(player) < APRON;
  const phi =
    heading + (apron ? (steady ? 0.38 : 0.55 - 0.33 * pace) : steady ? 0 : entry ? 0.095 - 0.12 * pace : 0.025 * age);
  const distance = entry ? 3.14 - 0.54 * pace : 2.74;
  const height = entry ? 0.91 - 0.21 * pace : 0.84;
  const aim = Math.atan2(0.944 - height, distance);
  const ground = courtHeight(player.x, player.z);
  const view = lens(
    [player.x + Math.sin(phi) * distance, ground + height, player.z - Math.cos(phi) * distance],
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
    at: [player.x, ground + 0.032, player.z],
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
