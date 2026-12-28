// Grow on the rear of the existing thorax. Its yaw, weight transfer and terminal
// roll drive every attachment. Keep the three aimed socket faces unobstructed.
import type { GuardianStrain } from '../../rules/enemies.ts';
import { basalt, bone, flare, frost, iron, royal, shade } from './bossInk.ts';
import { colony, coronet, shield, sickle } from './guardianMantle.ts';
import type { Anatomy } from './guardianPose.ts';
import { lerp, type Sculpt } from './guardianSculpt.ts';

export const strainEdge: Record<GuardianStrain, string> = {
  cinder: '#ffab51',
  crystal: '#83ede8',
  hollow: '#d7a8ff',
};

// Each row follows the native action of its host. A hit closes the broken
// side. A falling body can fold its frill without leaving blades in the air.
export function mantleGrowth(g: Sculpt, m: Anatomy, strain: GuardianStrain) {
  const p = m.p;
  for (const side of [-1, 1]) {
    for (let row = 0; row < 3; row++) {
      const load =
        m.form === 'ravager'
          ? sickle(m, side, row)
          : m.form === 'tyrant'
            ? 0.5 + 0.5 * coronet(m, side, row)
            : m.form === 'amalgamation'
              ? colony(m, side + row).reach
              : shield(m, side, row);
      const lift = load * (1 - 0.72 * m.damage(side)) * m.active;
      const x = side * (21 + row * 7),
        y = 124 - row * 6,
        z = -13 - row * 6;
      const root = p(x, y - 11, z + 4);
      const seat = p(x + side * 5, y, z - 8);
      const span = (1 - row * 0.13) * (0.4 + 0.6 * m.active);
      g.rod(root, seat, 8.7, 6.6, basalt, -0.12, 6);
      if (strain === 'cinder') {
        // Vents open along a hinged spine. A thin hot slit runs between
        // two banks of char, ending in the same hook as the floor lock.
        const elbow = p(x + side * 15, y + span * (17 + 7 * lift), z - 19);
        const tip = p(x + side * (8 + 6 * lift), y + span * (27 + 7 * lift), z - 14);
        g.rod(seat, elbow, 7, 4.6, basalt, -0.85, 6);
        g.shard(elbow, tip, 5.4, bone, -0.51);
        const edge = p(x + side * 19, y + span * (16 + 7 * lift), z - 18);
        g.line(p(x + side * 11, y, z - 7), edge, 0.85 + lift * 1.41, shade(flare, 4 + lift * 3));
        g.line(edge, tip, 0.8 + lift, shade(flare, 3 + lift * 3));
      } else if (strain === 'crystal') {
        // A forked mineral seam with a separate bevel under each facet.
        for (const branch of [-1, 1]) {
          const crown = p(
            x + side * (16 + branch * (6 + lift * 4)),
            y + span * (27 + 10 * lift - branch * 4),
            z - 15 + branch * 5,
          );
          const shoulder = lerp(seat, crown, 0.71);
          g.rod(seat, shoulder, 5.1, 4.4, frost, 0.13 + lift, 5);
          g.shard(shoulder, crown, 4.76, frost, 1.15 + lift, 5);
        }
        g.gem(seat, 7.2, 6.8, 7.7, iron, -0.46, 5);
      } else {
        // An orbital mutation grows a hollow resonator. The gap closes
        // during the downswing and opens again as the weight comes off.
        const arc = (angle: number) =>
          p(
            x + side * (10 + Math.sin(angle) * (6.1 + 3.2 * lift)),
            y + span * (11 + Math.cos(angle) * (13 + 5 * lift)),
            z - 13 + Math.sin(angle) * 4.8,
          );
        g.rod(seat, arc(Math.PI), 5.1, 3.7, iron, 0, 5);
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          g.rod(arc(a), arc(a + Math.PI / 4), 3.6, 3.22, royal, 0.2 + lift, 4);
        }
      }
    }
  }
}
