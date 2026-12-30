// The vault reveal and the three damage channels share the mission clock.
// All dimensions are in the 768 x 432 reference viewport.
// On a screen of another shape the meter sits by the top, the card by the foot, and the shroud covers it whole.
import { uiPaint } from '../../platform/uiMotion.ts';
import { fieldMotion } from '../hudMotion.ts';
import type { Camera } from '../render/g.ts';
import { EYE_FOV } from '../render/geometry.ts';
import type { Host, Player } from '../run.ts';
import { C } from '../arms/painter.ts';
import { fade, gold, ice, rect, red, text, white } from './draw.ts';
import { stripPlate } from './strip.ts';
import { cut } from './watchInk.ts';
import { braced, bulwarkHealth } from './bulwark.ts';
import { activeVolley, guardianStatus, objective } from './lockHud.ts';
import { awakenGuardian } from './guardian.ts';
import { drawFieldArms } from './fieldArms.ts';
import { ctx, edge, g, prefs, run } from './frame.ts';
import { angle, atan2, clamp, cos, ease, hypot, max, mix, pi, sin, vitalEcho } from './shared.ts';
import { hashFloat } from './smoke.ts';
import { weaponState } from './weapon.ts';

const round = Math.round;
const ramp = (t: number, start: number, end: number) => ease((t - start) / (end - start));
const hit = (t: number, at: number, dur: number) => (t < at ? 0 : 1 - ease((t - at) / dur));
function camera(p: Player, t: number, steady: boolean): Camera {
  const facing = run.entry || p;
  if (t < 0.34) {
    const a = steady ? 0 : ramp(t, 0, 0.35);
    return {
      ...p,
      yaw: facing.yaw + a * angle(p.yaw - facing.yaw),
      pitch: mix(facing.pitch, p.pitch, a),
      fov: EYE_FOV - 0.08 * a,
    };
  }
  if (t >= 3.64) return { ...p, fov: EYE_FOV };
  // Cut on the first note to a low angle just inside the pressure ring.
  // The center of the shot stays on the skull while the wrists rise.
  const slide = steady ? 0.46 : ramp(t, 0.3, 3.56),
    pull = steady ? 0 : ramp(t, 1, 1.91);
  const d = steady ? 6.62 : 5.56 + 1.0 * pull + 0.21 * ramp(t, 2.73, 3.49);
  const x = steady ? 0 : mix(-0.67, 0.42, slide);
  const y = steady ? 1.36 : 1.16 - 0.29 * pull;
  const h = steady ? 1.91 : mix(1.37, 1.94, ramp(t, 0.97, 1.52)) - 0.17 * ramp(t, 2.21, 2.9);
  const thud = steady ? 0 : 0.009 * hit(t, 1.65, 0.21) + 0.013 * hit(t, 2.75, 0.22);
  return {
    x,
    y,
    z: -70 + d,
    yaw: atan2(-x, d) + thud * sin(119 * t),
    pitch: atan2(h - y, hypot(d, x)) + thud * cos(88 * t),
    fov: steady ? 0.89 : 0.831 + 0.066 * pull - 0.022 * ramp(t, 1.94, 2.74),
  };
}

