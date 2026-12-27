// A soldier with the Flamethrower or the Lobber, as others see one: carried across the body, brought to the hip to fire
// and to the shoulder to aim, tilted up or down with the sight. Baked by `ordnance_soldier.py` on the Gatling's grip.
import { isOwn, type OwnGun } from '../arms/ordnanceArt.ts';
import { guns } from '../arms/guns.ts';
import { inflated, retryMs } from '../fetch.ts';
import type { Run } from '../run.ts';
import { clamp } from '../scene/shared.ts';
import { frameAt } from './combat.ts';
import { combatBank, type FieldAtlas } from './fieldAtlas.ts';
import type { FieldFrame } from './fieldPose.ts';
import { travelAtlas, type TravelAtlas } from './travelAtlas.ts';
import { travelPose } from './travelPose.ts';

const armed = ['Flamethrower', 'Lobber'] as const;
const tilted = ['Hip', 'ADS', 'Raise', 'HipRaise', 'HipToAim', 'Fire', 'AimFire'] as const;
type Tilted = (typeof tilted)[number];
export type HeavyClip = Tilted | `${Tilted}Up` | `${Tilted}Down` | 'Ready' | 'Sprint' | 'Reload' | 'HipLower';
/** In the order they are baked: with a level gun, with it 18 degrees up, and 18 down. */
const clips: readonly HeavyClip[] = [
  ...(['Ready', 'Hip', 'ADS', 'Raise', 'HipRaise', 'HipToAim', 'Fire', 'AimFire'] as const),
  ...(['Sprint', 'Reload', 'HipLower'] as const),
  ...tilted.map((clip) => `${clip}Up` as const),
  ...tilted.map((clip) => `${clip}Down` as const),
];
export type HeavyAtlas = FieldAtlas<OwnGun, HeavyClip>;
export const heavyAtlas = (data: ArrayBuffer): HeavyAtlas => combatBank(data, armed, clips);
export const heavyTravel = (data: ArrayBuffer): TravelAtlas => travelAtlas(data, armed, 2);

let atlases: readonly [HeavyAtlas, TravelAtlas] | undefined;
let again = 0;
/** What a soldier seen with either needs: asked for as a mission first shows one, and undefined until it is here. */
export function heavySoldier() {
  if (!atlases && performance.now() >= again) {
    again = Infinity;
    Promise.all([inflated('mission/ordnance/soldier'), inflated('mission/ordnance/travel')]).then(
      ([standing, moving]) => (atlases = [heavyAtlas(standing), heavyTravel(moving)]),
      (cause: unknown) => {
        again = performance.now() + retryMs;
        console.warn('Could not load the soldier with an ordnance weapon:', cause);
      },
    );
  }
  return atlases;
}

type Snapshot = Pick<Run, 't' | 'gun' | 'action' | 'act' | 'aim' | 'heavy'> & { p: Pick<Run['p'], 'pitch'> };
/** What the soldier's hands remember from picture to picture: how the gun is tilted, how far it is down at the hip
 *  since when, and when the last shot was over. */
export interface Hold {
  readonly gun: Run['gun'];
  readonly t: number;
  readonly tilt: -1 | 0 | 1;
  readonly raised: number;
  readonly fired: number | undefined;
}
/** Time held at the hip after a shot, time to lower it and time a shot is visible, in seconds. */
const [HELD, FALLS, SHOT] = [0.24, 0.32, 0.24];
/** The sight's tilt that one step of the gun's is drawn at, and how far past it the sight goes before it turns. */
const [STEP, SLACK] = [0.314, 0.6];

const firing = ({ gun, action, act, heavy }: Snapshot) =>
  gun === 'Flamethrower' ? (heavy?.press ?? 0) > 0.05 : action === 'fire' && act < SHOT;

export function holdSample(run: Snapshot, last?: Hold): Hold {
  const { t, gun, p, aim } = run;
  const prior = last?.gun === gun && last.t <= t && t - last.t <= 0.5 ? last : undefined;
  const up = p.pitch / STEP;
  const was = prior?.tilt ?? 0;
  const tilt = Math.abs(up - was) > SLACK ? (clamp(Math.round(up), -1, 1) as Hold['tilt']) : was;
  const on = firing(run);
  const fired = on ? t : prior?.fired;
  const passed = t - (prior?.t ?? t);
  // A snapshot can arrive on the very first round, with no raising frames before it.
  const hip = on && aim <= 0.5 ? 1 : (prior?.raised ?? 0);
  const drop = aim > 0.97 || fired === undefined ? passed : clamp(t - fired - HELD, 0, passed);
  const raised = clamp(hip - drop / FALLS);
  return { gun, t, tilt, raised, fired };
}

/** How the soldier stands and holds it: undefined with any other gun, or before the art is there. */
export function heavyPose(f: FieldFrame, run: Run, steady: boolean, hold = holdSample(run), given?: typeof atlases) {
  const { gun } = f;
  if (!isOwn(gun)) return;
  const art = given ?? heavySoldier();
  if (!art) return;
  const [atlas, travel] = art;
  const low = travelPose(travel, f, run, steady);
  if (low) return { ...low, travel };
  if (f.cast || f.grab || f.kneel) return;
  const { action, act, aim, t } = run;
  const walks = f.clip === 'walk' && !f.tuck ? f.frame : -1;
  const pose = (name: HeavyClip, frame = 0, dir = f.look) => {
    const tilt = hold.tilt && tilted.includes(name as Tilted) ? (hold.tilt > 0 ? 'Up' : 'Down') : '';
    const clip = (name + tilt) as HeavyClip;
    const { ms, moving } = atlas.clip(gun, clip);
    if (name === 'Fire' || name === 'AimFire') {
      const period = ms.reduce((a, b) => a + b, 0);
      const age = gun === 'Flamethrower' ? (t * 1000) % period : act * 1000;
      frame = frameAt(ms, age);
    }
    const index = clamp(Math.floor(frame), 0, ms.length - 1);
    return { gun, key: gun, atlas, clip, index, dir, step: moving ? walks : -1 };
  };
  const five = (share: number) => Math.round(share * 5);
  if (action === 'reload' && act < guns[gun]!.reload)
    return pose('Reload', frameAt(atlas.clip(gun, 'Reload').ms, act * 1000), f.dir);
  if (firing(run)) {
    if (aim > 0.5) return pose(steady ? 'ADS' : 'AimFire');
    return pose(steady ? 'Hip' : 'Fire');
  }
  if (f.clip === 'sprint') return pose('Sprint', f.frame, f.dir);
  if (aim > 0.976) return pose('ADS');
  if (aim > 0.022) return pose(hold.raised > 0 ? 'HipToAim' : 'Raise', five(aim));
  if (hold.raised >= 1) return pose('Hip');
  if (hold.raised > 0) return pose('HipLower', five(1 - hold.raised));
  return pose('Ready', 0, f.dir);
}
