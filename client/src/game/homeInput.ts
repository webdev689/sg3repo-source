import { unionLink } from '../net/unionLink.ts';
import type { CourtArchive, CourtPulse } from '../platform/courtPulse.ts';
import type { MarketSignal } from '../platform/envoys.ts';
// A frame of input for the first arrival and every later visit. Presentation only.
// The room keeps ticking the authoritative mission while the player explores.
import type { InputEvent, Pad } from '../platform/input.ts';
import type { UiMotion } from '../platform/uiMotion.ts';
import type { View } from '../platform/messages.ts';
import type { MissionFile } from '../rules/mission.ts';
import type { Registry } from '../mission/keel/keel.ts';
import type { Signal } from '../mission/arms/painter.ts';
import { orbitalTabSize } from '../mission/scene/quickOrbitals.ts';
import { gestureLabels, hubActions, hubParts, courtCommands } from './courtControls.ts';
import type { CommanderView } from './commanderView.ts';
import { TravelHold } from './travelHold.ts';
import { CourtDirectory, courtStrip, inside, type CityHud } from './courtDirectory.ts';
import type { CourtSpeech } from './homeSpeech.ts';
import type { TableFrame } from './frigateChart.ts';
import { WalkingKeys, walks } from './walkingKeys.ts';
import { belowTracker } from './watchTracker.ts';

/** Film seconds. The embedded transfer starts at skip and the court loop takes over at score. */
export const HOME_TIMING = { skip: 51, control: 56.5, score: 57 } as const;

export interface HomeFrame extends TableFrame {
  readonly commander?: CommanderView;
  readonly pulse?: CourtPulse;
  readonly archive?: CourtArchive;
  readonly visitPlace?: (place: 'terminal' | 'inspect', id?: string, outfits?: readonly ImageData[]) => void;
  readonly gesture?: 'salute' | 'wave';
  readonly stock?: MarketSignal;
  readonly marketPledge?: MissionFile['pledge'];
  readonly guideActive?: boolean;
  readonly welcome?: boolean;
  readonly largeCaptions?: boolean;
  readonly city?: CityHud;
  readonly meet?: (index: number, name: string, lines: readonly string[]) => void;
  readonly visitingEnvoy?: boolean;
  readonly nextLine?: boolean;
  /** Seconds since warp. The view changes under cover at 52.5, then settles on the player. */
  readonly time: number;
  /** Elapsed seconds of a return to the deck, until the screen covers at 1.5. */
  readonly departure?: number;
  /** The recruit's saved uniform and appearance. Standalone reviews may omit this. */
  readonly look?: MissionFile['look'];
  readonly title?: number | undefined;
  /** The same live hull registration as the bridge and the crossing. */
  readonly registry?: Registry;
  /** The worker owns speech. Standalone film previews can run without a score. */
  readonly speech?: Pick<CourtSpeech, 'follow' | 'stop'>;
  /** Plays one of the court's own sounds: a step, or a ward entered. */
  readonly hear?: (voice: 'court.step' | 'court.ward') => void;
  readonly safe?: readonly number[];
  readonly padMode?: boolean;
  /** Real seconds since the last frame, bounded for local movement. */
  readonly dt: number;
  /** Local movement axes, right and forward. Magnitude at most one. */
  readonly x: number;
  readonly z: number;
  /** Look delta this frame in radians, right and up. */
  readonly turn: number;
  readonly tilt: number;
  readonly sprint: boolean;
  readonly use: boolean;
  /** A mouse press asks for the pointer's lock, as in play: the look then follows the mouse with no button held. */
  readonly lock: boolean;
  readonly back: boolean;
  readonly steady: boolean;
  readonly touch: boolean;
  readonly alias: string;
}

