// The machine inside the walls, the bars in each gate and the transmat pad out.
import type { HoldGate, HoldState } from '../../rules/operation.ts';
import { shining } from '../operations/siteKit.ts';
import type { Colour, Point } from '../render/g.ts';
import { gold, ice, red } from './draw.ts';
import { drawFinds } from './finds.ts';
import { g, near, prefs, run } from './frame.ts';
import { pressed, struck } from './holdHud.ts';
import { grade } from './level.ts';
import { core as half, machine, wayOut } from './missionParts.ts';
import { seat } from './settled.ts';
import { sin } from './shared.ts';

/** Half a gate's way through, and how high the bars stand in it, as `hold.rs` bars it. */
export const opening = 6,
  tall = 7.8;
const bars = 17,
  /** How much of them shows once they are drawn up into the gate's arch. */
  hung = 0.9;

// The bridge starts above the bars. Tie the grille to it with a drive housing and leave sightlines through the bars.
// Soldiers can fire through a shut gate. Its inner and outer warning lights follow the same call as the compass.
function grille(gate: HoldGate, t: number, id: number, alarm: boolean, fort: HoldState['fort']) {
  const ground = grade(gate.x, gate.z),
    left = gate.hp / gate.full,
    since = gate.struck === null ? Infinity : t - gate.struck,
    wear = left > 0.66 ? 0 : left > 0.33 ? 1 : 2,
    ink = ['#8896a0', '#a88468', '#b5553f'][wear]!,
    grid = !fort?.outage && (fort?.power === 'gates' || fort?.power === 'both'),
    shut = gate.bars === 'shut',
    broken = gate.bars === 'broken',
    flash = alarm || broken ? red : shut ? gold : ice,
    lens = shining(parseInt(flash.slice(1), 16)),
    yaw = Math.atan2(gate.outX, gate.outZ),
    shake = shut && since < 0.2 && !prefs.steady ? 0.06 * sin(t * 90) : 0,
    wide = opening - 0.2;
  const at = (along: number, y: number, out = 0): Point => [
    gate.x - gate.outZ * along + gate.outX * out,
    ground + y,
    gate.z + gate.outX * along + gate.outZ * out,
  ];
  const block = (a: number, y: number, d: number, w: number, h: number, depth: number, col: Colour) =>
    g.box(...at(a, y, d), w, h, depth, col, yaw);
  const drive = () => {
    block(0, 8.06, 0, 12, 0.64, 0.6, '#26323c');
    block(0, 7.83, 0, 11.96, 0.16, 0.66, '#646f75');
    if (grid) {
      for (const side of [-1, 1]) {
        block(0, 8.23, side * 0.319, 3.1, 0.075, 0.035, shining(0x8ededa));
        block(0, 8, side * 0.314, 2.3, 0.062, 0.035, shining(0x8ededa));
      }
    }
    for (const s of [-1, 1]) {
      block(4.97 * s, 8.04, 0, 1.56, 0.64, 0.97, '#43515a');
      block(5.68 * s, 8.04, 0, 0.13, 0.65, 1.04, '#d48840');
      for (const f of [-1, 1]) {
        block(4.88 * s, 8.02, f * 0.5, 1.15, 0.39, 0.12, '#151f24');
        for (let k = 0; k < 3; k++) block((4.52 + k * 0.36) * s, 8.02, f * 0.568, 0.25, 0.18, 0.05, lens);
        // Wide chevrons point down to an intact barrier, up to a clear passage.
        const sign = shut ? -1 : 1;
        for (const k of [-1, 1])
          g.rod(
            at(s * 2.55, 8.04 + sign * 0.17, 0.34 * f),
            at(s * 2.55 + k * 0.6, 8.04 - sign * 0.13, 0.34 * f),
            0.061,
            lens,
            4,
          );
      }
    }
  };
  const draw = () => {
    for (let i = 0; i < bars; i++) {
      const a = -wide + (i * 2 * wide) / (bars - 1);
      if (broken) {
        const tip = 0.14 + ((i * 7 + id) % 5) * 0.073;
        g.rod(at(a, 0), at(a + 0.1, tip, -0.5), 0.079, '#7b4a3c', 4);
        g.rod(at(a, tall), at(a - 0.09, tall - 0.18 - 1.24 * tip, -tip), 0.07, ink, 4);
      } else {
        const foot = shut ? 0 : tall - hung;
        const buckle = shut && i % 4 === 2 ? wear * 0.11 : 0;
        if (buckle) {
          const bend = at(a + 0.07, 2.6, shake - buckle);
          g.rod(at(a, foot, shake), bend, 0.07, ink, 4);
          g.rod(bend, at(a, tall, shake), 0.07, ink, 4);
        } else g.rod(at(a, foot, shake), at(a, tall, shake), 0.07, ink, 4);
      }
    }
    if (broken) return;
    const base = shut ? 0 : tall - hung;
    block(0, base + 0.21, shake, 11.83, 0.29, 0.28, '#303c43');
    for (const s of [-1, 1])
      for (let j = 0; j < 8; j++) {
        const a = s * (0.18 + j * 0.72);
        g.quad(
          at(a, base + 0.08, shake - 0.15),
          at(a + s * 0.31, base + 0.08, shake - 0.15),
          at(a + s * 0.53, base + 0.34, shake - 0.15),
          at(a + s * 0.22, base + 0.34, shake - 0.15),
          '#de9d45',
        );
      }
    // Two diagonal braces lock into the existing hinges. Keep the centre clear for firing.
    if (gate.braced)
      for (const side of [-1, 1]) {
        const top = shut ? 2.66 : 0.78;
        g.rod(at(side * 5.4, base + 0.3, 0), at(side * 3.65, base + top, 0), 0.15, '#80674e', 6);
        for (const face of [-1, 1]) {
          block(side * 4.52, base + (top + 0.3) / 2, face * 0.14, 0.42, 0.27, 0.06, '#d1a16c');
          block(side * 4.52, base + (top + 0.3) / 2, face * 0.18, 0.12, 0.12, 0.03, '#292d30');
        }
      }
    if (!shut) return;
    for (const h of [0.5, 2.6, 5.2]) g.rod(at(-wide, h, shake), at(wide, h, shake), 0.1, ink, 4);
    for (const s of [-1, 1]) {
      for (const a of [1.45, 4.35]) {
        block(s * a, 2.6, shake, 0.27, 0.41, 0.28, '#39454d');
        block(s * a, 5.2, shake, 0.27, 0.41, 0.28, '#39454d');
      }
      g.rod(at(0, 5.2, shake), at(s * 2.9, tall, shake), 0.078, ink, 4);
      g.rod(at(s * 2.9, tall, shake), at(s * wide, 5.2, shake), 0.078, ink, 4);
    }
  };
  const key = [gate.x, ground, gate.z, yaw, gate.bars, gate.braced, grid].join();
  if (fort && near(gate.x, gate.z) < 48) {
    // Maintenance switches sit on both existing jambs. The four segments show live integrity.
    const lit = fort.outage ? '#502d27' : fort.power === 'standby' ? shining(0xf3b856) : shining(0x8ededa);
    const parts = Math.ceil(left * 4);
    g.cache(
      'hold-switch' + id,
      () => {
        for (const side of [-1, 1])
          for (const face of [-1, 1]) {
            block(side * 5.83, 1.47, face * 0.97, 0.55, 0.88, 0.14, '#303d43');
            block(side * 5.83, 1.47, face * 1.05, 0.43, 0.72, 0.06, '#0f181e');
            for (let n = 0; n < 4; n++) {
              block(side * 5.83, 1.36 + n * 0.112, face * 1.095, 0.29, 0.066, 0.033, n < parts ? lit : '#5e3b30');
            }
            block(side * 5.83, 1.19, face * 1.118, 0.21, 0.09, 0.07, broken ? red : gold);
          }
      },
      key + '/' + parts + '/' + fort.power + '/' + !!fort.outage,
      'visible',
    );
  }
  g.cache('hold-drive' + id, drive, key + '/' + flash, 'visible');
  if (shake) draw();
  else g.cache('hold-gate' + id, draw, key + '/' + wear, 'visible');
  if (alarm)
    for (const s of [-1, 1])
      for (const f of [-1, 1])
        g.glow(...at(s * 4.88, 8.02, f * 0.64), 1.91, red, prefs.steady ? 0.67 : 0.58 + 0.25 * sin(t * 6));
  if (since < 0.5) g.glow(gate.x, ground + 1, gate.z, 1.6, red, 0.6 * (1 - since * 2));
}

