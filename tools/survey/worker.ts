// The survey's drawing thread: SG3's own terrain, scene and renderer, and its Rust contacts from the survey's build of
// the mission's WebAssembly.
import { FrameGuard } from '../../client/src/gpu/frameGuard.ts';
import { configureCanvas, requestDevice, watchDevice } from '../../client/src/gpu/start.ts';
import { flora, panthers, rgba, species } from '../../client/src/mission/field/kit.ts';
import { understory } from '../../client/src/mission/field/understory.ts';
import { deploy, type Deployment } from '../../client/src/mission/operations/deployments.ts';
import { paintField } from '../../client/src/mission/operations/ecology.ts';
import { FieldDamage, fieldRay } from '../../client/src/mission/operations/fieldDamage.ts';
import { footing } from '../../client/src/mission/operations/footing.ts';
import { drawGallery } from '../../client/src/mission/operations/gallery.ts';
import { planHold } from '../../client/src/mission/operations/holdPlan.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';
import { generateRegion, type Region } from '../../client/src/mission/operations/regions.ts';
import { forecast, operationScene } from '../../client/src/mission/operations/scene.ts';
import type { Camera, FieldG, Picture } from '../../client/src/mission/render/g.ts';
import { plantSheet } from '../../client/src/mission/render/foliage.ts';
import { renderer } from '../../client/src/mission/render/renderer.ts';
import type { Answer, Ask, Draw } from './messages.ts';
import { shot, walkEye } from './views.ts';

interface Stage {
  canvas: OffscreenCanvas;
  engine: WebAssembly.Instance;
  device: GPUDevice;
  pen: FieldG;
}
interface Survey {
  key: string;
  region: Region;
  damage: FieldDamage;
  steep: (x: number, z: number) => boolean;
  paint: ReturnType<typeof paintField>;
}
interface Order {
  key: string;
  site: Deployment;
  draw: ReturnType<typeof operationScene>;
}
let stage: Stage | undefined, survey: Survey | undefined, order: Order | undefined;
let last: { cam: Camera; epoch: number } | undefined;

const tell = (answer: Answer) => postMessage(answer);
const failure = (error: unknown) => {
  console.error(error);
  tell({ type: 'error', why: error instanceof Error ? error.message : String(error) });
};
const guard = new FrameGuard(failure);
const bytes = (data: string) => Uint8Array.from(atob(data), (byte) => byte.charCodeAt(0));

async function atlas(data: string, cells: readonly (readonly [number, number, number, number])[], out: Picture[]) {
  const sheet = await createImageBitmap(new Blob([bytes(data)], { type: 'image/png' }));
  for (const [x, y, w, h] of cells) {
    const cell = rgba(w, h);
    cell.getContext('2d')!.drawImage(sheet, x, y, w, h, 0, 0, w, h);
    out.push(cell);
  }
  sheet.close();
}

async function start(ask: Extract<Ask, { type: 'start' }>) {
  const { instance } = await WebAssembly.instantiate(bytes(ask.mission), {});
  const device = await requestDevice(navigator);
  watchDevice(device, { lost: failure, fault: failure });
  const context = configureCanvas(device, ask.canvas);
  const headings = Array.from(
    { length: 24 },
    (_unused, i) => [(i % 8) * 144, Math.floor(i / 8) * 96, 144, 96] as const,
  );
  await Promise.all([
    atlas(
      ask.herbarium,
      species.map(({ rect }) => rect),
      flora,
    ),
    atlas(ask.understory, [plantSheet], understory),
    atlas(ask.convoy, headings, panthers),
  ]);
  const pen = await renderer(device, () => context.getCurrentTexture(), undefined, true);
  stage = { canvas: ask.canvas, engine: instance, device, pen };
  tell({ type: 'ready' });
}

async function draw(ask: Draw, { canvas, engine, device, pen }: Stage) {
  if (ask.width !== canvas.width || ask.height !== canvas.height)
    Object.assign(canvas, { width: ask.width, height: ask.height });
  const key = [ask.world, ask.seed, ask.shape, ask.extent, ask.held].join('/');
  if (survey?.key !== key) {
    const region = generateRegion(
      provinces[ask.world]!,
      ask.seed,
      ask.shape,
      ask.extent,
      ask.held ? planHold : undefined,
    );
    survey = {
      key,
      region,
      paint: paintField(region),
      damage: new FieldDamage(region, engine),
      steep: footing(region),
    };
  }
  const { region, damage, paint, steep } = survey,
    brief = [key, ask.mode, ask.missionSeed].join('_');
  if (order?.key !== brief) {
    const site = deploy(region, ask.mode, ask.missionSeed);
    order = { key: brief, site, draw: operationScene(site, paint, damage) };
  }
  const { site } = order,
    below = ask.view === 'gallery';
  let cam = ask.cam ?? shot(site, ask.view, ask.along);
  if (ask.walk && ask.cam) cam = walkEye(damage, steep, last?.epoch === ask.epoch ? last.cam : cam, cam);
  last = { cam, epoch: ask.epoch };
  let feedback = '';
  if (ask.hit?.kind === 'restore') {
    damage.reset();
    feedback = 'Restored';
  } else if (ask.hit && !below)
    feedback = damage.fire(cam, fieldRay(cam, ask.width, ask.height, ...ask.hit.aim), ask.hit.kind, ask.fieldTime);
  const { visibility, front } = forecast(site, cam, ask.time, ask.weather),
    { draw: paintScene } = order;
  const drawn = guard.run(() =>
    below
      ? drawGallery(pen, site, cam, ask.time)
      : paintScene(pen, cam, ask.time, ask.weather, ask.closed, ask.still, ask.fieldTime, ask.steady),
  );
  if (!drawn) return;
  await device.queue.onSubmittedWorkDone();
  tell({
    type: 'frame',
    cam,
    visibility,
    front,
    feedback,
    damage: damage.state,
    gaps: damage.parts.filter(({ kind, id }) => kind === 'bay' && !damage.hp(id)).map(({ id }) => id),
    walk: ask.walk,
    epoch: ask.epoch,
  });
}

onmessage = ({ data }: MessageEvent<Ask>) => {
  if (data.type === 'start') start(data).catch(failure);
  else if (stage) draw(data, stage).catch(failure);
};