/** The shared worker and review input boundary. The caller owns the flight clock. */
export interface HomeVisit {
  readonly time: number;
  readonly dt: number;
  readonly steady: boolean;
  readonly alias: string;
  readonly sens: number;
  readonly padSens?: number;
  readonly invertY?: boolean;
  /** Supplied only while the room and the view both allow boarding. */
  readonly board?: () => void;
  /** A desk has the input. */
  readonly desk?: boolean;
  readonly suggestion?: number;
  /** First Watch shows its tracker under the plate. */
  readonly guided?: boolean;
  readonly frigate?: boolean;
  /** Native Court visits can open the pause menu. */
  readonly pause?: () => void;
  /** View choice is shared with the bridge and stays local to this commander. */
  readonly toggleView?: () => void;
  readonly mute: () => void;
  readonly skip: () => void;
}

interface Press {
  readonly x: number;
  readonly y: number;
  readonly stick: boolean;
  readonly type: string;
  readonly button: number;
  lastX: number;
  lastY: number;
  tapped: boolean;
  /** Seconds held. */
  age: number;
}

/** Under the page's chat button, which starts 64 down or below First Watch's tracker and is 75 by 42 for a finger.
 *  Beside it where the glass ends too soon, as on a phone held upright. */
export function gestureBoxes(view: View, guided: boolean) {
  const { left, top, scale, w, h } = courtStrip(view);
  const chat = Math.max(top + 64 * scale, guided ? belowTracker(view) : 0);
  const tall = Math.max(44, 38 * scale);
  const under = chat + 48 + tall <= top + h;
  const x = left + 13 * scale + (under ? 0 : 78);
  const { camera } = courtCommands(view, true, false);
  // Short screens need the middle row for the move stick, whose top is 122 up, and the interaction prompt.
  const preferred = under ? chat + 48 : chat;
  const low = preferred + tall > top + h - 122 * scale;
  const y = Math.min(top + h - tall, low ? camera.y : preferred);
  const step = Math.max(46, Math.min(64 * scale, (camera.x - x) / 2));
  return [0, 1].map((i) => {
    const box = { x: x + i * step, y, w: Math.min(60 * scale, step - 2), h: tall };
    if (box.x + box.w <= camera.x || y + tall <= camera.y) return box;
    // Very narrow safe areas have only one space next to chat.
    return { x: left + w - 44, y: camera.y - 46, w: 44, h: 44 };
  });
}

/** A resting finger or a mouse held for looking is not an interaction. */
const TAP_MOST_S = 0.3;

const clamp = (value: number) => Math.max(-1, Math.min(1, value));
const axis = (value: number) => Math.sign(value) * (Math.max(0, Math.abs(value) - 0.15) / 0.85) ** 1.42;

/** Positions relative to the shorter side, with the same margins on glass and in the hit test. */
function layout(view: View) {
  const [top, right, bottom, left] = view.safe ?? [0, 0, 0, 0];
  const w = view.width / view.ratio;
  const h = view.height / view.ratio;
  const scale = Math.max(0.8, Math.min(w / 768, h / 432));
  return { w, h, scale, left, right: w - right, top, bottom: h - bottom };
}

// Keep all controls inside the safe area with separate hit boxes, even on a small phone.
function travelButtons(view: View, touch: boolean, pause: boolean) {
  const { left, right, top, scale: base } = layout(view);
  const tab = orbitalTabSize(touch);
  const span = pause ? tab.width + 26 : touch ? 146 : 167;
  const scale = Math.min(pause ? courtStrip(view).scale : Math.max(1, base), Math.max(0, right - left) / span);
  const y = top + (pause ? 12 : 11) * scale;
  const h = pause ? tab.height * scale : Math.max(touch ? 44 : 30, 30 * scale);
  const pad = Math.max(4, (44 - h) / 2);
  const button = (margin: number, width: number) => {
    const w = width * scale;
    const x = right - margin * scale - w;
    return {
      x,
      w,
      contains: (across: number, down: number) =>
        across >= x - 4 && across <= x + w + 4 && down >= y - pad && down <= y + h + pad,
    };
  };
  return {
    scale,
    y,
    h,
    vessel: pause ? button(13, tab.width) : button(12, touch ? 122 : 143),
  };
}

