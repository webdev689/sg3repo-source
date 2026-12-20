// Wrist controls are local to the game worker. Only normal, validated mission commands
// reach the room. The room keeps running while the display is raised.
import type { MissionCommand, MissionState } from '../rules/mission.ts';
import { rescueFree, rescueStep } from './scene/rescueGuide.ts';
import { unbriefed } from './scene/guidance.ts';
import type { Edges } from './scene/screen.ts';

// Both sides of the projection are always drawn. Focus tells the keyboard and pad
// which action to confirm, and has no effect on direct selection by touch.
export type Focus = 'map' | 'orbitals';
const commands = ['selectGatling', 'selectSupply', 'selectStrike'] as const;
export function armCommand(s: MissionState['support'], slot: number): MissionCommand | null {
  if (!s || slot < 0 || slot >= commands.length || s.flight) return null;
  if (s.selected === slot + 1) return 'cancelOrbital';
  return s.available[slot] ? (commands[slot] ?? null) : null;
}

export type WristKey =
  'm' | 'o' | 'prev' | 'escape' | 'up' | 'down' | 'next' | 'enter' | 'focusA' | 'focusB' | 'zoom' | 'arm';
export const projection = {
  left: 36,
  right: 732,
  top: 20,
  bottom: 344,
  divider: 464,
  tasks: 81,
  taskHeight: 40,
  slots: 474,
  stride: 61,
  slotY: 199,
  buttonY: 292,
};
export function opener(step: string, e: Edges, rescue = false) {
  return step === 'boss' || rescue ? ([62 + e.l, 23 + e.t] as const) : ([384 + e.x, 24 + e.t] as const);
}
export function unitOrigin(e: Edges) {
  // Centre within the safe area, leaving both corners clear of a phone cutout.
  return [(e.l + e.r) / 2, (e.t + e.b) / 2] as const;
}

/** The same logical rectangles used to draw the panel and to intercept touches. */

export function selectControl(x: number, y: number): WristKey | number | null {
  const p = projection;
  if (x < p.left || x > p.right || y < p.top || y > p.bottom) return null;
  if (x >= 680 && y < 64) return 'escape';
  if (x < p.divider) return y > 54 ? 'zoom' : null;
  if (y >= p.tasks && y < p.tasks + 2 * p.taskHeight) return y < p.tasks + p.taskHeight ? 'focusA' : 'focusB';
  if (x < p.slots || x >= p.slots + p.stride * 4) return null;
  if (y >= p.slotY && y < 254) return Math.floor((x - p.slots) / p.stride);
  if (y >= p.buttonY && y < 335) return 'arm';
  return null;
}
export class Wrist {
  focus: Focus = 'map';
  raised = false;
  progress = 0;
  slot = 0;
  target = -1;
  zoom = false;
  tap = -1;
  clock = 0;
  private stage = '';
  private request: MissionCommand | null = null;
  get active() {
    return this.raised || this.progress > 0;
  }
  tracked(run: Pick<MissionState, 'step'>) {
    return this.stage === run.step ? this.target : -1;
  }
  reset() {
    this.progress = 0;
    this.raised = false;
    this.tap = -1;
    this.request = null;
    this.stage = '';
    this.target = -1;
    this.zoom = false;
  }
  // Loss of control, a change of checkpoint, or a hit aborts an unconfirmed beacon command.
  advance(delta: number, run: MissionState, playable: boolean, steady: boolean): MissionCommand | null {
    if (!this.active && !this.request) return null;
    const phase = rescueStep(run);
    if (!playable || run.step !== this.stage || run.dead || run.hurt > 0.72 || (phase && !rescueFree(phase))) {
      this.reset();
      return null;
    }
    const dt = Math.max(0, Math.min(0.1, delta));
    this.clock += dt;
    if (this.tap >= 0) this.tap += dt;
    this.progress = steady
      ? Number(this.raised)
      : Math.max(0, Math.min(1, this.progress + dt / (this.raised ? 0.5 : -0.35)));
    if (this.active) return null;
    const command = this.request;
    this.request = null;
    return command;
  }
  input(key: WristKey | number, run: MissionState): boolean {
    const phase = rescueStep(run);
    if (phase && (!rescueFree(phase) || !['m', 'escape', 'zoom', 'enter'].includes(String(key)))) return false;
    if (key === 'm' || key === 'o') {
      const focus = key === 'm' ? 'map' : 'orbitals';
      if (this.raised && this.focus === focus) {
        this.raised = false;
        return true;
      }
      if (!this.raised) {
        if (
          run.dead ||
          run.hurt > 0.72 ||
          run.step === 'orbit' ||
          run.p.motion?.kind === 'climb' ||
          run.p.motion?.kind === 'mantle' ||
          run.action === 'frag' ||
          run.action === 'throw'
        )
          return false;
        const support = run.support;
        this.slot = support?.selected ? support.selected - 1 : Math.max(0, support?.available.findIndex(Boolean) ?? 0);
        this.clock = 0;
        this.request = null;
        if (this.stage !== run.step) {
          this.zoom = false;
          this.target = -1;
        }
        this.stage = run.step;
        this.tap = -1;
      } else this.tap = 0;
      this.raised = true;
      this.focus = focus;
      return true;
    }
    if (!this.raised) return false;
    this.tap = 0;
    if (key === 'escape') {
      this.raised = false;
      return true;
    }

    if (key === 'prev' || key === 'next') {
      this.focus = key === 'prev' ? 'map' : 'orbitals';
      return true;
    }
    if (typeof key === 'number') {
      if (!Number.isInteger(key) || key < 0 || key >= 4) return false;
      this.focus = 'orbitals';
      this.slot = key;
      return true;
    }
    if (key === 'zoom' || (key === 'enter' && this.focus === 'map')) {
      this.focus = 'map';
      this.zoom = !this.zoom;
      return true;
    }
    if (key === 'arm' || key === 'enter') {
      this.focus = 'orbitals';
      const selection = armCommand(run.support, this.slot);
      if (!selection) return false;
      this.request = selection;
      this.raised = false;
      return true;
    }
    if (key === 'focusA' || key === 'focusB' || this.focus === 'map') {
      if (run.sites?.length !== 2 || unbriefed(run.step, run.furthestZ ?? run.p.z)) return false;
      const i = key === 'up' || key === 'focusA' ? 0 : 1;
      if (run.sites[i]?.linked) return false;
      this.focus = 'map';
      this.target = this.target === i ? -1 : i;
      return true;
    }
    this.slot = (this.slot + (key === 'up' ? 3 : 1)) % 4;
    return true;
  }
}
