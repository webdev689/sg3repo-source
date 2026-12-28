import type { Pad } from '../platform/input.ts';

const VIEW = 8;
const START = 9;
const CHORD_MS = 150;
export type ChatAction = 'open' | 'back' | 'cycle' | 'choose' | 'previous' | 'next';

function withButton(pad: Pad, index: number, down: boolean): Pad {
  const buttons = [...pad.buttons];
  const pressed = [...pad.pressed];
  buttons[index] = Number(down);
  pressed[index] = down;
  return { ...pad, buttons, pressed };
}

/** PadReader only emits changes. Delay a lone menu button briefly so View + Start can span frames.
 *  A quick solo tap still needs one pressed frame followed by its real release. */
export class ChatPad {
  private last: Pad | null = null;
  private pending: { index: number; until: number } | null = null;
  private replay = false;
  private readonly held = new Set<number>();
  private readonly sticks = new Set<number>();

  /** A held control must return to neutral once before gameplay can use it again. */
  capture() {
    this.pending = null;
    this.replay = false;
    this.held.clear();
    this.sticks.clear();
    this.last?.pressed.forEach((pressed, index) => {
      if (pressed) this.held.add(index);
    });
    this.last?.axes.forEach((axis, index) => {
      if (Math.abs(axis) > 0.15) this.sticks.add(index >> 1);
    });
  }

  private released(pad: Pad) {
    for (const index of this.held) {
      if (!pad.pressed[index]) this.held.delete(index);
      else pad = withButton(pad, index, false);
    }
    if (!this.sticks.size) return pad;
    const axes = [...pad.axes];
    for (const pair of this.sticks) {
      const index = pair * 2;
      if (Math.max(Math.abs(axes[index] ?? 0), Math.abs(axes[index + 1] ?? 0)) <= 0.15) this.sticks.delete(pair);
      else axes.fill(0, index, index + 2);
    }
    return { ...pad, axes };
  }

  read(
    sample: Pad | null | undefined,
    mode: 'off' | 'ready' | 'active',
    act: (action: ChatAction) => void,
    now = performance.now(),
  ): Pad | null | undefined {
    const was = this.last;
    if (sample !== undefined) this.last = sample;
    if (!this.last) {
      if (sample === null) this.capture();
      return sample;
    }
    if (sample === undefined && !this.replay && !this.pending) return;
    this.replay = false;
    const pad = this.released(this.last);
    const tap = (index: number) => pad.pressed[index] && !was?.pressed[index];
    if (mode === 'active') {
      if (pad.standard) {
        if (tap(1) || tap(START)) act('back');
        else if (tap(4) || tap(5)) act('cycle');
        else if (tap(0)) act('choose');
        else if (tap(12) || tap(14)) act('previous');
        else if (tap(13) || tap(15)) act('next');
      }
      return;
    }
    if (mode === 'off' || !pad.standard) {
      this.pending = null;
      return pad;
    }
    const both = pad.pressed[VIEW] && pad.pressed[START];
    if (both && (this.pending ? now <= this.pending.until : tap(VIEW) && tap(START))) {
      this.capture();
      act('open');
      return;
    }
    if (!both && !this.pending && (tap(VIEW) || tap(START)))
      this.pending = { index: tap(VIEW) ? VIEW : START, until: now + CHORD_MS };
    if (!this.pending) return pad;
    const { index, until } = this.pending;
    if (!pad.pressed[index]) {
      this.pending = null;
      this.replay = true;
      return withButton(pad, index, true);
    }
    if (now < until) return sample === undefined ? undefined : withButton(pad, index, false);
    this.pending = null;
    return pad;
  }
}