/** Separate from the mission's combat bindings so a turn or a tap cannot also fire, switch or pick up. */
export class HomeInput {
  private readonly keys = new Set<string>();
  /** Each key down, by where it sits on the keyboard: AltGr or Option pressed mid-hold renames its keyup. */
  private readonly keyOf = new Map<string, string>();
  private readonly walking = new WalkingKeys({ pressed: this.keys, keyOf: this.keyOf });
  /** The walk goes on from under a menu, the directory or a desk, with no film since: a walking key that only repeats
   *  went down there, where the page keeps the press. */
  private resumed = false;
  private readonly presses = new Map<number, Press>();
  private buttons: readonly boolean[] = [];
  private locked = false;
  private touch = false;
  private padMode = false;
  private hasPause = false;
  private guided = false;
  private frigate = false;
  private readonly directory = new CourtDirectory();

  guide(target: number) {
    this.directory.guide(target);
  }

  releaseGuide() {
    this.directory.releaseGuide();
  }

  clearGuide() {
    this.directory.clear();
  }

  private readonly travel: TravelHold;

  constructor(sound: ConstructorParameters<typeof TravelHold>[0] = () => undefined) {
    this.travel = new TravelHold(sound);
  }

  private get touchLayout(): boolean {
    return this.travel.layout(this.touch);
  }

  reset(touch = false, pad: Pad | null = null): void {
    this.waits([], touch, pad);
    this.walking.frame([], 'none');
    this.resumed = false;
  }

  /** Something else has the input, so everything is let go. As the walk goes on it has the walking keys still down
   *  back. */
  waits(events: readonly InputEvent[], touch = false, pad: Pad | null = null): void {
    this.walking.frame(events, 'screen');
    this.resumed = true;
    this.directory.close();
    this.travel.reset(pad);
    this.keys.clear();
    this.keyOf.clear();
    this.presses.clear();
    this.buttons = pad?.pressed ?? [];
    this.locked = false;
    this.touch = touch;
    this.padMode = !!pad?.pressed.some(Boolean);
  }

