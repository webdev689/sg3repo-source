// The hold prototype's own things: the machine, the bars in its gates, and what the soldier is told of them. Plain
// shapes: what either looks like is not decided.
import { C } from '../../client/src/mission/arms/painter.ts';
import { distance } from '../../client/src/mission/operations/land.ts';
import type { Point } from '../../client/src/mission/render/g.ts';
import { rules, type Door, type Hold } from './hold.ts';
import { opening } from './holdPlan.ts';
import { clock, tones, type Aim, type Brush, type MissionView, type Row } from './missionView.ts';

const bars = 17,
  /** How high the bars stand in a gate, and how much of them shows once they are drawn up into its arch. */
  tall = 7.8,
  hung = 0.9;
const capital = (words: string) => words[0]!.toUpperCase() + words.slice(1);

function grille({ g, t, floor }: Brush, { gate, state, hp, struckAt }: Door) {
  const ground = floor(gate),
    left = hp / rules.gate,
    ink = left > 0.66 ? '#8896a0' : left > 0.33 ? '#a88468' : '#b5553f',
    shake = t - struckAt < 0.2 ? 0.06 * Math.sin(t * 90) : 0;
  const at = (a: number, y: number, out = shake): Point => [
    gate.x + gate.along.x * a + gate.out.x * out,
    ground + y,
    gate.z + gate.along.z * a + gate.out.z * out,
  ];
  const wide = opening - 0.2;
  for (let i = 0; i < bars; i++) {
    const a = -wide + (i * 2 * wide) / (bars - 1);
    // Broken bars stand as stumps bent into the place.
    if (state === 'broken') g.rod(at(a, 0, 0), at(a + 0.1, 0.35 + ((i * 7) % 5) * 0.16, -0.5), 0.07, '#7b4a3c', 4);
    else g.rod(at(a, state === 'shut' ? 0 : tall - hung), at(a, tall), 0.07, ink, 4);
  }
  if (state === 'shut') for (const y of [0.5, 2.6, 5.2, tall]) g.rod(at(-wide, y), at(wide, y), 0.1, ink, 4);
  if (t - struckAt < 0.5) g.glow(gate.x, ground + 1, gate.z, 1.6, C.warn, 0.6 * (1 - (t - struckAt) * 2));
}

export function holdView(hold: Hold): MissionView {
  const { stand, doors } = hold;
  const left = () => hold.machine / rules.machine,
    struck = () => hold.t - hold.machineAt < 3;
  return {
    draw(brush) {
      const { g, t, floor, box } = brush,
        at = stand.core,
        ink = left() < 0.3 ? C.alert : left() < 0.65 ? C.gold : C.teal,
        beat = hold.phase === 'held' ? 0.6 + 0.3 * Math.sin(t * (struck() ? 14 : 4)) : 0.35;
      box(at, 0, 0.2, 0, [3.1, 0.4, 3.1], '#39454d');
      box(at, 0, 1.6, 0, [1.8, 2.6, 1.8], '#465660');
      box(at, 0, 3, 0, [2.3, 0.3, 2.3], '#566570');
      for (const [u, v] of [
        [-1.2, -1.2],
        [1.2, -1.2],
        [1.2, 1.2],
        [-1.2, 1.2],
      ] as const) {
        box(at, u, 1.7, v, [0.24, 3, 0.24], '#8896a0');
        if (hold.machine > 0) g.glow(at.x + u, floor(at) + 3.3, at.z + v, 0.6, ink, beat);
      }
      if (hold.machine > 0) g.glow(at.x, floor(at) + 3.9, at.z, 1.4, ink, beat);
      for (const door of doors) grille(brush, door);
    },
    aims() {
      const { t, me, phase } = hold;
      const aims = doors.flatMap((door): Aim[] => {
        const { gate, state, struckAt, calledAt } = door,
          name = capital(gate.name);
        if (t - calledAt < 12 || (state === 'shut' && t - struckAt < 1.5))
          return [{ at: gate, id: 0, now: true, tone: tones.danger, name }];
        // While there is time to set up, the gates that still stand open.
        return phase === 'ready' && state === 'open' && distance(gate, me) < 70
          ? [{ at: gate, id: 0, now: false, name }]
          : [];
      });
      if (phase !== 'done' && distance(stand.core, me) > 9)
        aims.push({ at: stand.core, id: 0, now: struck(), tone: struck() ? tones.danger : tones.now, name: 'Machine' });
      return aims;
    },
    rows() {
      const inner = doors.filter(({ gate }) => gate.inner),
        shut = inner.filter(({ state }) => state === 'shut').length,
        health = Math.ceil(left() * 100);
      const rows: Row[] = [
        { id: -1, words: 'Machine', reading: `${health}%`, tone: health < 65 ? tones.danger : tones.now },
        { id: -1, words: 'Inner gates shut', reading: `${shut} of ${inner.length}`, tone: shut ? tones.open : C.lip },
      ];
      if (hold.phase === 'held')
        rows.unshift({ id: -1, words: 'Hold for', reading: clock(hold.clock), tone: tones.open });
      return rows;
    },
    count: () => (hold.phase === 'ready' ? { words: 'Set up', seconds: hold.clock } : undefined),
  };
}
