// The testground, once its thread has a device: the forge's index and the palette loaded, the course and the figure
// set up, and the frames begun. Each frame hears the keys and the panel, steps the walker at the rules' tick, and
// draws the sky, the field and the blocks, then the figure: a card standing in the world in third person, or the
// first person's hands over the view. Without the forge's renders it says so, and draws the course alone.
import { CardDraw, CardSlot } from '../forge/cardDraw.ts';
import { layersOf, mirroredLayers, OUTFIT } from '../forge/figure.ts';
import { draws, type ForgeIndex, framesOf, layerCell, movesOf, readIndex } from '../forge/looks.ts';
import { type Palette, rampOf, readPalette } from '../forge/palette.ts';
import { StripStore } from '../forge/strips.ts';
import { viewOf } from '../forge/views.ts';
import { FixedStep } from '../game/fixedStep.ts';
import { startFrames } from '../game/frames.ts';
import { sizeCanvas } from '../gpu/canvasSize.ts';
import { FrameGuard } from '../gpu/frameGuard.ts';
import { configureCanvas, watchDevice } from '../gpu/start.ts';
import type { View } from '../platform/messages.ts';
import type { Platform } from '../platform/platform.ts';
import { Camera, type Seen } from './camera.ts';
import { Controls } from './controls.ts';
import { COURSE, FIELD, START, START_FACING } from './course.ts';
import { KeptCard } from './figureCard.ts';
import { type FpPicture, fpPictures, FpMotion } from './firstPerson.ts';
import { DESIGN_HEIGHT, DESIGN_WIDTH, swayed } from './fpMotion.ts';
import type { TestLink } from './link.ts';
import { Player } from './player.ts';
import { packScene, SceneDraw } from './scene.ts';
import type { MakeWalker } from './walking.ts';

/** Where the dev server serves the forge's renders, and its first person's. */
const FORGE = '/forge/';
const FIRST_PERSON = '/forge/fp/';

/** The forge's index under `root`, or null where there is none to read: not rendered yet, or broken. */
async function indexAt(root: string): Promise<ForgeIndex | null> {
  try {
    const response = await fetch(`${root}looks.json`);
    return response.ok ? readIndex(await response.json()) : null;
  } catch (error) {
    console.warn(`The forge's index at ${root} could not be read:`, error);
    return null;
  }
}

async function paletteOf(): Promise<Palette> {
  const response = await fetch(new URL('../../../shared/palette.json', import.meta.url));
  return readPalette(await response.json());
}

/** Starts the testground on `device`, drawing into `canvas`, with the page in `platform` and the panel in `link`; the
 *  figure is moved by a walker `makeWalker` makes. Done once the first frame is asked for. */
