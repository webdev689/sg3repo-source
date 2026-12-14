// The testground, once its thread has a device: the forge's index and the palette loaded, the course and the figure
// set up, the room joined (alone, or online as the page's address says), and the frames begun. Each frame hears the
// keys and the panel, plays the room's ticks, the figure moved by the walker's body the room's link predicts, and
// draws the sky, the field and the blocks, everyone else in the room, then the figure: a card standing in the world in
// third person, or the first person's hands over the view; the swings' arcs and the shots over the world under the
// hands, and the crosshair and the sights' marks over all. Without the forge's renders it says so, and draws the
// course alone.
import { realClock } from '../../../shared/rooms/clock.ts';
import { CardDraw, CardSlot } from '../forge/cardDraw.ts';
import { layersOf, mirroredLayers, OUTFIT_LAYERS, RIFLE, stripsOf } from '../forge/figure.ts';
import {
  type Cell,
  draws,
  everyStrip,
  FIRST_PERSON,
  type ForgeIndex,
  framesOf,
  layerCell,
  movesOf,
  muzzleOf,
  readIndex,
} from '../forge/looks.ts';
import { loadPalette, rampOf } from '../forge/palette.ts';
import { ForgeStore, stripBytes } from '../forge/store.ts';
import { type Places, StripFetcher, twinOf } from '../forge/stripFetcher.ts';
import { StripStore } from '../forge/strips.ts';
import { PIXELS_PER_METRE, viewOf } from '../forge/views.ts';
import { FixedStep } from '../game/fixedStep.ts';
import { startFrames } from '../game/frames.ts';
import { PerfMeter } from '../game/perfMeter.ts';
import { sizeCanvas } from '../gpu/canvasSize.ts';
import { FrameGuard } from '../gpu/frameGuard.ts';
import { configureCanvas, watchDevice } from '../gpu/start.ts';
import { dialFor, type RoomThread } from '../net/channels.ts';
import { openRoomLink } from '../net/roomLink.ts';
import type { View } from '../platform/messages.ts';
import type { Platform } from '../platform/platform.ts';
import type { Line } from '../platform/words.ts';
import type { Skin } from '../platform/testground.ts';
import { type Body, type Place, placeOf, standingAt, type Walker } from '../rules/walker.ts';
import { elementPulse } from './blade.ts';
import { Camera, type Seen, type Vec3 } from './camera.ts';
import { Controls } from './controls.ts';
import { COURSE, FIELD, START, START_FACING } from './course.ts';
import { counterOn } from './counter.ts';
import { crosshairMarks, crosshairOf, type Drawn, sightMarks } from './crosshair.ts';
import { Effects, inksOf, STOPS } from './effects.ts';
import { EffectsDraw } from './effectsDraw.ts';
import { KeptCard } from './figureCard.ts';
import { FP_MOVES, type FpPicture, fpPictures, FpMotion } from './firstPerson.ts';
import { DESIGN_HEIGHT, DESIGN_WIDTH, swayed } from './fpMotion.ts';
import type { TestLink } from './link.ts';
import { figureMuzzle, screenMuzzle } from './muzzles.ts';
import { Others } from './others.ts';
import { OverlayDraw } from './overlayDraw.ts';
import { Player } from './player.ts';
import { packScene, SceneDraw } from './scene.ts';
import { punchWay } from './shotKick.ts';
import { wornText } from './worn.ts';

/** Where the dev server serves the forge's renders, first person's in their own folder. */
const FORGE = '/forge/';

/** The forge's index under `root`, or null where there is none to read: not rendered yet, or broken. */
async function indexOf(store: ForgeStore | null, name: string): Promise<ForgeIndex | null> {
  try {
    const json = await store?.table(name);
    return json ? readIndex(json) : null;
  } catch (error) {
    console.warn(`The forge's index ${name} could not be read:`, error);
    return null;
  }
}

/** Starts the testground on `device`, drawing into `canvas`, with the page in `platform` and the panel in `link`; the
 *  room's link predicts the figure's body with `walker`, and alone, the room runs on a thread `startRoom` starts. Done
 *  once the first frame is asked for. */
