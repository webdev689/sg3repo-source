import { GpuTimer } from '../../client/src/gpu/gpuTimer.ts';
import { setSurfacePass } from '../../client/src/mission/render/roadFilm.ts';
import { crossing } from './juniperCrossing.ts';
import { convoyRun } from './convoyRun.ts';
import { restoreGround, district, type RecordHit } from './journal.ts';
import type { Journey } from './crossing.ts';
import { loadConvoy } from './convoy.ts';
import { blackoutEye, drawBlackout } from './blackout.ts';
import { actors, exercise, poses } from './fireLine.ts';
import { FieldPace } from '../../client/src/mission/fieldPace.ts';
import { readRegion } from '../../client/src/mission/operations/regionCopy.ts';
// The survey's drawing thread: SG3's own terrain, scene and renderer, and its Rust contacts from the survey's build of
// the mission's WebAssembly.
import { FrameGuard } from '../../client/src/gpu/frameGuard.ts';
import { configureCanvas, requestDevice, watchDevice } from '../../client/src/gpu/start.ts';
import { flora, panthers, rgba, species } from '../../client/src/mission/field/kit.ts';
import { understory } from '../../client/src/mission/field/understory.ts';
import { deploy, type Deployment } from '../../client/src/mission/operations/deployments.ts';
import { paintField } from '../../client/src/mission/operations/ecology.ts';
import { FieldDamage, fieldRay } from '../../client/src/mission/operations/fieldDamage.ts';
import { drawGallery } from '../../client/src/mission/operations/gallery.ts';
import { planHold } from '../../client/src/mission/operations/holdPlan.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';
import type { Region } from '../../client/src/mission/operations/regions.ts';
import { forecast, operationScene } from '../../client/src/mission/operations/scene.ts';
import type { FieldG, Picture } from '../../client/src/mission/render/g.ts';
import { plantSheet } from '../../client/src/mission/render/foliage.ts';
import { renderer } from '../../client/src/mission/render/renderer.ts';
import type { Answer, Ask, Draw } from './messages.ts';
import { shot } from './views.ts';
import { canShoot, fieldRifle } from './fieldRifle.ts';
import { movement } from './movement.ts';
import { panther } from './panther.ts';

interface Stage {
  timer: GpuTimer | null;
  canvas: OffscreenCanvas;
  engine: WebAssembly.Instance;
  mission: WebAssembly.Module;
  device: GPUDevice;
  pen: FieldG;
  vehicle: Awaited<ReturnType<typeof panther>>;
  rifle: Awaited<ReturnType<typeof fieldRifle>>;
}
interface Survey {
  key: string;
  region: Region;
  damage: FieldDamage;
  generation: number;
  gaps: string[];
  gapVersion: number;
  walk?: ReturnType<typeof movement>;
  paint: ReturnType<typeof paintField>;
}
interface Order {
  key: string;
  site: Deployment;
  draw?: ReturnType<typeof operationScene>;
}
let stage: Stage | undefined, survey: Survey | undefined, order: Order | undefined;
let last: number | undefined;
let guide: ReturnType<typeof convoyRun>;
// Leave headroom in a 60 Hz frame before spending time on unseen tiles.
let canPrefetch = false,
  frameId = 0;
const pace = new FieldPace();
let drill: ReturnType<typeof exercise> | undefined;
let runKey = '';
let battle: ReturnType<typeof crossing> | undefined;
let gpu = 0,
  serial = 0;