function reveal(t: number, sleep: boolean) {
  const { points, palms, yaw } = awakenGuardian(t, sleep ? undefined : run.host[0]);
  const rise = ramp(t, 0.55, 1.5),
    throb = prefs.steady ? 0 : 0.46 * hit(t, 0.42, 0.37) + 0.59 * hit(t, 1.65, 0.42) + 0.34 * hit(t, 2.75, 0.45);
  const life = sleep ? 0 : ramp(t, 0.23, 0.65) * (1 - ramp(t, 3.48, 4.1));
  g.cam.vault = [rise, life, throb];
  if (!life) {
    if (sleep) {
      const v = 0.33 + (prefs.steady ? 0 : 0.08 * sin(run.t * 3.2));
      g.glow(...points[2]!, 0.92, '#cf351e', v);
    }
    return;
  }
  for (let i = 0; i < 3; i++) {
    const intensity = life * (0.24 + 0.3 * rise + 0.63 * throb) * ramp(t, 0.24 + 0.13 * i, 0.64 + 0.13 * i);
    g.glow(...points[i]!, i === 2 ? 1.29 : 0.96, i === 2 ? '#b93623' : '#ff992e', intensity * (i === 2 ? 0.22 : 0.77));
  }
  g.light(0.2, 1.4, -69.75, '#f04827', life * (0.087 + throb * 0.56), 6.1);
  for (const side of [-1, 1]) {
    const fire = life * (0.6 + throb);
    g.glow(side * 2.56, 1.27, -71.46, 4.45, '#eb2529', fire);
    g.glow(side * 1.7, 0.22, -70.15, 3.21, '#f26c3b', fire * 0.57);
    for (let i = 0; i < 31; i++) {
      const j = i + 96 * side,
        k = hashFloat(j * 9);
      const f = (k + t * (0.24 + 0.32 * hashFloat(j + 1))) % 1,
        phase = j + f * 3.1;
      const a = side * (1.46 + hashFloat(j + 9) * 2.3 + 0.25 * sin(phase)),
        b = 0.026 + f * (1.34 + hashFloat(j - 1) * 3.38);
      const z = -71.67 + hashFloat(j + 371) * 4.21,
        r = (0.009 + 0.018 * k) * sin(pi * f) * life;
      g.rod(
        [a, b, z],
        [a + 0.01 * cos(phase), b + r * (1 + (i % 3)), z + 0.012],
        r,
        i % 5 === 0 ? '#fff1c8' : i % 2 ? '#f99951' : '#bc483b',
        3,
      );
      if (i % 5 === 0) g.glow(a, b, z, r * 10, '#fb421e', fire * 0.72);
    }
    // The soldier can enter off axis. Throw debris from the same prints as the wrist shadows.
    const palm = palms[side < 0 ? 0 : 1]!;
    for (let j = 0; j < 24; j++) {
      const q = clamp(t - 2.665 - 0.13 * hashFloat(j)),
        a = hashFloat(j + 13 * side),
        v = hashFloat(j - 41);
      if (q <= 0 || q >= 0.85) continue;
      const dx = side * q * (0.65 + v * 2.23),
        dz = (v - 0.4) * q * 2.71,
        x = palm[0] + dx * cos(yaw) + dz * sin(yaw),
        y = max(0.028, 0.15 + q * (1.22 + 3.9 * a) - q * q * 8.2),
        z = palm[2] + dz * cos(yaw) - dx * sin(yaw);
      const w = (0.023 + 0.031 * a) * (1 - ramp(q, 0.53, 0.85));
      g.box(x, y, z, w * 1.6, w, 0.89 * w, j % 3 ? '#61524c' : '#af3346', j + q * 6, q * 12);
    }
  }
}

function grad(x: number, y: number, a: number, b: number, stops: [number, string][]) {
  const fill = ctx.createLinearGradient(x, y, a, b);
  stops.forEach(([v, c]) => fill.addColorStop(v, c));
  return fill;
}
// The two orange shoulders flank the shuttered core. Keep each wound's
// independent echo and the physical side of each break through the collapse.
function rail(e: Host, y: number, appear = 1) {
  const { core, shoulder } = bulwarkHealth;
  const width = 220 / (core + shoulder * 2);
  const bracing = braced(e, run.t);
  let x = -114;
  for (const part of [0, 2, 1]) {
    const full = part === 2 ? core : shoulder;
    const w = full * width;
    const locked = part === 2 && (e.mask & 3) !== 3;
    const color = locked ? C.blue : bracing ? ice : part === 2 ? red : gold;
    const value = clamp(e.parts[part]! / full);
    const echo = clamp(vitalEcho(e, part, run.t) / full);
    const fill = (progress: number, tone: string) => {
      const length = w * progress * appear;
      const left = part === 0 ? x : part === 1 ? x + w - length : x + (w - length) / 2;
      rect(left, y, length, 5, tone);
    };
    rect(x, y, w, 5, C.steel);
    if (echo > value) fill(echo, white);
    fill(value, color);
    if (locked) {
      for (let i = 3; i < w * appear - 3; i += 6) rect(x + (w * (1 - appear)) / 2 + i, y, 2, 5, C.steel);
    }
    x += w + 4;
  }
}

const fadeEnd = 0.91;
function falling() {
  const boss = run.step === 'exit' && run.age < fadeEnd ? run.host?.[0] : undefined;
  return boss?.kind === 'bulwark' ? boss : undefined;
}

function meter(e: Host, appear = 1, death = -1) {
  const { label, tone, position, reading } = guardianStatus(e);
  ctx.save();
  if (death >= 0) ctx.globalAlpha *= 1 - ramp(death, 0.21, fadeEnd);
  ctx.save();
  stripPlate(123, 36, 34);
  rect(-120, 5, 2, 15, tone);
  text(label, -114, 17, 17, white, 'left', 'Barlow');
  if (e.hp > 0) text(position, 67, 16, 10, tone, 'right', 'Space');
  text(reading, 114, 16, 12, tone, 'right');
  rail(e, 23, appear);
  ctx.restore();
  if (death < 0 && e.hp > 0 && !run.dead) {
    objective(e);
    brood();
  }
  ctx.restore();
}

