// The wrist map's plan of a mission's own ground: what stands on it now, with a held place's gates or an open mission's
// camps and jobs, and the way out.
import type { SortieState, WayOut } from '../../rules/operation.ts';
import { campMark } from '../../platform/campMark.ts';
import { inkOf, letters, postMark } from '../../platform/postMark.ts';
import { gold, ice, red, rect } from './draw.ts';
import { onMap, type Landing } from './landing.ts';
import { mapped } from './conquestArmour.ts';
import { ctx, field, prefs, run } from './frame.ts';
import type { view } from './shipPlan.ts';
import { squadTint } from './squadHud.ts';
import { lifted, tasksLeft } from './sortieTasks.ts';
import { marker, muted } from './watchInk.ts';

type Project = ReturnType<typeof view>;

/** How far round the soldier the wrist tells who and what is there, over open country, metres: further for a side that
 *  has a crystal world. */
export const scan = ({ worlds }: { readonly worlds?: readonly string[] | undefined }) =>
  worlds?.includes('crystal') ? 90 : 60;

/** Round the player: near enough to steer by, or the whole of a place 200 m across or a mission's 800 m. */
export function fieldView(x: number, z: number, zoom: boolean): Project {
  const chart = field?.chart,
    scale = zoom ? 3.72 : chart ? 0.27 : 1,
    [cx, cz] = zoom
      ? [x, z]
      : chart
        ? [chart.west + chart.metres / 2, chart.north + chart.metres / 2]
        : run.hold
          ? [run.hold.core.x, run.hold.core.z]
          : [x, z],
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

/** The pad out, never so small that it is lost on the map of a whole mission. */
function wayOut({ x, z, radius, phase }: WayOut, { across, down, scale }: Project) {
  ctx.beginPath();
  ctx.arc(across(x), down(z), Math.max(5, radius * scale), 0, Math.PI * 2);
  ctx.lineWidth = phase === 'locked' ? 1 : 2;
  ctx.fillStyle = '#568fff25';
  ctx.fill();
  ctx.strokeStyle = '#77a8ff';
  ctx.stroke();
}

/** How far the wrist can tell who is there. */
function scanned({ across, down, scale }: Project) {
  ctx.beginPath();
  ctx.arc(across(run.p.x), down(run.p.z), scan(run) * scale, 0, Math.PI * 2);
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = '#7bebdf55';
  ctx.stroke();
}

/** The posts with the circles they are taken in, and every soldier who fights beside the squad. */
function conquestPlan({ posts, friends, exit }: NonNullable<typeof run.conquest>, project: Project) {
  const { across, down, scale } = project;
  if (exit.phase !== 'locked') wayOut(exit, project);
  scanned(project);
  ctx.fillStyle = squadTint;
  for (const { x, z, hp, t } of friends) {
    if (hp <= 0 || t < 0) continue;
    ctx.beginPath();
    ctx.arc(across(x), down(z), scale > 1 ? 2.6 : 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const { car, ink } of mapped(run.conquest!, scan(run))) {
    // A tank is the larger of the two, and each points the way it faces.
    const k = Math.max(car.frame === 'meerkat' ? 1.35 : 1, scale * 0.5);
    ctx.save();
    ctx.translate(across(car.x), down(car.z));
    ctx.rotate(car.yaw);
    ctx.scale(k, k);
    ctx.beginPath();
    for (const [x, y] of [
      [0, -6.5],
      [3.4, -3],
      [3.4, 5],
      [-3.4, 5],
      [-3.4, -3],
    ] as const)
      ctx.lineTo(x, y);
    ctx.closePath();
    [ctx.lineWidth, ctx.strokeStyle, ctx.fillStyle] = [2, '#06121e', ink];
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }
  for (const [n, post] of posts.entries()) {
    const [x, y] = [across(post.x), down(post.z)];
    ctx.beginPath();
    ctx.arc(x, y, post.radius * scale, 0, Math.PI * 2);
    [ctx.lineWidth, ctx.strokeStyle] = [1, inkOf(post.holder)];
    ctx.stroke();
    postMark(ctx, x, y, { ...post, letter: letters[n]! }, scale > 1 ? 0.95 : 0.7);
  }
}

function sortiePlan({ camps, breach, exit, t }: SortieState, project: Project) {
  const { across, down, scale } = project,
    whole = scale < 1;
  for (const camp of camps) {
    const fallen = camp.cleared !== null;
    if (whole || camp.size === 'post' || fallen) {
      campMark(ctx, across(camp.x), down(camp.z), camp, whole ? 0.62 : 1, fallen);
      continue;
    }
    // Close to, each nest is marked where it stands.
    for (const nest of camp.nests) campMark(ctx, across(nest.x), down(nest.z), { size: 'light' }, 1, nest.left <= 0);
  }
  if (breach) {
    const reach = Math.max(5, 5.6 * scale);
    ctx.beginPath();
    for (const { x, z } of breach.mouths) {
      ctx.moveTo(across(x) + reach, down(z));
      ctx.arc(across(x), down(z), reach, 0, Math.PI * 2);
    }
    ctx.lineWidth = 2;
    ctx.strokeStyle = red;
    const { globalAlpha } = ctx;
    ctx.globalAlpha *= prefs.steady ? 1 : 0.65 + 0.35 * Math.sin(t * 9);
    ctx.stroke();
    ctx.globalAlpha = globalAlpha;
  }
  wayOut(exit, project);
  scanned(project);
  for (const { job, id, at } of tasksLeft({ ...run, sortie: run.sortie! })) {
    if (job.task === 'carry' && !lifted(job)) {
      // Where the cell goes, tied to it.
      ctx.beginPath();
      ctx.setLineDash([2, 3]);
      ctx.moveTo(across(at.x), down(at.z));
      ctx.lineTo(across(job.to.x), down(job.to.z));
      ctx.lineWidth = 1;
      ctx.strokeStyle = muted;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeRect(across(job.to.x) - 3.5, down(job.to.z) - 3.5, 7, 7);
    }
    marker(across(at.x), down(at.z), id, false, muted);
  }
}

/** The rest of the squad: which way each faces, or a cross where one is down. */
function squadPlan({ across, down }: Project) {
  for (const { p, fall, out } of run.squad?.mates ?? []) {
    if (out) continue;
    ctx.save();
    ctx.translate(across(p.x), down(p.z));
    if (fall) {
      rect(-5.5, -2.5, 11, 5, '#061620');
      rect(-2.5, -5.5, 5, 11, '#061620');
      rect(-4.5, -1.5, 9, 3, red);
      rect(-1.5, -4.5, 3, 9, red);
    } else {
      ctx.rotate(p.yaw);
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(4.5, 5);
      ctx.lineTo(0, 2.5);
      ctx.lineTo(-4.5, 5);
      ctx.closePath();
      [ctx.lineWidth, ctx.strokeStyle, ctx.fillStyle] = [2.5, '#061620', squadTint];
      ctx.stroke();
      ctx.fill();
    }
    ctx.restore();
  }
}

export function fieldPlan(project: Project, landing?: Landing) {
  if (!field) return;
  const { across, down, scale } = project,
    { chart } = field;
  ctx.save();
  if (chart) {
    const side = chart.metres * scale;
    ctx.drawImage(scale > 1 ? chart.ground : chart.picture, across(chart.west), down(chart.north), side, side);
  }
  for (const pit of run.craters) {
    ctx.beginPath();
    ctx.arc(across(pit.x), down(pit.z), pit.radius * scale, 0, Math.PI * 2);
    ctx.fillStyle = '#0b1f2b';
    ctx.fill();
  }
  ctx.lineWidth = 0.8;
  // The picture of a whole mission has its buildings already.
  const near = !chart || scale > 1 ? field.solids : [];
  const flights: number[] = [];
  for (const [i, part] of near.entries()) {
    const { x, z, w, d, yaw } = part;
    const [u, v] = [across(x), down(z)],
      far = (Math.hypot(w, d) / 2) * scale;
    if (
      u < 60 - far ||
      u > 466 + far ||
      v < 74 - far ||
      v > 296 + far ||
      !onMap(field, part, landing) ||
      !field.stands(i)
    )
      continue;
    if (part.stair && landing && part.building === landing.building && scale > 1) {
      flights.push(i);
      continue;
    }
    ctx.save();
    ctx.translate(u, v);
    // The world's turns run from east towards north; the map's run from east towards south.
    ctx.rotate(-yaw);
    rect((-w / 2) * scale, (-d / 2) * scale, w * scale, d * scale, '#1c5264');
    ctx.strokeStyle = '#3b9da9';
    ctx.strokeRect((-w / 2) * scale, (-d / 2) * scale, w * scale, d * scale);
    if (part.stair && scale > 1) {
      for (const n of [-1, 0, 1]) rect(-w * scale * 0.4, (n * d * scale) / 4 - 0.5, w * scale * 0.8, 1, ice);
    }
    ctx.restore();
  }
  // Flights are stacked. Draw one well with an arrow at each usable end, even on the top floor.
  if (landing && flights.length) {
    const first = field.solids[flights[0]!]!;
    ctx.save();
    ctx.translate(across(first.x), down(first.z));
    ctx.rotate(-first.yaw);
    const w = first.w * scale,
      d = first.d * scale;
    rect(-w / 2, -d / 2, w, d, '#091b27');
    for (const t of [-1, 0, 1]) rect(-w * 0.38, (t * d) / 6 - 0.5, w * 0.76, 1, ice);
    for (const index of flights) {
      const flight = field.solids[index]!;
      const up = flight.y > landing.height;
      // Mark the reachable entrance, pointing inward along the flight. The opposite
      // end of the same outline belongs to the adjacent floor.
      const end = flight.stair! * (up ? -1 : 1);
      const y = end * (d / 2 - 1.6);
      ctx.beginPath();
      ctx.moveTo(-3, y + end * 3);
      ctx.lineTo(0, y);
      ctx.lineTo(3, y + end * 3);
      ctx.strokeStyle = up ? ice : gold;
      ctx.lineWidth = 1.7;
      ctx.stroke();
    }
    ctx.restore();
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
    wayOut(hold.exit, project);
  }
  if (run.sortie) sortiePlan(run.sortie, project);
  if (run.conquest) conquestPlan(run.conquest, project);
  squadPlan(project);
  ctx.restore();
}