const tell = (answer: Answer) => postMessage(answer);
const failure = (error: unknown) => {
  console.error(error);
  tell({ type: 'error', why: error instanceof Error ? error.message : String(error) });
};
const guard = new FrameGuard(failure);
const bytes = (data: string) => {
  const binary = atob(data),
    out = new Uint8Array(binary.length);
  for (let i = 0; i < out.length; i++) out[i] = binary.charCodeAt(i);
  return out;
};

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
  const { instance, module } = await WebAssembly.instantiate(bytes(ask.mission), {});
  if (ask.crossing) postMessage({ type: 'loading', label: 'Connecting to WebGPU' });
  let fallback = false;
  const device = await requestDevice(navigator, (event) => {
    if (event.ask === 'gpu') fallback = event.report.fallback;
  });
  watchDevice(device, { lost: failure, fault: failure });
  const context = configureCanvas(device, ask.canvas);
  const headings = Array.from(
    { length: 24 },
    (_unused, i) => [(i % 8) * 144, Math.floor(i / 8) * 96, 144, 96] as const,
  );
  if (ask.crossing) postMessage({ type: 'loading', label: 'Loading armour and infantry' });
  const [vehicle, rifle] = await Promise.all([
    panther(ask, bytes),
    fieldRifle(ask.arms, ask.firearms),
    atlas(
      ask.herbarium,
      species.map(({ rect }) => rect),
      flora,
    ),
    atlas(ask.understory, [plantSheet], understory),
    atlas(ask.convoy, headings, panthers),
    ...(ask.actors && !ask.crossing ? [atlas(ask.actors, poses, actors)] : []),
  ]);
  setSurfacePass(!ask.baseline);
  const timer = ask.crossing
    ? GpuTimer.forDevice(device, (ms) => {
        gpu = ms;
        serial++;
      })
    : null;
  if (ask.crossing) await loadConvoy(ask, bytes);
  if (ask.crossing) postMessage({ type: 'loading', label: 'Compiling light and materials' });
  const pen = await renderer(
    device,
    () => context.getCurrentTexture(),
    () => timer?.writes(),
    true,
  );
  stage = { timer, canvas: ask.canvas, engine: instance, mission: module, device, pen, vehicle, rifle };
  tell({ type: 'ready', fallback });
}

