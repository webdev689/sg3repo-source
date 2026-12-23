// The wrist map's plan of a mission's own ground: what stands on it now, and a held place's gates, machine and way out.
import { gold, ice, red, rect } from './draw.ts';
import { ctx, field, run } from './frame.ts';
import type { view } from './shipPlan.ts';

type Project = ReturnType<typeof view>;

/** Round the player: near enough to steer by, or the whole of a place 200 m across. */
export function fieldView(x: number, z: number, zoom: boolean): Project {
  const scale = zoom ? 3.72 : 1,
    [cx, cz] = zoom || !run.hold ? [x, z] : [run.hold.core.x, run.hold.core.z],
    gutter = zoom ? 84 : 0;
  return {
    scale,
    cx,
    cz,
    gutter,
    across: (u) => 264 + gutter / 2 + (u - cx) * scale,
    down: (v) => 188 + (v - cz) * scale,
  };
}

export function fieldPlan({ across, down, scale }: Project) {
  if (!field) return;
  ctx.save();
  ctx.lineWidth = 0.8;
  for (const [i, { x, z, w, d, yaw }] of field.solids.entries()) {
    const [u, v] = [across(x), down(z)],
      far = (Math.hypot(w, d) / 2) * scale;
    if (u < 60 - far || u > 466 + far || v < 74 - far || v > 296 + far || !field.stands(i)) continue;
    ctx.save();
    ctx.translate(u, v);
    // The world's turns run from east towards north; the map's run from east towards south.
    ctx.rotate(-yaw);
    rect((-w / 2) * scale, (-d / 2) * scale, w * scale, d * scale, '#1c5264');
    ctx.strokeStyle = '#3b9da9';
    ctx.strokeRect((-w / 2) * scale, (-d / 2) * scale, w * scale, d * scale);
    ctx.restore();
  }
  for (const pit of run.craters) {
    ctx.beginPath();
    ctx.arc(across(pit.x), down(pit.z), pit.radius * scale, 0, Math.PI * 2);
    ctx.fillStyle = '#0b1f2b';
    ctx.fill();
  }
  const { hold } = run;
  if (hold) {
    for (const { x, z, outX, outZ, bars } of hold.gates) {
      ctx.beginPath();
      // A shut gate is a whole bar, an open one its two posts, a broken one is crossed out.
      ctx.setLineDash(bars === 'open' ? [2 * scale, 8 * scale] : []);
      ctx.moveTo(across(x - outZ * 6), down(z + outX * 6));
      ctx.lineTo(across(x + outZ * 6), down(z - outX * 6));
      if (bars === 'broken') {
        ctx.moveTo(across(x - 3), down(z - 3));
        ctx.lineTo(across(x + 3), down(z + 3));
      }
      ctx.lineWidth = 2;
      ctx.strokeStyle = bars === 'broken' ? red : bars === 'shut' ? ice : gold;
      ctx.stroke();
    }
    ctx.setLineDash([]);
    const { exit } = hold;
    ctx.beginPath();
    ctx.arc(across(exit.x), down(exit.z), exit.radius * scale, 0, Math.PI * 2);
    ctx.lineWidth = 1;
    ctx.fillStyle = '#568fff25';
    ctx.fill();
    ctx.strokeStyle = '#77a8ff';
    ctx.stroke();
  }
  ctx.restore();
}
