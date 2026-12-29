// The crawl check's browser half, a worker as the game's own thread is: it draws each kind of scene through the game's
// real renderers and shaders, turning the eye by an eighth of a screen pixel at a time, and says how much of the
// picture popped. A pixel read or cut hard changes all at once as an edge passes its middle; one that is the average
// of what lies under it changes by an eighth of the edge.
import { ChartPaint } from '../../client/src/game/conquestPaint.ts';
import { formation } from '../../client/src/game/orbitShips.ts';
import { ConquestPass } from '../../client/src/gpu/conquestPass.ts';
import { raumDraw } from '../../client/src/gpu/raumDraw.ts';
import { lens } from '../../client/src/gpu/raumPath.ts';
import { BUFFER_USAGE, MAP_READ, TEXTURE_USAGE } from '../../client/src/gpu/usage.ts';
import { even } from '../../client/src/mission/crew/even.ts';
import { flora, species } from '../../client/src/mission/field/kit.ts';
import { understory } from '../../client/src/mission/field/understory.ts';
import { Keel } from '../../client/src/mission/keel/keel.ts';
import { pressureMotors } from '../../client/src/mission/keel/pressureDoors.ts';
import { interiorCode } from '../../client/src/platform/interiors.ts';
import { provinces, type Province } from '../../client/src/mission/operations/provinces.ts';
import { generateRegion } from '../../client/src/mission/operations/regions.ts';
import { roadStyle, type RoadStyle } from '../../client/src/mission/operations/roadWear.ts';
import { operationScene } from '../../client/src/mission/operations/scene.ts';
import { crownSheet, plantSheet } from '../../client/src/mission/render/foliage.ts';
import { EYE_FOV } from '../../client/src/mission/render/geometry.ts';
import { renderer } from '../../client/src/mission/render/renderer.ts';
import { roadAir } from '../../client/src/mission/vehicles/pursuitWorld.ts';
import { roadX, roadY } from '../../client/src/mission/vehicles/road.ts';
import { drawRoad } from '../../client/src/mission/vehicles/roadTiles.ts';
import { Wreck } from '../../client/src/mission/wreck/wreck.ts';
import { isFlat } from './flat.ts';
import { orbit } from './orbit.ts';
import { cutOut, sheet, standIn } from './standIn.ts';

/** What one scene came to: whether it drew nothing, of its pixels the share in a hundred that popped at each step,
 *  and its pictures. */
interface Crawled {
  blank: boolean;
  popped: number;
  first: Blob;
  jumps: Blob;
}

const [WIDTH, HEIGHT, STEPS] = [384, 216, 5];
/** Out of 255, the change in one step of an eighth of a pixel that no average of four samples or more makes. */
const POP = 72;
const FORMAT = 'rgba8unorm';
/** An eighth of a pixel, of a view `fov` radians high, turned. */
const eighth = (fov: number) => (2 * Math.tan(fov / 2)) / HEIGHT / 8;

type Draw = (step: number) => void;

