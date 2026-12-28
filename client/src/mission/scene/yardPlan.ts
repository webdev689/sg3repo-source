// Draw the actual perimeter and service tracks of the relay field. The narrow
// wheel marks follow the field texture, so only real cover gets a solid symbol.
import { fence, routes, track } from '../field/apron.ts';
import { Raum } from './elsewhere.ts';
import { bow, ringZ } from './guidance.ts';
import { ctx, run } from './frame.ts';
import { rect } from './draw.ts';
import type { view } from './shipPlan.ts';

export function yardPlan({ across, down, scale }: ReturnType<typeof view>) {
  ctx.save();
  ctx.translate(across(0), down(0));
  ctx.scale(scale, scale);
  if (Raum.soil) {
    ctx.save();
    ctx.globalAlpha *= 0.37;
    ctx.drawImage(Raum.soil, -48, -145, 96, 60);
    ctx.restore();
  }
  // Match the room's apron_limit. Walk to the rear fence on either flank
  // and to the lock between the two projecting banks on the bow.
  ctx.beginPath();
  ctx.moveTo(-44, -141);
  ctx.lineTo(44, -141);
  ctx.lineTo(44, bow.rear);
  for (const [from, to] of [
    [bow.flank, bow.inner],
    [-bow.inner, -bow.flank],
  ] as const) {
    ctx.lineTo(from, bow.rear);
    ctx.lineTo(from, bow.front);
    ctx.lineTo(to, bow.front);
    ctx.lineTo(to, bow.rear);
  }
  ctx.lineTo(-44, bow.rear);
  ctx.closePath();
  ctx.fillStyle = '#07455c7e';
  ctx.fill();
  ctx.strokeStyle = '#4794a0';
  ctx.lineWidth = 0.8 / scale;
  ctx.stroke();
  for (const [x, z, dx, dz, n] of fence) {
    ctx.beginPath();
    ctx.moveTo(x, z);
    ctx.lineTo(x + dx, z + dz);
    ctx.strokeStyle = '#376171';
    ctx.lineWidth = 0.48;
    ctx.stroke();
    for (let k = 0; k <= n; k++) {
      rect(x + (dx * k) / n - 0.35, z + (dz * k) / n - 0.35, 0.7, 0.7, k % 5 === 0 ? '#87b2bb' : '#507585');
    }
  }
  for (const [tx, tz] of routes) {
    ctx.beginPath();
    ctx.moveTo(0, ringZ);
    for (let j = 1; j <= 24; j++) {
      const point = track(tx, tz, j / 24);
      ctx.lineTo(point.x, point.z);
    }
    ctx.strokeStyle = '#081a293e';
    ctx.lineWidth = 4.1;
    ctx.stroke();
    ctx.strokeStyle = '#4699aa50';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.strokeStyle = '#0e2b39';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  for (const d of run.craters) {
    ctx.beginPath();
    ctx.arc(d.x, d.z, d.radius, 0, Math.PI * 2);
    ctx.fillStyle = '#0b1f2b';
    ctx.fill();
    ctx.strokeStyle = '#3e6374';
    ctx.lineWidth = 0.8 / scale;
    ctx.stroke();
  }
  ctx.restore();
}
