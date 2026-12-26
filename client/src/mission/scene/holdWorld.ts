// What a mission to hold a place adds to its ground: the machine inside, the bars in its gates and the transmat pad
// out. The bars are a plain shape: what they look like is the owner's to say.
import type { HoldGate } from '../../rules/operation.ts';
import type { Point } from '../render/g.ts';
import { gold, ice, red } from './draw.ts';
import { drawFinds } from './finds.ts';
import { g, prefs, run } from './frame.ts';
import { struck } from './holdHud.ts';
import { grade } from './level.ts';
import { machine, wayOut } from './missionParts.ts';
import { sin } from './shared.ts';

/** Half a gate's way through, and how high the bars stand in it, as `hold.rs` bars it. */
export const opening = 6,
  tall = 7.8;
const bars = 17,
  /** How much of them shows once they are drawn up into the gate's arch. */
  hung = 0.9;

function grille(gate: HoldGate, t: number, id: number) {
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
  const draw = () => {
    for (let i = 0; i < bars; i++) {
      const a = -wide + (i * 2 * wide) / (bars - 1);
      // Broken bars stand as stumps bent into the place.
      if (gate.bars === 'broken')
        g.rod(at(a, 0, 0), at(a + 0.1, 0.35 + ((i * 7) % 5) * 0.16, -0.5), 0.07, '#7b4a3c', 4);
      else g.rod(at(a, gate.bars === 'shut' ? 0 : tall - hung), at(a, tall), 0.07, ink, 4);
    }
    if (gate.bars === 'shut') for (const y of [0.5, 2.6, 5.2, tall]) g.rod(at(-wide, y), at(wide, y), 0.1, ink, 4);
  };
  if (shake) draw();
  else g.cache('hold-gate' + id, draw, [gate.x, ground, gate.z, gate.bars, ink].join(), 'visible');
  if (since < 0.5) g.glow(gate.x, ground + 1, gate.z, 1.6, red, 0.6 * (1 - since * 2));
}

/** All of it, at the mission's time. */
export function drawHold() {
  const { hold, t } = run;
  if (!hold) return;
  const { core, phase, exit } = hold,
    left = core.hp / core.full;
  machine(core, core.hp > 0 ? (left < 0.3 ? red : left < 0.65 ? gold : ice) : undefined, {
    // The hold says when each was struck by its own clock.
    beats: phase === 'held' ? (struck(core, hold.t) ? 14 : 4) : 0,
    full: left,
    t: hold.t,
  });
  hold.gates.forEach((gate, id) => grille(gate, hold.t, id));
  drawFinds(hold.finds);
  wayOut(exit, t);
}
