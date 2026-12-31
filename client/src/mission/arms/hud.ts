// On foot the pilot and vitals share the upper-left corner. The weapon and gear
// stack grows upward from the lower-left safe inset.
import { fieldKeys, type FieldControls } from '../../platform/keyBindings.ts';
import type { SoldierRank } from './soldierRank.ts';
import { badgeState, drawPortraitBadge } from '../../platform/portrait/badge.ts';
import type { Edges } from '../scene/screen.ts';
import { drawRounds, drawSpares, ordnanceReticle, type Aimed, type Spares } from './ordnanceHud.ts';
import { C, TAU, clamp, type Painter } from './painter.ts';

const round = Math.round;

/** Where the instruments sit on the 768×432 grid. */
export interface Layout {
  cx: number;
  cy: number;
  foot: number;
  x: number;
  end: number;
  vitals: number;
  hub: number;
  top: number;
  mode: InputMode;
}

export type InputMode = 'keys' | 'pad' | 'touch';
export interface Identity {
  callsign: string;
  soldierRank?: SoldierRank;
  portrait: OffscreenCanvas;
  mode: InputMode;
  prefs?: FieldControls;
}

export const gearRow = { height: 37, gap: 4, width: 44, gunWidth: 164, left: 13, foot: 419 } as const;
export function gearPosition(e: Edges, isThrow: boolean) {
  const { left, gunWidth, gap, height, foot } = gearRow;
  return { x: left + gunWidth + gap + e.l, y: foot + e.b - height - (isThrow ? 0 : height + gap) };
}

export function keycapPlate(p: Painter, x: number, y: number, tint: string, width: number) {
  p.bevel(x, y, width, 11, 2, C.ink, tint);
  p.box(x + 2, y + 9, width - 4, 1, '#18223657');
}

