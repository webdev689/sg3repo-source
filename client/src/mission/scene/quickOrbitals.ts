// The mission chooses which hardpoints the soldier carries. Their shortcuts stay
// in the same order when a charge is spent, a crate lands or a cooldown starts.
import { fieldKeys, type FieldControls } from '../../platform/keyBindings.ts';
import { fieldMotion } from '../hudMotion.ts';
import { keycap, type InputMode } from '../arms/hud.ts';
import { C, painter, type Painter, type Signal } from '../arms/painter.ts';
import type { BroughtPiece } from '../../rules/ordnance.ts';
import type { Prefs } from '../../platform/messages.ts';
import type { Run, Profile } from '../run.ts';
import { handsFull } from '../squad.ts';
import type { Edges } from './screen.ts';
import { fieldCalls } from './supportCue.ts';
import { stageOf } from '../../platform/introStage.ts';
import { ordnanceIcon, pieceOf } from '../../platform/ordnance.ts';

type Kit = Pick<Profile, 'practice' | 'drill' | 'boostPack'>;
type State = Pick<Run, 'step' | 'support' | 'blade' | 'brought' | 'works'> & {
  profile: Kit;
  squad?: Run['squad'] | undefined;
  expedition?: Run['expedition'] | undefined;
};
const gatling = [1] as const,
  relay = [4] as const,
  field = [2, 3, 4] as const,
  light = [2, 3] as const;

export function orbitalSlots({ step, profile, support, blade, brought, squad, expedition }: State): readonly number[] {
  if (expedition || !support || blade?.drawn || handsFull({ squad })) return [];
  if (brought) return brought.map(({ slot }) => slot);
  const stage = stageOf(step);
  if (stage.heavy || stage.heavyInbound || (profile.drill && stage.heavyLanded)) return gatling;
  if (fieldCalls(step)) return profile.boostPack || profile.practice || profile.drill ? light : field;
  if (stage.relay && (support.available[3] || support.selected === 4 || support.flight?.slot === 4)) return relay;
  return [];
}

/** Whether the wrist takes a call for `slot` now. One the Fletcher has no pass left for sends it to rearm. */
export function orbitalReady({ support, brought }: Pick<Run, 'support' | 'brought'>, slot: number): boolean {
  const piece = brought?.find((one) => one.slot === slot);
  return piece ? piece.ready || rearms(piece) : !!support?.available[slot - 1];
}
export const rearms = ({ away, left }: BroughtPiece) => away === false && left === 0;

const fieldGap = 15;
const buttons = ['A', 'B', 'X', 'Y'];
export const orbitalKey = (row: number, pad: boolean) => (pad ? buttons[row % 4]! : String(row + 1));
export function orbitalTabSize(touch: boolean) {
  return { width: touch ? 103 : 129, height: touch ? 29 : 23 };
}

export function orbitalLayout(e: Edges, touch: boolean, slots: readonly number[] = []) {
  const right = 755 + e.r - (touch ? 46 : 0);
  // Every row is as wide as the longest name needs with its uses or its wait after it.
  const row = Math.max(160, ...slots.map((slot) => 83 + 6 * (pieceOf(slot)?.name.length ?? 0)));
  const top = 12 + e.t,
    tab = orbitalTabSize(touch),
    // The weapon needs its full 28 rows. The input target follows the visible plate.
    stride = touch || (slots.length <= 4 && slots.includes(1)) ? 32 : 23;
  const bottom = top + tab.height + stride * slots.length + (slots.length > 4 ? fieldGap : 0);
  return { right, left: right - row, row, top, ...tab, stride, bottom };
}

/** Whether the open list covers the button at (x, y) on a touch screen. Only one with Conquest's field support in it
 *  comes down as far as the buttons, and takes the taps there. */
export function orbitalsCover(run: State, e: Edges, x: number, y: number, radius: number): boolean {
  const slots = orbitalSlots(run);
  if (slots.length <= 4) return false;
  const { left, right, bottom } = orbitalLayout(e, true, slots);
  return x + radius > left && x - radius < right && y - radius < bottom;
}