export async function runTestground(
  device: GPUDevice,
  canvas: OffscreenCanvas,
  platform: Platform,
  link: TestLink,
  makeWalker: MakeWalker,
): Promise<void> {
  watchDevice(device, { lost: (why) => platform.deviceLost(why), fault: (error) => platform.fault(error) });
  const context = configureCanvas(device, canvas);
  const format = navigator.gpu.getPreferredCanvasFormat();
  const [palette, index, firstIndex] = await Promise.all([paletteOf(), indexAt(FORGE), indexAt(FIRST_PERSON)]);
  const scene = await SceneDraw.create(device, format, COURSE, FIELD);
  const cards = await CardDraw.create(device, format, 'depth32float', scene.buffer);
  if (!index) platform.say('noRenders');
  const [strips, firstStrips] = [new StripStore(device, FORGE), new StripStore(device, FIRST_PERSON)];
  const frames = (body: string, move: string) => (index ? framesOf(index, body, move) : 0);
  const walker = makeWalker(START, START_FACING, COURSE);
  const player = new Player(walker, walker.step(STILL), frames);
  const controls = new Controls(START_FACING);
  const [camera, steps, motion] = [new Camera(), new FixedStep(), new FpMotion()];
  const [worldSlot, worldCard] = [new CardSlot(cards), new KeptCard()];
  const screens = [0, 1].map(() => ({ slot: new CardSlot(cards), kept: new KeptCard() }));
  let size: View = platform.view;
  let laidOut: View | null = null;
  let last: number | null = null;
  let seconds = 0;
  let told = { moves: '', shown: '' };

  /** Tells the panel what the figure is, and every move its body has, where either changed. */
  const tell = () => {
    const moves = index ? movesOf(index, player.dress.body) : [];
    const said = { moves: moves.join(), shown: JSON.stringify(player.shown) };
    if (said.moves !== told.moves) link.said({ kind: 'moves', moves });
    if (said.shown !== told.shown) link.said({ kind: 'shown', shown: player.shown });
    told = said;
  };

  const skinOf = () => ({ from: rampOf(palette, 'skin_mid'), to: rampOf(palette, player.dress.skin) });

  /** The figure standing in the world, seen from `seen`'s eye. */
  const drawFigure = (pass: GPURenderPassEncoder, seen: Seen) => {
    if (!index) return;
    const { x, y, z } = player.walked;
    const { move, frame } = player.move;
    const { view, mirrored } = viewOf(player.facing(controls.yaw), x, y, seen.eye[0], seen.eye[1]);
    const body = player.dress.body;
    const stacked = layersOf(player.figure, move, index);
    const layers = mirrored ? mirroredLayers(stacked, move, index, body) : stacked;
    const job = worldCard.now(index, strips, { body, layers, move, frame, view, mirrored }, skinOf());
    if (job) worldSlot.drawn(pass, job, { kind: 'world', feet: [x, y, z], eye: [seen.eye[0], seen.eye[1]] });
  };

  /** The first person's pictures over the view. */
  const drawHands = (pass: GPURenderPassEncoder) => {
    if (!firstIndex) return;
    const body = player.dress.body;
    const drawn = (layer: string, move: string) => draws(firstIndex, body, layer, move);
    const state = player.firstPersonState(motion.carry.dip - motion.rise, motion.carry.carried, drawn);
    fpPictures(state).forEach((picture, slot) => {
      const screen = screens[slot];
      if (!screen) return;
      const layers = handLayers(picture).filter((layer) => drawn(layer, picture.move));
      const { move, frame, flip } = picture;
      const job = screen.kept.now(
        firstIndex,
        firstStrips,
        { body, layers, move, frame, view: 0, mirrored: flip },
        skinOf(),
      );
      if (!job) return;
      const own = layerCell(firstIndex, body, layers[0] ?? 'body', picture.move);
      const [width, height] = own?.cell ?? [0, 0];
      const corner = own ? [-own.root[0], -own.root[1]] : [0, 0];
      const quadX = picture.flip ? DESIGN_WIDTH - (corner[0] ?? 0) - width : (corner[0] ?? 0);
      const quad = { x: quadX + picture.across, y: (corner[1] ?? 0) + picture.down + motion.drop, width, height };
      const [swayX, swayY] = picture.sways ? swayed(quad, motion.swayed) : [0, 0];
      const left = picture.flip ? DESIGN_WIDTH - job.box.cell[0] : 0;
      const place = [left + picture.across + swayX, picture.down + motion.drop + swayY] as const;
      screen.slot.drawn(pass, job, { kind: 'screen', at: place, design: [DESIGN_WIDTH, DESIGN_HEIGHT] });
    });
  };

  /** The layers a first-person picture stacks: the bare arm, the outfit's sleeve and glove where worn, the weapon. */
  const handLayers = (picture: FpPicture) => [
    'body',
    ...(player.dress.outfit ? [OUTFIT] : []),
    ...(picture.weapon ? [picture.weapon] : []),
  ];

  startFrames(
    {
      resize: () => {
        if (platform.view === laidOut) return;
        laidOut = platform.view;
        size = sizeCanvas(canvas, laidOut, device.limits.maxTextureDimension2D);
      },
      step: (now) => {
        seconds = last === null ? 0 : Math.min(0.25, (now - last) / 1000);
        last = now;
        if (controls.heard(platform.takeInput(), seconds)) platform.lock(true);
        for (const ask of link.take()) player.asked(ask);
        player.keyed(controls);
        camera.firstPerson = player.firstPerson;
        camera.scrolled(controls.wheelNotches);
        player.step(seconds, steps.advance(seconds), controls.steer(), controls);
        if (player.shotLeft) motion.kicked();
        const { pose, speed } = player.walked;
        const walk = { stride: player.stride, moving: speed > 0.05, running: pose === 'running' };
        motion.step(seconds, { yaw: controls.yaw, pitch: controls.pitch }, walk, player.rifle.reloading === null);
        tell();
      },
      beforeDraw: () => platform.sound.flush(),
      draw: () => {
        const target = context.getCurrentTexture();
        const aspect = size.width / Math.max(1, size.height);
        const { x, y, z, eye } = player.walked;
        const seen = camera.seen([x, y, z + eye], controls.yaw, controls.pitch, aspect, COURSE, seconds);
        const encoder = device.createCommandEncoder();
        const pass = scene.begin(encoder, target, packScene(seen, aspect, palette));
        if (player.firstPerson) drawHands(pass);
        else drawFigure(pass, seen);
        pass.end();
        device.queue.submit([encoder.finish()]);
        strips.nextFrame();
        firstStrips.nextFrame();
      },
    },
    device.queue,
    new FrameGuard((error) => platform.fault(error)),
    null,
    requestAnimationFrame,
  );
}

/** Nothing held: the walker's first step stands the figure where it starts. */
const STILL = { forward: 0, sideways: 0, yaw: START_FACING, run: false, crouch: false, jump: false } as const;
