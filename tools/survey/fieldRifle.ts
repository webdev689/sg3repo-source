import { wheelHands, type Wheel } from './wheelHands.ts';
import { fieldFinish } from '../../client/src/mission/arms/fieldFinish.ts';
// A field survey has no player inventory. One Sentry, its original sight, hands, shot timing and traverse poses
// come from the game's armory. A survey shot starts its animation on the same frame as the field strike.
import { reflected } from '../../client/src/mission/arms/bounce.ts';
import { primeFirearm, type GunAtlas } from '../../client/src/mission/arms/firearmAtlas.ts';
import { drawFirearm } from '../../client/src/mission/arms/firearms.ts';
import { guns, type WeaponState } from '../../client/src/mission/arms/guns.ts';
import { ironView, recoilLens, recoilPixels, type Pulse } from '../../client/src/mission/arms/kick.ts';
import { pose } from '../../client/src/mission/arms/pose.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';
import { fieldSun } from '../../client/src/mission/render/fieldSun.ts';
import type { Camera, FieldG } from '../../client/src/mission/render/g.ts';
import { EYE_FOV } from '../../client/src/mission/render/geometry.ts';
import { REF, screenOf } from '../../client/src/mission/scene/screen.ts';
import type { Draw } from './messages.ts';

type Movement = {
  driving: boolean;
  bob: number;
  travel: NonNullable<WeaponState['motion']>;
  walk: number;
  sprint: boolean;
};
type Frame = Pick<Draw, 'epoch' | 'fieldTime' | 'hit' | 'steady' | 'walk' | 'magazine'> & {
  gun: boolean;
  aim: boolean;
};

const gun = 'Dorset';
const weapon = guns[gun]!;

/** Presentation only. Neither a magazine nor the cadence of the survey's damage tool is a game rule. */
export function canShoot(move?: Pick<Movement, 'travel' | 'driving'>) {
  return !move?.driving && move?.travel.kind !== 'climb' && move?.travel.kind !== 'mantle';
}
export function surveyHands() {
  const shots: Pulse[] = [];
  let epoch = -1;
  let idle = 0;
  let burst = 0;
  return (ask: Frame, cam: Camera, move?: Movement) => {
    const now = ask.fieldTime;
    const holding = ask.walk && ask.gun && !move?.driving;
    if (!holding || ask.epoch !== epoch || ask.hit?.kind === 'restore') {
      epoch = ask.epoch;
      shots.length = 0;
      idle = now;
      burst = 0;
    }
    if (!holding) return;
    const climbing = !canShoot(move);
    while (shots.length && now - shots[0]!.born > 0.8) shots.shift();
    if (!climbing && ask.hit?.kind === 'shot') {
      shots.push({
        x: cam.x,
        y: cam.y,
        z: cam.z,
        yaw: cam.yaw,
        born: now - (ask.magazine?.age ?? 0),
        kind: gun,
        seed: Math.round(now * 60),
        distance: 0,
        beam: false,
        organic: false,
        impact: false,
      });
      burst++;
      idle = now + weapon.interval;
    }
    const shot = shots.at(-1);
    const age = shot ? now - shot.born : Infinity;
    const firing = age < weapon.interval;
    const aiming = ask.aim && !climbing;
    const state: WeaponState = {
      gun,
      action: firing ? 'fire' : 'idle',
      aim: +aiming,
      time: now,
      steady: ask.steady,
      age: firing ? age : Math.max(0, now - idle),
      // The atlas cycles between three muzzle bursts according to the round number.
      ammo: weapon.mag - (burst % weapon.mag),
      walk: move?.walk ?? 0,
      sprint: !!move?.sprint && !aiming,
      ...(move && { motion: move.travel, stepPhase: move.bob / (2 * Math.PI) }),
    };
    if (ask.magazine) {
      state.ammo = ask.magazine.ammo;
      if (ask.magazine.reload > 0) {
        state.action = 'reload';
        state.age = Math.max(0, weapon.reload - ask.magazine.reload);
        state.aim = 0;
      }
    }
    const fov = (cam.fov ?? EYE_FOV) - 0.35 * state.aim;
    const offset = recoilPixels(state, shots, now);
    const lens = recoilLens(cam.pitch, fov, offset);
    return { state, eye: { ...cam, fov, pitch: lens.pitch, yaw: cam.yaw + lens.yaw } };
  };
}

/** Use SG3's 768 × 432 reference and the same whole-texel sight anchoring as the field overlay. */
function draw(ctx: OffscreenCanvasRenderingContext2D, state: WeaponState, width: number, height: number) {
  // This atlas takes its gait from firearmMotion. The legacy clip clock only controls lowering for a ledge.
  const action = pose({ ...state, walk: 0 });
  if (!action) return;
  const screen = screenOf({ width, height, ratio: 1 });
  // Portrait is a survey-only mode. Keep the firearm in proportion while retaining the vertical aim centre.
  const h = height > width ? Math.round((REF.width * height) / width) : screen.height;
  const view = ironView(state.aim > 0.5, h, state.gun);
  const k = Math.min(width / screen.width, height / h);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(width / 2), Math.round(view.y * k));
  ctx.scale(k * view.scale, k * view.scale);
  ctx.translate(-REF.width / 2, 0);
  drawFirearm(ctx, state, 2, action[0], action[1]);
  ctx.restore();
}

export async function fieldRifle(layer: OffscreenCanvas, source: string) {
  const { name } = weapon;
  const pack = JSON.parse(atob(source)) as GunAtlas;
  await primeFirearm(pack, name);
  const context = layer.getContext('2d')!;
  const hands = surveyHands();
  let visible = false;
  let pending: WeaponState | undefined;
  return {
    frame(ask: Draw, cam: Camera, move?: Movement, driver?: Wheel): Camera {
      const next = hands(ask, cam, move);
      if (visible || next || driver) {
        if (layer.width !== ask.width || layer.height !== ask.height) {
          layer.width = ask.width;
          layer.height = ask.height;
        } else if (visible) context.clearRect(0, 0, ask.width, ask.height);
      }
      visible = !!next || !!driver;
      if (driver) wheelHands(context, cam, driver, ask.width, ask.height);
      const solar = ask.hour === undefined ? undefined : fieldSun(provinces[ask.world]!.id, ask.hour);
      pending = next?.state;
      const eye = next?.eye ?? cam;
      return solar ? { ...eye, solar } : eye;
    },
    paint(pen: FieldG, ask: Draw) {
      if (!pending) return;
      const state = pending;
      pending = undefined;
      state.spill = reflected(
        pen.cam.solar?.gains[1] ?? pen.cam.atmosphere?.daylight?.[1],
        ask.steady ? undefined : pen.spill,
      );
      const finish = fieldFinish(pen.cam, ask.fieldTime, ask.steady);
      if (finish) state.finish = finish;
      draw(context, state, ask.width, ask.height);
    },
  };
}