export async function runTestground(
  device: GPUDevice,
  canvas: OffscreenCanvas,
  platform: Platform,
  startRoom: () => RoomThread,
  link: TestLink,
  walker: Walker,
): Promise<void> {
  watchDevice(device, { lost: (why) => platform.deviceLost(why), fault: (error) => platform.fault(error) });
  const context = configureCanvas(device, canvas);
  const format = navigator.gpu.getPreferredCanvasFormat();
  const store = await ForgeStore.open(FORGE).catch((error: unknown) => {
    console.warn("The forge's renders could not be opened:", error);
    return null;
  });
  const [palette, index, firstIndex] = await Promise.all([
    loadPalette(),
    indexOf(store, 'looks'),
    indexOf(store, FIRST_PERSON),
  ]);
  const scene = await SceneDraw.create(device, format, COURSE, FIELD);
  const cards = await CardDraw.create(device, format, 'depth32float', scene.buffer, palette, STOPS.shot[0]);
  const inks = inksOf(palette);
  const [marks, overlay] = await Promise.all([
    EffectsDraw.create(device, format, 'depth32float', scene.buffer, inks.arc),
    OverlayDraw.create(device, format, 'depth32float'),
  ]);
  const effects = new Effects();
  // The room's own line, while it has one, in place of the testground's.
  const ownLine: Line | null = index ? null : 'noRenders';
  platform.say(ownLine);
  const said = { line: (line: Line | null) => platform.say(line ?? ownLine), outdated: () => platform.outdated() };
  const room = openRoomLink(dialFor(platform, startRoom), walker, said, realClock);
  addEventListener('online', () => room.networkBack());
  const fetcher = new StripFetcher(stripBytes, (bytes, type) => Promise.resolve(new Blob([bytes], { type })));
  const placesOf = (paths: readonly string[]): Places =>
    Object.fromEntries(paths.map((path) => [path, store?.where(path) ?? null]));
  const strips = new StripStore(device, (path) => fetcher.strip(path, placesOf([path, twinOf(path)])));
  if (firstIndex) fetcher.fetchAhead(placesOf(everyStrip(firstIndex, FIRST_PERSON)));
  // The dress fetched ahead last: a new one, or another weapon in hand, fetches its moves ahead of need.
  let fetchedFor = '';
  const frames = (body: string, move: string) => (index ? framesOf(index, body, move) : 0);
  const player = new Player(standingAt(...START, START_FACING), frames);
  // The rifle's shot runs as many frames as the first person's picture of it has.
  player.rifle.frames = (firstIndex && framesOf(firstIndex, FIRST_PERSON, FP_MOVES.rifleShot)) || player.rifle.frames;
  const controls = new Controls(START_FACING);
  const [camera, steps, motion] = [new Camera(), new FixedStep(), new FpMotion()];
  const [worldSlot, smearSlot, worldCard] = [new CardSlot(cards), new CardSlot(cards), new KeptCard()];
  const others = new Others(cards);
  let othersAt: ReadonlyMap<number, Body> = new Map();
  // Where the figure is drawn: between the room's last two ticks, a correction eased, the camera with it.
  let ownAt: Place | null = null;
  const screens = [0, 1].map(() => ({ slot: new CardSlot(cards), kept: new KeptCard() }));
  let size: View = platform.view;
  let laidOut: View | null = null;
  let last: number | null = null;
  let seconds = 0;
  let clock = 0;
  // Third person's aiming view held while the panel places it, as No Shores' test ground holds it.
  let aimHeld = false;
  let told = { moves: '', shown: '' };

  /** Tells the panel what the figure is, and every move its body has, where either changed. */
  const tell = () => {
    const moves = index ? movesOf(index, player.dress.body) : [];
    const said = { moves: moves.join(), shown: JSON.stringify(player.shown) };
    if (said.moves !== told.moves) link.said({ kind: 'moves', moves });
    if (said.shown !== told.shown) link.said({ kind: 'shown', shown: player.shown });
    told = said;
  };

  const skinOf = (skin: Skin = player.dress.skin) => ({ from: rampOf(palette, 'skin_mid'), to: rampOf(palette, skin) });

  /** The figure standing in the world, seen from `seen`'s eye, driven into its blow by the lunge, over the smear its
   *  own swing leaves; answers where its feet are drawn, which way it faces and whether it is drawn mirrored, and
   *  where its muzzle is this frame. */
  const drawFigure = (pass: GPURenderPassEncoder, seen: Seen) => {
    const { x, y, z } = ownAt ?? player.walked;
    const facing = player.facing(controls.yaw);
    const lunge = effects.lunge(player);
    const feet: Vec3 = [x + Math.sin(facing) * lunge.ahead, y - Math.cos(facing) * lunge.ahead, z - lunge.down];
    const { view, mirrored } = viewOf(facing, feet[0], feet[1], seen.eye[0], seen.eye[1]);
    const drawn = { feet, facing, mirrored, muzzle: null as Vec3 | null };
    if (!index) return drawn;
    const ready = player.arms.ready;
    const dress = JSON.stringify({ ...player.figure, carried: null, ready });
    if (dress !== fetchedFor) {
      fetchedFor = dress;
      fetcher.fetchAhead(placesOf(stripsOf(player.figure, index, ready === 'none' ? '' : `${ready}_`)));
    }
    const { move, frame } = player.move;
    const body = player.dress.body;
    const stacked = layersOf(player.figure, move, index);
    const layers = mirrored ? mirroredLayers(stacked, move, index, body) : stacked;
    const job = worldCard.now(index, strips, { body, layers, move, frame, view, mirrored }, skinOf());
    const eye = [seen.eye[0], seen.eye[1]] as const;
    const away = Math.hypot(feet[0] - eye[0], feet[1] - eye[1]) || 1;
    const right = [-(feet[1] - eye[1]) / away, (feet[0] - eye[0]) / away] as const;
    const smear = job && effects.smear(player, mirrored, facing, right);
    if (job && smear) {
      const behind: Vec3 = [
        feet[0] + (right[0] * smear) / PIXELS_PER_METRE,
        feet[1] + (right[1] * smear) / PIXELS_PER_METRE,
        feet[2],
      ];
      smearSlot.drawn(pass, job, { kind: 'world', feet: behind, eye, smear: inks.smear });
    }
    if (job) worldSlot.drawn(pass, job, { kind: 'world', feet, eye }, effects.lit);
    // The muzzle is read from the card drawn, which keeps the last while a new move's strips load.
    const shown = worldCard.shown;
    const point = shown && muzzleOf(index, body, shown.move, shown.view, shown.frame);
    const root = shown && index.bodies[body]?.moves[shown.move]?.root;
    if (point && root) drawn.muzzle = figureMuzzle(feet, eye, root, point, shown.mirrored);
    return drawn;
  };

  /** The first person's pictures as they stand over the view this frame, to draw once the world's effects are, and
   *  the rifle's picture among them: its move, frame and where its design screen stands (design pixels). */
  const laidHands = () => {
    const laid: { readonly draw: (pass: GPURenderPassEncoder) => void }[] = [];
    let rifle: { readonly move: string; readonly frame: number; readonly at: readonly [number, number] } | null = null;
    if (!firstIndex) return { laid, rifle };
    const body = FIRST_PERSON;
    const drawn = (layer: string, move: string) => draws(firstIndex, body, layer, move);
    const state = player.firstPersonState(motion.carry.dip - motion.rise, motion.carry.carried, drawn);
    for (const [slot, picture] of fpPictures(state).entries()) {
      const screen = screens[slot];
      if (!screen) continue;
      const layers = handLayers(picture).filter((layer) => drawn(layer, picture.move));
      const { move, frame, flip } = picture;
      const job = screen.kept.now(firstIndex, strips, { body, layers, move, frame, view: 0, mirrored: flip }, skinOf());
      if (!job) continue;
      // A cell's root lies on the screen's top left corner, mirrored across the screen for the left hand. The box
      // reaches to that corner, so the sway keeps the move's own cell's edges out of sight.
      const placed = ({ cell, root }: Cell) => ({
        x: (flip ? DESIGN_WIDTH + root[0] - cell[0] : -root[0]) + picture.across,
        y: picture.down + motion.drop - root[1],
        width: cell[0],
        height: cell[1],
      });
      const own = layerCell(firstIndex, body, layers[0] ?? 'body', move) ?? job.box;
      const [punchX, punchY] = picture.weapon === RIFLE.held ? punchOf(picture) : [0, 0];
      const lifted = picture.weapon === RIFLE.held ? motion.rise : 0;
      const [ownX, ownY] = picture.sways ? swayed(placed(own), motion.swayed, lifted) : [0, 0];
      const [swayX, swayY] = [ownX + punchX, ownY + punchY];
      const box = placed(job.box);
      // The marks are read from the picture drawn, which keeps the last while a new move's strips load.
      const shown = screen.kept.shown;
      // The frame the card shows, held to the move's own, which the marks are read from.
      if (picture.weapon === RIFLE.held && !flip && shown)
        rifle = {
          move: shown.move,
          frame: job.frame,
          at: [picture.across + swayX, picture.down + motion.drop + swayY],
        };
      const corner = [box.x + swayX, box.y + swayY] as const;
      const design = [DESIGN_WIDTH, DESIGN_HEIGHT] as const;
      const place = { kind: 'screen', at: corner, design } as const;
      // Lit as it is drawn, after the shot due this frame has left.
      laid.push({ draw: (pass) => screen.slot.drawn(pass, job, { ...place, ...cutOf(rifle) }, effects.lit) });
    }
    return { laid, rifle };
  };

  /** What is cut out of the first person's pictures: inside the optic's lens, where the rifle's picture `rifle` holds
   *  it, only the view through it shows, never the rail or a hand. */
  const cutOf = (rifle: { readonly move: string; readonly frame: number; readonly at: readonly number[] } | null) => {
    const lens = rifle && player.sight === 'optic' && firstIndex?.bodies[FIRST_PERSON]?.moves[rifle.move]?.lens;
    const [across, down, radius] = (lens && lens[rifle.frame]) || [];
    if (!rifle || across === undefined || down === undefined || radius === undefined) return {};
    return { cut: [across + (rifle.at[0] ?? 0), down + (rifle.at[1] ?? 0), radius, radius] as const };
  };

  /** The rifle's punch back this frame, whole design pixels along the line from the view's middle out through the
   *  muzzle of `picture`. */
  const punchOf = (picture: FpPicture) => {
    const mark = firstIndex && muzzleOf(firstIndex, FIRST_PERSON, picture.move, 0, picture.frame);
    const muzzle = mark ? ([mark[0] + picture.across, mark[1] + picture.down] as const) : null;
    return motion.punched(punchWay(muzzle, [DESIGN_WIDTH / 2, DESIGN_HEIGHT / 2]));
  };

  /** The layers a first-person picture stacks: the bare arm, the outfit's sleeve and glove where worn, the weapon
   *  and, on the rifle, the sight fitted to it. */
  const handLayers = (picture: FpPicture) => {
    const worn = OUTFIT_LAYERS[player.dress.outfit];
    return [
      'body',
      ...(worn ? [worn.outfit] : []),
      ...(picture.weapon ? [picture.weapon] : []),
      ...(picture.weapon === RIFLE.held ? [`sight_${player.sight}`] : []),
    ];
  };

  /** The crosshair, the rifle's counter on its glass, and at the sights the fitted sight's marks, where the rifle's
   *  picture `rifle` holds them, on a canvas `width` by `height`, `unit` canvas pixels a CSS pixel. */
  const overlayMarks = (rifle: ReturnType<typeof laidHands>['rifle'], sights: boolean, unit: number): Drawn[] => {
    const { width, height } = size;
    const raised = player.firstPerson && player.aim.raised > 0;
    const look = crosshairOf(player.arms.ready, sights, raised, player.rifle.reloading);
    const shown = look ? crosshairMarks(look, [width / 2, height / 2], inks.overlay, unit, effects.bloom) : [];
    const marked = rifle && firstIndex?.bodies[FIRST_PERSON]?.moves[rifle.move];
    if (!rifle || !marked) return shown;
    const [across, down] = [width / DESIGN_WIDTH, height / DESIGN_HEIGHT];
    const onCanvas = (point: readonly number[]) =>
      [((point[0] ?? 0) + rifle.at[0]) * across, ((point[1] ?? 0) + rifle.at[1]) * down] as const;
    const counter = counterOn(marked, rifle.frame, onCanvas, player.rifle.rounds, inks.overlay.counter);
    const aim = marked.aim?.[rifle.frame];
    if (!aim) return [...shown, ...counter];
    const window = marked.window?.[rifle.frame];
    const lens = marked.lens?.[rifle.frame];
    const sight = {
      sight: player.sight,
      aim: onCanvas(aim),
      ...(window && { window: [...onCanvas(window), window[2] * across, window[3] * down] as const }),
      ...(lens && { lens: [...onCanvas(lens), lens[2] * across, lens[2] * down] as const }),
    };
    return [...shown, ...counter, ...sightMarks(sight, inks.overlay, unit, Math.min(across, down))];
  };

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
        for (const ask of link.take()) {
          if (ask.kind === 'feel') effects.feel = ask.feel;
          else if (ask.kind === 'aim') [camera.place, aimHeld] = [ask.place, ask.held];
          else if (ask.kind === 'motion') effects.still = ask.reduced;
          else player.asked(ask);
        }
        room.dress = wornText(player);
        player.keyed(controls);
        camera.firstPerson = player.firstPerson;
        camera.scrolled(controls.wheelNotches);
        for (let ticks = steps.advance(seconds); ticks > 0; ticks--) {
          room.tick(controls.held());
          player.moved(room.predicted);
        }
        const drawn = room.drawn(seconds, steps.share);
        [othersAt, ownAt] = [drawn.others, drawn.own && placeOf(drawn.own)];
        player.step(seconds, controls);
        if (player.pulledTrigger) motion.kicked(effects.feel);
        effects.stepped(seconds, player);
        clock += seconds;
        // The blade's edge pulses, but holds still where the player asked for less motion.
        cards.pulse = effects.still ? 0 : elementPulse(clock);
        const { pose, speed } = player.walked;
        const walk = { stride: player.stride, moving: speed > 0.05, running: pose === 'run' };
        const look = { yaw: controls.yaw, pitch: controls.pitch };
        motion.step(seconds, look, walk, player.rifle.reloading === null, player.aim.steadiness);
        tell();
      },
      beforeDraw: () => platform.sound.flush(),
      draw: () => {
        const target = context.getCurrentTexture();
        const aspect = size.width / Math.max(1, size.height);
        const { eye } = player.walked;
        const { x, y, z } = ownAt ?? player.walked;
        const rifleOut = player.arms.ready === 'rifle';
        // A crosshair shows the rifle's shape: out in first person, aimed in third, or the aim's view held to place it.
        const sights = (rifleOut && (player.firstPerson || player.aim.holding)) || aimHeld;
        const aimed = { third: aimHeld ? 1 : player.aim.third, firstZoom: player.aim.firstZoom(player.sight) };
        const kick = effects.viewKick(player, sights);
        const head: Vec3 = [x, y, z + eye];
        const seen = camera.seen(head, controls.yaw, controls.pitch, aspect, COURSE, seconds, aimed, kick);
        const encoder = device.createCommandEncoder();
        const pass = scene.begin(encoder, target, packScene(seen, aspect, palette));
        if (index) {
          const eye = [seen.eye[0], seen.eye[1]] as const;
          others.draw(pass, othersAt, room.dresses, seconds, {
            index,
            strips,
            carried: player.figure.carried,
            skinOf,
            eye,
            lit: effects.lit,
          });
        }
        const hands = player.firstPerson ? laidHands() : null;
        const figure = player.firstPerson ? null : drawFigure(pass, seen);
        const screenPoint = hands?.rifle && muzzleOf(firstIndex!, FIRST_PERSON, hands.rifle.move, 0, hands.rifle.frame);
        const muzzle =
          hands?.rifle && screenPoint
            ? screenMuzzle(seen, aspect, [screenPoint[0] + hands.rifle.at[0], screenPoint[1] + hands.rifle.at[1]])
            : (figure?.muzzle ?? null);
        effects.fire(rifleOut ? muzzle : null, seen, COURSE);
        const feet = figure?.feet ?? [x, y, z];
        const meshes = effects.meshes(
          seconds,
          seen,
          player,
          feet,
          figure?.mirrored ?? false,
          figure?.facing ?? 0,
          inks.shots,
        );
        marks.draw(pass, meshes.arcs, meshes.marks);
        for (const hand of hands?.laid ?? []) hand.draw(pass);
        overlay.draw(pass, overlayMarks(hands?.rifle ?? null, sights, size.ratio), size.width, size.height);
        pass.end();
        device.queue.submit([encoder.finish()]);
        strips.nextFrame();
      },
    },
    device.queue,
    new FrameGuard((error) => platform.fault(error)),
    // `?perf` times each frame's work on the processor; the GPU's own time is the game page's alone.
    platform.perfShown ? new PerfMeter((perf) => platform.showPerf({ ...perf, link: room.measured })) : null,
    requestAnimationFrame,
  );
}
