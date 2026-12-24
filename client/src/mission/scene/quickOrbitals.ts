// The mission chooses which hardpoints the soldier carries. Their shortcuts stay
// in the same order when a charge is spent, a crate lands or a cooldown starts.
import { guns } from '../arms/guns.ts';
import { drawCompactGun, keycap, type InputMode } from '../arms/hud.ts';
import { C, painter, type Painter, type Signal } from '../arms/painter.ts';
import type { Run, Profile } from '../run.ts';
import { handsFull } from '../squad.ts';
import type { Edges } from './screen.ts';
import { fieldCalls } from './supportCue.ts';
import { stageOf } from '../../platform/introStage.ts';

type Kit = Pick<Profile, 'practice' | 'drill' | 'boostPack'>;
type State = Pick<Run, 'step' | 'support' | 'blade'> & { profile: Kit; squad?: Run['squad'] | undefined };
const gatling = [1] as const,
  relay = [4] as const,
  field = [2, 3, 4] as const,
  light = [2, 3] as const;

export function orbitalSlots({ step, profile, support, blade, squad }: State): readonly number[] {
  if (!support || blade?.drawn || handsFull({ squad })) return [];
  const stage = stageOf(step);
  if (stage.heavy || stage.heavyInbound || (profile.drill && stage.heavyLanded)) return gatling;
  if (fieldCalls(step)) return profile.boostPack || profile.practice || profile.drill ? light : field;
  if (stage.relay && (support.available[3] || support.selected === 4 || support.flight?.slot === 4)) return relay;
  return [];
}

export const boostTint = '#82ccfa';
const specs = [
  ['GATLING', C.gold],
  ['FIELD SUPPLIES', '#93e4b5'],
  ['KINETIC STRIKE', '#ff987a'],
  ['BOOST PACK', boostTint],
] as const;
const buttons = ['A', 'B', 'X', 'Y'];
export function orbitalTabSize(touch: boolean) {
  return { width: touch ? 103 : 129, height: touch ? 29 : 23 };
}

export function orbitalLayout(e: Edges, touch: boolean, slots: readonly number[] = []) {
  const right = 755 + e.r - (touch ? 46 : 0);
  return {
    right,
    left: right - 160,
    top: 12 + e.t,
    ...orbitalTabSize(touch),
    // The weapon needs its full 28 rows. The input target follows the visible plate.
    stride: touch || slots.includes(1) ? 32 : 23,
  };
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
  const { right, left, top, width, height, stride } = orbitalLayout(e, touch, slots);
  if (y < top || x >= right) return null;
  if (y < top + height && x >= right - width) return 'tab';
  if (!open || x < left) return null;
  const u = y - (top + height);
  if (u < 0 || u >= stride * slots.length) return null;
  return u % stride < 2 ? 0 : (slots[Math.floor(u / stride)] ?? 0);
}

export function orbitalStatus(run: State, slot: number) {
  const s = run.support;
  if (!s) return 'OFF';
  if (s.flight?.slot === slot || (slot === 1 && stageOf(run.step).heavyInbound)) return 'INBOUND';
  if (slot === 2 && s.crate) return 'DEPLOYED';
  if (slot === 3 && s.strikes === 0) return 'EMPTY';
  const wait = s.cooldown[slot - 1] ?? 0;
  if (wait > 0) return Math.ceil(wait) + 'S';
  if (!s.available[slot - 1] || s.flight) return 'WAIT';
  if (s.selected === slot) return 'ARMED';
  return slot === 3 ? 'X' + s.strikes : '';
}

export function payload(p: Painter, slot: number, x: number, y: number, c: string) {
  const { box, line } = p;
  if (slot === 2) {
    box(x, y + 2, 16, 3, C.blue);
    box(x + 1, y + 5, 14, 8, '#425866');
    for (const i of [2, 12]) box(x + i, y + 2, 2, 11, '#8699a1');
    box(x + 5, y + 8, 6, 2, c);
    box(x + 7, y + 6, 2, 6, c);
  } else if (slot === 3) {
    for (const i of [0, 5, 10]) {
      line(x + i, y + 9, x + i + 4, y + 1, c);
      line(x + i + 1, y + 9, x + i + 5, y + 1, c);
      box(x + i, y + 9, 3, 1, c);
    }
    box(x, y + 12, 13, 1, C.cloud);
    box(x + 4, y + 11, 6, 1, C.hot);
  } else boostIcon(p, x, y, c);
}

