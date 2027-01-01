// The strikes in the mission's frame: the shake they give the view, their picture on the ground, and the white of a
// blast over everything.
import { vesselSigil } from '../keel/keel.ts';
import { Strikes, type Scene } from '../ordnance/strikes.ts';
import { mountOf } from '../mount.ts';
import type { StrikeLayer, Went } from '../render/strikeLayer.ts';
import type { Camera } from '../render/g.ts';
import type { Host } from '../run.ts';
import { fade } from './draw.ts';
import { Arms, Keel } from './elsewhere.ts';
import { field, g, prefs, profile, run } from './frame.ts';
import { boots, groundDig, shrikeBase, shrikeBody, soil } from './level.ts';
import { SOFT } from './rideCamera.ts';
import { clamp, ease, enemySize, max, min } from './shared.ts';
import type { Nozzle } from '../ordnance/stream.ts';
import { nozzle } from './weaponFire.ts';

let shown: { layer: StrikeLayer; strikes: Strikes } | null = null;
/** The strikes of this frame, in a mission a commander brought ordnance to. */
function current(): Strikes | null {
  const layer = run.brought && g.strikes;
  if (!layer) return null;
  if (shown?.layer !== layer) shown = { layer, strikes: new Strikes(layer) };
  return shown.strikes;
}
/** The vessel the shown picture is of, and the picture, which takes a moment to draw. */
let portrait: { of: string; layer: StrikeLayer; hull: ImageBitmap | null } | null = null;
/** The vessel the squad came down from, over the mission, once it is drawn; drawn anew when it is another, or fitted
 *  otherwise. */
export const vesselPicture = (): ImageBitmap | null => portrait?.hull ?? null;
function hang(layer: StrikeLayer): void {
  const home = field?.home ?? profile;
  const { intro, pledge } = home;
  const of = JSON.stringify([intro?.vessel, intro?.livery, intro?.modules, pledge, vesselSigil(home)]);
  if (portrait?.of === of && portrait.layer === layer) return;
  portrait?.hull?.close();
  const drawn: NonNullable<typeof portrait> = { of, layer, hull: null };
  portrait = drawn;
  Keel.aloft(home).then(
    ({ hull, lamps }) => {
      // Another was asked for before this one was drawn.
      if (portrait !== drawn) {
        for (const unshown of [hull, lamps]) unshown.close();
        return;
      }
      layer.vessel(hull, lamps);
      lamps.close();
      drawn.hull = hull;
    },
    // The sky goes without it: nothing the player calls depends on the picture.
    (error: unknown) => console.warn('The vessel could not be drawn over the mission', error),
  );
}

const comfort = () => ({ steady: prefs.steady, shake: (prefs.shake ?? 1) * (mountOf(run) ? SOFT : 1) });

/** The camera as the strikes shake it. The hands do not move with it. */
export function swayed(c: Camera): Camera {
  const sway = current()?.sway(run, comfort());
  if (!sway || (!sway[0] && !sway[1])) return c;
  return { ...c, pitch: c.pitch + sway[0], yaw: c.yaw + sway[1] };
}

/** How tall each kind stands to a strike, and half its width. */
const BUILD: Record<Host['kind'], readonly [high: number, wide: number]> = {
  soldier: [1.8, 0.42],
  skitter: [0.75, 0.36],
  husk: [1.9, 0.42],
  bulwark: [4, 1.6],
  nest: [1.4, 0.9],
};
/** Where a body's feet are, wherever a blast has thrown it. */
export const bodyOf: Scene['body'] = (e: Host) => {
  if (e.shrike) {
    const { high, wide } = shrikeBody;
    return { y: shrikeBase(e), tall: high, high, wide };
  }
  const [high, wide] = BUILD[e.kind];
  const risen = e.kind === 'soldier' || e.contact ? 0 : (1 - ease(e.appearance)) * enemySize[e.kind] * 0.85;
  const ground = e.kind === 'soldier' ? boots(e) : (e.lift ?? 0) - groundDig(e.x, e.z, e.lift ?? 0);
  return { y: ground - risen + (e.ordeal?.up ?? 0), tall: enemySize[e.kind], high, wide };
};

/** How long a burnt body lies, until `operation.rs` clears it. */
export const LIES = 7;
/** How long the last of it crumbles, and how soon one torn apart is gone. */
const [CRUMBLES, TORN] = [3, 0.55];
/** What a strike did to `e`, as its body shows it. */
export function ordealOf({ ordeal, hp, downAt }: Host): Went | undefined {
  if (!ordeal) return undefined;
  const { char, burn, tilt, gone } = ordeal;
  let left = 1;
  if (gone !== undefined) left = 1 - (run.t - gone) / TORN;
  else if (hp <= 0 && char > 0.5) left = clamp((LIES - (run.t - (downAt ?? run.t))) / CRUMBLES) * 1.02;
  return [char, min(1, burn), max(0, left), tilt];
}

export function drawStrikes(jets: ReadonlyMap<number, Nozzle>): void {
  const strikes = field && current();
  if (!field || !strikes) return;
  hang(g.strikes!);
  const { beacon } = Arms;
  strikes.draw({ g, run, field, comfort: comfort(), soil, body: bodyOf, beacon, nozzle: nozzle(), jets });
}
/** The white of a blast, over the world and the hands. */
export function strikeFlash(): void {
  const strikes = current();
  if (field && strikes && strikes.moments.white > 0.01) fade(strikes.moments.white, '#fff7e4');
}