// The Signal sheet has no guaranteed punctuation or arrow coverage. Paint these
// with the same seven rows as the existing pad icons, including on the strip.
const symbols: Readonly<Record<string, readonly string[]>> = {
  '←': ['...#...', '..##...', '.######', '#######', '.######', '..##...', '...#...'],
  '→': ['...#...', '...##..', '######.', '#######', '######.', '...##..', '...#...'],
  '↑': ['...#...', '..###..', '.#####.', '#######', '..###..', '..###..', '..###..'],
  '↓': ['..###..', '..###..', '..###..', '#######', '.#####.', '..###..', '...#...'],
  Shift: ['...#...', '..#.#..', '.#...#.', '###.###', '..#.#..', '..#.#..', '..###..'],
  Space: ['.......', '.......', '.......', '#.....#', '#.....#', '#######', '.......'],
  '-': ['.....', '.....', '.....', '#####'],
  '=': ['.....', '.....', '#####', '.....', '#####'],
  '[': ['.###.', '.#...', '.#...', '.#...', '.#...', '.#...', '.###.'],
  ']': ['.###.', '...#.', '...#.', '...#.', '...#.', '...#.', '.###.'],
  ';': ['.....', '..##.', '..##.', '.....', '..##.', '..##.', '.##..'],
  "'": ['..##.', '..##.', '..#..'],
  ',': ['.....', '.....', '.....', '.....', '..##.', '..##.', '.##..'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.##..', '.##..'],
  '`': ['.##..', '..##.', '...#.'],
  '\\': ['#....', '#....', '.#...', '..#..', '...#.', '....#', '....#'],
};

export function keyLegend(p: Painter, key: string, center: number, top: number, compact = false) {
  const icon = (compact || key.length === 1) && symbols[key];
  if (icon) p.mask(Math.floor(center - icon[0]!.length / 2), top, icon, C.night);
  else p.text(key, center, top, C.night, 1, 0.5);
}

/** Hotkeys share the same ink, size and depression across all equipment. */
export function keycap(p: Painter, key: string, x: number, y: number, tint: string, width = 14) {
  keycapPlate(p, x, y, tint, width);
  keyLegend(p, key, x + width / 2, y + 2, true);
}

/** The compact inventory strip has its own authored pixels, including the Gatling drum. */
export function drawCompactGun(
  ctx: OffscreenCanvasRenderingContext2D,
  strip: ImageBitmap | undefined,
  row: number,
  x: number,
  y: number,
) {
  if (strip) ctx.drawImage(strip, 0, row * 28, 64, 28, x, y, 64, 28);
}

/** The same anchor drives inventory, the active magazine, the stowed gun and reload timing. */
export function fieldLayout(e: Edges, mode: InputMode = 'keys'): Layout {
  const { left, foot, gunWidth: hub } = gearRow;
  const x = left + e.l;
  return {
    x,
    hub,
    end: x + hub,
    foot: foot + e.b,
    mode,
    top: 12 + e.t,
    cx: 384 + e.x,
    cy: 216 + e.y,
    vitals: 151,
  };
}

/** A weapon as the hub shows it. */
export interface Slot {
  name: string;
  type: string;
  ammo: string;
  icon: number;
  /** A second press of 2 draws support when the soldier carries both personal guns. */
  hotkey?: 2;
  rounds: number;
  max: number;
  reserve: number;
  /** For charge weapons whose thermal limit is independent of their supply. */
  heat?: number;
  /** What an ordnance weapon has instead of a reserve of loose rounds. */
  spares?: Spares;
}
/** The rounds in a weapon as the hub counts them: a tank's as a share of it. */
const countOf = ({ ammo, rounds, max }: Slot) => (ammo === 'fuel' ? Math.ceil((100 * rounds) / max) : rounds);

/** What the instruments show, as `panel` reads it from the game's snapshot. */
export interface HudState {
  /** Active melee actions temporarily lock firearm input. */
  stowed?: boolean;
  time: number;
  hp: number;
  maxHp: number;
  lagHp: number;
  stamina: number;
  maxStamina: number;
  exhausted: boolean;
  slots: (Slot | null)[];
  slot: number;
  aim: boolean;
  sprint: boolean;
  speed: number;
  bloom: number;
  spin: number;
  hurt: number;
  reload: number | null;
  swap: number | null;
  frag: boolean;
  call: boolean;
  warning: string;
  /** The amount left stands out for whoever keeps count of it. */
  counted?: boolean;
  dead: boolean;
  toast?: string;
  /** What an ordnance weapon's reticle turns and opens by. */
  aimed?: Aimed;
}

/** What the vitals read. In a turret the hull is the gunner's health, and the second rail is what the gun can still
 *  fire before it locks. */
export type Vitals = Pick<HudState, 'hp' | 'maxHp' | 'lagHp' | 'stamina' | 'maxStamina' | 'exhausted' | 'hurt'> & {
  turret?: true;
  hideStamina?: true;
};

const hullIcon = [
  '...#####...',
  '..#.....#..',
  '.#.......#.',
  '###########',
  '#.#######.#',
  '###########',
  '.##.....##.',
];
const barrelIcon = ['........', '#######.', '####....', '#######.', '####....', '##......', '##......'];

export const staminaIcon = [
  '.....###',
  '....###.',
  '...###..',
  '..###...',
  '.#######',
  '...####.',
  '...###..',
  '..###...',
  '..##....',
  '.##.....',
] as const;

// The ten slanted segments are shared by health, stamina and the Boost Pack.
export function fieldRail(
  p: Painter,
  left: number,
  ty: number,
  width: number,
  h: number,
  val: number,
  c: string,
  hi: string,
  lo: string,
  lag = 0,
) {
  const { box, dot } = p;
  const filled = round(val * width);
  box(left - 1, ty - 1, width + 4, h + 2, C.ink);
  const skewAt = (row: number) => Math.floor((h - row - 1) / 4),
    toneAt = (row: number) => (row === 0 ? hi : row >= h - 2 ? lo : c);
  for (let row = 0, high = 1; row < h; row += high) {
    const skew = skewAt(row),
      tone = toneAt(row);
    // Under the top one, the rows that share a slant and a colour are laid as one.
    high = 1;
    while (row > 0 && row + high < h && skewAt(row + high) === skew && toneAt(row + high) === tone) high++;
    box(left + skew, ty + row, width, high, '#2b3443');
    if (lag > val) box(left + skew, ty + row, round(lag * width), high, C.gold);
    box(left + skew, ty + row, filled, high, tone);
    if (row === 1 && filled > 0) dot(left + skew + filled - 1, ty + row, C.ice);
    for (let j = 1; j < 10; j++) box(left + skew + round((width * j) / 10), ty + row, 1, high, C.ink);
  }
}

/** The vitals: health and stamina rails and their counts. */
function vitals(p: Painter, l: Layout, s: Vitals, low: boolean) {
  const { box, bevel, text, mask, line } = p;
  const w = l.vitals,
    x = l.x + 59,
    y = l.top + 17;
  const hp = clamp(s.hp / s.maxHp),
    st = clamp(s.stamina / s.maxStamina);
  const danger = low || s.hurt > 0.63;
  bevel(x, y, w, 43, 6, C.ink, C.glass, true);
  box(x + 5, y + 3, 19, 37, '#192331');
  bevel(x + 3, y + 4, 21, 18, 3, '#5e2833', danger ? '#841c26' : '#391d2b');
  if (s.turret) {
    mask(x + 8, y + 10, hullIcon, C.ink);
    mask(x + 8, y + 9, hullIcon, C.ice);
  } else {
    box(x + 8, y + 11, 11, 4, C.ink);
    box(x + 11, y + 8, 5, 10, C.ink);
    box(x + 8, y + 10, 11, 5, C.blood);
    box(x + 11, y + 7, 5, 11, C.blood);
    box(x + 9, y + 11, 9, 3, C.ice);
    box(x + 12, y + 8, 3, 9, C.ice);
  }
  bevel(x + 3, y + 23, 21, 16, 3, '#25434a', '#11272c');
  mask(x + 9, y + 26, s.turret ? barrelIcon : staminaIcon, s.exhausted ? C.gold : C.teal);
  fieldRail(
    p,
    x + 28,
    y + 7,
    w - 61,
    11,
    hp,
    danger ? '#ff8d5c' : '#ed554d',
    '#ff9980',
    '#ac2935',
    clamp(s.lagHp / s.maxHp),
  );
  fieldRail(p, x + 28, y + 27, w - 61, 8, st, s.exhausted ? C.amber : '#60cbbb', C.teal, '#278782');
  text('' + Math.ceil(Math.max(0, s.hp)), x + w - 6, y + 9, low ? C.warn : C.ice, 1, 1);
  if (!s.hideStamina) text('' + Math.ceil(s.stamina), x + w - 6, y + 28, s.exhausted ? C.gold : C.teal, 1, 1);
  line(x + 25, y + 22, x + w - 5, y + 22, C.steel);
  box(x + 7, y + 1, 16, 1, low ? C.warn : C.blue);
  // The field nameplate has its own warning area.
  if (s.hurt > 0.05) {
    box(x + 2, y + 5, 2, 16, C.warn);
    box(x + 4, y + 3, round((w - 10) * s.hurt), 1, C.warn);
  }
}

/** Joined to the field portrait, or a location or vendor emblem in Sol Court. */
export function fieldNameplate(
  ctx: OffscreenCanvasRenderingContext2D,
  p: Painter,
  x: number,
  y: number,
  width: number,
  name: string,
  accent: string,
  reserved = 0,
) {
  p.bevel(x, y, width, 21, 5, C.ink, '#0c1622f2', true);
  p.box(x + 6, y + 1, 32, 1, accent);
  ctx.fillStyle = C.hot;
  ctx.font = '11.5px Space, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(name.toUpperCase(), x + 13, y + 13, width - 23 - reserved);
}

// Draw the crew portrait at its authored 56 px. Keep the compact status in
// a separate part of the nameplate so a long callsign never obscures it.
export function fieldVitals(ctx: OffscreenCanvasRenderingContext2D, p: Painter, l: Layout, s: Vitals, id: Identity) {
  const x = l.x,
    y = l.top,
    end = x + 59 + l.vitals;
  const { box, text } = p;
  const { critical, accent } = badgeState(s.hp, s.maxHp, s.hurt, s.turret);
  const status = critical ? 'CRITICAL' : s.exhausted ? (s.turret ? 'TOO HOT' : 'WINDED') : '';
  const tint = critical ? C.warn : C.gold;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  fieldNameplate(ctx, p, x + 53, y, l.vitals + 6, id.callsign, accent, status ? status.length * 6 + 5 : 0);
  if (status) text(status, end - 7, y + 6, tint, 1, 1);
  vitals(p, l, s, critical);
  ctx.restore();
  drawPortraitBadge(ctx, p, x, y, id, accent);
  box(x + 60, y + 24, 2, 8, critical ? C.warn : C.blood);
  box(x + 60, y + 44, 2, 7, s.exhausted ? C.gold : C.teal);
}

const accents: Record<string, string> = {
  heat: '#ff7661',
  fluid: '#81bbff',
  charge: '#8fe1ac',
  magazine: '#dac0f6',
  drum: '#ffcb7b',
  fuel: '#ff9a3c',
  grenades: '#f3d288',
};

/** The weapon hub: the weapon in hand, its rounds and reload rail, and the stowed one above it. */
export function hub(p: Painter, l: Layout, s: HudState, prefs?: FieldControls) {
  const keys = fieldKeys(l.mode === 'keys' ? prefs : undefined);
  const slotKey = (number: number) => (number === 1 ? keys.primary : keys.secondary);
  const { box, bevel, text, icon, line } = p;
  const active = s.slots[s.slot]!,
    other = s.slots[1 - s.slot],
    w = l.hub,
    x = l.end - w,
    y = l.foot - 47;
  const low = active.rounds <= Math.max(1, active.max * 0.2),
    color = low ? C.warn : accents[active.ammo]!;
  if (other) {
    const top = y - 31;
    bevel(x, top, w, 29, 5, C.ink, '#101b29ef', true);
    box(x + 22, top + 4, 62, 21, '#283548');
    icon(other.icon, x + 21, top, false);
    if (!s.stowed) keycap(p, slotKey(other.hotkey ?? 2 - s.slot), x + 5, top + 9, C.cloud);
    text(other.name, x + 89, top + 5, C.cloud);
    text(String(countOf(other)).padStart(2, '0') + (other.ammo === 'fuel' ? '%' : ''), x + 89, top + 16, C.ice);
    const sx = x + w - 19;
    // The longest names run over the keycap, which then stands under them.
    const under = other.name.length > 9 ? 6 : 0;
    if (!s.stowed && l.mode !== 'touch') keycap(p, l.mode === 'pad' ? 'Y' : keys.switch, sx, top + 9 + under, C.cloud);
    if (!s.stowed)
      p.mask(
        sx - 13,
        top + (under ? 17 : other.name.length > 7 ? 15 : 11),
        ['......#..', '.......#.', '#########', '.........', '#########', '.#.......', '..#......'],
        C.gold,
      );
  }
  bevel(x, y, w, 47, 6, C.ink, C.glass, true);
  const split = 73,
    ammoX = x + split + 6;
  line(x + split, y + 4, x + split, y + 39, C.steel);
  box(x + 6, y + 1, 23, 1, color);
  box(x + 4, y + 14, split - 8, 23, '#263245');
  icon(active.icon, x + Math.floor((split - 64) / 2), y + 11, false);
  if (s.stowed) {
    // A held blade exposes no numbered holster.
    text(active.name, x + 6, y + 5, C.hot);
  } else {
    const compact = active.name.length > 8;
    keycap(p, slotKey(1 + s.slot), x + 5, y + 3, color, compact ? 10 : 14);
    text(active.name, x + (compact ? 18 : 23), y + 5, C.hot);
  }
  const count = countOf(active);
  const digits = String(count).padStart(active.ammo === 'grenades' ? 1 : 2, '0');
  // The longest names run over where the large digits stand, and so does the Lobber's fuse.
  const fuse = active.spares?.fuse;
  const numScale = active.name.length > 9 || fuse ? 2 : 3;
  const heat = active.heat ?? 1 - active.rounds / active.max;
  // A fitted Crimson kit spends a finite reserve and vents independently.
  // Its rail still shows heat while the two counts show shots and charge.
  const heatOnly = active.ammo === 'heat' && active.heat === undefined;
  const right = heatOnly ? Math.round(100 * heat) + '%' : String(active.reserve);
  // Keep the main digits fixed as warnings and reload cues come and go.
  const bottom = y + (numScale === 3 ? 31 : 29),
    edge = l.end - 6;
  text(digits, ammoX, bottom - numScale * 7, low ? C.warn : s.counted ? C.gold : C.ice, numScale);
  if (active.spares) {
    if (active.ammo === 'fuel') text('%', ammoX + digits.length * 6 * numScale, bottom - 7, color);
    drawSpares(p, edge, bottom, active.spares);
    if (fuse) text(fuse, ammoX, y + 5, fuse === 'HIT' ? C.gold : C.teal);
  } else text(right, edge, bottom - 7, s.counted ? C.gold : active.ammo === 'heat' ? color : C.cloud, 1, 1);
  if (!heatOnly && !active.spares) text('/', edge - 1 - right.length * 6, bottom - 7, C.lip, 1, 1);
  const ratio = active.ammo === 'heat' ? heat : active.rounds / active.max;
  const value = s.reload !== null ? s.reload : s.swap !== null ? s.swap : ratio;
  box(x + 6, y + 39, w - 12, 4, C.ink);
  box(x + 6, y + 39, w - 12, 3, C.steel);
  box(x + 6, y + 39, round((w - 12) * value), 3, s.reload !== null || s.swap !== null ? C.gold : color);
  for (let i = 1; i <= 9; i++) box(x + 6 + round((w - 12) * i * 0.1), y + 39, 1, 3, C.ink);
  if (active.ammo === 'grenades' && value === ratio) drawRounds(p, x + 6, y + 39, w - 12, active, color);
  if (s.stowed) {
    text('STOWED', edge, y + 9, C.cloud, 1, 1);
    return;
  }
  if (s.reload !== null || s.swap !== null || s.warning) {
    const msg =
      s.swap !== null
        ? s.frag
          ? 'THROW'
          : s.call
            ? 'CALL'
            : 'SWAP'
        : s.reload !== null
          ? active.ammo === 'heat'
            ? 'VENT'
            : 'LOAD'
          : s.warning;
    text(msg, edge - (s.warning ? 16 : 0), y + 9, s.warning ? C.warn : C.gold, 1, 1);
  }
  if (s.swap === null && s.reload === null) {
    const tint = low ? C.warn : C.cloud;
    if (l.mode !== 'touch') keycap(p, l.mode === 'pad' ? 'X' : keys.reload, edge - 13, y + 5, tint);
    if (!s.warning)
      p.mask(
        edge - 26,
        y + 7,
        ['..####..', '.#....#.', '##.....#', '###....#', '.......#', '.#....#.', '..####..'],
        tint,
      );
  }
}

/** The reticle's gap from the centre, pixels. The separation is also available to the host's shot solver. */
function aimGap(kind: string, aim: boolean, speed: number, bloom: number, spin: number) {
  const base = ({ rifle: 5, handgun: 5, lmg: 6, sniper: 8, shotgun: 13 } as Record<string, number>)[kind] ?? 12;
  const motion = clamp(speed / 5) * 5;
  return round(
    (base + motion) * (aim ? 0.63 : 1) + clamp(bloom, 0, 9) * (aim ? 0.55 : 1) - (kind === 'gatling' ? spin * 3 : 0),
  );
}

/** The reticle: the weapon's sight, the sprint chevrons, and the reload ring. The scene owns contact feedback. */
export function reticle(p: Painter, l: Layout, s: HudState) {
  const { dot, box, arc, line, text } = p,
    x = l.cx,
    y = l.cy,
    k = s.slots[s.slot]!.type;
  const c = C.ice,
    outline = '#040a13';
  const gap = aimGap(k, s.aim, s.speed, s.bloom, s.spin);
  const bar = (i: number, j: number, w: number, h: number, color = c) => {
    box(x + i - 1, y + j - 1, w + 2, h + 2, outline);
    box(x + i, y + j, w, h, color);
  };
  const circle = (r: number, a: number, b: number, color = c) => {
    for (const d of [-1, 1, 0]) arc(x, y, r + d, a, b, d ? outline : color);
  };
  const slash = (a: number, b: number, u: number, v: number, color = c) => {
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) if (i * j === 0) line(x + a + i, y + b + j, x + u + i, y + v + j, outline);
    line(x + a, y + b, x + u, y + v, color);
  };
  const disabled = s.reload !== null || s.swap !== null;
  const ordnance = k === 'gatling' || k === 'flamethrower' || k === 'lobber';
  const sight = s.aim && !ordnance;
  const ready = !disabled && !s.sprint && !s.dead;
  if (ready && !sight) {
    if (k === 'rifle' || k === 'handgun') {
      bar(-gap - 5, 0, 6, 1);
      bar(gap, 0, 6, 1);
      bar(0, gap, 1, 5);
      bar(0, -gap - 3, 1, 4);
    }
    if (k === 'lmg') {
      for (const d of [-1, 1]) {
        bar(d * gap - (d === -1 ? 6 : 0), 0, 7, 2);
        bar(d * (gap + 6), -3, 1, 4);
        bar(d * (gap + 3), 3, 1, 2, C.gold);
      }
      bar(0, -gap - 3, 1, 4);
      bar(-1, gap, 3, 2);
    }
    if (k === 'shotgun') {
      for (let i = 0; i < 4; i++) {
        const a = ((i + 0.5) * TAU) / 4;
        circle(gap, a - 0.56, a + 0.56);
        const u = round(Math.sin(a - 0.7854)),
          v = -round(Math.cos(a - 0.7854));
        bar((gap + 2) * u, (gap + 2) * v, 1, 1, C.gold);
      }
    }
    if (k === 'sniper') {
      bar(0, -gap - 4, 1, 5);
      bar(0, gap, 1, 5);
      for (const i of [-1, 1]) {
        bar(i * gap - (i < 0 ? 8 : 0), 0, 9, 1);
        bar(i * (gap + 5), -2, 1, 5);
      }
      for (let j = 0; j < 2; j++) dot(x, y + 3 + j * 3, C.gold);
    }
    if (ordnance) ordnanceReticle({ bar, circle }, s, k, gap);
    else bar(0, 0, 1, 1, C.hot);
  }
  if (s.sprint && !disabled) {
    for (const j of [0, 4]) {
      slash(-4, 4 + j, 0, j);
      slash(0, j, 4, 4 + j, C.teal);
    }
  }
  if (disabled && !s.dead) {
    const progress = s.reload ?? s.swap ?? 0;
    circle(10, 0, TAU, C.steel);
    if (progress > 0.004) circle(10, 0, progress * TAU, C.gold);
    bar(0, 0, 1, 1, C.hot);
  }
  if (s.toast && !s.dead) text(s.toast, x, y - 39, C.hot, 1, 0.5, true);
}
