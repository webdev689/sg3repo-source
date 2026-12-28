// The west breaker bay extends the vessel's ordnance link. Only the wrist and
// a committed beacon can fit the pack; this relay has no pickup interaction.
import { uiPaint } from '../../platform/uiMotion.ts';
import { fieldMotion } from '../hudMotion.ts';
import { ice, rect, text } from './draw.ts';
import { ctx, edge, g, near, prefs, profile, run } from './frame.ts';
import { relay } from './supportCue.ts';
import { stageOf } from '../../platform/introStage.ts';

const { x, z } = relay;
const available = () => stageOf(run.step).relay && !profile.boostPack && !profile.drill;

export function boostRelay() {
  if (!available() || Math.abs(run.p.z - z) > 30) return;
  const online = !!run.support?.available[3];
  g.cache('booster-relay', () => {
    const disc = (bottom: number, top: number, radius: number, tint: string) =>
      g.rod([x, bottom, z], [x, top, z], radius, tint, 12);
    disc(0.004, 0.018, 1.13, '#26313e');
    disc(0.018, 0.026, 1.05, '#63727d');
    disc(0.026, 0.032, 0.97, '#111d2c');
    disc(0.032, 0.042, 0.49, '#2c3847');
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const sx = Math.sin(a),
        sz = Math.cos(a);
      for (const r of [0.65, 0.88]) g.box(x + r * sx, 0.04, z + r * sz, 0.13, 0.018, 0.046, i % 3 ? '#637987' : ice, a);
    }
  });
  const pulse = prefs.steady ? 0.46 : 0.43 + 0.12 * Math.sin(run.t * 4);
  g.glow(x, 0.15, z, 1.55, ice, online ? pulse : 0.15);
}

export function traversalHud() {
  if (!run.p.motion) return;
  const shown =
    run.aim <= 0.5 && available() && !run.support?.selected && !run.support?.flight && run.p.z < 203 && near(x, z) < 12;
  if (fieldMotion.needsProjection('relay', shown)) {
    const a = g.project(x, 1.68, z);
    if (a.depth > 0.9 && a.x > 58 + edge.l && a.x < 710 + edge.r && a.y > 96 + edge.t && a.y < 321 + edge.b) {
      // Looking straight along the aisle puts the far breaker behind the relay. Leave its
      // mission diamond and range readable when both project onto the same line.
      const sameLine = run.sites.some((site) => {
        const point = g.project(site.x, 1.88, site.z);
        return !site.linked && point.depth > 0 && Math.abs(point.x - a.x) < 72 && Math.abs(point.y - a.y) < 32;
      });
      const y = a.y + (sameLine ? (a.y > 142 + edge.t ? -46 : 62) : 0);
      uiPaint(ctx, fieldMotion.marker('relay', shown), () => {
        rect(a.x - 62, y - 13, 124, 17, '#07131eeb');
        text('BOOST RELAY  ' + Math.ceil(near(x, z)) + ' M', a.x, y - 1, 10, ice, 'center');
        rect(a.x - 1, y + 4, 2, 6, ice);
      });
    }
  }
}