  pull(events: readonly InputEvent[], pad: Pad | null, view: View, visit: HomeVisit): HomeFrame {
    const { w, h, scale, left, right } = layout(view);
    // Hit the controls as drawn.
    const touchLayout = this.touchLayout;
    this.hasPause = !!visit.pause;
    this.frigate = !!visit.frigate;
    this.guided = !!visit.guided;
    const buttons = travelButtons(view, touchLayout, this.hasPause);
    const commands = this.hasPause ? courtCommands(view, touchLayout, this.padMode, this.frigate) : null;
    const { time, steady, alias, sens, mute, skip } = visit;
    const dt = Math.max(0, Math.min(0.1, visit.dt));
    let moving = time >= HOME_TIMING.control;
    // The directory takes one whole frame of input, even on dismissal. A tap must
    // never open a shop or finish a hold through the sheet.
    if (moving && visit.pause && commands) {
      const guide = this.directory.read(
        events,
        pad,
        this.buttons,
        view,
        this.locked,
        commands.directory,
        visit.suggestion,
      );
      if (guide.used) {
        if (this.frigate && this.directory.open) {
          this.directory.close();
          unionLink.open('social');
        }
        this.walking.frame(events, 'screen');
        this.resumed = true;
        this.travel.reset(pad);
        this.presses.clear();
        this.keys.clear();
        this.keyOf.clear();
        this.buttons = pad?.pressed ?? [];
        if (guide.touch !== undefined) {
          this.touch = guide.touch;
          this.padMode = guide.pad;
        }
        for (const event of events) if (event.kind === 'lock') this.locked = event.held;
        if (guide.pause) visit.pause();
        return {
          time,
          dt,
          steady,
          alias,
          touch: this.touch,
          padMode: this.padMode,
          sprint: false,
          use: false,
          lock: false,
          back: false,
          x: 0,
          z: 0,
          turn: 0,
          tilt: 0,
          city: this.directory.snapshot(view, visit.suggestion),
        };
      }
    }
    this.travel.frame(visit.dt, moving && !!visit.board && w > 0 && h > 0, buttons.vessel.contains);
    // Never carry a held direction or a finger from a film or seek into a new spawn.
    if (!moving) {
      this.keys.clear();
      this.presses.clear();
      this.resumed = false;
    }
    this.walking.frame(events, !moving ? 'none' : visit.desk ? 'screen' : 'walk');
    for (const press of this.presses.values()) press.age += dt;
    let gesture: HomeFrame['gesture'];
    let use = false,
      back = false,
      turn = 0,
      tilt = 0;
    let cut = false,
      camera = false,
      menu = false,
      lock = false;
    for (const event of events) {
      if (this.travel.read(event, this.locked, touchLayout)) {
        if (
          (event.kind === 'key' && event.down && !event.repeat) ||
          (event.kind === 'pointer' && event.phase === 'down')
        ) {
          this.padMode = false;
          this.touch = event.kind === 'pointer' && event.type === 'touch';
        }
        continue;
      }
      switch (event.kind) {
        case 'key': {
          let key = event.key.toLowerCase();
          const held = this.keyOf.get(event.code);
          if (held !== undefined && (event.repeat || !event.down)) key = held;
          if (!event.down) this.keyOf.delete(event.code);
          else if (event.code && !event.repeat) this.keyOf.set(event.code, key);
          // macOS sends no keyup for a key let go while Cmd is down.
          if (key === 'meta') {
            if (!event.down) {
              this.keys.clear();
              this.keyOf.clear();
            }
            break;
          }
          if (!event.down) {
            this.keys.delete(key);
            break;
          }
          if (event.repeat && !(this.resumed && walks(key))) break;
          this.touch = this.padMode = false;
          if (moving) this.keys.add(key);
          if (key === 'v') camera = true;
          if (key === 'g' || key === 'h') gesture = key === 'g' ? 'salute' : 'wave';
          if (key === 'u' || key === 'm') mute();
          if (key === 'p') menu = true;
          if (key === 'escape') {
            if (moving && visit.pause) menu = true;
            else back = true;
          }
          if (key === 'enter' || key === ' ') cut = true;
          if (key === 'enter' || key === 'e' || key === ' ') use = true;
          if (key === 'backspace' || key === 'q') back = true;
          break;
        }
        case 'pointer': {
          const { id, type, phase, x, y } = event;
          if (!(w > 0 && h > 0)) break;
          if (phase === 'down') {
            this.padMode = false;
            this.touch = type === 'touch';
            if (!moving) break;
            if (event.button === 2) {
              back = true;
              break;
            }
            if (event.button !== 0) break;
            // The lock hides the mouse alone: a finger still meets the drawn buttons and turns the view.
            const free = !this.locked || type !== 'mouse';
            if (commands && free && inside(commands.camera, x, y)) {
              camera = true;
              break;
            }
            if (commands && free && inside(commands.pause, x, y)) {
              menu = true;
              break;
            }
            if (this.touch && commands && visit.board && free) {
              const button = gestureBoxes(view, this.guided).findIndex((b) => inside(b, x, y));
              if (button >= 0) {
                gesture = button === 0 ? 'salute' : 'wave';
                break;
              }
            }
            const stick = this.touch && x - left < (right - left) * 0.43;
            // Acquiring pointer lock must not also interact.
            const taking = type === 'mouse' && !this.locked;
            lock ||= taking;
            this.presses.set(id, {
              x,
              y,
              stick,
              type,
              button: event.button,
              lastX: x,
              lastY: y,
              tapped: !stick && !taking,
              age: 0,
            });
            break;
          }
          const press = this.presses.get(id);
          if (!press) break;
          // A chord's other button let go is not this press's end.
          if (phase === 'up' && press.type === 'mouse' && event.button !== press.button) break;
          if (Math.hypot(x - press.x, y - press.y) > 7 * scale) press.tapped = false;
          if (phase === 'move' && !press.stick && !(this.locked && press.type === 'mouse')) {
            const gain = ((press.type === 'touch' ? 0.005 : 0.003) * sens) / scale;
            turn += (x - press.lastX) * gain;
            tilt -= (y - press.lastY) * gain;
          }
          press.lastX = x;
          press.lastY = y;
          if (phase !== 'move') {
            if (phase === 'up' && press.tapped && press.age < TAP_MOST_S) use = true;
            this.presses.delete(id);
          }
          break;
        }
        case 'move':
          if (this.locked && Math.abs(event.dx) + Math.abs(event.dy) < 610) {
            turn += event.dx * 0.0023 * sens;
            tilt -= event.dy * 0.0023 * sens;
            // A held pointer stands still: a press held while turning is a look, never an interaction.
            for (const press of this.presses.values()) {
              if (press.type === 'touch') continue;
              press.lastX += event.dx;
              press.lastY += event.dy;
              if (Math.hypot(press.lastX - press.x, press.lastY - press.y) > 7 * scale) press.tapped = false;
            }
          } else if (!this.locked) {
            for (const press of this.presses.values()) {
              if (press.type === 'touch') continue;
              turn += ((event.x - press.lastX) * 0.003 * sens) / scale;
              tilt -= ((event.y - press.lastY) * 0.003 * sens) / scale;
              press.lastX = event.x;
              press.lastY = event.y;
              if (Math.hypot(event.x - press.x, event.y - press.y) > 7 * scale) press.tapped = false;
            }
          }
          break;
        case 'wheel':
          break;
        case 'lock':
          this.locked = event.held;
          this.presses.clear();
          break;
        case 'blur':
          use = back = cut = menu = camera = false;
          turn = tilt = 0;
          this.reset(this.touch, pad);
          break;
      }
    }
    const tap = (index: number) => !!pad?.pressed[index] && !this.buttons[index];
    const stick = (index: number) => axis(pad?.axes[index] || 0);
    const key = (name: string) => Number(this.keys.has(name));
    if (!pad) this.padMode = false;
    if (pad?.standard && (pad.pressed.some(Boolean) || stick(0) || stick(1) || stick(2) || stick(3))) {
      this.touch = false;
      this.padMode = true;
    }
    camera ||= !!pad?.standard && tap(11);
    if (tap(14) || tap(15)) gesture = tap(14) ? 'salute' : 'wave';
    cut ||= tap(0);
    menu ||= tap(9);
    use ||= tap(0);
    back ||= tap(1);
    this.buttons = pad?.pressed ?? [];
    if (this.travel.finish(pad, use || back || menu)) {
      moving = false;
      visit.board?.();
    }
    if (time < HOME_TIMING.skip && (cut || menu || back)) skip();
    if (moving && menu && visit.pause) {
      moving = false;
      visit.pause();
    }
    if (moving && camera && !visit.desk && !menu && !use && !back) visit.toggleView?.();
    let x = key('d') - key('a') + stick(0);
    let z = key('w') - key('s') - stick(1);
    let sprint = this.keys.has('shift') || !!pad?.pressed[10];
    for (const press of this.presses.values()) {
      if (!press.stick) continue;
      x += clamp((press.lastX - press.x) / (34 * scale));
      z += clamp((press.y - press.lastY) / (34 * scale));
      sprint ||= press.y - press.lastY > 51 * scale;
    }
    const length = Math.max(1, Math.hypot(x, z));
    const stickGain = visit.padSens ?? 1;
    turn += dt * ((key('arrowright') - key('arrowleft')) * sens + stick(2) * stickGain) * 2.25;
    tilt += dt * ((key('arrowup') - key('arrowdown')) * sens - stick(3) * stickGain) * 1.65;
    if (visit.invertY && tilt) tilt *= -1;
    return {
      time,
      dt,
      steady,
      alias,
      touch: this.touch,
      padMode: this.padMode,
      ...(moving && visit.pause && { city: this.directory.snapshot(view) }),
      ...(moving && gesture && !use && !menu && !back && { gesture }),
      sprint: moving && sprint,
      use: moving && use,
      lock,
      back: moving && back,
      x: moving ? x / length : 0,
      z: moving ? z / length : 0,
      turn: moving ? turn : 0,
      tilt: moving ? tilt : 0,
    };
  }