async function draw(ask: Draw, { canvas, engine, mission, device, pen, vehicle, rifle }: Stage) {
  const started = performance.now(),
    id = ++frameId;
  let warm: (() => void) | undefined;
  if (ask.width !== canvas.width || ask.height !== canvas.height)
    Object.assign(canvas, { width: ask.width, height: ask.height });
  const key = district(ask);
  let edit: RecordHit | undefined, journey: Journey | undefined;
  if (survey?.key !== key || survey.generation !== ask.generation) {
    const region = readRegion(
      provinces[ask.world]!,
      ask.seed,
      ask.shape,
      ask.extent,
      ask.held ? planHold : undefined,
      ask.survey,
    );
    survey = {
      key,
      generation: ask.generation,
      gaps: [],
      gapVersion: -1,
      region,
      paint: paintField(region),
      damage: new FieldDamage(region, engine),
    };
    guide = undefined;
    if (ask.history?.length) restoreGround(survey.damage, ask.history);
    battle = undefined;
    order = drill = undefined;
    last = undefined;
    canPrefetch = false;
    runKey = '';
  }
  const { region, damage, paint } = survey,
    brief = [key, ask.mode, ask.missionSeed].join('_');
  if (order?.key !== brief) {
    const site = deploy(region, ask.mode, ask.missionSeed);
    order = { key: brief, site };
  }
  const { site } = order,
    below = ask.view === 'gallery';
  if (ask.crossing) {
    const tier = ask.tier ?? pace.sample(started);
    if (!battle) postMessage({ type: 'loading', label: 'Deploying the column' });
    battle ??= crossing(site, damage, mission, paint);
    const timer = stage?.timer;
    timer?.start();
    const result = battle(ask.crossing, ask, pen, rifle, tier);
    timer?.finish();
    const cpu = performance.now() - started;
    await device.queue.onSubmittedWorkDone();
    tell({
      type: 'frame',
      generation: ask.generation,
      epoch: ask.epoch,
      tier,
      battle: result,
      elapsed: performance.now() - started,
      cpu,
      gpu,
      serial,
      cam: result.cam,
      visibility: pen.cam.atmosphere?.visibility ?? 0,
      front: result.rain,
      feedback: '',
      damage: damage.state,
      gaps: [],
      walk: true,
      ...(ask.crossing.tick % 60 === 0 && { traces: damage.traces.stats() }),
    });
    return;
  }
  let feedback = '';
  if (ask.hit?.kind === 'restore') {
    damage.reset();
    edit = { district: key, impact: null };
    last = undefined;
    feedback = 'Restored';
  }
  const dark = ask.exercise === 'blackout';
  const requested = dark ? blackoutEye() : (ask.cam ?? shot(site, ask.view, ask.along));
  let moving: ReturnType<ReturnType<typeof movement>> | undefined;
  if (ask.walk && !below && ask.exercise !== 'blackout') {
    survey.walk ??= movement(region, damage, engine, mission);
    if (last !== ask.epoch || ask.journey === undefined) guide = undefined;
    if (ask.journey !== undefined) guide ??= convoyRun(region, survey.walk, ask.journey);
    if (guide) {
      const leg = guide(ask);
      moving = leg.actor;
      journey = leg.info;
    } else moving = survey.walk(requested, last !== ask.epoch, ask.motion, ask.aim && ask.gun, ask.steady, ask);
    damage.traces.follow(moving.state, ask.fieldTime);
    last = ask.epoch;
    if (moving.notice) feedback = moving.notice;
  } else last = undefined;
  const cam = moving?.cam ?? requested,
    ride = moving && vehicle(ask, moving.state, moving.field),
    tier = ask.tier ?? pace.sample(started),
    sight = {
      ...rifle.frame(
        dark ? { ...ask, hour: undefined } : ask,
        ride?.cam ?? cam,
        moving?.motion,
        // A staged driving sheet already has the hands on its wheel.
        ask.cockpit && !vehicle.gripped && moving?.state.driving ? moving.state.vehicles?.[0] : undefined,
      ),
      visualTier: tier,
      economy: !!ask.economy,
    };
  if (moving?.cam.wake) sight.wake = moving.cam.wake;
  else delete sight.wake;
  const mode = [brief, ask.epoch, ask.exercise ?? ''].join('/');
  if (runKey !== mode || ask.hit?.kind === 'restore') {
    runKey = mode;
    drill = ask.exercise ? exercise(damage, sight, ask.exercise, ask.fieldTime) : undefined;
  }
  const shotAllowed = canShoot(moving?.motion);
  const also = (g: FieldG) => {
    moving?.wake(g);
    ride?.draw(g);
    if (moving) damage.drive(g, moving.state, ask.steady);
    drill?.(g, ask.fieldTime, ask.steady);
    if (ask.hit?.kind === 'shot' && shotAllowed && !ask.steady)
      g.light(
        sight.x + Math.sin(sight.yaw) * 0.88,
        sight.y - 0.19,
        sight.z - Math.cos(sight.yaw) * 0.88,
        0xffb75e,
        0.92,
        5.1,
        'player',
      );
  };
  if (
    ask.hit &&
    ask.hit.kind !== 'restore' &&
    !below &&
    !dark &&
    !moving?.motion.driving &&
    (ask.hit.kind !== 'shot' || shotAllowed)
  ) {
    const direction = fieldRay(sight, ask.width, ask.height, ...ask.hit.aim);
    feedback = damage.fire(sight, direction, ask.hit.kind, ask.fieldTime);
    if (feedback !== 'No damage' && feedback !== 'No change')
      edit = { district: key, impact: [sight.x, sight.y, sight.z, ...direction, ask.hit.kind] };
  }
  const { visibility, front } = forecast(site, sight, ask.time, ask.weather);
  const paintScene = (order.draw ??= operationScene(site, paint, damage));
  const drawn = guard.run(() =>
    dark
      ? drawBlackout(pen, sight, ask.time, ask.steady)
      : below
        ? drawGallery(pen, site, sight, ask.time)
        : paintScene(
            pen,
            sight,
            ask.time,
            ask.weather,
            ask.closed,
            ask.still,
            ask.fieldTime,
            ask.steady,
            also,
            canPrefetch,
            (job) => {
              warm = job;
            },
          ),
  );
  if (!drawn) return;
  rifle.paint(pen, ask);
  // Only a break or restoration can change the map openings. A moving camera cannot.
  if (survey.gapVersion !== damage.version) {
    survey.gapVersion = damage.version;
    survey.gaps = damage.parts.filter(({ kind, id }) => kind === 'bay' && !damage.hp(id)).map(({ id }) => id);
  }
  await device.queue.onSubmittedWorkDone();
  const elapsed = performance.now() - started;
  canPrefetch = elapsed < 14;
  tell({
    type: 'frame',
    edit,
    journey,
    elapsed,
    generation: ask.generation,
    tier,
    ...(ask.exercise && { traces: damage.traces.stats() }),
    motion: moving?.motion,
    cam,
    visibility: ask.economy ? Math.min(405, visibility) : visibility,
    front,
    feedback,
    damage: damage.state,
    gaps: survey.gaps,
    walk: ask.walk,
    epoch: ask.epoch,
  });
  // Give the frame back before optional work. Cancel as soon as a new view is requested.
  if (warm && canPrefetch && !ask.economy)
    setTimeout(() => {
      if (id === frameId && performance.now() - started < 14 && warm) guard.run(warm);
    }, 0);
}

onmessage = ({ data }: MessageEvent<Ask>) => {
  if (data.type === 'start') start(data).catch(failure);
  else if (stage) draw(data, stage).catch(failure);
};
