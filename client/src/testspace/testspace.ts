// The testspace, once its thread has a device: the palette, the ships' index and sheets loaded, the room joined in a
// ship, and the frames begun. Each frame hears the keys, the mouse and the paint panel, plays the room's ticks at the
// rules' tick (the room steps the flight, the player's own drones and their shots, and the page predicts them as it
// does), takes the craft and the shots on to where they are between ticks, eases the camera after the craft, and
// draws: the stars and the dust; each ship's layers at the forge's view nearest its turn off the camera's, held a
// little past the middle of two, the player's own and everyone else's as the room's snapshots show them; the drones,
// the shots and the effects; and the readout over all. Without the forge's renders it says so, and draws the rest.
import { TICK_HZ } from '../../../generated/messages/ts/rules.ts';
import { realClock } from '../../../shared/rooms/clock.ts';
import { loadPalette, rampOf, type Rgb } from '../forge/palette.ts';
import { cellAt, framesOf, readShips, type ShipsIndex, viewAt } from '../forge/ships.ts';
import { loadSheets } from '../forge/shipSheets.ts';
import { FixedStep } from '../game/fixedStep.ts';
import { startFrames } from '../game/frames.ts';
import { PerfMeter } from '../game/perfMeter.ts';
import { sizeCanvas } from '../gpu/canvasSize.ts';
import { FrameGuard } from '../gpu/frameGuard.ts';
import { configureCanvas, watchDevice } from '../gpu/start.ts';
import { dialFor, type RoomThread } from '../net/channels.ts';
import { openShipLink } from '../net/roomLink.ts';
import type { Paint } from '../platform/testspace.ts';
import type { Platform } from '../platform/platform.ts';
import type { Line } from '../platform/words.ts';
import {
  type Craft,
  type Flight,
  readBolts,
  readCraft,
  readDrones,
  readHits,
  readMissiles,
  start,
} from '../rules/flight.ts';
import { craftAhead, flown } from './between.ts';
import { Chase, DISTANCE, viewTurn } from './chase.ts';
import { Controls } from './controls.ts';
import { Flat } from './flat.ts';
import type { SpaceLink } from './link.ts';
import { addSprite, asDrawn, COLOURS, packPaint } from './paint.ts';
import { drawReadout } from './readout.ts';
import { type Showing, shipLayers } from './shipLayers.ts';
import { Shots } from './shots.ts';
import { drawSky, motesOf, starsOf } from './sky.ts';
import { drawSpeedLines, streaksOf } from './speedLines.ts';
import { SpaceDraw, smallFor } from './spaceDraw.ts';

/** Where the dev server serves the forge's ship renders, and the ship the testspace flies. */
const FORGE = '/forge/ships/';
const SHIP = 'vesper';
/** How many of the view's pixels run down it, about: the forge's pixels a metre then fill a screen as a chase
 *  camera's ship does. */
const SMALL_TALL = 270;
const TICK_SECONDS = 1 / TICK_HZ;
/** Degrees nearer another of the forge's views must be before the ship shows it, so past the middle of two by half
 *  that: a turn held near the middle never flickers between them. */
const VIEW_MARGIN = 1.5;

/** The ships' index under `FORGE`, or null where there is none to read: not rendered yet, or broken. */
async function shipsIndex(): Promise<ShipsIndex | null> {
  try {
    const response = await fetch(`${FORGE}ships.json`);
    return response.ok ? readShips(await response.json()) : null;
  } catch (error) {
    console.warn("The ships' index could not be read:", error);
    return null;
  }
}

/** Another's ship as the room shows it: its craft alone, no gun's fire, no jet's first puff. */
const fromAfar = (seconds: number): Showing => ({
  seconds,
  jetSeconds: new Map(),
  jetsOut: new Map(),
  fired: { left: Infinity, right: Infinity },
});

/** Starts the testspace on `device`, drawing into `canvas`, with the page in `platform` and the paint panel in
 *  `link`; the room's link predicts the craft with `flight`, and alone, the room runs on a thread `startRoom` starts.
 *  Done once the first frame is asked for. */