async function measured(device: GPUDevice, target: GPUTexture, draw: Draw): Promise<Crawled> {
  const bytesPerRow = Math.ceil((WIDTH * 4) / 256) * 256;
  const buffer = device.createBuffer({
    size: bytesPerRow * HEIGHT,
    usage: BUFFER_USAGE.copyDestination | BUFFER_USAGE.mapRead,
  });
  const seen = async (step: number) => {
    draw(step);
    const encoder = device.createCommandEncoder();
    encoder.copyTextureToBuffer({ texture: target }, { buffer, bytesPerRow }, [WIDTH, HEIGHT]);
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(MAP_READ);
    const image = new ImageData(WIDTH, HEIGHT);
    const rows = new Uint8Array(buffer.getMappedRange());
    for (let y = 0; y < HEIGHT; y++)
      image.data.set(rows.subarray(y * bytesPerRow, y * bytesPerRow + WIDTH * 4), y * WIDTH * 4);
    buffer.unmap();
    return image;
  };
  // Every scene draws into the one target: emptied, a scene that draws nothing does not pass as the one before it.
  const empty = new Uint8Array(WIDTH * HEIGHT * 4);
  device.queue.writeTexture({ texture: target }, empty, { bytesPerRow: WIDTH * 4 }, [WIDTH, HEIGHT]);
  const first = await seen(0);
  const heat = new ImageData(WIDTH, HEIGHT);
  let [popped, before] = [0, first];
  for (let step = 1; step <= STEPS; step++) {
    const now = await seen(step);
    for (let i = 0; i < now.data.length; i += 4) {
      const jump = Math.max(
        ...[0, 1, 2].map((channel) => Math.abs(now.data[i + channel]! - before.data[i + channel]!)),
      );
      if (jump > POP) popped++;
      for (const channel of [0, 1, 2]) heat.data[i + channel] = Math.max(heat.data[i + channel]!, jump);
    }
    before = now;
  }
  return {
    blank: isFlat(first.data),
    popped: (popped / (WIDTH * HEIGHT * STEPS)) * 100,
    first: await picture(first),
    jumps: await picture(heat),
  };
}

function picture(image: ImageData): Promise<Blob> {
  for (let i = 3; i < image.data.length; i += 4) image.data[i] = 255;
  const canvas = new OffscreenCanvas(WIDTH, HEIGHT);
  canvas.getContext('2d')!.putImageData(image, 0, 0);
  return canvas.convertToBlob();
}

async function vessel(device: GPUDevice, target: GPUTexture): Promise<Record<string, Draw>> {
  await Keel.prepare(device, FORMAT, () => undefined);
  const from = (z: number, yaw: number, interior = 0): Draw => {
    const registry = { intro: { vessel: 'Iron Vow', livery: 0, interior }, pledge: null };
    const eye = { x: 0, y: 1.61, z, pitch: -0.06, fov: EYE_FOV };
    // Open the near door as it would be for a commander standing here. Keep it still for the whole sweep.
    const gaps = pressureMotors()(0, [eye]);
    return (step) => {
      Keel.show({ ...eye, yaw: yaw + step * eighth(EYE_FOV) }, 7, target, 'Raum', registry, () => ({
        figures: [],
        gaps,
      }));
    };
  };
  const [passage, bridge] = [from(-6.4, Math.PI), from(-7.4, 0)];
  // The palest color under the texture of the finest lines.
  const ribbed = from(-6.4, Math.PI, interiorCode(2, 1));
  // The bridge has the others' vessels in its windows, each one's picture drawn a while after the last's.
  const others = [1, 2, 9, 41, 48, 49].map((ahead) => ({
    ...formation(ahead),
    id: String(ahead),
    vessel: 'Iron Vow',
    livery: ahead % 8,
    modules: ahead % 8,
    pledge: null,
  }));
  Keel.around(others);
  for (let drawn = 0; drawn < others.length; drawn++) {
    bridge(0);
    await device.queue.onSubmittedWorkDone();
    await new Promise((done) => setTimeout(done, 60));
  }
  if (!Keel.around(others).size) throw Error("None of the others' vessels shows in the bridge's windows");
  return { 'vessel: the passage': passage, 'vessel: the bridge': bridge, 'vessel: the passage, ribbed': ribbed };
}

async function mission(device: GPUDevice, target: GPUTexture): Promise<Record<string, Draw>> {
  const world = await renderer(device, () => target);
  const figure = await cutOut();
  // A bay's end wall stands on the line where the passage's light takes over from the bay's.
  const bay =
    (x: number, z: number): Draw =>
    (step) => {
      world.begin({ x, y: 1.6, z, yaw: Math.PI + step * eighth(EYE_FOV), pitch: 0.2, fov: EYE_FOV }, false);
      Wreck.ship(world, 7, [], true, []);
      world.end();
    };
  return {
    'the wreck, and a figure in it': (step) => {
      world.begin({ x: 0, y: 1.6, z: -46, yaw: step * eighth(EYE_FOV), pitch: 0, fov: EYE_FOV }, false);
      Wreck.draw(world, 7);
      world.sprite(figure, 0.6, 0, -50, 1.2, 1.8);
      world.end();
    },
    'the switchgear bay, back at the pumps': bay(2, 197),
    'the archive, back at Quarantine': bay(3, 70),
  };
}