/** The same twin jets identify the pack in Orbitals and above the weapon. */
export function boostIcon(p: Painter, x: number, y: number, c: string) {
  const { box, mask } = p;
  box(x + 5, y + 1, 6, 9, '#647689');
  box(x + 6, y + 2, 4, 7, '#293643');
  mask(x + 6, y + 2, ['.##.', '#..#', '....', '.##.', '#..#'], c);
  for (const i of [0, 11]) {
    box(x + i + 1, y + 2, 3, 8, C.blue);
    box(x + i, y + 7, 5, 2, c);
    box(x + i + 1, y + 11, 3, 1, c);
    box(x + i + 2, y + 13, 1, 1, c);
  }
}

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
  casting = false,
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
    text(casting ? 'CAST' : 'HOLD', right - (key ? 45 : 32), y - 3, casting ? C.gold : C.cloud);
    if (key) keycap(p, key, right - 18, y - 5, accent);
  } else mask(right - 18, y - 1, chevron(open), accent);
}
export function drawOrbitals(
  ctx: OffscreenCanvasRenderingContext2D,
  signal: Signal,
  run: Pick<Run, 'step' | 'support' | 'dead' | 'blade' | 'squad'>,
  profile: Kit,
  e: Edges,
  mode: InputMode,
  open: boolean,
  icons: ImageBitmap | undefined,
) {
  if (run.dead || run.blade?.drawn) return;
  const state = { step: run.step, profile, squad: run.squad, ...(run.support ? { support: run.support } : {}) };
  const slots = orbitalSlots(state);
  if (!slots.length) return;
  const touch = mode === 'touch',
    pad = mode === 'pad';
  const { right, left, top, width, height, stride } = orbitalLayout(e, touch, slots);
  const p = painter(
    {
      rect(x, y, w, h, c) {
        ctx.fillStyle = c;
        ctx.fillRect(x, y, w, h);
      },
      icon: (row, x, y) => drawCompactGun(ctx, icons, row, x, y),
    },
    signal,
  );
  const { box, text, bevel } = p;
  const x = right - width;
  const armed = run.support?.selected;
  const busy = !!run.support?.flight || stageOf(run.step).heavyInbound;
  const ready = slots.some((slot) => run.support?.available[slot - 1]);
  const accent = busy ? C.gold : ready ? C.teal : C.blue;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  orbitalTab(p, x, top, width, height, accent, 'ORBITALS', touch ? '' : pad ? '↑' : 'Q', open, !!armed && !open);
  if (open) {
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i]!,
        [name, color] = specs[slot - 1]!;
      const enabled = !!run.support?.available[slot - 1] && !busy;
      const status = orbitalStatus(state, slot);
      const tint = enabled ? color : C.blue;
      const start = top + height + stride * i + 2,
        mid = start + Math.floor((stride - 2) / 2);
      bevel(left, start, 160, stride - 2, 3, C.ink, '#091420f5');
      box(left + 1, start + 4, 1, stride - 10, tint);
      if (!touch) keycap(p, pad ? buttons[i]! : String(i + 1), left + 5, mid - 5, enabled ? C.ice : C.blue);
      if (slot === 1) {
        const x = left + (touch ? 7 : 23);
        box(x, mid - 12, 64, 24, C.steel);
        p.icon(guns['Gatling']!.icon, x, mid - 14);
        text(name, x + 70, mid - 9, enabled ? C.ice : C.blue);
        text(status || 'READY', x + 70, mid + 2, tint);
        box(right - 11, mid - 2, 4, 4, tint);
        continue;
      }
      payload(p, slot, left + (touch ? 8 : 24), mid - 7, tint);
      text(name, left + (touch ? 31 : 45), mid - 3, enabled ? C.ice : C.blue);
      if (status) {
        const room = touch ? 40 : 160 - 45 - name.length * 6 - 8;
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
  }
  ctx.restore();
}
