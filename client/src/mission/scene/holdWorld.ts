// What a mission to hold a place adds to its ground: the machine inside, the bars in its gates and the transmat pad
// out.
// Plain shapes for the machine and the bars: what either looks like is the owner's to say.
import type { HoldGate, HoldState } from '../../rules/operation.ts';
import type { Point } from '../render/g.ts';
import { gold, ice, red } from './draw.ts';
import { transmatPad } from './effects.ts';
import { g, prefs, run } from './frame.ts';
import { struck } from './holdHud.ts';
import { grade } from './level.ts';
import { clamp, cos, ease, pi, sin } from './shared.ts';

/** Half a gate's way through, as `hold.rs` bars it. */
const opening = 6;
const bars = 17,
  /** How high the bars stand in a gate, and how much of them shows once they are drawn up into its arch. */
  tall = 7.8,
  hung = 0.9;
/** The seconds a pad's poles take to rise. */
const rises = 1.22;

function grille(gate: HoldGate, t: number) {
  const ground = grade(gate.x, gate.z),
    left = gate.hp / gate.full,
    since = gate.struck === null ? Infinity : t - gate.struck,
    ink = left > 0.66 ? '#8896a0' : left > 0.33 ? '#a88468' : '#b5553f',
    shake = since < 0.2 && !prefs.steady ? 0.06 * sin(t * 90) : 0,
    wide = opening - 0.2;
  const at = (along: number, y: number, out = shake): Point => [
    gate.x - gate.outZ * along + gate.outX * out,
    ground + y,
    gate.z + gate.outX * along + gate.outZ * out,
  ];
  for (let i = 0; i < bars; i++) {
    const a = -wide + (i * 2 * wide) / (bars - 1);
    // Broken bars stand as stumps bent into the place.
    if (gate.bars === 'broken') g.rod(at(a, 0, 0), at(a + 0.1, 0.35 + ((i * 7) % 5) * 0.16, -0.5), 0.07, '#7b4a3c', 4);
    else g.rod(at(a, gate.bars === 'shut' ? 0 : tall - hung), at(a, tall), 0.07, ink, 4);
  }
  if (gate.bars === 'shut') for (const y of [0.5, 2.6, 5.2, tall]) g.rod(at(-wide, y), at(wide, y), 0.1, ink, 4);
  if (since < 0.5) g.glow(gate.x, ground + 1, gate.z, 1.6, red, 0.6 * (1 - since * 2));
}

function machine({ core, phase }: HoldState, t: number) {
  const { x, z } = core,
    ground = grade(x, z),
    left = core.hp / core.full,
    ink = left < 0.3 ? red : left < 0.65 ? gold : ice,
    beat = phase === 'held' ? 0.6 + (prefs.steady ? 0 : 0.3 * sin(t * (struck(core, t) ? 14 : 4))) : 0.35;
  const box = (dx: number, y: number, dz: number, w: number, h: number, d: number, color: string) =>
    g.box(x + dx, ground + y, z + dz, w, h, d, color);
  box(0, 0.2, 0, 3.1, 0.4, 3.1, '#39454d');
  box(0, 1.6, 0, 1.8, 2.6, 1.8, '#465660');
  box(0, 3, 0, 2.3, 0.3, 2.3, '#566570');
  for (const dx of [-1.2, 1.2])
    for (const dz of [-1.2, 1.2]) {
      box(dx, 1.7, dz, 0.24, 3, 0.24, '#8896a0');
      if (core.hp > 0) g.glow(x + dx, ground + 3.3, z + dz, 0.6, ink, beat);
    }
  if (core.hp > 0) g.glow(x, ground + 3.9, z, 1.4, ink, beat);
}

/** The way out: the yard's own pad, dark until the squad has held, and the circle it takes them from. */
function wayOut({ exit }: HoldState, t: number) {
  const { x, z, radius, phase, clock, span } = exit,
    y = grade(x, z),
    open = phase === 'closing' || phase === 'gone',
    called = phase === 'arriving' || open;
  transmatPad(t, {
    x,
    y,
    z,
    active: called,
    on: open,
    charge: phase === 'arriving' ? clamp(1 - clock / span) : open ? 1 : 0,
    rise: open ? 1 : phase === 'arriving' ? ease((span - clock) / rises) : 0,
    leaving: 0,
  });
  if (phase === 'locked') return;
  const parts = 72,
    at = (i: number): Point => {
      const a = (i * 2 * pi) / parts,
        [u, v] = [x + cos(a) * radius, z + sin(a) * radius];
      return [u, grade(u, v) + 0.05, v];
    };
  // Dashed until it takes the squad, so it is told apart without its colour.
  for (let i = 0; i < parts; i++) if (open || i % 3) g.rod(at(i), at(i + 0.93), 0.035, open ? ice : gold, 4);
}

/** All of it, at the mission's time. */
export function drawHold() {
  const { hold, t } = run;
  if (!hold) return;
  // The hold says when each was struck by its own clock.
  machine(hold, hold.t);
  for (const gate of hold.gates) grille(gate, hold.t);
  wayOut(hold, t);
}
