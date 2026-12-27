// Lattice forms grow on the moving v3.3 skeleton. The only clock is the native atlas sample.
// A strike driven faster or slower by the room therefore carries every spine and hook with it.
import type { BossForm } from '../../rules/enemies.ts';
import type { Contact } from './hostiles.ts';
import { Ink, basalt, bone, flare, frost, gold, horn, iron, mix, red, royal, scar, shade, type XY } from './bossInk.ts';
import { limbs } from './bossLimbs.ts';
import { colony } from './colony.ts';

const { abs, min, max, round, cos, sin, PI } = Math;
const sides = [-1, 1] as const;
const smooth = (a: number, b: number, x: number) => {
  const t = min(1, max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface BossCel {
  form: BossForm;
  sites: readonly XY[];
  contacts: readonly Contact[];
  mask: number;
  action: string;
  frame: number;
  phase: number;
}

export interface Motion {
  head: XY;
  load: number;
  shout: number;
  beat: number;
  fall: number;
  wilt: number;
  dead: boolean;
  pulse: number;
  flare: number;
}

export interface Flank {
  side: number;
  shoulder: XY;
  broken: boolean;
  palm: XY;
  reach: number;
}

// The upper jaw does not have a socket. Its six eyes are drawn in the original rig's spark
// ramp. Keep the crest on that moving brow through head turns, including the blink and flinch.
function brow(g: Ink, cx: number, cy: number): XY {
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (let j = cy - 20; j <= cy + 20; j++)
    for (let i = cx - 22; i <= cx + 22; i++) {
      const c = g.cells[i + j * g.w]!;
      if (
        c === flare[1] ||
        c === flare[2] ||
        c === flare[3] ||
        c === flare[4] ||
        c === flare[5] ||
        c === flare[6] ||
        c === flare[7]
      ) {
        left = min(left, i);
        right = max(right, i);
        top = min(top, j);
        bottom = max(bottom, j);
      }
    }
  return left <= right ? [round((left + right) / 2), round((top + bottom) / 2)] : [cx, cy + 7];
}

function motion(g: Ink, cel: BossCel): Motion {
  const { frame, action, phase, sites } = cel;
  const dead = action === 'death' || action === 'deathR';
  const pulse = phase * 2 * PI;
  const blow = action === 'windup' ? frame - 15 : action === 'attack' ? frame : -25;
  const load = smooth(-13, -2, blow) * (1 - smooth(1, 9, blow));
  const shout = action === 'rage' ? smooth(4, 10, frame) * (1 - smooth(20, 31, frame)) : 0;
  const fall = dead ? smooth(21, 58, frame) : 0;
  const wilt = dead ? smooth(13, 31, frame) : 0;
  const beat = action === 'idle' ? sin(pulse) : action === 'walk' ? -cos(2 * pulse) : 0;
  const cx = round((sites[0]![0] + sites[1]![0]) / 2),
    cy = round((sites[0]![1] + sites[1]![1]) / 2);
  const head = brow(g, cx, cy);
  return { head, load, shout, beat, fall, wilt, dead, pulse, flare: load + 0.84 * shout + 0.15 * beat - wilt };
}

function flank(cel: BossCel, side: number): Flank {
  const { action, frame, contacts, sites } = cel;
  const index = side < 0 ? 0 : 1;
  const mask = action === 'death' || action === 'deathR' ? 3 : cel.mask & 3;
  const broken = !!(mask & (1 << index));
  const [x, y] = contacts[side < 0 ? 5 : 8]!;
  // The contact row gives a hook's projection onto the *deck*. The palm leaves it during
  // windup and comes down at native frame nine. The bracing side cannot complete the stroke.
  const blow = action === 'windup' ? frame - 15 : action === 'attack' ? frame : -25;
  const reach =
    smooth(-12 + index + (mask === 3 ? 3 * index : 0), -2, blow) *
    (1 - smooth(1 + 0.55 * index, 9, blow)) *
    (broken && mask !== 3 ? 0.12 : 1);
  const step = action === 'walk' ? 13 * sin(PI * smooth(0.58, 0.987, (cel.phase + 0.5 * index) % 1)) : 0;
  const palm: XY = [x, y - 29 - 88 * reach - step];
  return { side, shoulder: sites[index]!, broken, palm, reach };
}

// Shift only the host tissue and shell. The native atlas under every target is left untouched,
// including a destroyed target, the covered core, and both strike and collapse debris margins.
function cuticle(g: Ink, c: BossCel, m: Motion) {
  const { form, sites } = c;
  if (form === 'bulwark') return;
  const tyrant = form === 'tyrant',
    swarm = form === 'amalgation';
  const x = m.head[0];
  const [cx, cy] = c.sites[2]!;
  const slide = c.action === 'attack' ? smooth(1, 9, c.frame) * (1 - smooth(12, 24, c.frame)) : 0;
  for (let j = 1; j < g.h - 5; j++)
    for (let i = 1; i < g.w - 1; i++) {
      const k = j * g.w + i,
        v = g.cells[k]!;
      if (!v || g.reserved[k]) continue;
      const r = v & 255,
        b = (v >>> 16) & 255,
        green = (v >>> 8) & 255;
      const tissue = r > green * 1.53 && r > b * 1.23;
      const distance = abs(i - x);
      // Ravagers shed the heavy dorsal fan. Leave the shoulders, raised digits and articulated
      // lower limbs alone. The new crest joins the same back during its forward pitch.
      const shoulder = sites[i < x ? 0 : 1]![1];
      if (
        !swarm &&
        m.wilt < 1 &&
        distance < 68 &&
        j < shoulder - 19 - max(0, distance - 38) * 0.94 - (distance % 13) * 0.45
      ) {
        g.cells[k] = 0;
        continue;
      }
      if (!tyrant && !swarm && m.wilt < 1) {
        const away = abs(i - cx);
        const front = c.contacts[i < cx ? 0 : 2]!,
          rear = c.contacts[i < cx ? 1 : 3]!;
        const frontY = front[1] - 14 - (1 - front[2]) * 13,
          rearY = rear[1] - 14 - (1 - rear[2]) * 13;
        if (
          (away < 53 - slide * 15 && j > cy - 13 + max(0, 31 - away) * 0.75 && j < (away < 28 ? frontY : rearY)) ||
          (tissue && away > 31 && away < 56 - slide * 14 && j > shoulder + 19 && j < rearY)
        ) {
          g.cells[k] = 0;
          continue;
        }
      }
      // A warm eye and the cobalt-grey steel of the Bulwark are separate pigment families.
      if (distance < 15 && abs(j - m.head[1]) < 5 && r > 210 && green > 120) continue;
      const value = (r + green * 2 + b) / 4;
      if (tyrant) {
        if (tissue) g.cells[k] = shade(royal, r / 31 - 1);
        else g.cells[k] = shade(r > b * 1.2 ? gold : iron, value / 29 - 0.33);
      } else if (swarm) {
        if (tissue) g.cells[k] = shade(scar, r / 32 - 0.7);
        else g.cells[k] = shade(r > b * 1.2 ? bone : horn, value / 24 + 0.12);
      } else {
        if (tissue) g.cells[k] = shade(frost, r / 31 - 0.88);
        else g.cells[k] = shade(r > b * 1.2 ? bone : iron, value / 26 - 0.28);
      }
    }
}

function bulwark(g: Ink, m: Motion, f: Flank) {
  const {
    side: s,
    shoulder: [sx, sy],
    broken,
  } = f;
  const {
    head: [x, y],
    flare: hot,
    wilt,
    fall,
  } = m;
  const root = (u: number, v: number): XY => [sx + u * s, sy + v];
  // Two courses of fractured slate above each shoulder. Losing the load-bearing organ
  // shears the outer plates off first and leaves three splintered attachment points.
  for (let i = 0; i < 5; i++) {
    const offset = -19 + i * 9;
    const h = (broken ? 12 : 29 + sin(i * 4 + s) * 5 + hot * 5 + s * (i - 2) * 2) * (1 - 0.54 * fall);
    const base = root(offset, -10);
    const tip = root(offset + 7 + i * 2.2, -h - 5);
    g.shard(base, tip, (broken ? 4 : 8) - i * 0.37, basalt, 0.2 - i * 0.15, s);
    if (!broken) {
      g.shard(root(offset + 2, -10), root(offset + 5 + i * 2.2, -h + 1), 3.6, iron, 0.88 - i * 0.15);
      g.line(mix(base, tip, 0.65), mix(base, tip, 0.95), shade(red, 4 + 2 * hot));
    }
  }
  if (!broken) {
    for (let i = 0; i < 4; i++) {
      const base = root(12, 5 - i * 6),
        tip = root(26 + 5 * sin(i * 1.9), 13 - i * 6.5);
      g.shard(base, tip, 5.9, iron, 0.4 - i * 0.33);
      g.shard(root(13, 7 - i * 6), mix(base, tip, 0.64), 2.7, red, -0.4 + hot);
    }
  }
  if (wilt >= 1) return;
  const edge = (u: number, v: number): XY => [x + s * u, y + v];
  const jaw = 1 - wilt;
  // A double tusk under the live jaw, split cheek guards and a thin fault under the brow.
  const hinge = edge(13, 5),
    bend = edge(18 + 2 * hot, 14 + 3 * hot),
    tip = edge(13 + 4 * hot, 13 + (10 + 4 * hot) * jaw);
  g.chain([hinge, bend, tip], [3.5 * jaw, 2.7 * jaw, 0.34], bone, 0.82);
  g.line(mix(hinge, bend, 0.23), bend, shade(basalt, 6.6 - wilt));
  g.shard(edge(10, -6), edge(26, -(26 + hot * 3) * jaw), 5.6 * jaw, basalt, 0.75);
  g.shard(edge(4, -4), edge(16, -13 * jaw), 3.6 * jaw, iron, 0.86);
  g.line(edge(4, -3), edge(12, -7), shade(red, 4.5 + hot));
}

function ravager(g: Ink, m: Motion, f: Flank) {
  const s = f.side;
  const {
    head: [x, y],
    flare: hot,
    wilt,
  } = m;
  const at = (u: number, v: number): XY => [x + s * u, y + v];
  if (wilt === 1) return;
  // A raked nasal shield, hooked bill and barbs sweep back clear of the six eyes.
  const size = 1 - wilt;
  for (let i = 0; i < 4; i++) {
    const a = at(7 + i * 2, -5 - i * 3),
      b = at(36 + i * 5, -(47 - i * 6 + hot * 4) * size);
    g.shard(a, b, 7 - i * 0.66, i === 0 ? bone : iron, 0.35);
    g.shard(a, mix(a, b, 0.8), 2.7, frost, 0.26 + hot);
  }
  g.shard(at(0, -9), at(2, -26 * size), 4.81, iron, 0.67);
  g.shard(at(0, -13), at(0, -29 * size), 2.89, frost, 0.52 + hot);
  g.shard(at(4, -3), at(19, -10), 3.5, frost, 0.85 + hot);
  g.shard(at(4, -8), at(1, 12), 5, horn, 0.7);
  g.line(at(4, 1), at(9, -1), shade(frost, 7.5));
  const jaw = at(14, 6),
    corner = at(16 + hot * 3, 16),
    end = at(4, 21 + 7 * hot);
  g.chain([jaw, corner, end], [3.5, 2.8, 0.22], bone, 0.9);
  g.shard(jaw, at(25, 1), 3.5, frost, 0.25 + hot);
}

// The crest is grown through a smooth, sealed mask. Detached spines orbit in two groups,
// settle onto the back during a lock and splinter when their shoulder breaks.
function tyrant(g: Ink, m: Motion, f: Flank) {
  const {
    side: s,
    shoulder: [sx, sy],
    broken,
  } = f;
  const {
    head: [x, y],
    flare: hot,
    fall,
    wilt,
    pulse,
    load,
  } = m;
  const orbit = (u: number, v: number): XY => [sx + s * u, sy + v];
  const length = 1 - 0.75 * fall;
  for (let i = 0; i < 4; i++) {
    const phase = pulse + i * 0.9 + s * 0.6;
    const u = 4 + i * 9 + sin(phase) * 2.2;
    const v = -26 + cos(phase) * 3.4 + i * 3.5 + load * 7 + fall * 10;
    const tip = orbit(u + (7 + i * 1.5) * length, v - (broken ? 8 : 25 - i * 2) * length);
    const base = orbit(u, v);
    g.shard(base, tip, (broken ? 2.4 : 3.8) * length, royal, 0.28 + hot);
    if (!broken) {
      const a = mix(tip, base, 0.9);
      g.shard(a, mix(tip, base, 0.6), 3.4, gold, 0.52);
      g.dot(base[0], base[1] + 4, shade(royal, 7 + hot));
    }
  }
  if (wilt === 1) return;
  const at = (u: number, v: number): XY => [x + s * u, y + v];
  const size = 1 - wilt * 0.74;
  const weight = s < 0 ? 1 : 0.78;
  for (let i = 4; i >= 0; i--) {
    const u = 4 + i * 6;
    const tip = at(u * (1 + i * 0.14), -(59 - 6 * i + sin(i * 2) * 6 + hot * 3) * size * weight);
    const base = at(2 + i * 3, -9 - i * 1.7);
    g.shard(base, tip, 6.76 - i * 0.45, i % 2 ? gold : iron, 0.35 - i * 0.14);
    g.shard(base, mix(base, tip, 0.77), 3.7, royal, 0.63 + hot);
    const crack = mix(base, tip, 0.42);
    g.line(crack, mix(crack, tip, 0.82), shade(gold, 6.8 - i * 0.18));
  }
  const bridge = at(1, -12),
    ear = at(20, -8),
    chin = at(0, 21 + hot * 2);
  g.triangle(bridge, ear, chin, shade(iron, 2));
  g.triangle(ear, at(10, 14), chin, shade(iron, 1));
  for (let i = 0; i < 3; i++) {
    const root = at(17 - i * 2, 4 - i * 6);
    g.shard(root, at(4 + i, 23 - i * 3), 5, i === 2 ? gold : iron, -0.14 + i * 0.18);
    g.line(at(14 - i * 2, 3 - i * 6), at(4 + i, 19 - i * 3), shade(royal, 3.7 + hot));
  }
  g.shard(at(2, -7), at(25, -19), 6, gold, 0.29);
  g.limb(at(3, 2), at(13, -2), 0.94, 1.6, royal, 2.6 + hot);
  g.line(at(5, 1), at(9, -1), shade(royal, 8));
  g.shard(at(0, -12), at(0, 20), 3.2, iron, 0.38);
  g.shard(at(1, -15), at(1, 5), 2.2, royal, 0.62 + hot);
}

export function paintBoss(cells: Uint32Array, w: number, h: number, cel: BossCel) {
  const g = new Ink(cells, w, h, cel.sites);
  const m = motion(g, cel);
  const fractured = m.wilt > 0 && m.wilt < 1 ? cells.slice() : null;
  cuticle(g, cel, m);
  sculpt(g, cel, m);
  // Let the v3.3 lethal burst break through the new shell. Its fracture front advances
  // outwards from the sternum over the actual death cels, independent of frame rate.
  if (fractured) {
    // Reveal this form's own collapsing anatomy. Restoring the unpigmented atlas here
    // would briefly turn every host back into the red Bulwark before the shoulder falls.
    const remains = new Ink(fractured, w, h, cel.sites);
    const broken = { ...m, wilt: 1, flare: -1 };
    cuticle(remains, cel, broken);
    sculpt(remains, cel, broken);
    const [x, y] = cel.sites[2]!;
    const radius = m.wilt * 174;
    for (let j = 1; j < h - 5; j++)
      for (let i = 1; i < w - 1; i++) {
        const k = i + j * w;
        if (g.reserved[k] || cells[k] === fractured[k]) continue;
        const u = i - x,
          v = j - y,
          split = radius - ((u * 17 + v * 29) & 15);
        if (split > 0 && u * u + v * v < split * split) cells[k] = fractured[k]!;
      }
  }
}

function sculpt(g: Ink, cel: BossCel, m: Motion) {
  if (cel.form === 'amalgation') {
    colony(g, m, cel, flank(cel, -1), flank(cel, 1));
    return;
  }
  for (const side of sides) {
    const f = flank(cel, side);
    limbs(g, cel, m, f);
    switch (cel.form) {
      case 'bulwark':
        bulwark(g, m, f);
        break;
      case 'ravager':
        ravager(g, m, f);
        break;
      case 'tyrant':
        tyrant(g, m, f);
        break;
    }
  }
}
