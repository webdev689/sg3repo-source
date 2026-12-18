// The HUD's three instruments, as the typed painter at the top of The Hollow Orbit's `arms/arms.js` draws them: the
// vitals bottom left, the weapon hub bottom right and the reticle at the centre.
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
  slim: boolean;
}

/** A weapon as the hub shows it. */
export interface Slot {
  name: string;
  type: string;
  ammo: string;
  icon: number;
  rounds: number;
  max: number;
  reserve: number;
}

/** What the instruments show, as `panel` reads it from the game's snapshot. */
export interface HudState {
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
  hit: number;
  fatal: boolean;
  hurt: number;
  fromAngle: number;
  yaw: number;
  reload: number | null;
  swap: number | null;
  frag: boolean;
  hideStamina: boolean;
  call: boolean;
  contrast: boolean;
  warning: string;
  dead: boolean;
  toast?: string;
}

/** The vitals: health and stamina rails, their counts and the low-health warning. */
export function vitals(p: Painter, l: Layout, s: HudState) {
  const { box, bevel, text, mask, line, dot } = p;
  const w = l.vitals,
    x = l.x,
    y = l.foot - 43;
  const hp = clamp(s.hp / s.maxHp),
    st = clamp(s.stamina / s.maxStamina),
    low = hp <= 0.25;
  const danger = low && Math.sin(s.time * 0.012) > 0.25;
  bevel(x, y, w, 43, 6, C.ink, C.glass, true);
  box(x + 5, y + 3, 19, 37, '#192331');
  bevel(x + 3, y + 4, 21, 18, 3, '#5e2833', danger ? '#841c26' : '#391d2b');
  box(x + 8, y + 11, 11, 4, C.ink);
  box(x + 11, y + 8, 5, 10, C.ink);
  box(x + 8, y + 10, 11, 5, C.blood);
  box(x + 11, y + 7, 5, 11, C.blood);
  box(x + 9, y + 11, 9, 3, C.ice);
  box(x + 12, y + 8, 3, 9, C.ice);
  bevel(x + 3, y + 23, 21, 16, 3, '#25434a', '#11272c');
  mask(
    x + 9,
    y + 26,
    [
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
    ],
    s.exhausted ? C.gold : C.teal,
  );
  const rail = (ty: number, val: number, lag: number, c: string, hi: string, lo: string, h: number) => {
    const left = x + 28,
      width = w - 61;
    box(left - 1, ty - 1, width + 4, h + 2, C.ink);
    for (let row = 0; row < h; row++) {
      const skew = Math.floor((h - row - 1) / 4);
      box(left + skew, ty + row, width, 1, '#2b3443');
      if (lag > val) box(left + skew, ty + row, round(lag * width), 1, C.gold);
      box(left + skew, ty + row, round(val * width), 1, row === 0 ? hi : row >= h - 2 ? lo : c);
      if (row === 1 && val > 0) dot(left + skew + round(val * width) - 1, ty + row, C.ice);
      for (let j = 1; j < 10; j++) dot(left + skew + round((width * j) / 10), ty + row, C.ink);
    }
  };
  rail(y + 7, hp, clamp(s.lagHp / s.maxHp), danger ? '#ff8d5c' : '#ed554d', '#ff9980', '#ac2935', 11);
  rail(y + 27, st, 0, s.exhausted ? C.amber : '#60cbbb', C.teal, '#278782', 8);
  text('' + Math.ceil(Math.max(0, s.hp)), x + w - 6, y + 9, low ? C.warn : C.ice, 1, 1);
  if (!s.hideStamina) text('' + Math.ceil(s.stamina), x + w - 6, y + 28, s.exhausted ? C.gold : C.teal, 1, 1);
  line(x + 25, y + 22, x + w - 5, y + 22, C.steel);
  box(x + 7, y + 1, 16, 1, low ? C.warn : C.blue);
  if (low && s.hp > 0) text('CRITICAL', x + 26, y - 10, C.warn, 1, 0, true);
  else if (s.exhausted) text('WINDED', x + 26, y - 10, C.gold, 1, 0, true);
}

const accents: Record<string, string> = {
  heat: '#ff7661',
  fluid: '#81bbff',
  charge: '#8fe1ac',
  magazine: '#dac0f6',
  drum: '#ffcb7b',
};