export function orbitalHit(
  run: State,
  e: Edges,
  x: number,
  y: number,
  touch: boolean,
  open: boolean,
): number | 'tab' | null {
  const slots = orbitalSlots(run);
  if (!slots.length) return null;
  const { right, left, top, bottom, width, height, stride } = orbitalLayout(e, touch, slots);
  if (y < top || x >= right) return null;
  if (y < top + height && x >= right - width) return 'tab';
  if (!open || x < left || y >= bottom) return null;
  let u = y - (top + height);
  if (slots.length > 4 && u >= 4 * stride) {
    if (u < 4 * stride + fieldGap) return 0;
    u -= fieldGap;
  }
  return u % stride < 2 ? 0 : (slots[Math.floor(u / stride)] ?? 0);
}

export function orbitalStatus(run: State, slot: number) {
  const s = run.support!;
  const piece = run.brought?.find((one) => one.slot === slot);
  if (s.flight?.slot === slot || (slot === 1 && stageOf(run.step).heavyInbound)) return 'INBOUND';
  if (slot === 2 && s.crate && !piece) return 'DEPLOYED';
  if (piece?.away) return 'REARMS ' + clock(piece.wait);
  if (piece && rearms(piece)) return 'REARM';
  if (piece ? piece.left === 0 : slot === 3 && s.strikes === 0) return 'EMPTY';
  const wait = piece?.wait ?? s.cooldown[slot - 1] ?? 0;
  if (wait > 0) return clock(wait);
  if (!orbitalReady(run, slot) || s.flight) return 'WAIT';
  if (s.selected === slot) return 'ARMED';
  if (piece && slot === 2 && s.crate) return 'READY';
  if (piece?.left !== undefined) return 'X' + piece.left;
  return slot === 3 ? 'X' + s.strikes : '';
}
/** A wait as the wrist says it: in seconds, or in minutes and seconds once it is long. */
const clock = (wait: number): string => {
  const seconds = Math.ceil(wait);
  return seconds < 100 ? seconds + 'S' : Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
};

const shut = ['##...##', '.##.##.', '..###..', '...#...'],
  opened = shut.toReversed();
/** The mark on a tab a finger opens and shuts. */
export const chevron = (open: boolean) => (open ? opened : shut);

