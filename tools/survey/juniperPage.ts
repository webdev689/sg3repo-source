import { juniperGallery } from './juniperGallery.ts';
import { fieldSound } from './juniperSound.ts';
import type { Assets, Answer, Draw, Frame } from './messages.ts';
import type { Control } from './juniperCrossing.ts';
import { guns } from '../../client/src/mission/arms/guns.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';

declare const WORKER: string;
declare const ASSETS: Assets;
const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
document.body.replaceChildren($<HTMLTemplateElement>('#junction').content.cloneNode(true));
const root = $('#jx'),
  pad = $('#walkpad'),
  hud = $('#hud'),
  menu = $('#jx main'),
  busy = $('#busy'),
  q = $<HTMLSelectElement>('#quality');
const text = (selector: string, label: string) => {
  $(selector).textContent = label;
};
const { display, inspect, flip } = juniperGallery(ASSETS.pictures, root, menu);
$('#clean').onclick = () => text('#clean', root.classList.toggle('clean') ? 'HUD off' : 'HUD on');
const touch = navigator.maxTouchPoints > 0 || matchMedia('(pointer:coarse)').matches;
root.classList.toggle('touch', touch);
if (touch) text('#hint', '90 s patrol · Drag to look · Left stick to move · Hold fire');
const controlsHint = $('#hint').textContent;
const help = $('#mission').textContent;
const automatic = 'Watch patrol';
const keys = new Set<string>();
const input: Control = { manual: false, tick: 0, yaw: 0, pitch: -0.027, dx: 0, dz: 0, fire: false };
let trigger = -1,
  mouseFire = false,
  mouseAim = false,
  tapped = false,
  aim = false,
  x = 0,
  z = 0;
const aiming = () => aim || mouseAim;
const stick = $('#walkpad i');
function release() {
  x = z = 0;
  stick.style.transform = '';
  indexPad = look = trigger = -1;
  aim = mouseFire = mouseAim = tapped = false;
  keys.clear();
}
let indexPad = -1;
function joystick(e: PointerEvent) {
  const r = pad.getBoundingClientRect();
  const ax = e.clientX - r.left - r.width / 2,
    az = e.clientY - r.top - r.height / 2;
  const k = Math.max(32, Math.hypot(ax, az));
  x = ax / k;
  z = -az / k;
  stick.style.transform = 'translate(' + x * 31 + 'px,' + -z * 31 + 'px)';
}
pad.onpointerdown = (e) => {
  if (indexPad !== -1) return;
  pad.setPointerCapture(e.pointerId);
  indexPad = e.pointerId;
  joystick(e);
};
pad.onpointermove = (e) => {
  if (indexPad === e.pointerId) joystick(e);
};
pad.onlostpointercapture = (e) => {
  if (e.pointerId !== indexPad) return;
  indexPad = -1;
  x = z = 0;
  stick.style.transform = '';
};
const shoot = $('#shoot');
shoot.onpointerdown = (e) => {
  if (trigger !== -1) return;
  shoot.setPointerCapture(e.pointerId);
  trigger = e.pointerId;
  tapped = true;
};
shoot.onlostpointercapture = (e) => {
  if (trigger === e.pointerId) trigger = -1;
};
$('#sights').onclick = () => {
  aim = !aim;
};
const viewport = $('#viewport');
let lastX = 0,
  lastY = 0,
  look = -1;
viewport.oncontextmenu = (e) => e.preventDefault();
// Chord changes are pointer moves when another mouse button is already down.
function buttons(e: PointerEvent) {
  if (e.pointerType !== 'mouse') return;
  if (!mouseFire && e.buttons & 1) tapped = true;
  mouseFire = !!(e.buttons & 1);
  mouseAim = !!(e.buttons & 2);
}
viewport.onpointerdown = (e) => {
  if (!running || !input.manual || look !== -1) return;
  viewport.setPointerCapture(e.pointerId);
  buttons(e);
  look = e.pointerId;
  lastX = e.clientX;
  lastY = e.clientY;
};
viewport.onpointermove = (e) => {
  if (look !== e.pointerId) return;
  buttons(e);
  const k = (aiming() ? 1.15 : 2.25) / innerHeight;
  input.yaw += (e.clientX - lastX) * k;
  input.pitch = Math.min(1.2, Math.max(-1.2, input.pitch - (e.clientY - lastY) * k));
  lastX = e.clientX;
  lastY = e.clientY;
};
viewport.onlostpointercapture = (e) => {
  if (look !== e.pointerId) return;
  look = -1;
  mouseFire = mouseAim = false;
};
let worker: Worker | undefined,
  running = false,
  pending = false,
  paired = false,
  pass = 0,
  elapsed = 0,
  wall = 0;
