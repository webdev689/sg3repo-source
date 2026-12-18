// The world of a frame (`paint.js` `paintWorld`), drawn through `g` in ChatGPT's order: Raum or the wreck, what
// stands in it, the stores and stains, the hostiles, the particles, the shots and the frag.
import type { Contact } from '../hostiles/hostiles.ts';
import type { Camera, Colour, Picture } from '../render/g.ts';
import type { Kind } from '../run.ts';
import { aperture, embers, fieldSupplies } from './stage.ts';
import { Arms, Crew, Hostiles, Raum, Wreck } from './elsewhere.ts';
import { fragBurstFX, fragImpactFX } from './fragFx.ts';
import { g, outside, prefs, profile, run } from './frame.ts';

import {
  bulwarkPose,
  bulwarkTime,
  clamp,
  cos,
  ease,
  enemySize,
  fragClock,
  hypot,
  max,
  mix,
  pi,
  sin,
} from './shared.ts';
import { brokenShell, broodNest } from './brood.ts';
import {
  damageAndLight,
  floorDamage,
  floorStamp,
  groundStamp,
  hashFloat,
  inductionPad,
  tags,
  warnVolley,
} from './effects.ts';
import { transmatFX } from './transmat.ts';
import { Vault } from './vault.ts';

/** A hostile's sprite of kind `k`, posed `act` at `t`, with its shadow, standing at `x, z` raised by `y`. */
export function creature(k: Kind, act: string, t: number, mask: number, x: number, z: number, y = 0, dir = 0) {
  const a = Hostiles.frame(k, act, t, mask, dir),
    h = enemySize[k];
  Hostiles.shadow(
    g,
    k,
    x,
    y,
    z,
    h,
    (act === 'death' || act === 'deathR') && t > (k === 'bulwark' ? bulwarkTime.shoulder : 0.67),
    act,
    t,
    mask,
  );
  // Use the trimmed deck clearance only after emergence. The highest
  // warning rod is 0.117 m above the floor. Walls still depth-test normally.
  const grounded = k === 'bulwark' && act !== 'awaken' && y >= 0;
  if (grounded) bulwarkPads(Hostiles.contactsAt(act, t, mask), a, x, y, z, h);
  g.sprite(a, x, y - h * (Hostiles.foot[k] || 0), z, h * Hostiles.aspect[k], h, grounded ? y + 0.125 : undefined);
}
// Place each shadow on the deck along the camera ray through its native
// contact. Rasterized rear toes sit higher than the foreclaws in the image.
// Keep that parallax when the player circles the billboard or aims down.
function bulwarkPads(contacts: readonly Contact[], a: Picture, x: number, y: number, z: number, h: number) {
  const eye = g.cam,
    plane = y + 0.059;
  if (eye.y <= plane) return;
  const scale = h / a.height,
    rx = cos(eye.yaw),
    rz = sin(eye.yaw);
  const edge = a.height * (1 - Hostiles.foot.bulwark);
  const ink = floorStamp('bulwarkPads', 28, 14, (b) => {
    // The material uses an alpha cutout. A fixed dither avoids a stipple
    // pattern changing each frame. Every pad shares this one GPU batch.
    for (let j = 0; j < 14; j++)
      for (let i = 0; i < 28; i++) {
        const d = ((i - 13.5) / 14) ** 2 + ((j - 6.5) / 7) ** 2;
        if (d > 0.39 + 0.61 * hashFloat(j * 28 + i + 93)) continue;
        b.fillStyle = d < 0.24 ? '#05050b' : d < 0.52 ? '#090911' : '#10111a';
        b.fillRect(i, j, 1, 1);
      }
  });
  for (const [cx, cy, load, radius] of contacts) {
    if (load < 0.04) continue;
    const half = (radius + 1) * (0.45 + 0.55 * load),
      rise = (1.16 + radius * 0.133) * (0.42 + 0.58 * load);
    const corner = (u: number, v: number): [number, number, number] => {
      const along = (cx + 0.5 - a.width * 0.5 + u * half) * scale;
      const py = y + (edge - cy - 0.5 - v * rise) * scale;
      const t = (eye.y - plane) / (eye.y - py);
      return [eye.x + (x + rx * along - eye.x) * t, plane, eye.z + (z + rz * along - eye.z) * t];
    };
    g.tile(ink, corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1));
  }
}
/** A ring of rods of radius `r` at height `y`, `n` segments of width `w`, the share `amt` of the way round. */
export function ring(x: number, y: number, z: number, r: number, col: Colour, n = 30, w = 0.02, amt = 1) {
  for (let i = 0; i < n * amt; i++) {
    const p = (i * pi * 2) / n,
      q = ((i + 0.93) * pi * 2) / n;
    g.rod([x + cos(p) * r, y, z + sin(p) * r], [x + cos(q) * r, y, z + sin(q) * r], w, col, 4);
  }
}
/** The world seen from `c`. */
export function paintWorld(c: Camera) {
  const { step: s, t, age: u } = run;
  const exterior = s === 'survey' || outside();
  c.skyTime = s === 'survey' ? u : t;
  g.begin(c, exterior);
  if (exterior) {
    const time = s === 'survey' ? u : t;
    Raum.draw(g, time, s === 'strafe' ? u : ['extract', 'transit'].includes(s) ? 7 : -1);
    if (s === 'survey') {
      for (let j = 0; j < 14; j++) {
        const x = j < 4 ? -19 + j * 2.4 + u * 0.72 : j < 8 ? -14 + j * 2.45 + u * 0.55 : 11 + (j - 9) * 2.2,
          z = j < 4 ? -117.7 - (j % 2) * 2.7 : j < 8 ? -122 - (j % 2) * 2 : -146 - u * 0.5;
        creature(j % 3 ? 'skitter' : 'husk', 'walk', u + j * 0.33, j, x, z, Raum.height(x, z), j > 7 ? 4 : 2);
      }
    } else inductionPad(t);
  } else {
    Wreck.draw(g, t);
    if (c.z < -43) aperture();
    if (['descent', 'wake', 'create'].includes(s) || (s === 'eyes' && u < 0.94)) {
      const a = Crew.body(
        profile.look,
        s === 'descent' ? 0 : s === 'wake' ? u : t,
        s === 'descent' || s === 'wake' ? 'rise' : 'idle',
      );
      g.dirty(a);
      Hostiles.shadow(g, 'husk', 0, 0, 0, 2);
      g.sprite(a, 0, 0, 0, 1.47, 1.96);
    } else {
      if (s === 'search' || s === 'radio') Arms.pickup(g, profile.starter || 'Crimson', 0, 0, -6, t);
      if (s === 'heavy') transmatFX(run.thrown!.x, run.thrown!.z, 1 + u, t, prefs.steady);
      if (s === 'inbound' && run.thrown) {
        const a = run.thrown,
          v = clamp((u - 0.66) / 0.73),
          age = u - 1.39;
        const path = (f: number): [number, number, number] => [
          mix(a.origin[0], a.x, f),
          mix(a.origin[1], 0.098, f) + 4.1 * f * (1 - f),
          mix(a.origin[2], a.z, f),
        ];
        const [x, y, z] = path(v);
        if (age < 0) {
          g.light(x, y, z, '#53cfe9', 0.17, 0.88);
          // Short-lived ions follow the true parabolic path. Clear the hand first.
          if (!prefs.steady)
            for (let j = 1; j <= 5; j++) {
              const h = v - 0.021 * j;
              if (h < 0.07) break;
              const q = path(h);
              q[1] += 0.012 * sin(j * 7 + v * 38);
              g.glow(...q, 0.079 - j * 0.007, '#3ed4e7', 0.38 - j * 0.055);
            }
          const r = 0.104 + 0.047 * y;
          const mark = floorStamp('ionShadow', 32, 32, (b) => {
            for (let i = 1; i < 31; i++)
              for (let j = 1; j < 31; j++)
                if (hypot(i - 16, j - 16) < 14 && (i * 5 + j * 3) % 7 < 3) {
                  b.fillStyle = '#0b121b';
                  b.fillRect(i, j, 1, 1);
                }
          });
          g.tile(mark, [x - r, 0.025, z - r], [x + r, 0.025, z - r], [x + r, 0.025, z + r], [x - r, 0.025, z + r]);
        }
        Arms.beacon(g, x, y, z, t, v, a, age, prefs.steady);
        if (age >= 0) transmatFX(a.x, a.z, age, t, prefs.steady);
      }
      if (c.z < -6) tags(t);
    }
  }
  if (s !== 'survey') fieldSupplies(t, c, exterior);
  floorDamage();
  if (['survivors', 'vault', 'awaken'].includes(s) && c.z < -35) Vault.reveal(s === 'awaken' ? u : 0, s !== 'awaken');
  for (const pod of run.brood) broodNest(pod, t);
  for (const e of run.host) {
    if (e.t < 0) continue;
    const k = e.kind,
      dead = e.hp <= 0,
      y = -(1 - ease(e.appearance)) * enemySize[k] * 0.85;
    if (k === 'bulwark') {
      if (s === 'awaken') continue;
      const [act, age] = bulwarkPose(e, t);
      creature(k, act, age, e.mask, e.x, e.z, y);
      if (e.wounds) brokenShell(e, t);
      if (!dead && e.volley && (e.wind || (e.status === 'attack' && !e.dealt))) warnVolley(e, e.volley, t);
    } else {
      creature(
        k,
        !dead && e.hurt > 0 ? 'hit' : e.status,
        !dead && e.hurt > 0 ? 0.16 - e.hurt : e.age,
        e.id,
        e.x,
        e.z,
        y,
      );
    }
  }
  for (const a of run.fx) {
    const q = run.t - a.born,
      x = a.x + a.vx * q,
      y = max(0.05, a.y + a.vy * q - 6.6 * q * q),
      z = a.z + a.vz * q,
      r = a.size * (1 - q / a.life);
    g.rod([x, y, z], [x + a.vx * 0.026, y + (a.vy - 13.2 * q) * 0.026, z + a.vz * 0.026], r, a.color, 3);
  }
  damageAndLight();
  const f = run.frag;
  if (f) {
    if (f.age < fragClock.fuse) {
      const { x, y, z } = f;
      const floor = f.out && hypot(x, z + 101) < 1.83 ? 0.141 : 0.024;
      const blot = floorStamp('fragshade', 32, 32, (b) => {
        for (let j = 1; j < 32; j++)
          for (let i = 1; i < 32; i++) {
            const h = hypot(i - 16, j - 16);
            if (h < 10 || (h < 15 && (i + j) % 2)) {
              b.fillStyle = '#0b1118';
              b.fillRect(i, j, 1, 1);
            }
          }
      });
      groundStamp(blot, x, floor, z, 0.23 + 0.08 * y, 0.21 + 0.054 * y);
      Arms.fragWorld(g, f, prefs.steady);
      for (const [j, q] of f.hits.entries()) fragImpactFX(q.x, q.y, q.z, t - q.born, prefs.steady, f.seed + 11 * j);
    } else fragBurstFX(f.x, f.y, f.z, f.age - fragClock.fuse, prefs.steady, f.seed);
  }
  if (s !== 'survey') embers(t, c, exterior);
  g.end();
}
