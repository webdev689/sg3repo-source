// One live actor for manual play. The first recovery's paired lift, carry
// and set-down have their own two-person depth pass in rescueCarry.
import { actorPose } from './actorPose.ts';
import { bladeOutfit } from './bladeOutfit.ts';
import { bladeSoldier, beltHilt } from '../arms/blade.ts';
import type { Camera, G, Point } from '../render/g.ts';
import type { Look, Run } from '../run.ts';
import { depthOf } from '../scene/destruction.ts';
import { cos, ease, hypot, sin } from '../scene/shared.ts';
import { deckLevel } from '../wreck/incline.ts';
import { rig, skins } from './atlas.ts';
import { travelPose } from './travelPose.ts';
import { combat, combatPose, sightSample, travel } from './combat.ts';
import type { FieldAtlas } from './fieldAtlas.ts';
import { fieldGear } from './fieldGear.ts';
import { heavyPose, holdSample, type Hold } from './heavySoldier.ts';
import { ordnancePack } from './ordnancePack.ts';
import { isOwn } from '../arms/ordnanceArt.ts';
import { bay, type Treatment } from '../recovery.ts';
import { fieldFrame, fieldPose, plantedFeet, scale } from './fieldPose.ts';
import { style } from './look.ts';
import { height, pivot, wardrobe, width, nativeHead } from './native.ts';
import { canvas } from './pen.ts';
import { dressing, type Dressing } from './outfit.ts';
import { rack } from './rack.ts';
import { character } from './uniform.ts';
import { closeup } from './closeup.ts';
import { stageOf } from '../../platform/introStage.ts';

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
  if (isOwn(run.gun)) return heavyPose(f, run, steady, hold);
  return (
    travelPose(travel, f, run, steady, sight?.lowering) ??
    actorPose(f, run, steady, sight) ??
    combatPose(combat, f, run, steady, sight)
  );
}

function actor() {
  const image = canvas(width * 2, height * 2);
  const pen = image.getContext('2d')!;
  const pixels = pen.createImageData(image.width, image.height);
  const dst = new Uint32Array(pixels.data.buffer);
  let heads: Uint32Array[] = [];
  const deck = canvas(width, height);
  const small = deck.getContext('2d')!;
  small.imageSmoothingEnabled = false;
  const spritePixels = small.createImageData(width, height);
  const visibleHead = new Uint8Array(width * height);
  const native = new Uint32Array(spritePixels.data.buffer);
  let previous = '',
    dressed = '';
  let body: ReturnType<typeof character>;
  let dress: Dressing;
  let melee: ReturnType<typeof bladeOutfit>;
  let sight: ReturnType<typeof sightSample> | undefined;
  let hold: Hold | undefined;
  let joints: Int16Array | undefined;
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
    const key = JSON.stringify(kit);
    if (key !== dressed) {
      body = character(rig, kit);
      const cloth = dressing(rig, body);
      // The pack hangs from the exposure's own spine.
      dress = (pose, dir, sprint) => cloth((joints = pose), dir, sprint);
      heads = Array.from({ length: 8 }, (_, dir) => nativeHead(rig, kit, dir));
      melee = bladeOutfit(rig, kit, body, heads);
      dressed = key;
    }
    if (run.blade && run.gun && !f.kneel) {
      sight = undefined;
      return bladeSoldier(run, run.blade, f.look, kit.tone, steel, steady, boostPack, melee, g);
    }
    sight = sightSample(run, sight);
    hold = holdSample(run, hold);
    const state = soldierPose(f, run, steady, sight, hold);
    const pack = run.heavy?.pack;
    const cell = JSON.stringify([key, state ?? f, boostPack, pack, !!g]);
    if (cell !== previous) {
      if (state) {
        const head = heads[state.dir]!;
        const tones = skins[kit.tone]!;
        const sprite =
          'atlas' in state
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
              )
            : 'step' in state
              ? combat.cell(state.gun, state.clip, state.dir, state.step, state.index, head, tones, visibleHead, dress)
              : ('travel' in state ? state.travel : travel).cell(
                  state.gun,
                  state.clip,
                  state.dir,
                  state.index,
                  head,
                  tones,
                  visibleHead,
                  dress,
                );
        native.set(sprite.pixels);
        // The Ordnance Pack goes over the Boost Pack, which works under it.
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
        small.putImageData(spritePixels, 0, 0);
        // The hilt is drawn for the fitted R5 soldier alone, the body its mount was made for.
        if ('atlas' in state && !isOwn(state.gun)) beltHilt(small, run, state);
      } else {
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
      else if (!state) {
        small.clearRect(0, 0, width, height);
        small.drawImage(image, 0, 0, width, height);
      }
      previous = cell;
    }
    return g && !state ? image : deck;
  };
}