/** The road a chase runs down, and the same road once the Axis has passed over it. */
async function roads(device: GPUDevice, target: GPUTexture): Promise<Record<string, Draw>> {
  const world = await renderer(device, () => target);
  const road = { base: 80, half: 7, hills: [[9, 210, 1.2]], bends: [[46, 190, 0.4]] } as const;
  const from = (front: number): Draw => {
    const [x, y, z] = [roadX(road, -1400), roadY(road, -1400) + 4, -1400];
    return (step) => {
      const cam = { x, y, z, yaw: step * eighth(EYE_FOV), pitch: -0.06, fov: EYE_FOV, atmosphere: roadAir() };
      world.begin(cam, true);
      drawRoad(world, road, cam, front ? { x, z, front } : undefined);
      world.end();
    };
  };
  return { 'the road': from(0), 'the road the Axis has crossed': from(900) };
}

/** Two planets: a yard, among what stands in it, walls, sheds, drums and rock, each with the finish of its kind; and
 *  open ground some way off another, its trees, its brush and the low plants among them close to the eye. Then down a
 *  road of gravel and a wet pair of ruts, where the sun lights every stone. */
async function country(device: GPUDevice, target: GPUTexture): Promise<Record<string, Draw>> {
  const [, , width, height] = plantSheet;
  understory.push(await cutOut(width, height));
  const trees = cutOut(crownSheet[2], crownSheet[3]);
  flora.push(...(await Promise.all(species.map(({ rect }, i) => (i % 4 === 0 ? trees : cutOut(rect[2], rect[3]))))));
  const world = await renderer(device, () => target, undefined, true);
  /** Towards a planet's works, `away` metres off and `turn` round from their front, the eye `high` over the ground. */
  const from = (planet: Province, away: number, turn: number, high: number, pitch: number): Draw => {
    const region = generateRegion(planet, 7314),
      draw = operationScene(region),
      { angle, ...works } = region.sites.find(({ kind }) => kind === 'works')!;
    const [x, z] = [works.x + away * Math.sin(angle + turn), works.z + away * Math.cos(angle + turn)];
    return (step) => {
      const cam = { x, z, y: region.height(x, z) + high, pitch, fov: EYE_FOV };
      draw(world, { ...cam, yaw: -angle - turn + step * eighth(EYE_FOV) }, 0, 0, undefined, true, 0, true);
    };
  };
  /** Down a road of one kind, from a soldier's eye. */
  const down = (planet: Province, style: RoadStyle): Draw => {
    const region = generateRegion(planet, 7),
      draw = operationScene(region),
      { line } = region.roads.find((road, i) => road.line.length > 36 && roadStyle(region, road, i) === style)!;
    const [{ x, z }, ahead] = [line[16]!, line[20]!];
    return (step) => {
      const cam = { x, z, y: region.height(x, z) + 1.7, pitch: -0.3, fov: EYE_FOV };
      const yaw = Math.atan2(ahead.x - x, z - ahead.z) + step * eighth(EYE_FOV);
      draw(world, { ...cam, yaw }, 0, 0, undefined, true, 0, true);
    };
  };
  return {
    'a gravel road': down(provinces[10], 'Gravel'),
    'a wet twin track': down(provinces[0], 'Twin track'),
    "a planet's yard": from(provinces[1], 34, 0, 4, -0.1),
    "a planet's plants": from(provinces[0], 62, Math.PI / 4, 1.7, -0.4),
  };
}

async function city(device: GPUDevice, target: GPUTexture): Promise<Record<string, Draw>> {
  const { draw } = await raumDraw(device);
  return {
    'Sol Court': (step) => {
      draw(target, 70, lens([2, 1.65, -20], 0.2 + step * eighth(1.095), -0.05, 0, 1.095), -1, false, '', 0, [], 0, []);
    },
  };
}

