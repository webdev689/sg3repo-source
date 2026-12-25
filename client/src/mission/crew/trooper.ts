// A soldier of the player's side other than the player: the fitted body and its walking, sprinting, aiming and firing
// clips, each soldier with a picture of its own.
import { starfarerLook } from '../../../../shared/crew/portrait.ts';
import { guns } from '../arms/guns.ts';
import type { G, Point } from '../render/g.ts';
import { repainted } from '../render/repainted.ts';
import type { Gun, Run } from '../run.ts';
import { cos, ease, sin } from '../scene/shared.ts';
import { skins, rig } from './atlas.ts';
import { combat, combatPose } from './combat.ts';
import { fieldFrame, scale } from './fieldPose.ts';
import { style, type Look } from './look.ts';
import { height, nativeHead, pivot, wardrobe, width } from './native.ts';
import { dressing } from './outfit.ts';
import { character } from './uniform.ts';

/** Where a soldier stands and what they are doing. `yaw` is the way they face, 0 to -z; `walked` is in metres. */
export interface Stance {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly vx?: number;
  readonly vz?: number;
  readonly walked?: number;
  readonly sprint?: boolean;
  /** How far the rifle is up, 0 to 1, and when it last fired. */
  readonly aim?: number;
  readonly fired?: number | undefined;
}

/** A recruit's own face, in militia fatigues. */
export const recruitLook = (seed: number, faction: string): Look =>
  style({ ...starfarerLook(seed, faction), outfit: 4 });

/** The picture of one soldier, redrawn only when their pose changes. */
export function trooper(look: Look, gun: Gun) {
  const image = repainted(width, height),
    pen = image.getContext('2d')!,
    pixels = pen.createImageData(width, height),
    native = new Uint32Array(pixels.data.buffer),
    seen = new Uint8Array(width * height);
  const kit = wardrobe(style(look)),
    dress = dressing(rig, character(rig, kit)),
    heads = Array.from({ length: 8 }, (_, dir) => nativeHead(rig, kit, dir));
  let shown = '';
  function pose(at: Stance, t: number, view: number, steady: boolean) {
    const { vx = 0, vz = 0, walked = 0, sprint = false, aim = 0, fired } = at;
    const act = fired === undefined ? 9 : t - fired;
    const firing = act >= 0 && act < guns[gun]!.interval;
    const state = {
      gun,
      aim,
      act,
      t,
      sprint,
      rescue: null,
      ammo: {},
      action: firing ? 'fire' : 'idle',
      step: 'repair',
      trace: null,
      p: { x: at.x, z: at.z, vx, vz, yaw: at.yaw, pitch: 0, bob: walked },
    };
    return combatPose(combat, fieldFrame(state as unknown as Run, view, steady), state as unknown as Run, steady)!;
  }
  /** Their picture as the eye sees them now. */
  function picture(g: G, at: Stance, t: number, steady: boolean) {
    const p = pose(at, t, g.cam.yaw, steady);
    const key = [p.clip, p.dir, p.step, p.index].join();
    if (key !== shown) {
      native.set(
        combat.cell(p.gun, p.clip, p.dir, p.step, p.index, heads[p.dir]!, skins[kit.tone]!, seen, dress).pixels,
      );
      pen.putImageData(pixels, 0, 0);
      g.dirty(image);
      shown = key;
    }
    return image;
  }
  return {
    picture,
    /** Where the barrel ends in the world, for a tracer to start from. */
    muzzle(at: Stance, t: number, view: number, steady: boolean): Point {
      const p = pose(at, t, view, steady);
      const [x, y] = combat.socket(p.gun, p.clip, p.dir, p.step, p.index);
      const side = (x + 0.5 - pivot[0]) * scale;
      return [at.x + side * cos(view), at.y + (pivot[1] + 0.5 - y) * scale, at.z + side * sin(view)];
    },
    /** Draws them, solid by `there` of 1 as a transmitter sets them down. */
    draw(g: G, at: Stance, t: number, steady: boolean, there = 1) {
      picture(g, at, t, steady);
      const wide = width * scale * (0.4 + 0.6 * ease(there)),
        foot = at.y + (pivot[1] - height + 1) * scale;
      if (there > 0.6) {
        g.contact(at.x, at.y + 0.012, at.z, 0.47, 0.25);
        g.cast(image, at.x, foot, at.z, wide, height * scale);
      }
      g.sprite(image, at.x, foot, at.z, wide, height * scale, at.y + 0.016);
    },
  };
}

/** The speed of a walk or run along a heading, as a stance's velocity. */
export const along = (heading: number, pace: number) => ({ vx: sin(heading) * pace, vz: -cos(heading) * pace });
