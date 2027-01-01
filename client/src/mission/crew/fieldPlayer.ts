// A soldier seen from outside, moved by the same state that moves the player. The paired lift, carry and set-down
// have their own two-person depth pass in rescueCarry.
import { isMovingSkin } from '../../../../shared/armory.ts';
import { embroideryOf } from '../../platform/uniformIdentity.ts';
import { finishStep } from '../../platform/weaponMotion.ts';
import { equip } from '../arms/firearmMotion.ts';
import { actorPose } from './actorPose.ts';
import { bladeOutfit } from './bladeOutfit.ts';
import { bladeSoldier, beltHilt } from '../arms/blade.ts';
import type { G, Point } from '../render/g.ts';
import { fill, repainted } from '../render/repainted.ts';
import type { Look, Run } from '../run.ts';
import { cos, sin } from '../scene/shared.ts';
import { rig, skins } from './atlas.ts';
import { travelPose } from './travelPose.ts';
import { combat, combatPose, sightSample, travel } from './combat.ts';
import type { FieldAtlas, FieldCell } from './fieldAtlas.ts';
import { fieldGear } from './fieldGear.ts';
import { heavyPose, holdSample, type Hold } from './heavySoldier.ts';
import { ordnancePack } from './ordnancePack.ts';
import { isOwn } from '../arms/ordnanceArt.ts';
import type { Treatment } from '../recovery.ts';
import { fieldFrame, fieldPose, scale } from './fieldPose.ts';
import { style } from './look.ts';
import { height, pivot, wardrobe, width, nativeHead } from './native.ts';
import { canvas } from './pen.ts';
import { dressing, type Dressing } from './outfit.ts';
import { rack } from './rack.ts';
import { character } from './uniform.ts';
import { closeup } from './closeup.ts';

type SoldierPose =
  | ReturnType<typeof heavyPose>
  | ReturnType<typeof actorPose>
  | ReturnType<typeof combatPose>
  | ReturnType<typeof travelPose>;

/** The bank a pose is from, whichever its clips are. */
const bankOf = ({ atlas }: { atlas: FieldAtlas<string, string> }) => atlas;

function soldierPose(
  f: ReturnType<typeof fieldFrame>,
  run: Run,
  steady: boolean,
  sight?: ReturnType<typeof sightSample>,
  hold?: Hold,
): SoldierPose {
  if (isOwn(f.gun)) return heavyPose(f, run, steady, hold);
  return (
    travelPose(travel, f, run, steady, sight?.lowering) ??
    actorPose(f, run, steady, sight) ??
    combatPose(combat, f, run, steady, sight)
  );
}