export async function runTestspace(
  device: GPUDevice,
  canvas: OffscreenCanvas,
  platform: Platform,
  startRoom: () => RoomThread,
  link: SpaceLink,
  flight: Flight,
): Promise<void> {
  watchDevice(device, { lost: (why) => platform.deviceLost(why), fault: (error) => platform.fault(error) });
  const context = configureCanvas(device, canvas);
  const format = navigator.gpu.getPreferredCanvasFormat();
  const [palette, index] = await Promise.all([loadPalette(), shipsIndex()]);
  const ship = index?.ships[SHIP] ?? null;
  const sheets =
    index && ship
      ? await loadSheets(device, FORGE, index).catch((error: unknown) => {
          console.warn("The ships' sheets did not load:", error);
          return null;
        })
      : null;
  // The room's own line, while it has one, in place of the testspace's.
  const ownLine: Line | null = sheets ? null : 'noShipRenders';
  platform.say(ownLine);
  const said = { line: (line: Line | null) => platform.say(line ?? ownLine), outdated: () => platform.outdated() };
  const room = openShipLink(dialFor(platform, startRoom, true), flight, said, realClock);
  addEventListener('online', () => room.networkBack());
  const draw = await SpaceDraw.create(device, format, sheets);
  const channels = ship?.channels ?? [];
  let paint: Paint = asDrawn(channels);
  const paintable = {
    channels: channels.map(({ name }) => ({ name, colour: paint.colours[name] ?? null })),
    colours: Object.keys(COLOURS),
  };
  link.said({ kind: 'paintable', paintable });
  const ink = (ramp: string, step: number): Rgb => rampOf(palette, ramp)[step] ?? [0, 0, 0];
  const fading = (ramp: string, steps: readonly number[]) => steps.map((step) => ink(ramp, step));
  const inks = {
    bolt: [ink('ember', 14), ink('ember', 9)] as const,
    beam: [ink('photon', 15), ink('photon', 11)] as const,
    smoke: fading('void', [9, 8, 7, 6, 5, 4]),
  };
  const readoutInks = {
    aim: ink('photon', 12),
    drone: ink('hazard', 11),
    locked: ink('ember', 11),
    lit: ink('photon', 11),
    dim: ink('gunmetal', 4),
  };
  const dust = fading('gunmetal', [10, 9, 8, 7, 6, 5]);
  const [stars, motes, streaks] = [starsOf(palette), motesOf(), streaksOf()];
  const streak = ink('gunmetal', 12);
  // The room's word in place of the start once it comes: until then the craft stands parked where it starts.
  let world = start();
  let craft = readCraft(world);
  let drawn = craft;
  let shown = -1;
  let others: ReadonlyMap<number, Float64Array> = new Map();
  /** The forge's view each other ship shows, by player, held as the player's own is. */
  const othersShown = new Map<number, number>();
  const [elevation, pxPerM] = [index?.elevation ?? 12, index?.pxPerM ?? 10];
  const chase = new Chase(elevation, pxPerM, craft.turn);
  link.said({ kind: 'camera', camera: { distance: DISTANCE, height: elevation } });
  const [controls, steps, shots, flat] = [new Controls(), new FixedStep(), new Shots(), new Flat()];
  let laidOut: Platform['view'] | null = null;
  let last: number | null = null;
  let still = false;
  let flying = 0;

  /** A ship's layers as sprites, laid where the camera sees `seen`, at the forge's view of its turn off the camera's
   *  (`before` the view it showed last), as big as the camera's distance shows it: the view it shows now. One behind
   *  the camera is not drawn. */
  const drawShip = (sprites: number[], seen: Craft, showing: Showing, before: number): number => {
    if (!index || !ship) return before;
    const turn = viewTurn(chase.forgeTurn(), seen.turn);
    const view = viewAt(index.views, turn.yaw, turn.pitch, turn.roll, before, VIEW_MARGIN);
    const middle = chase.seen(seen.place);
    if (middle.depth <= 0) return view;
    const scale = chase.scaleAt(middle.depth) / pxPerM;
    for (const [layer, frame] of shipLayers(seen, showing, (name) => framesOf(ship, name))) {
      const cell = cellAt(ship, layer, frame, view);
      if (cell) addSprite(sprites, cell, middle.x, middle.y, middle.depth, scale, true);
    }
    return view;
  };

  startFrames(
    {
      resize: () => {
        if (platform.view === laidOut) return;
        laidOut = platform.view;
        sizeCanvas(canvas, laidOut, device.limits.maxTextureDimension2D);
      },
      step: (now) => {
        const seconds = last === null ? 0 : Math.min(0.25, (now - last) / 1000);
        last = now;
        flying += seconds;
        if (controls.heard(platform.takeInput(), seconds)) platform.lock(true);
        for (const ask of link.take()) {
          if (ask.kind === 'paint') paint = ask.paint;
          else if (ask.kind === 'camera') chase.place(ask.camera);
          else still = ask.reduced;
        }
        const held = controls.held();
        for (let tick = steps.advance(seconds); tick > 0; tick--) {
          // Only a tick that played an input shows its shots: one replayed on the room's word has shown them already.
          if (!room.tick(held) || !room.predicted) continue;
          world = room.predicted;
          shots.ticked(readCraft(world), readMissiles(world), readHits(world), TICK_SECONDS);
        }
        world = room.predicted ?? world;
        craft = readCraft(world);
        const seen = room.drawn(seconds, steps.share);
        others = seen.others;
        // Carried on from the last tick, and off it by what is left of the room's corrections, eased: none snaps.
        const ahead = craftAhead(craft, steps.share * TICK_SECONDS);
        const { x, y, z } = seen.settle;
        drawn = { ...ahead, place: [ahead.place[0] + x, ahead.place[1] + y, ahead.place[2] + z] };
        for (const player of othersShown.keys()) if (!others.has(player)) othersShown.delete(player);
        const small = smallFor(canvas.width, canvas.height, SMALL_TALL);
        // Reduced motion keeps the camera square behind the craft: it never lags a turn or trails a move, and a boost
        // neither widens the view, nor drops the camera back, nor rushes streaks past.
        chase.follow(
          drawn.place,
          drawn.turn,
          still ? Infinity : seconds,
          small.width,
          small.height,
          still ? 0 : drawn.speed,
        );
      },
      beforeDraw: () => platform.sound.flush(),
      draw: () => {
        const target = context.getCurrentTexture();
        const small = smallFor(target.width, target.height, SMALL_TALL);
        const sprites: number[] = [];
        const since = steps.share * TICK_SECONDS;
        const [missiles, drones] = [readMissiles(world).map((one) => flown(one, since)), readDrones(world)];
        const bolts = readBolts(world).map((bolt) => flown(bolt, since));
        drawSky(flat, chase, stars, motes, drawn.place, drawn.velocity, dust);
        const ahead = chase.toward(drawn.velocity);
        const from = ahead.depth > 0 ? ahead : chase.seen(drawn.place);
        drawSpeedLines(flat, streaks, small, from, chase.widened, flying, streak);
        shown = drawShip(sprites, drawn, shots.showing(since), shown);
        for (const [player, other] of others) {
          othersShown.set(player, drawShip(sprites, readCraft(other), fromAfar(flying), othersShown.get(player) ?? -1));
        }
        shots.draw(flat, sprites, chase, index, { craft: drawn, bolts, missiles, drones }, inks);
        drawReadout(flat, chase, small, drawn, drones, missiles, readoutInks);
        const depth = index?.depth ?? { base: 0, scale: 1 };
        const encoder = device.createCommandEncoder();
        draw.draw(encoder, target, {
          small,
          paint: packPaint(palette, channels, paint, small, depth),
          flat,
          sprites: new Float32Array(sprites),
        });
        device.queue.submit([encoder.finish()]);
      },
    },
    device.queue,
    new FrameGuard((error) => platform.fault(error)),
    // `?perf` times each frame's work on the processor; the GPU's own time is the game page's alone.
    platform.perfShown ? new PerfMeter((perf) => platform.showPerf(perf)) : null,
    requestAnimationFrame,
  );
}