/** The same compact orbital control handles the return to the vessel in Sol Court. */
export function orbitalTab(
  p: Painter,
  x: number,
  top: number,
  width: number,
  height: number,
  accent: string,
  title: 'VESSEL' | 'SOL COURT' | 'ORBITALS',
  key: string,
  open = false,
  casting: 'CAST' | 'LET GO' | false = false,
  ordnanceMode?: Prefs['ordnanceMode'],
  mode: InputMode = 'keys',
) {
  const { box, text, bevel, mask } = p;
  const right = x + width,
    y = top + Math.floor(height / 2);
  bevel(x, top, width, height, 5, C.ink, open ? '#112733f5' : C.glass, true);
  box(x + 6, top + 1, 25, 1, accent);
  // Small orbital emblem, slanted ring around a planet.
  p.circle(x + 14, y, 4, accent);
  p.line(x + 6, y + 4, x + 22, y - 4, C.night);
  p.line(x + 6, y + 5, x + 22, y - 3, C.ice);
  box(x + 18, y - 6, 3, 2, C.ice);
  text(title, x + 28, y - 3, C.ice);
  if (key || title !== 'ORBITALS') {
    const action = title === 'ORBITALS' && mode === 'keys' && ordnanceMode !== 'hold' ? 'TAP' : 'HOLD';
    text(casting || action, right - (key ? 45 : 32), y - 3, casting ? C.gold : C.cloud);
    // What lets a held beacon go is the key that chose it.
    if (key && casting !== 'LET GO') keycap(p, key, right - 18, y - 5, accent);
  } else mask(right - 18, y - 1, chevron(open), accent);
}
export function drawOrbitals(
  ctx: OffscreenCanvasRenderingContext2D,
  signal: Signal,
  run: Pick<Run, 'step' | 'support' | 'dead' | 'blade' | 'brought' | 'works' | 'squad'>,
  profile: Kit,
  e: Edges,
  mode: InputMode,
  open: boolean,
  art: OffscreenCanvas | undefined,
  prefs?: FieldControls,
) {
  const state = { ...run, profile };
  const slots = orbitalSlots(state);
  // A closed list gives its space straight back to the radio. Paint the last of the
  // list in its own layer, before any widened caption uses that space.
  if (!open || run.dead || !slots.length) fieldMotion.draw(ctx, 'orbitalList', null);
  if (run.dead || !slots.length) return;
  const touch = mode === 'touch',
    pad = mode === 'pad';
  const { right, left, row, top, width, height, stride } = orbitalLayout(e, touch, slots);
  const p = painter(
    {
      rect(x, y, w, h, c) {
        ctx.fillStyle = c;
        ctx.fillRect(x, y, w, h);
      },
      icon: () => {},
    },
    signal,
  );
  const { box, text, bevel } = p;
  const x = right - width;
  const armed = run.support?.selected;
  const busy = !!run.support?.flight || stageOf(run.step).heavyInbound;
  const ready = slots.some((slot) => orbitalReady(run, slot));
  const casting = !!armed && !open && (run.brought ? 'LET GO' : 'CAST');
  const accent = busy ? C.gold : ready ? C.teal : C.blue;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  fieldMotion.draw(ctx, 'orbitalTab', () =>
    orbitalTab(
      p,
      x,
      top,
      width,
      height,
      accent,
      'ORBITALS',
      touch ? '' : pad ? '↑' : fieldKeys(prefs).orbitals,
      open,
      casting,
      prefs?.ordnanceMode,
      mode,
    ),
  );
  if (open)
    fieldMotion.draw(ctx, 'orbitalList', () => {
      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i]!,
          { id, name: said, tint: color } = pieceOf(slot)!;
        const name = said.toUpperCase();
        const enabled = orbitalReady(run, slot) && !busy;
        const status = orbitalStatus(state, slot);
        const tint = enabled ? color : C.blue;
        if (i === 4) {
          const y = top + height + stride * i;
          box(left, y + 1, row, fieldGap - 1, C.ink);
          text(pad ? 'Field support  RB + ABXY' : 'FIELD SUPPORT', left + 6, y + 5, C.gold);
        }
        const start = top + height + stride * i + 2 + (i >= 4 ? fieldGap : 0),
          mid = start + Math.floor((stride - 2) / 2);
        bevel(left, start, row, stride - 2, 3, C.ink, '#091420f5');
        box(left + 1, start + 4, 1, stride - 10, tint);
        if (!touch) keycap(p, orbitalKey(i, pad), left + 5, mid - 5, enabled ? C.ice : C.blue);
        // The intro teaches the full weapon profile. Keep its badge visible while the inventory sheet loads.
        if (slot === 1 && !run.brought && art) {
          const x = left + (touch ? 7 : 23);
          box(x, mid - 12, 64, 24, C.steel);
          ctx.drawImage(art, x, mid - 14, 64, 28);
          text(name, x + 70, mid - 9, enabled ? C.ice : C.blue);
          text(status || 'READY', x + 70, mid + 2, tint);
          box(right - 11, mid - 2, 4, 4, tint);
          continue;
        }
        ordnanceIcon(p, id, left + (touch ? 8 : 24), mid - 7, tint);
        text(name, left + (touch ? 31 : 45), mid - 3, enabled ? C.ice : C.blue);
        if (status) {
          const room = touch ? 40 : row - 45 - name.length * 6 - 8;
          const k = Math.min(1, room / (6 * status.length));
          if (k < 1) {
            ctx.font = '8px Space, sans-serif';
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = tint;
            ctx.fillText(status, right - 6, mid + 1, room);
          } else text(status, right - 6, mid - 3, tint, 1, 1);
        } else box(right - 11, mid - 1, 4, 4, tint);
      }
    });
  ctx.restore();
}
