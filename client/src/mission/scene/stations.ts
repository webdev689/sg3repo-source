// The two assignments are sent by the rules, including their exact capture
// radii. Keep the hardware flush so any approach across the ring is playable.
import type { G } from '../render/g.ts';
import type { Run, Site } from '../run.ts';
import { ring } from '../wreck/hull.ts';
import { black, dark, edge, iron, TAU, warm } from '../wreck/kit.ts';
import { relayGuard } from './guidance.ts';

const transfer = '#76ede6',
  linked = '#92eda4';

function base(g: G, { x, z, radius: r }: Site) {
  ring(g, [x, 0.039, z], r + 0.11, r - 0.21, 36, 0, 36, [dark, black, iron]);
  ring(g, [x, 0.039, z], 1.28, 0.76, 16, 0, 16, [black, iron]);
  g.rod([x, 0, z], [x, 0.073, z], 0.76, black, 16);
  for (let j = 0; j < 8; j++) {
    const a = (j * TAU) / 8;
    g.box(x + Math.sin(a) * 1.11, 0.06, z + Math.cos(a) * 1.11, 0.21, 0.11, 0.44, edge, a);
  }
}

function station(g: G, run: Run, site: Site, steady: boolean) {
  const { x, z, radius: r, progress } = site;
  const t = steady ? 0 : run.t,
    color = site.linked ? linked : warm;
  if (run.step === 'survivors' && x > 0) {
    // The moving circular marker follows the carriage, never the station's cached base.
    g.cache('archive/rail', () => {
      for (const side of [-1, 1]) {
        g.box(x + 0.39 * side, 3.64, 70, 0.1, 0.16, 9.78, dark);
        g.box(x + 0.39 * side, 3.55, 70, 0.06, 0.022, 9.74, transfer);
        for (let j = -2; j <= 2; j++) g.box(x + 0.39 * side, 5.81, 70 + j * 2, 0.049, 4.22, 0.05, iron);
      }
    });
    // Deck paint remains visible when the carriage passes overhead.
    // Arrows disappear behind it and each rail socket latches as it passes.
    for (let j = 0; j < 8; j++) {
      const v = 73.5 - j,
        past = v > z;
      for (const side of [-1, 1]) {
        const u = x + side * 0.79;
        g.box(u, 0.018, v, 0.074, 0.02, 0.75, past ? linked : iron);
        g.box(x + side * 0.39, 3.51, v, 0.104, 0.09, 0.24, past ? linked : warm);
        if (!past && z - v > 0.8) g.rod([x, 0.042, v - 0.13], [x + side * 0.34, 0.042, v + 0.12], 0.033, transfer, 4);
      }
    }
    g.box(x, 3.46, z, 1.02, 0.16, 1.35, iron);
    g.box(x, 3.31, z, 0.81, 0.15, 1.02, black);
    for (const side of [-1, 1]) {
      g.box(x + side * 0.4, 3.29, z, 0.064, 0.074, 0.83, color);
      g.rod([x + side * 0.22, 3.27, z], [x + side * 0.22, 2.92, z], 0.028, edge, 5);
    }
    g.box(x, 2.85, z, 0.58, 0.19, 0.36, dark);
    g.box(x, 2.75, z, 0.52, 0.036, 0.3, color);
    g.glow(x, 2.68, z, 1.3, color, 0.33);
  } else g.cache('site/' + run.step + '/' + x, () => base(g, site));
  ring(g, [x, 0.053, z], r, r - 0.116, 36, 0, 36, color);
  ring(g, [x, 0.085, z], 0.64, 0.49, 12, 0, 12, color);
  if (site.linked) return;
  if (progress > 0)
    ring(g, [x, 0.055, z], r - 0.18, r - 0.33, 64, 0, Math.floor(progress * 64), transfer, false, -TAU / 4);
  // A rotating hologram leaves the sightline clear through the centre.
  const y = 1.15 + Math.sin(t * 2.1) * 0.09;
  for (const s of [-1, 1]) {
    ring(g, [x, y + 0.25 * s, z], 0.55, 0.49, 12, 0, 12, [color, color, iron], false, s * t * 0.84);
    const f = t + (s * TAU) / 4;
    const u = x + Math.sin(f) * 0.42,
      v = z + Math.cos(f) * 0.42;
    g.rod([u, 0.12, v], [u, y + 0.29, v], 0.016, color, 3);
    g.glow(u, y, v, 0.42, color, 0.4);
  }
  if (run.step === 'survivors') {
    for (let j = 0; j < 5; j++) {
      const level = 0.08 + 0.15 * (1 + Math.sin(t * 3 + j));
      g.box(x + (j - 2) * 0.11, y, z, 0.06, level, 0.06, transfer);
    }
  } else if (run.step === 'breach') {
    g.rod([x - 0.19, y + 0.23, z], [x + 0.03, y, z], 0.065, color, 4);
    g.rod([x - 0.03, y, z], [x + 0.19, y - 0.23, z], 0.065, color, 4);
  } else {
    for (let j = 0; j < 3; j++)
      ring(g, [x, y + (j - 1) * 0.16, z], 0.13 + j * 0.1, 0.08 + j * 0.1, 12, 0, 12, transfer);
  }
  g.glow(x, 0.23, z, 1.43, color, 0.28);
}

export function stations(g: G, run: Run, steady = false): void {
  if (!run.sites.length) return;
  for (const site of run.sites) if (Math.abs(g.cam.z - site.z) < 53) station(g, run, site, steady);
  if (run.step === 'pad') return;
  const locked = run.sites.some((site) => !site.linked) || relayGuard(run.host, run.step);
  const z = run.step === 'breach' ? 189.35 : 62.35;
  if (Math.abs(g.cam.z - z) > 40) return;
  pressureGate(g, z, locked);
}

/** The same red curtain spans every closed interlock. Green jambs leave a visibly clear lane. */
export function pressureGate(g: G, z: number, locked: boolean) {
  for (const s of [-1, 1]) {
    g.box(s * 3.16, 2.05, z, 0.28, 4.1, 0.33, dark);
    g.box(s * 3.16, 2.05, z + 0.19, 0.079, 3.26, 0.043, locked ? '#ff6848' : linked);
  }
  if (!locked) return;
  for (let j = 0; j < 6; j++) {
    const y = 0.46 + 0.63 * j;
    g.box(0, y, z, 6.2, 0.039, 0.039, '#ff6848');
    for (const s of [-1, 1]) g.glow(s * 2.99, y, z, 0.46, '#ff6848', 0.39);
  }
}
