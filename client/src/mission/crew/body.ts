// The mission billboard uses a 48×64 window around Commander v5's foot pivot. Preserve one source
// texel per pixel and reserve the full 96×80 surface for the officer's deck performance.
import { embroideryOf } from '../../platform/uniformIdentity.ts';
import { rig } from './atlas.ts';
import { style, type Config } from './look.ts';
import { facing, height, width, pivot, wardrobe, type Clip, type Pose } from './native.ts';
import { canvas } from './pen.ts';
import { recovery } from './recovery.ts';
import { character } from './uniform.ts';

/** A single actor. Keep only its current outfit and frame across menu edits. */
export function actor() {
  const cell = canvas(width, height),
    pen = cell.getContext('2d')!;
  const image = pen.createImageData(width, height);
  let render: ReturnType<typeof character>;
  let previous = '';
  return (
    config: Config,
    clip: Clip,
    frame: number,
    facing: number,
    pose?: Pose,
    speech?: boolean,
    mark = embroideryOf(config),
  ) => {
    const uniform = wardrobe(style(config));
    const key = JSON.stringify([uniform, mark]);
    if (key !== previous) {
      render = character(rig, uniform, mark);
      previous = key;
    }
    const source = render(clip, frame, facing, pose, speech);
    image.data.set(new Uint8Array(source.buffer));
    pen.putImageData(image, 0, 0);
    return cell;
  };
}

/** The deck's own figure, drawn first when somebody is on the deck. */
function stand() {
  const figure = canvas(48, 64),
    paper = figure.getContext('2d')!;
  paper.imageSmoothingEnabled = false;
  return { player: actor(), figure, paper };
}
let stood: ReturnType<typeof stand> | undefined;
let held = '';
export function body(config: Config, time = 0, action = 'idle') {
  const { player, figure, paper } = (stood ??= stand());
  const rises = action === 'rise',
    frame = rises ? Math.floor(Math.max(0, time) * 16) : 0;
  const direction = rises ? 0 : facing;
  const key = JSON.stringify([config, rises, frame, direction, embroideryOf(config)]);
  if (key === held) return figure;
  const pose = rises ? recovery(rig.bones.idle[0]![0]!, frame / 16) : undefined;
  const cell = player(config, 'idle', 0, direction, pose);
  paper.clearRect(0, 0, 48, 64);
  paper.drawImage(cell, pivot[0] - 24, pivot[1] - 64, 48, 64, 0, 0, 48, 64);
  held = key;
  return figure;
}