  /** The tag layout uses logical pixels, while touch hit testing uses CSS pixels. */
  insets(view: View, width: number): readonly number[] {
    const { w, h, right, bottom, left } = layout(view);
    if (!(w > 0 && h > 0)) return [];
    const ratio = width / w;
    const buttons = travelButtons(view, this.touchLayout, this.hasPause);
    const { plate, zoom, tapeY } = courtStrip(view);
    const reserve = this.hasPause
      ? Math.max(
          buttons.y + buttons.h,
          plate.y + plate.h,
          tapeY + zoom * (this.directory.snapshot(view).target >= 0 ? 55 : 31),
        )
      : buttons.y + buttons.h;
    const footer = this.hasPause ? courtCommands(view, this.touchLayout, this.padMode).pause.y - 4 : bottom;
    return [(reserve + 4) * ratio, (w - right) * ratio, (h - footer) * ratio, left * ratio];
  }

  /** Draw in the same logical coordinates as the flight's HUD. */
  paint(
    ctx: OffscreenCanvasRenderingContext2D,
    view: View,
    width: number,
    canBoard: boolean,
    signal: Signal,
    motion?: UiMotion,
  ): void {
    if (this.directory.open) return;
    if (!this.touch && !canBoard && !this.hasPause) return;
    const { w, scale, left, bottom } = layout(view);
    if (!(w > 0)) return;
    const part = hubParts(ctx, width / w, motion);
    const touchLayout = this.touchLayout;
    const { vessel, y: top, h, scale: size } = travelButtons(view, touchLayout, this.hasPause);
    if (this.hasPause) {
      if (touchLayout && canBoard) {
        part('gestures', 3, () => {
          gestureLabels(ctx, gestureBoxes(view, this.guided), size);
        });
      } else part('gestures', 3, () => {});
      hubActions(
        ctx,
        signal,
        courtCommands(view, touchLayout, this.padMode, this.frigate),
        'VESSEL',
        canBoard ? { ...vessel, y: top, h } : null,
        this.travel.binding(this.touch, this.padMode),
        this.travel.progress,
        part,
      );
    } else if (canBoard) {
      const { touch, padMode } = this;
      part('travel', -4, () => {
        ctx.font = 'bold ' + 12 * size + 'px DM, monospace';
        ctx.textAlign = 'center';
        this.travel.paint(ctx, { ...vessel, y: top, h }, size, touch, padMode, 'VESSEL');
      });
    }
    if (!touchLayout) return;
    const press = [...this.presses.values()].find((finger) => finger.stick);
    const x = press?.x ?? left + 77 * scale,
      y = press?.y ?? bottom - 88 * scale;
    const disk = (x: number, y: number, radius: number, fill: string) => {
      ctx.beginPath();
      ctx.arc(x, y, radius * scale, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = '#b1d4cf8a';
      ctx.lineWidth = scale;
      ctx.stroke();
    };
    const across = (press?.lastX ?? x) - x;
    const down = (press?.lastY ?? y) - y;
    const gain = Math.min(1, (29 * scale) / (Math.hypot(across, down) || 1));
    part('stick', 0, () => {
      disk(x, y, 34, '#07131e75');
      disk(x + across * gain, y + down * gain, 11, '#c0e4e250');
    });
  }
}