/** The weapon hub: the weapon in hand, its rounds and reload rail, and the stowed one above it. */
export function hub(p: Painter, l: Layout, s: HudState) {
  const { box, bevel, text, icon, line } = p;
  const active = s.slots[s.slot]!,
    other = s.slots[1 - s.slot],
    w = l.hub,
    x = l.end - w,
    y = l.foot - 47;
  const low = active.rounds <= Math.max(1, active.max * 0.2),
    color = low ? C.warn : accents[active.ammo]!;
  const altW = 104,
    altX = l.end - altW;
  if (other) {
    // The stowed weapon and the in-hand weapon share one swap target.
    bevel(altX, y - 29, altW, 30, 5, C.ink, '#141e2ded', true);
    box(altX + 8, y - 26, 64, 24, '#283548');
    icon(other.icon, altX + 9, y - 28, false);
    text(String(2 - s.slot), altX + 4, y - 18, C.cloud);
    text(String(other.rounds), l.end - 6, y - 13, C.cloud, 1, 1);
    p.mask(
      l.end - 16,
      y - 24,
      ['......#..', '.......#.', '#########', '.........', '#########', '.#.......', '..#......'],
      C.gold,
    );
  }
  bevel(x, y, w, 47, 6, C.ink, C.glass, true);
  const split = l.slim ? 68 : 73,
    ammoX = x + split + (l.slim ? 4 : 6);
  line(x + split, y + 4, x + split, y + 39, C.steel);
  box(x + 6, y + 1, 23, 1, color);
  box(x + 4, y + 14, split - 8, 23, '#263245');
  icon(active.icon, x + Math.floor((split - 64) / 2), y + 11, false);
  box(x + 5, y + 4, 8, 9, C.steel);
  text(String(1 + s.slot), x + 7, y + 5, C.ice);
  text(active.name, x + (l.slim ? 14 : 16), y + 5, C.hot);
  const digits = String(active.rounds).padStart(2, '0');
  const numScale = l.slim || (digits.length === 3 && w < 158) ? 2 : 3;
  const right =
    active.ammo === 'heat' ? Math.round(100 * (1 - active.rounds / active.max)) + '%' : String(active.reserve);
  // Keep the main digits fixed as warnings and reload cues come and go.
  const bottom = y + (numScale === 3 ? 31 : 29),
    edge = l.end - (l.slim ? 4 : 6);
  text(digits, ammoX, bottom - numScale * 7, low ? C.warn : C.ice, numScale);
  text(right, edge, bottom - 7, active.ammo === 'heat' ? color : C.cloud, 1, 1);
  if (!l.slim && active.ammo !== 'heat') text('/', edge - 1 - right.length * 6, bottom - 7, C.lip, 1, 1);
  const ratio = active.ammo === 'heat' ? 1 - active.rounds / active.max : active.rounds / active.max;
  const value = s.reload !== null ? s.reload : s.swap !== null ? s.swap : ratio;
  box(x + 6, y + 39, w - 12, 4, C.ink);
  box(x + 6, y + 39, w - 12, 3, C.steel);
  box(x + 6, y + 39, round((w - 12) * value), 3, s.reload !== null || s.swap !== null ? C.gold : color);
  for (let i = 1; i <= 9; i++) box(x + 6 + round((w - 12) * i * 0.1), y + 39, 1, 3, C.ink);
  if (s.reload !== null || s.swap !== null || s.warning) {
    const msg =
      s.swap !== null
        ? s.frag
          ? 'FRAG'
          : s.call
            ? 'CALL'
            : 'SWAP'
        : s.reload !== null
          ? active.ammo === 'heat'
            ? 'VENT'
            : 'LOAD'
          : s.warning;
    text(msg, edge, y + 9, s.warning ? C.warn : C.gold, 1, 1);
  }
}

/** The reticle's gap from the centre, pixels. The separation is also available to the host's shot solver. */
function aimGap(kind: string, aim: boolean, speed: number, bloom: number, spin: number) {
  const base = ({ rifle: 5, lmg: 6, sniper: 8, shotgun: 13, gatling: 12 } as Record<string, number>)[kind]!;
  const motion = clamp(speed / 5) * 5;
  return round(
    (base + motion) * (aim ? 0.63 : 1) + clamp(bloom, 0, 9) * (aim ? 0.55 : 1) - (kind === 'gatling' ? spin * 3 : 0),
  );
}

/** The reticle: the weapon's sight, the sprint chevrons, the reload ring, the hit marker and the hurt arc. */
export function reticle(p: Painter, l: Layout, s: HudState) {
  const { dot, box, arc, line, text } = p,
    x = l.cx,
    y = l.cy,
    k = s.slots[s.slot]!.type;
  const c = s.contrast ? '#4dff8a' : C.ice,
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
  const sight = s.aim && k !== 'gatling' && k !== 'shotgun';
  if (!disabled && !s.sprint && !s.dead && !sight) {
    if (k === 'rifle') {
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
    if (k === 'gatling') {
      for (let i = 0; i < 3; i++) {
        const a = (i * TAU) / 3 + s.spin * 1.9 + (s.spin > 0.98 ? s.time * 0.005 : 0);
        circle(gap, a - 0.69, a + 0.69);
        circle(gap + 3, a - 0.45, a + 0.45, s.spin > 0.85 ? C.warn : C.gold);
      }
      for (const d of [-1, 1]) bar(d * 5 - (d < 0 ? 1 : 0), 0, 2, 1);
    }
    bar(0, 0, 1, 1, s.contrast ? c : C.hot);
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
  if (s.hit > 0) {
    const d = 4 + round(3 * (1 - s.hit)),
      color = s.fatal ? C.warn : C.hot;
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        slash(i * d, j * d, i * (d + 4), j * (d + 4), color);
        if (s.fatal) line(x + i * (d + 1), y + j * d, x + i * (d + 5), y + j * (d + 4), C.blood);
      }
  }
  if (s.hurt > 0.08) {
    const a = s.fromAngle - s.yaw;
    for (let r = 28; r <= 31; r++)
      arc(x, y, r, a - 0.49 + (r - 28) * 0.045, a + 0.49 - (r - 28) * 0.045, r === 28 ? C.warn : C.blood);
  }
  if (s.toast && !s.dead) text(s.toast, x, y - 39, C.hot, 1, 0.5, true);
}
