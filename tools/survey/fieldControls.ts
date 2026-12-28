import { measure } from './measure.ts';
import { packRegion } from '../../client/src/mission/operations/regionCopy.ts';
import type { Region } from '../../client/src/mission/operations/regions.ts';
// Local field controls and frame pacing. Track wall time separately from the fixed steps of the simulation.
import type { Camera } from '../../client/src/mission/render/g.ts';
import { button, canvas, find, list, lit, press, say, show } from './controls.ts';
import type { Hands } from './hands.ts';
import type { Frame } from './messages.ts';

export function pacing() {
  let scale = 1,
    last = 0,
    samples = 0,
    elapsed = 0,
    work = 0;
  const reset = () => {
    last = 0;
    samples = 0;
    elapsed = work = 0;
  };
  const frame = (now: number, ms: number, auto = true) => {
    const dt = now - last;
    if (last && dt > 0) {
      elapsed += dt;
      work += ms;
      samples++;
    }
    last = now;
    if (samples < 1 || elapsed < 800) return;
    const fps = (samples * 1000) / elapsed;
    const report = { fps, worker: work / samples, scale: auto ? scale : 1 };
    if (samples >= 18) {
      if (auto && fps < 30) scale = Math.max(0.65, scale - 0.1);
      if (auto && fps > 52) scale = Math.min(1, scale + 0.05);
      reset();
    }
    return report;
  };
  function conserve() {
    reset();
    scale = Math.min(scale, 0.72);
  }
  return { frame, reset, conserve, scale: () => scale };
}

