// The decks, ramps, piers and raised pads of an Expedition's site on the wrist map.
import type { ExpeditionPlan } from '../operations/expeditionPlan.ts';
import { discovered } from '../operations/shiftService.ts';
import { tier } from '../operations/shiftStrata.ts';
import { ice, rect, text } from './draw.ts';
import { ctx, run } from './frame.ts';
import type { view } from './shipPlan.ts';
import { amber, muted, night } from './watchInk.ts';

type Project = ReturnType<typeof view>;

// The same symbol in the legend and alongside a ramp. Keep the route itself clear.
export function uphill(x: number, y: number, south: boolean) {
  const direction = south ? 1 : -1;
  ctx.beginPath();
  for (const mid of [y - 2, y + 2]) {
    ctx.moveTo(x - 3, mid - direction);
    ctx.lineTo(x, mid + direction);
    ctx.lineTo(x + 3, mid - direction);
  }
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = ice;
  ctx.stroke();
}

/** The decks, with each climb between two of them. */
export function strataPlan(plan: ExpeditionPlan, { across, down, scale }: Project) {
  const current = tier(plan, run.p.z);
  for (const parts of [plan.rooms, plan.halls.filter((h) => discovered(h, run.p))])
    for (const { x, z, w, d } of parts) {
      const ink = tier(plan, z) === current ? '#10394a' : '#0d2333';
      rect(across(x - w / 2), down(z - d / 2), w * scale, d * scale, ink);
    }
  for (const hall of plan.halls) {
    if (hall.alongX || !discovered(hall)) continue;
    for (let i = 0; i < plan.rises.length; i += 2) {
      const south = plan.rises[i]!,
        north = plan.rises[i + 1]!;
      if (north < hall.z - hall.d / 2 || south > hall.z + hall.d / 2) continue;
      const x = across(hall.x - hall.w / 2);
      rect(x, down(north), hall.w * scale, (south - north) * scale, '#1c5264');
      uphill(x - 6, down((south + north) / 2), plan.descending);
    }
  }
}

// The shell outlines are already on the glass. Recess the piers to distinguish them from
// loose cover, and use the same ascending order and amber finish as the hoists in the room.
export function workFaces(plan: ExpeditionPlan, { across, down, scale, gutter }: Project) {
  ctx.save();
  const alpha = ctx.globalAlpha;
  for (const room of plan.rooms) {
    if (!room.form && !room.crossing) continue;
    if (
      across(room.x + room.w / 2) < 60 + gutter ||
      across(room.x - room.w / 2) > 466 ||
      down(room.z + room.d / 2) < 74 ||
      down(room.z - room.d / 2) > 296
    )
      continue;
    for (const c of room.cover) {
      if (!c.pier) continue;
      const x = across(c.x - c.w / 2),
        y = down(c.z - c.d / 2);
      rect(x, y, c.w * scale, c.d * scale, c.h === room.h ? night : '#0d2333');
      ctx.strokeStyle = c.h === room.h ? '#3b9da9' : muted;
      ctx.lineWidth = 0.8;
      ctx.strokeRect(x, y, c.w * scale, c.d * scale);
    }
    if (!room.crossing) continue;
    const { pads } = room.crossing;
    const top = pads.at(-1)!;
    for (const [index, pad] of pads.entries()) {
      const x = across(pad.x),
        y = down(pad.z);
      const w = pad.w * scale,
        d = pad.d * scale;
      const numbered = w >= 10;
      ctx.globalAlpha = alpha * (0.4 + (0.6 * pad.h) / top.h);
      rect(x - w / 2, y - d / 2, w, d, numbered && pad !== top ? night : amber);
      ctx.strokeStyle = amber;
      ctx.lineWidth = numbered ? 1 : 0.55;
      ctx.strokeRect(x - w / 2, y - d / 2, w, d);
      ctx.globalAlpha = alpha;
      if (numbered) text(String(index + 1), x, y + 3, 9, pad === top ? night : amber, 'center');
    }
  }
  ctx.restore();
}

/** The rest of the squad: which way each faces, or a cross where one is down. */