/** All of it, at the mission's time. */
export function drawHold() {
  const { hold, t } = run;
  if (!hold) return;
  const { core, phase, exit } = hold,
    left = core.hp / core.full;
  machine(core, hold.fort?.outage ? red : core.hp > 0 ? (left < 0.3 ? red : left < 0.65 ? gold : ice) : undefined, {
    mode: core.hp > 0 ? 'defense' : 'lost',
    // The hold says when each was struck by its own clock.
    beats: phase === 'held' ? (struck(core, hold.t) ? 14 : 4) : 0,
    full: left,
    t: hold.t,
  });
  if (core.hp > 0 && !hold.fort?.outage && (hold.fort?.power === 'machine' || hold.fort?.power === 'both')) {
    const y = seat(core.x, core.z, half).high + 3.35;
    const emitters = () => {
      for (const side of [-1, 1]) {
        for (const axis of [false, true]) {
          const x = core.x + (axis ? 0 : side * 1.15),
            z = core.z + (axis ? side * 1.15 : 0);
          g.box(x, y, z, axis ? 1.45 : 0.22, 0.18, axis ? 0.22 : 1.45, '#28343a');
          g.box(x, y + 0.1, z, axis ? 1.28 : 0.12, 0.06, axis ? 0.12 : 1.28, shining(0x8ededa));
        }
      }
    };
    g.cache('hold-shield', emitters, [core.x, y, core.z].join(), 'visible');
  }
  hold.gates.forEach((gate, id) => grille(gate, hold.t, id, !hold.outcome && pressed(hold, gate), hold.fort));
  drawFinds(hold.finds);
  // The exit is on the outer road. Its circle keeps clear of the road's paint and the pavement beside it.
  wayOut(exit, t, 0.06);
}