export function fieldControls(hands: Hands, fire: () => void) {
  let gun = true,
    aim = false,
    cockpit = true,
    driving = false,
    walking = false,
    clock = 6.5;
  let facing: Camera | undefined,
    sent: Region | undefined,
    previous = -1;
  const pace = pacing(),
    timer = measure();
  const refresh = () => {
    show('soldier', walking);
    show('actions', walking);
    show('onFoot', !driving);
    show('inCar', driving);
    show('aim', gun && !driving);
    show('gun', !driving);
    show('trigger', gun);
    say('gun', gun ? 'Holster' : 'Sentry');
    say('cockpit', cockpit ? 'Chase' : 'Cabin');
    lit('aim', aim);
    button('aim').setAttribute('aria-pressed', String(aim));
  };
  const sight = (on: boolean) => {
    aim = on && walking && gun && !driving;
    refresh();
  };
  const toggle = () => {
    gun = !gun;
    sight(false);
  };
  const view = () => {
    if (!driving) return;
    cockpit = !cockpit;
    timer.cancel();
    refresh();
  };
  press('gun', toggle);
  press('aim', () => sight(!aim));
  press('cockpit', view);
  press('recover', () => hands.action('recover'));
  press('vehicle', () => hands.action('vehicle'));
  press('jump', () => hands.action('jump'));
  press('skid', () => hands.action('slide'));
  press('trigger', fire);
  const hold = (id: string, set: (on: boolean) => void) => {
    const el = button(id);
    let owner: number | undefined;
    el.addEventListener('pointerdown', (e) => {
      if (owner !== undefined || e.button !== 0) return;
      owner = e.pointerId;
      el.setPointerCapture(e.pointerId);
      set(true);
    });
    const clear = () => {
      owner = undefined;
      set(false);
    };
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      el.addEventListener(event, (e) => {
        if (owner === e.pointerId) clear();
      });
    return clear;
  };
  const stopSprint = hold('run', (on) => hands.sprint(on));
  const stopBrake = hold('brake', (on) => hands.brake(on));
  const render = canvas('render');
  render.oncontextmenu = (e) => e.preventDefault();
  // Like the mission page, use native mouse events for the middle of a chord. A
  // pointerup is only sent when the final mouse button is released.
  let secondary = false;
  const raise = (e: MouseEvent) => {
    if (e.button !== 2 || secondary) return;
    secondary = true;
    sight(true);
  };
  const release = () => {
    if (secondary) sight(false);
    secondary = false;
  };
  render.addEventListener('pointerdown', raise);
  render.addEventListener('mousedown', raise);
  const lower = (e: MouseEvent) => {
    if (e.button === 2) release();
  };
  addEventListener('pointerup', lower);
  addEventListener('mouseup', lower);
  for (const event of ['pointercancel', 'lostpointercapture'] as const)
    render.addEventListener(event, (e) => {
      if (e.pointerType !== 'touch') release();
    });
  const changed = () => {
    pace.reset();
    timer.cancel();
  };
  const pause = () => {
    changed();
    stopSprint();
    stopBrake();
    secondary = false;
    sight(false);
  };
  addEventListener('blur', pause);
  addEventListener('resize', changed);
  for (const key of ['weather', 'hour', 'resolution']) {
    const select = list(key);
    select.addEventListener('change', () => {
      changed();
      select.blur();
    });
  }
  press('hold', changed);
  const perf = () => {
    const visible = find('meter').hasAttribute('hidden');
    show('meter', visible);
    show('record', visible);
    show('compare', visible);
    if (!visible) {
      timer.cancel();
      show('result', false);
    }
    lit('perf', visible);
  };
  press('perf', perf);
  document.addEventListener('visibilitychange', pause);
  return {
    pause,
    conserve: pace.conserve,
    // A replacement drawing worker has neither the current land nor an outstanding frame.
    resend() {
      sent = undefined;
      facing = undefined;
      previous = -1;
      pause();
    },
    reset(walk: boolean) {
      walking = walk;
      driving = false;
      pause();
    },
    preset(aimed: boolean, driver: boolean) {
      gun = true;
      if (driver) {
        cockpit = true;
        hands.action('vehicle');
      }
      sight(aimed);
    },
    key(key: string) {
      if (key === 'p') perf();
      if (key === 'k' && walking && !driving) toggle();
      if (key === 'v') view();
      if (key === 'x') sight(!aim);
    },
    driverView() {
      cockpit = true;
      gun = true;
      pause();
    },
    armed: () => walking && gun && !driving,
    request(dt: number, cam: Camera | undefined, region: Region) {
      facing = cam;
      const survey = sent === region ? undefined : packRegion(region);
      sent = region;
      const hour = list('hour').value;
      if (hour === 'cycle') clock = (clock + dt * 0.12) % 24;
      const scale =
        Math.min(1.35, 1080 / innerWidth, 770 / innerHeight) *
        (list('resolution').value === 'auto' ? pace.scale() : list('resolution').value === 'eco' ? 0.72 : 1);
      return {
        survey,
        economy: list('resolution').value === 'eco' || (list('resolution').value === 'auto' && pace.scale() < 0.76),
        motion: walking ? hands.motion(dt) : undefined,
        gun,
        aim,
        cockpit,
        hour: hour === 'cycle' ? Math.floor(clock * 12) / 12 : hour ? Number(hour) : undefined,
        width: Math.max(1, Math.round(innerWidth * scale)),
        height: Math.max(1, Math.round(innerHeight * scale)),
      };
    },
    received(frame: Frame, cam: Camera | undefined) {
      if (previous !== frame.epoch) {
        pace.reset();
        previous = frame.epoch;
      }
      const now = performance.now();
      timer.frame(now, frame.epoch);
      const meter = pace.frame(now, frame.elapsed, list('resolution').value === 'auto');
      if (meter)
        say(
          'meter',
          Math.round(meter.fps) +
            ' fps · ' +
            Math.round(meter.worker) +
            ' ms worker · ' +
            Math.round((list('resolution').value === 'eco' ? 0.72 : meter.scale) * 100) +
            '% · ' +
            ['Low', 'Mid', 'Full'][frame.tier ?? 2],
        );
      const m = frame.motion;
      if (!m || !walking || !cam || !facing) return cam;
      if (driving !== m.driving) {
        driving = m.driving;
        pause();
      }
      say('vehicle', driving ? 'Exit' : m.near ? 'Enter' : 'Call Panther');
      say(
        'status',
        frame.feedback ||
          (driving
            ? Math.round(3.6 * Math.abs(m.speed)) + ' km/h · gear ' + m.gear
            : (m.sprint ? 'Sprint' : m.mode) + ' · ' + Math.round(100 * m.stamina) + '% stamina'),
      );
      return {
        ...frame.cam,
        yaw: frame.cam.yaw + cam.yaw - facing.yaw,
        pitch: frame.cam.pitch + cam.pitch - facing.pitch,
      };
    },
  };
}
