// The testspace, once its thread has a device: the palette, the ships' index and sheets loaded, the flight started
// with the craft parked short of the drones, and the frames begun. Each frame hears the keys, the mouse and the paint
// panel, steps the flight at the rules' tick, takes the craft and the shots on to where they are between ticks, eases
// the camera after the craft, and draws: the stars and the dust; the ship's layers at the forge's view nearest its
// turn off the camera's, held a little past the middle of two; the drones, the shots and the effects; and the readout
// over all. Without the forge's renders it says so, and draws the rest.
import { TICK_HZ } from '../../../generated/messages/ts/layout.ts';
import { loadPalette, rampOf, type Rgb } from '../forge/palette.ts';
import { cellAt, framesOf, readShips, type ShipsIndex, viewAt } from '../forge/ships.ts';
import { loadSheets } from '../forge/shipSheets.ts';
import { FixedStep } from '../game/fixedStep.ts';
import { startFrames } from '../game/frames.ts';
import { PerfMeter } from '../game/perfMeter.ts';
import { sizeCanvas } from '../gpu/canvasSize.ts';
import { FrameGuard } from '../gpu/frameGuard.ts';
import { configureCanvas, watchDevice } from '../gpu/start.ts';
import type { Paint } from '../platform/testspace.ts';
import type { Platform } from '../platform/platform.ts';
import { type Flight, readBolts, readCraft, readDrones, readHits, readMissiles, start } from '../rules/flight.ts';
import { craftAhead, flown } from './between.ts';
import { Chase, DISTANCE, viewTurn } from './chase.ts';
import { Controls } from './controls.ts';
import { Flat } from './flat.ts';
import type { SpaceLink } from './link.ts';
import { addSprite, asDrawn, COLOURS, packPaint } from './paint.ts';
import { drawReadout } from './readout.ts';
import { shipLayers } from './shipLayers.ts';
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

/** Starts the testspace on `device`, drawing into `canvas`, with the page in `platform`, the paint panel in `link`
 *  and the craft flown by `flight`. Done once the first frame is asked for. */
export async function runTestspace(
  device: GPUDevice,
  canvas: OffscreenCanvas,
  platform: Platform,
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
  if (!sheets) platform.say('noShipRenders');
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
  let world = start();
  let craft = readCraft(world);
  let drawn = craft;
  let shown = -1;
  const [elevation, pxPerM] = [index?.elevation ?? 12, index?.pxPerM ?? 10];
  const chase = new Chase(elevation, pxPerM, craft.turn);
  link.said({ kind: 'camera', camera: { distance: DISTANCE, height: elevation } });
  const [controls, steps, shots, flat] = [new Controls(), new FixedStep(), new Shots(), new Flat()];
  let laidOut: Platform['view'] | null = null;
  let last: number | null = null;
  let still = false;
  let flying = 0;

  /** The ship's layers as sprites, laid where the camera sees the craft, at the forge's view of its turn off the
   *  camera's, as big as the camera's distance shows it. */
  const drawShip = (sprites: number[]) => {
    if (!index || !ship) return;
    const turn = viewTurn(chase.forgeTurn(), drawn.turn);
    shown = viewAt(index.views, turn.yaw, turn.pitch, turn.roll, shown, VIEW_MARGIN);
    const middle = chase.seen(drawn.place);
    const scale = chase.scaleAt(middle.depth) / pxPerM;
    const showing = shots.showing(steps.share * TICK_SECONDS);
    for (const [layer, frame] of shipLayers(drawn, showing, (name) => framesOf(ship, name))) {
      const cell = cellAt(ship, layer, frame, shown);
      if (cell) addSprite(sprites, cell, middle.x, middle.y, middle.depth, scale, true);
    }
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
          world = flight.step(world, held);
          craft = readCraft(world);
          shots.ticked(craft, readMissiles(world), readHits(world), TICK_SECONDS);
        }
        drawn = craftAhead(craft, steps.share * TICK_SECONDS);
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
        drawShip(sprites);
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