// Keep each pod clock separate from the dodge warning, above the touch Pause control.
function brood() {
  const pods = run.brood.filter((b) => b.hatched === null && b.cancelled === null && run.t >= b.born);
  const live = run.host.reduce((n, b) => n + Number(!!b.broodId && b.hp > 0), 0);
  if (!pods.length && !live) return;
  ctx.save();
  ctx.translate(624 + edge.r, edge.t + 10);
  const y = pods.length ? 23 : 0;
  cut(0, 0, 131, y + (live ? 21 : 0), 3, C.glass, C.ink);
  if (pods.length) {
    rect(3, 4, 2, 12, red);
    text(pods.length === 1 ? 'SHOOT POD' : 'SHOOT PODS', 10, 13.5, 10.5, white, 'left', 'Space');
    text(String(pods.length), 122, 14, 12, red, 'right');
    const w = 114 / pods.length;
    pods.forEach((b, i) => {
      const x = 10 + w * i,
        d = clamp((run.t - b.born) / max(0.01, b.hatch - b.born));
      rect(x, 17, w - 2, 2, C.steel);
      rect(x, 17, (w - 2) * d, 2, red);
    });
  }
  if (live) {
    rect(3, y + 4, 2, 12, gold);
    text(live === 1 ? 'SKITTERLING' : 'SKITTERLINGS', 10, y + 14, 10.5, white, 'left', 'Space');
    text(String(live), 122, y + 14, 12, gold, 'right');
  }
  ctx.restore();
}
function intro(t: number) {
  const steady = prefs.steady;
  const shroud = clamp(ramp(t, 0, 0.34) - ramp(t, 0.34, 0.67) + ramp(t, 3.45, 3.64) - ramp(t, 3.64, 4.04));
  const lead = ramp(t, 1.27, 1.65),
    fold = ramp(t, 3.39, 3.69);
  const alpha = lead * (1 - fold);
  ctx.save();
  ctx.globalAlpha = ramp(t, 0, 0.34) * (1 - ramp(t, 3.6, 4.04));
  rect(
    0,
    0,
    edge.w,
    edge.h,
    grad(0, 0, 0, edge.h, [
      [0, '#060812bb'],
      [0.24, '#070a1000'],
      [0.49, '#0d070d00'],
      [0.63, '#0b020dba'],
      [0.81, '#0b0914e1'],
      [1, '#030407fb'],
    ]),
  );
  ctx.globalAlpha = 1;
  if (t > 1.05 && t < 3.68) {
    const height = steady ? 44 : mix(57, 44, lead) * (1 - fold * 0.62);
    const top = 308 + fold * 24;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(384 + (edge.l + edge.r) / 2, edge.b);
    const boss = run.host[0]!;
    text('LATTICE  /  VAULT WARDEN', 0, 272, 12, gold, 'center', 'Space');
    text(guardianStatus(boss).label, 0, top + 17, height * 1.35, white, 'center', 'Barlow');
    rail(boss, 350, ramp(t, 1.63, 2.54));
    ctx.restore();
  }
  const bars = round(24 * ramp(t, 0, 0.37) * (1 - ramp(t, 3.63, 4.08)));
  rect(0, 0, edge.w, bars, '#030408');
  rect(0, edge.h - bars, edge.w, bars, '#030408');
  fade(shroud * (steady ? 0.9 : 0.96), '#05070c');
  if (t >= 3.64) {
    ctx.save();
    ctx.globalAlpha = ramp(t, 3.64, 4.08);
    if (!steady) ctx.translate(0, -12 * (1 - ramp(t, 3.64, 4.08)));
    // Carry the authored reveal into the fight without opening the meter twice.
    fieldMotion.marker('vault');
    meter(run.host[0]!);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = ramp(t, 3.78, 4.09);
    ctx.translate(0, steady ? 0 : round(36 * (1 - ctx.globalAlpha)));
    drawFieldArms(weaponState());
    ctx.restore();
  }
  ctx.restore();
}

// When the wrist unit opens, keep using this frame's boss until the meter is hidden.
function fight(e: Host, shown = true) {
  const alpha = fieldMotion.marker('vault', shown);
  // A live jump window can be shorter than the entrance, especially when lowering the wrist.
  if (shown && activeVolley(e)) return meter(e);
  uiPaint(ctx, alpha, () => meter(e), -4);
}

/** The vault's camera, reveal, title card and meter. */
export const Vault = { camera, reveal, intro, meter, fight, falling };