async function chart(device: GPUDevice, target: GPUTexture): Promise<Record<string, Draw>> {
  const pass = await ConquestPass.create(device, FORMAT, await sheet(2048, 584));
  const world = { id: 'nacre', name: '', seed: 3, kind: '', system: '', ring: true, regions: [] };
  const data = { worlds: [world], systems: [], sectors: [], factions: [] };
  const paint = new ChartPaint({ logo: [2, 2, 560, 120, 1, 0, 0, 1] }, data);
  const size = { width: WIDTH, height: HEIGHT, ratio: 1 };
  return {
    'the galaxy chart': (step) => {
      const left = 90 + step / 8;
      paint.begin(size, { x: 0, y: 0, w: WIDTH, h: HEIGHT }, 0);
      paint.image('logo', left + 60, 40 + step / 16, 187, 40);
      paint.circle(left, 120, 20.3, '#ffffff');
      paint.line(left, 80, left + 200, 130, '#ffffff', 1);
      paint.submit(pass, target);
    },
  };
}

async function people(device: GPUDevice, target: GPUTexture): Promise<Record<string, Draw>> {
  const pen = new OffscreenCanvas(WIDTH, HEIGHT).getContext('2d', { willReadFrequently: true })!;
  pen.imageSmoothingEnabled = false;
  const figure = await cutOut();
  return {
    'a person drawn over the scene': (step) => {
      pen.fillStyle = '#20303c';
      pen.fillRect(0, 0, WIDTH, HEIGHT);
      const grown = 1 + step * 0.0012;
      even(pen, figure, 130.3 - step / 8, 20.4, 117 * grown, 176 * grown);
      const { data } = pen.getImageData(0, 0, WIDTH, HEIGHT);
      device.queue.writeTexture({ texture: target }, data, { bytesPerRow: WIDTH * 4 }, [WIDTH, HEIGHT]);
    },
  };
}

/** What Chrome's compiler refuses of the client's shaders. */
async function refused(device: GPUDevice): Promise<string[]> {
  const codes = (await (await fetch('/shaders')).json()) as Record<string, string>;
  const said = Object.entries(codes).map(async ([name, code]) => {
    const { messages } = await device.createShaderModule({ code }).getCompilationInfo();
    const errors = messages.filter(({ type }) => type === 'error');
    return errors.map(({ lineNum, message }) => `${name}, line ${lineNum}: ${message}`);
  });
  return (await Promise.all(said)).flat();
}

async function crawl() {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('This browser has no WebGPU adapter');
  const { maxTextureDimension2D } = adapter.limits;
  const device = await adapter.requestDevice({ requiredLimits: { maxTextureDimension2D } });
  const broken = await refused(device);
  if (broken.length) throw new Error(`Chrome refuses a shader.\n${broken.join('\n')}`);
  let fault = '';
  device.onuncapturederror = ({ error }) => (fault ||= error.message);
  standIn();
  const target = device.createTexture({
    size: [WIDTH, HEIGHT],
    format: FORMAT,
    usage: TEXTURE_USAGE.renderAttachment | TEXTURE_USAGE.copySource | TEXTURE_USAGE.copyDestination,
  });
  await orbit(device);
  if (fault) throw new Error(`the orbit's worlds: ${fault}`);
  for (const made of [vessel, mission, roads, country, city, chart, people])
    for (const [scene, draw] of Object.entries(await made(device, target))) {
      const { blank, popped, first, jumps } = await measured(device, target, draw);
      if (fault) throw new Error(`${scene}: ${fault}`);
      const answer = new FormData();
      answer.set('scene', scene);
      answer.set('blank', String(blank));
      answer.set('popped', String(popped));
      answer.set('first', first);
      answer.set('jumps', jumps);
      await fetch('/crawled', { method: 'POST', body: answer });
    }
}

crawl().then(
  () => fetch('/done', { method: 'POST' }),
  (error: unknown) => fetch('/done', { method: 'POST', body: error instanceof Error ? error.stack! : String(error) }),
);