/** A soldier's picture, which each one drawn keeps their own of. */
export function fieldActor(onCell?: (cell: FieldCell | undefined) => void) {
  const image = canvas(width * 2, height * 2);
  const pen = image.getContext('2d')!;
  const pixels = pen.createImageData(image.width, image.height);
  const dst = new Uint32Array(pixels.data.buffer);
  let heads: Uint32Array[] = [];
  const deck = repainted(width, height);
  deck.getContext('2d')!.imageSmoothingEnabled = false;
  const visibleHead = new Uint8Array(width * height);
  let previous = '',
    dressed = '';
  let body: ReturnType<typeof character>;
  let dress: Dressing;
  let melee: ReturnType<typeof bladeOutfit>;
  let blade: ReturnType<typeof bladeSoldier> | undefined;
  let sight: ReturnType<typeof sightSample> | undefined;
  let hold: Hold | undefined;
  let joints: Int16Array | undefined;
  let held: FieldCell | undefined;
  return (
    run: Run,
    look: Look,
    steady: boolean,
    boostPack: boolean,
    yaw: number,
    g?: G,
    aid?: Treatment,
    steel = false,
  ) => {
    const f = fieldFrame(run, yaw, steady, aid);
    const kit = wardrobe(style(look));
    const mark = embroideryOf(look);
    const key = JSON.stringify([kit, mark]);
    if (key !== dressed) {
      body = character(rig, kit, mark);
      const cloth = dressing(rig, body);
      // The pack hangs from the exposure's own spine.
      dress = (pose, dir, sprint) => cloth((joints = pose), dir, sprint);
      heads = Array.from({ length: 8 }, (_, dir) => nativeHead(rig, kit, dir));
      melee = bladeOutfit(rig, kit, body, heads, mark);
      dressed = key;
    }
    if (run.blade && f.bladeHeld) {
      sight = hold = undefined;
      previous = '';
      held = undefined;
      onCell?.(undefined);
      return (blade ??= bladeSoldier())(run, run.blade, f, kit.tone, steel, steady, boostPack, melee, g);
    }
    sight = sightSample(run, sight);
    hold = holdSample(run, hold);
    const state = soldierPose(f, run, steady, sight, hold);
    const pack = run.heavy?.pack;
    // The fitted view can still be loading or give way to a traversal pose. Keep the same
    // issued finish on the native rifle for that foundry, never on a pickup or ordnance.
    const finish = state && ('finish' in state ? state.finish : equip(state.gun, run.armory)?.skin);
    const cell = JSON.stringify([key, state ?? f, finish, boostPack, pack, !!g, run.melee]);
    const phase = isMovingSkin(finish) ? finishStep(run.t, steady) : 0;
    // At rest reuse the dressed body. The pack and hilt still cover the metal after every repaint.
    const advanced = cell === previous && held?.repaint?.(phase);
    if (cell !== previous || advanced) {
      if (state) {
        const head = heads[state.dir]!;
        const tones = skins[kit.tone]!;
        const sprite = advanced
          ? held!
          : 'atlas' in state
            ? bankOf(state).cell(
                state.key,
                state.clip,
                state.dir,
                state.step,
                state.index,
                head,
                tones,
                visibleHead,
                dress,
                finish,
                phase,
              )
            : 'step' in state
              ? combat.cell(
                  state.gun,
                  state.clip,
                  state.dir,
                  state.step,
                  state.index,
                  head,
                  tones,
                  visibleHead,
                  dress,
                  finish,
                  phase,
                )
              : ('travel' in state ? state.travel : travel).cell(
                  state.gun,
                  state.clip,
                  state.dir,
                  state.index,
                  head,
                  tones,
                  visibleHead,
                  dress,
                  finish,
                  phase,
                );
        held = sprite.repaint ? sprite : undefined;
        onCell?.(sprite);
        fill(deck, (native) => {
          native.set(sprite.pixels);
          // Both packs occupy the same slot. An empty Ordnance Pack is still worn.
          if (pack !== undefined) ordnancePack(native, visibleHead, joints!, state.dir, pack);
          else if (boostPack) {
            if ('step' in state) {
              const sprint = state.clip === 'Sprint';
              rack(
                native,
                state.dir,
                state.gun,
                sprint ? 'sprint' : state.step < 0 ? 'idle' : 'walk',
                sprint ? state.index : Math.max(0, state.step),
                visibleHead,
              );
            } else if (
              !['boost', 'slide', 'mantle', 'climb', 'stow', 'draw', 'lowStow', 'lowDraw'].includes(state.clip)
            ) {
              // The transfer clips already own the weapon slot on the back.
              rack(native, state.dir, state.gun, state.clip === 'jump' ? 'jump' : 'low', state.index, visibleHead);
            }
          }
          // The hilt is drawn for the fitted R5 soldier alone, the body its mount was made for.
          if ('atlas' in state && !isOwn(state.gun)) beltHilt(native, run, state);
        });
      } else {
        held = undefined;
        onCell?.(undefined);
        const pose = fieldPose(rig, f);
        closeup(body(f.clip, f.frame, f.dir, pose), dst);
        pen.putImageData(pixels, 0, 0);
        if (boostPack && !f.kneel) {
          pen.save();
          pen.imageSmoothingEnabled = false;
          pen.scale(2, 2);
          rack(pen, f.dir, f.gun, f.clip, f.frame);
          pen.restore();
        }
        fieldGear(pen, f, pose);
      }
      if (g) g.dirty(state ? deck : image);
      else if (!state)
        fill(
          deck,
          () => undefined,
          (pen) => pen.drawImage(image, 0, 0, width, height),
        );
      previous = cell;
    }
    return g && !state ? image : deck;
  };
}

/** Anchor the tracer directly at the native rig's barrel texel. Only
 * the presentation starts there. The authoritative ray stays on the room hit. */
export function socketPoint(
  p: { x: number; z: number },
  base: number,
  yaw: number,
  [x, y]: readonly [number, number],
): Point {
  const side = (x + 0.5 - pivot[0]) * scale;
  return [p.x + side * cos(yaw), base + (pivot[1] + 0.5 - y) * scale, p.z + side * sin(yaw)];
}