let scheduled: number | undefined;
function cancelFrame() {
  if (scheduled !== undefined) cancelAnimationFrame(scheduled);
  scheduled = undefined;
}
function nextFrame() {
  if (scheduled === undefined) scheduled = requestAnimationFrame(request);
}
const width = 768,
  height = 432;
const world = provinces.findIndex((p) => p.id === 'juniper');
const fixed: Draw = {
  type: 'draw',
  generation: 1,
  epoch: 1,
  gun: true,
  aim: false,
  hour: 17.67,
  width,
  height,
  world,
  seed: 7321,
  shape: 'Timberline',
  extent: 1024,
  held: false,
  mode: 'Operations',
  missionSeed: 111,
  closed: -1,
  view: 'junction',
  along: 0.44,
  time: 20,
  fieldTime: 0,
  weather: 0.84,
  still: false,
  steady: false,
  walk: true,
};
let effects: ReturnType<typeof fieldSound> | undefined;
let context: AudioContext | undefined;
let audible = true;
const enable = $<HTMLButtonElement>('#sound');
function clearAudio() {
  effects?.silence();
  if (context) void context.close().catch(() => undefined);
  context = undefined;
  effects = undefined;
}
function mute() {
  clearAudio();
  enable.textContent = 'Muted';
  enable.setAttribute('aria-pressed', 'false');
  enable.disabled = true;
  audible = false;
}
enable.onclick = () => {
  audible = !audible;
  if (!audible) clearAudio();
  enable.setAttribute('aria-pressed', String(audible));
  enable.textContent = audible ? 'Sound on' : 'Sound off';
};
function armAudio() {
  if (!audible || paired) return;
  if (!window.AudioContext) return mute();
  try {
    context ??= new AudioContext({ latencyHint: 0.02 });
    const active = context;
    void context.resume().catch(() => {
      if (context === active) mute();
    });
    effects ??= fieldSound(context);
  } catch {
    mute();
  }
}
function stop() {
  cancelFrame();
  clearAudio();
  root.classList.remove('benchmark');
  worker?.terminate();
  worker = undefined;
  running = pending = false;
  release();
  busy.hidden = hud.hidden = true;
  menu.hidden = false;
  text('#patrol', automatic);
  text('#manual', 'Take control');
  text('#mission', help);
}
function error(msg: string) {
  stop();
  text('#mission', msg + ' · The captured views and field atlas are available offline.');
}
function pause() {
  if (!worker) return;
  if (paired || !busy.hidden) {
    stop();
    return;
  }
  running = false;
  cancelFrame();
  effects?.silence();
  release();
  hud.hidden = true;
  menu.hidden = false;
  text('#patrol', 'Resume');
  text('#manual', input.manual ? 'Restart patrol' : 'Take control');
  text(
    '#mission',
    input.manual
      ? 'Paused · Select Resume to return to the fight.'
      : 'Paused · Take control to continue from this position.',
  );
}
$('#pause').onclick = pause;
$('#cancel').onclick = stop;
window.onblur = release;
document.onvisibilitychange = () => {
  if (document.hidden && running) pause();
};
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (e.repeat) return;
    if (root.classList.contains('inspect')) inspect();
    else if (running || !busy.hidden) pause();
    else if (worker) resume();
    return;
  }
  if (!running) {
    if (e.target instanceof HTMLSelectElement) return;
    if (e.key === 'ArrowLeft') display(-1);
    if (e.code === 'KeyB' && root.classList.contains('inspect') && !flip.hidden) flip.click();
    if (e.key === 'ArrowRight') display(1);
    return;
  }
  e.preventDefault();
  keys.add(e.code);
  if (!e.repeat && input.manual && e.code === 'Space') tapped = true;
  if (!e.repeat && input.manual && e.code === 'KeyF') aim = !aim;
  if (!e.repeat && !paired && e.code === 'KeyH') $('#clean').click();
  if (!e.repeat && e.code === 'KeyP') pause();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
const lowMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const level = () => (q.value === 'auto' ? undefined : (Number(q.value) as 0 | 1 | 2));
let benchTier: 0 | 1 | 2 = 1;
let issued: Control | undefined;
function request() {
  scheduled = undefined;
  if (!worker || !running || pending) return;
  const now = performance.now();
  const step = wall ? Math.min(0.1, (now - wall) / 1000) : 0;
  wall = now;
  elapsed += step;
  const key = (code: string) => Number(keys.has(code));
  if (input.manual) {
    input.yaw += step * (key('ArrowRight') - key('ArrowLeft')) * 1.64;
    input.pitch = Math.min(1.2, Math.max(-1.2, input.pitch + step * (key('ArrowUp') - key('ArrowDown'))));
    input.dx = x + key('KeyD') - key('KeyA');
    input.dz = z + key('KeyW') - key('KeyS');
    input.fire = tapped || mouseFire || trigger !== -1 || keys.has('Space');
  }
  const tick = paired ? sampleTick(frames) : Math.min(5400, Math.floor(elapsed * 60) + 1);
  // Don't redraw the same simulation pose on fast displays, or charge it as a new shot.
  if (!paired && input.tick === tick) {
    nextFrame();
    return;
  }
  input.tick = tick;
  pending = true;
  // A fast tap between worker completions must survive until a tick is actually sent.
  tapped = false;
  issued = { ...input };
  const packet: Draw = {
    ...fixed,
    tier: paired ? benchTier : level(),
    crossing: issued,
    aim: input.manual && aiming(),
    steady: lowMotion && !paired,
  };
  worker.postMessage(packet);
}
function resume() {
  armAudio();
  root.classList.toggle('hand', input.manual);
  menu.hidden = true;
  hud.hidden = false;
  wall = 0;
  running = true;
  if (!pending) request();
}
const observations: { pass: number; tick: number; cpu: number; total: number; gpu: number | null; tier: number }[] = [];
let saved = '';
$('#saveBench').onclick = () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([saved], { type: 'application/json' }));
  link.download = 'Juniper-frame-times.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 6000);
};
const samples: { elapsed: number[]; cpu: number[]; gpu: number[] }[] = [];
let frames = 0,
  lastSerial = 0;
