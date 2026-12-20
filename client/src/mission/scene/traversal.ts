// The west bay issues a Boost Pack from a fixed ordnance rack. The room owns the fit and
// saved charge. Moving the pack to the pilot leaves the rack and its mounting rails in place.
import { ice, rect, text, white } from './draw.ts';
import { edge, g, near, padMode, profile, run, touchMode } from './frame.ts';

const x = -6,
  z = 196;
const available = () => run.step === 'breach' && !profile.boostPack && !profile.drill;

export function packRack() {
  if (profile.drill || Math.abs(run.p.z - z) > 30) return;
  if (run.step !== 'breach' && run.step !== 'survivors' && run.step !== 'vault') return;
  g.cache('booster-rack', () => {
    g.box(x, 0.055, z, 0.77, 0.11, 1.1, '#313d4c');
    g.box(x, 0.135, z, 0.56, 0.05, 0.98, '#7b8392');
    g.box(x - 0.16, 0.64, z, 0.13, 1.03, 0.32, '#111d2c');
    // Twin cradles, retaining hooks and the striped lip remain when the unit is issued.
    g.box(x - 0.22, 1.04, z, 0.09, 0.81, 0.9, '#394956');
    for (const side of [-1, 1]) {
      const port = z + 0.31 * side;
      g.box(x - 0.16, 0.94, port, 0.055, 0.86, 0.12, '#8292a0');
      g.box(x, 0.49, port, 0.38, 0.07, 0.29, '#293545');
      g.box(x + 0.17, 0.54, port, 0.05, 0.13, 0.29, '#ae814c');
      g.box(x - 0.12, 1.43, port, 0.18, 0.05, 0.19, '#101a25');
      g.box(x + 0.29, 0.134, port, 0.035, 0.048, 0.23, '#ce984f');
    }
  });
  if (!available()) return;
  g.cache('booster-ordnance', () => {
    g.box(x, 0.94, z, 0.3, 0.56, 0.5, '#6b8194');
    g.box(x + 0.1, 0.95, z, 0.16, 0.42, 0.28, '#172432');
    for (let i = 0; i < 3; i++) g.box(x + 0.186, 0.86 + 0.08 * i, z, 0.018, 0.031, 0.16, ice);
    for (const side of [-1, 1]) {
      const port = z + 0.31 * side;
      const sleeve = (bottom: number, top: number, radius: number, tint: string) =>
        g.rod([x, bottom, port], [x, top, port], radius, tint, 8);
      sleeve(0.56, 1.34, 0.15, '#334355');
      sleeve(1.31, 1.39, 0.105, '#91a5ad');
      sleeve(1.18, 1.26, 0.158, '#cb894b');
      sleeve(0.71, 0.76, 0.163, '#91a5ad');
      sleeve(0.54, 0.64, 0.178, '#121f2d');
      sleeve(0.525, 0.549, 0.154, ice);
      g.box(x + 0.14, 1, port, 0.029, 0.25, 0.062, '#9de5ea');
    }
  });
}

export function traversalHud() {
  const m = run.p.motion;
  if (!m) return;
  if (run.aim <= 0.5 && available() && run.p.z < 203 && near(x, z) < 12) {
    const a = g.project(x, 1.68, z);
    if (a.depth > 0.9 && a.x > 58 + edge.l && a.x < 710 + edge.r && a.y > 96 + edge.t && a.y < 321 + edge.b) {
      // Looking straight along the aisle puts the far breaker behind the rack. Leave its
      // mission diamond and range readable when both project onto the same line.
      const sameLine = run.sites.some((site) => {
        const point = g.project(site.x, 1.88, site.z);
        return !site.linked && point.depth > 0 && Math.abs(point.x - a.x) < 72 && Math.abs(point.y - a.y) < 32;
      });
      const y = a.y + (sameLine ? (a.y > 142 + edge.t ? -46 : 62) : 0);
      rect(a.x - 55, y - 25, 110, 29, '#07131eeb');
      text('ORDNANCE RACK', a.x, y - 14, 9, ice, 'center');
      text('BOOST PACK  ' + Math.ceil(near(x, z)) + ' M', a.x, y - 1, 10, white, 'center');
      rect(a.x - 1, y + 4, 2, 6, ice);
    }
  }
  const ready = m.charge === 1 && run.p.stam >= 14 && !run.p.tired;
  if (profile.boostPack) {
    // Share the left instrument stack with frag and stamina. Keep the center clear for a grip or sight.
    const left = 14 + edge.l,
      top = 363 + edge.b;
    const tint = ready ? ice : '#93a8b1';
    rect(left, top, 150, 12, '#07121df0');
    rect(left, top, 2, 12, tint);
    for (const offset of [2, 6])
      for (let dx = -3; dx <= 3; dx++) rect(left + 10 + dx, top + offset + Math.abs(dx), 1, 2, tint);
    text('BOOST', left + 23, top + 9, 9, tint);
    rect(left + 59, top + 5, 49, 3, '#3d4c58');
    rect(left + 59, top + 5, 49 * m.charge, 3, tint);
    text(
      m.charge === 1 ? (ready ? 'RDY' : 'LOW') : (3 * (1 - m.charge)).toFixed(1) + ' s',
      left + 142,
      top + 9,
      9,
      white,
      'right',
    );
  }
  if (touchMode || run.note || run.aim > 0.5) return;
  const airborne = m.kind === 'jump' || m.kind === 'fall';
  const action =
    m.ledge > 0 ? (m.ledge > 1.35 ? 'CLIMB' : 'MANTLE') : airborne && profile.boostPack && ready ? 'BOOST' : '';
  if (!action) return;
  rect(325 + edge.x, 247 + edge.y, 118, 17, '#07131eeb');
  text((padMode ? '[LB]' : '[SPACE]') + '  ' + action, 384 + edge.x, 259 + edge.y, 10, ice, 'center');
}