let render: ReturnType<typeof actor> | undefined;
export function playerPicture(run: Run, look: Look, steady: boolean, boostPack: boolean, yaw: number) {
  return (render ??= actor())(run, look, steady, boostPack, yaw);
}

function support({ p, ramps, craters, step }: Run, x = p.x, z = p.z, drill = false) {
  const stage = stageOf(step);
  const yard = stage.outside && stage.play;
  // The drill's floor is level at 0: the wreck's ramps are not under it.
  const deck = yard || drill ? 0 : deckLevel(ramps, p.x, p.z);
  const depth = yard ? depthOf(craters, p.x, p.z) : 0;
  const motion = p.motion;
  const floor = deck - depth;
  const base = (motion?.height ?? deck) - depth * (1 - ease((motion?.height ?? 0) / 0.75));
  const grounded = !motion || motion.kind === 'ground' || motion.kind === 'slide';
  const light = stage.rescue ? 0.033 * ease((1.35 - hypot(x - bay.safe.x, z - bay.safe.z)) / 0.6) : 0;
  const grade = yard && hypot(p.x, p.z + 101) < 1.83 ? 0.125 : 0.016 + light;
  return { base, contact: (grounded ? base : floor) + grade };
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
export function fieldMuzzle(run: Run, camera: Camera, steady = false): Point {
  const { p } = run;
  const f = fieldFrame(run, camera.yaw, steady);
  const pose = soldierPose(f, run, steady);
  if (!pose) return [p.x, p.y, p.z];
  const muzzle =
    'atlas' in pose
      ? bankOf(pose).socket(pose.key, pose.clip, pose.dir, pose.step, pose.index)
      : 'step' in pose
        ? combat.socket(pose.gun, pose.clip, pose.dir, pose.step, pose.index)
        : ('travel' in pose ? pose.travel : travel).socket(pose.gun, pose.clip, pose.dir, pose.index);
  return socketPoint(p, support(run).base, camera.yaw, muzzle);
}

function footprint() {
  const image = canvas(48, 24);
  const pen = image.getContext('2d')!;
  pen.fillStyle = '#090e13';
  for (let i = 0; i < 48; i++)
    for (let j = 0; j < 24; j++) {
      const d = ((i - 23.5) / 24) ** 2 + ((j - 11.5) / 12) ** 2;
      if (d < 1 && d < ((i * 47 + j * 31 + i * j * 5) % 17) / 17) pen.fillRect(i, j, 1, 1);
    }
  return image;
}
let shadow: OffscreenCanvas | undefined;

export function drawPlayer(
  g: G,
  run: Run,
  look: Look,
  steady: boolean,
  boostPack = false,
  aid?: Treatment,
  steel = false,
  drill = false,
) {
  const { x, z } = plantedFeet(run, aid);
  const { base, contact } = support(run, x, z, drill);
  const { yaw } = g.cam;
  const picture = (render ??= actor())(run, look, steady, boostPack, yaw, g, aid, steel);
  const span = 0.47 + 0.06 * ease(base - contact);
  const corner = (s: number, d: number): Point => [
    x + cos(yaw) * s * span - sin(yaw) * d * 0.25,
    contact,
    z + sin(yaw) * s * span + cos(yaw) * d * 0.25,
  ];
  g.tile((shadow ??= footprint()), corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1));
  g.sprite(picture, x, base + (pivot[1] - height + 1) * scale, z, width * scale, height * scale, contact + 0.004);
}