const sampleTick = (n: number) => (n < 8 ? 1 + n * 4 : 40 + Math.floor((n - 8) / 32) * 1420 + ((n - 8) % 32) * 3);
function quant(v: number[], p: number) {
  const values = [...v].sort((a, b) => a - b);
  return (values[Math.max(0, Math.ceil(values.length * p) - 1)] ?? 0).toFixed(1);
}
function compare(frame: Frame) {
  const sample = samples[pass % 2]!;
  if (
    frame.tier !== benchTier ||
    frame.cpu === undefined ||
    !Number.isFinite(frame.cpu) ||
    !Number.isFinite(frame.elapsed) ||
    frame.cpu < 0 ||
    frame.elapsed < 0
  ) {
    error('Comparison interrupted · Missing timing or mismatched detail');
    return true;
  }
  const serial = frame.serial ?? 0;
  const gpu = serial > lastSerial && frame.gpu && Number.isFinite(frame.gpu) && frame.gpu > 0 ? frame.gpu : null;
  if (frames >= 8 && (frames - 8) % 32 > 1) {
    observations.push({
      pass: pass + 3,
      tick: input.tick,
      cpu: frame.cpu,
      total: frame.elapsed,
      gpu,
      tier: frame.tier,
    });
    sample.elapsed.push(frame.elapsed);
    sample.cpu.push(frame.cpu);
    if (gpu !== null) sample.gpu.push(gpu);
  }
  lastSerial = Math.max(lastSerial, serial);
  text('#bench', (pass ? 'R4' : 'R3') + '    ' + ++frames + ' / 136');
  if (frames === 136) {
    if (pass === 0) {
      pass = 1;
      launch();
      return true;
    }
    stop();
    saved = JSON.stringify(
      {
        width,
        height,
        run: 'Juniper / first-person study',
        seed: fixed.missionSeed,
        regionSeed: fixed.seed,
        tier: benchTier,
        units: 'ms',
        note: 'Completed worker frames. GPU is the latest new query or null and may refer to an earlier tick. CPU and GPU can overlap.',
        observations,
      },
      null,
      2,
    );
    $('#saveBench').hidden = false;
    text(
      '#mission',
      'Same patrol · 768 × 432 · 120 frames per pass\n' +
        samples
          .map(
            (s, i) =>
              'R' +
              (3 + i) +
              '   ' +
              quant(s.elapsed, 0.5) +
              ' ms median  /  ' +
              quant(s.elapsed, 0.95) +
              ' ms p95\nCPU ' +
              quant(s.cpu, 0.5) +
              ' ms    GPU ' +
              (s.gpu.length ? quant(s.gpu, 0.5) + ' ms' : 'n/a'),
          )
          .join('\n'),
    );
    text('#hint', 'Queue wait included. GPU uses the latest available query. CPU and GPU work can overlap.');
    return true;
  }
  return false;
}
function present(frame: Frame) {
  const s = frame.battle!;
  pending = false;
  if (issued && !issued.manual) {
    // The last patrol pose may arrive after a manual takeover. Preserve the new look delta.
    input.yaw = s.yaw + (input.yaw - issued.yaw);
    input.pitch = Math.min(1.2, Math.max(-1.2, s.pitch + (input.pitch - issued.pitch)));
  }
  // A final frame can land while paused. It cannot be requested again at tick 5400.
  if (!paired && (input.tick >= 5400 || s.dead)) {
    stop();
    text(
      '#mission',
      (s.dead || s.down ? 'Patrol down' : 'Crossing complete') +
        ' · ' +
        s.shots +
        ' rounds fired · ' +
        s.kills +
        ' kills · ' +
        s.wrecks +
        ' wrecks. ' +
        (s.power ? 'Grid online.' : 'Grid disabled.'),
    );
    return;
  }
  if (!running) return;
  if (document.hidden) {
    pause();
    return;
  }
  if (!busy.hidden) {
    busy.hidden = true;
    hud.hidden = false;
    wall = 0;
  }
  if (paired && compare(frame)) return;
  if (!paired && audible) {
    try {
      effects?.mix(s);
    } catch {
      mute();
    }
  }
  text('#clock', Math.floor(s.time / 60) + ':' + String(Math.floor(s.time % 60)).padStart(2, '0') + ' / 1:30');
  text(
    '#ammo',
    (s.down ? 'DOWN' : s.reload > 0 ? 'RELOAD' : String(s.ammo).padStart(2, '0') + '  /  ' + guns.Dorset!.mag) +
      '   ·   ' +
      Math.max(0, Math.ceil(s.hp)) +
      ' HP',
  );
  text('#circuit', s.power ? 'GRID ONLINE' : 'AUX POWER');
  text('#sector', input.manual ? 'SENTRY' : 'PATROL');
  $('#wounds').style.opacity = lowMotion ? '0' : String(Math.max(0, 0.84 - s.injury * 1.7));
  $('#track i').style.transform = 'scaleX(' + s.time / 90 + ')';
  $('#crosshair').hidden = !!s.down || (input.manual && aiming() && s.reload <= 0);
  nextFrame();
}
function launch() {
  worker?.terminate();
  pending = false;
  running = false;
  release();
  issued = undefined;
  input.tick = 0;
  input.yaw = 0;
  input.pitch = -0.027;
  input.dx = input.dz = 0;
  input.fire = false;
  elapsed = wall = frames = lastSerial = 0;
  root.classList.remove('inspect');
  root.classList.toggle('benchmark', paired);
  root.classList.toggle('hand', input.manual);
  text('#expand', 'Inspect');
  text('#bench', '');
  text('#progress', paired ? 'Profiling R' + (3 + pass) : 'Loading Juniper');
  menu.hidden = hud.hidden = true;
  busy.hidden = false;
  try {
    const canvas = document.createElement('canvas'),
      arms = document.createElement('canvas');
    canvas.width = arms.width = width;
    canvas.height = arms.height = height;
    viewport.replaceChildren(canvas, arms);
    const surface = canvas.transferControlToOffscreen(),
      layer = arms.transferControlToOffscreen();
    const url = URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' }));
    const job = (worker = new Worker(url));
    setTimeout(() => URL.revokeObjectURL(url), 0);
    job.onerror = (e) => {
      if (worker === job) error(e.message || 'Graphics worker unavailable');
    };
    job.onmessage = ({ data }: MessageEvent<Answer | { type: 'loading'; label: string }>) => {
      if (worker !== job) return;
      if (data.type === 'loading') {
        text('#progress', data.label);
        return;
      }
      if (data.type === 'ready') {
        text('#progress', 'Surveying Timberline');
        running = true;
        request();
      } else if (data.type === 'error') error(data.why);
      else present(data);
    };
    const assets = { ...ASSETS };
    delete assets.pictures;
    job.postMessage(
      { ...assets, type: 'start', crossing: true, baseline: paired && pass === 0, canvas: surface, arms: layer },
      [surface, layer],
    );
  } catch (e) {
    error(String(e));
  }
}
function start(manual: boolean, benchmark = false) {
  if (worker) stop();
  paired = benchmark;
  armAudio();
  pass = 0;
  input.manual = manual;
  text('#hint', controlsHint);
  $('#saveBench').hidden = true;
  observations.length = 0;
  if (paired) {
    benchTier = level() ?? 1;
    samples.length = 0;
    for (let i = 0; i < 2; i++) samples.push({ elapsed: [], cpu: [], gpu: [] });
  }
  launch();
}
$('#patrol').onclick = () => (worker ? resume() : start(false));
$('#manual').onclick = () => {
  if (worker && !input.manual) {
    input.manual = true;
    resume();
  } else start(!worker);
};
$('#compare').onclick = () => start(false, true);
if (!navigator.gpu || !HTMLCanvasElement.prototype.transferControlToOffscreen) {
  for (const id of ['#compare', '#manual', '#patrol']) $<HTMLButtonElement>(id).disabled = true;
  text('#hint', 'Live play needs WebGPU. Use the arrows to review captured frames or open the atlas.');
}
