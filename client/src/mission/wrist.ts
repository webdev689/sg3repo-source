// Local navigation only. The room keeps running while the display is raised.
import type { MissionState } from '../rules/mission.ts';
import { rescueFree, rescueStep } from './scene/rescueGuide.ts';
import { unbriefed } from './scene/guidance.ts';
import { listed } from './scene/missionHud.ts';
import type { Edges } from './scene/screen.ts';
import { stageOf } from '../platform/introStage.ts';
import { called, mountOf } from './mount.ts';
import { UI_ENTER, UI_EXIT } from '../platform/uiMotion.ts';

export type WristKey = 'm' | 'escape' | 'up' | 'down' | 'enter' | 'focusA' | 'focusB' | 'zoom';
export const projection = {
  left: 36,
  right: 732,
  top: 20,
  bottom: 344,
  divider: 496,
  tasks: 106,
  taskHeight: 64,
  mapX: 46,
  mapY: 62,
  mapWidth: 438,
};
/** Rescue replaces the equipment strip with the carry controls. */
export function rescueOpener(e: Edges) {
  return [62 + e.l, 23 + e.t] as const;
}
/** How far under the unit's origin the pictures of its arms end. */
const armsEnd = 588;
export function unitOrigin(e: Edges) {
  // Centre within the safe area, leaving both corners clear of a phone cutout. A screen about as high as it is wide has
  // it lower, so that the arms still come in from under the screen.
  return [(e.l + e.r) / 2, Math.max((e.t + e.b) / 2, e.h - armsEnd)] as const;
}

type TaskPin = { x: number; y: number; key: 'focusA' | 'focusB' };
/** Test taps against the visible map marks before falling back to map zoom. */
export function selectControl(x: number, y: number, pins: readonly TaskPin[] = []): WristKey | null {
  const p = projection;
  if (x < p.left || x > p.right || y < p.top || y > p.bottom) return null;
  if (x >= 644 && y < 58) return 'escape';
  if (x < p.divider) {
    if (y < 56) return x >= 385 ? 'zoom' : null;
    if (y < p.mapY || y >= p.mapY + (222 * p.mapWidth) / 406 || x < p.mapX || x >= p.mapX + p.mapWidth) return null;
    let chosen: TaskPin | undefined,
      nearest = 20;
    for (const pin of pins) {
      const d = Math.hypot(x - pin.x, y - pin.y);
      if (d < nearest) {
        nearest = d;
        chosen = pin;
      }
    }
    return chosen?.key ?? 'zoom';
  }
  if (x < p.divider + 12 || x > p.right - 16 || y < p.tasks || y >= p.tasks + 2 * p.taskHeight) return null;
  const dy = y - p.tasks;
  if (dy % p.taskHeight >= p.taskHeight - 6) return null;
  return dy < p.taskHeight ? 'focusA' : 'focusB';
}

const chair = (seat: MissionState['ride']) => (seat && called(seat) ? seat.chair : undefined);

export class Wrist {
  readonly pins: TaskPin[] = [];
  raised = false;
  progress = 0;
  target = -1;
  zoom = false;
  tap = -1;
  clock = 0;
  private stage = '';
  private seat: MissionState['ride'];
  get active() {
    return this.raised || this.progress > 0;
  }
  tracked(run: Pick<MissionState, 'step'>) {
    return this.stage === run.step ? this.target : -1;
  }
  reset() {
    this.pins.length = 0;
    this.progress = 0;
    this.raised = false;
    this.tap = -1;
    this.stage = '';
    this.seat = undefined;
    this.target = -1;
    this.zoom = false;
  }
  /** Input and the latest room snapshot must agree before drawing, even if that tick freezes the view. */
  current(run: MissionState) {
    const phase = rescueStep(run);
    if (run.step !== this.stage || run.dead || run.paused || run.hurt > 0.72 || (phase && !rescueFree(phase)))
      return false;
    return this.seat?.id === run.ride?.id && chair(this.seat) === chair(run.ride);
  }
  advance(delta: number, run: MissionState, playable: boolean, steady: boolean) {
    if (!this.active) return;
    if (!playable || !this.current(run)) {
      this.reset();
      return;
    }
    const dt = Math.max(0, Math.min(0.1, delta));
    this.clock += dt;
    if (this.tap >= 0) this.tap += dt;
    // The exterior camera projects the panel directly. Only the soldier has to raise an arm.
    const span = this.seat ? (this.raised ? UI_ENTER : -UI_EXIT) : this.raised ? 0.5 : -0.35;
    this.progress = steady ? Number(this.raised) : Math.max(0, Math.min(1, this.progress + dt / span));
  }
  input(key: WristKey, run: MissionState): boolean {
    const phase = rescueStep(run);
    if (phase && (!rescueFree(phase) || !['m', 'escape', 'zoom', 'enter'].includes(key))) return false;
    if (key === 'm') {
      if (this.raised) {
        this.raised = false;
        return true;
      }
      if (
        run.dead ||
        run.hurt > 0.72 ||
        stageOf(run.step).screen === 'hub' ||
        (run.pursuit && mountOf(run)) ||
        run.p.motion?.kind === 'climb' ||
        run.p.motion?.kind === 'mantle' ||
        run.action === 'frag' ||
        run.action === 'throw'
      )
        return false;
      this.clock = 0;
      this.pins.length = 0;
      if (this.stage !== run.step) {
        this.zoom = false;
        this.target = -1;
      }
      this.stage = run.step;
      this.seat = run.ride;
      this.tap = -1;
      this.raised = true;
      return true;
    }
    if (!this.raised) return false;
    if (key === 'escape') {
      this.raised = false;
      return true;
    }
    if (key === 'zoom' || key === 'enter') {
      this.tap = 0;
      this.zoom = !this.zoom;
      this.pins.length = 0;
      return true;
    }
    if (key !== 'up' && key !== 'focusA' && key !== 'down' && key !== 'focusB') return false;
    if (run.sortie || run.conquest || run.expedition) {
      const picked = listed(run, this.target, key === 'down' || key === 'focusB');
      if (picked === undefined) return false;
      this.tap = 0;
      this.target = this.target === picked ? -1 : picked;
      return true;
    }
    if (run.sites?.length !== 2 || unbriefed(run.step, run.furthestZ ?? run.p.z)) return false;
    const i = key === 'up' || key === 'focusA' ? 0 : 1;
    if (run.sites[i]?.linked) return false;
    this.tap = 0;
    this.target = this.target === i ? -1 : i;
    return true;
  }
}
