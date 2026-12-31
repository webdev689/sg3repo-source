// The scale of a wound is in the target's native pixels. A droplet inherits the
// point of release and shot direction, even if either body turns or walks away.
import type { Picture, Point } from '../render/g.ts';
import { bloodCel, scarred } from '../hostiles/blood.ts';
import { bladeFlight } from '../hostiles/sever.ts';
import type { Resident } from '../hostiles/lattice.ts';
import type { Host, Particle, Spot } from '../run.ts';
import { Hostiles } from './elsewhere.ts';
import { flickerGround, dryTime, surfaceFor, type Cut, type Deposit } from './trauma.ts';
import { field as terrain, g, outside, prefs, run } from './frame.ts';
import { groundStamp } from './groundStamp.ts';
import { deckAt, supported } from './deckContact.ts';
import { groundAt, relief, standing } from './level.ts';
import { clamp, cos, ease, enemySize, max, min, pi, sin, stature } from './shared.ts';

function visible(p: Spot, radius: number) {
  const x = p.x - g.cam.x,
    z = p.z - g.cam.z;
  return x * x + z * z < radius * radius && x * sin(g.cam.yaw) - z * cos(g.cam.yaw) > -2;
}
/** How far blood lies over the ground, metres. */
const film = 0.026;
function ground(p: Deposit) {
  if (p.deck !== undefined) return p.deck;
  if (p.beneath !== undefined) return relief(p.x, p.z, p.beneath);
  return outside() ? groundAt(p.x, p.z) : standing(run.ramps, p.x, p.z);
}
const floor = (p: Deposit) => film + ground(p);
function lay(c: Picture, p: Deposit, size: number, yaw = 0, rise = 0, settled?: unknown) {
  if (p.deck !== undefined && !supported(terrain, p.x, p.z, p.deck, p.airborne)) return;
  groundStamp(
    c,
    p.x,
    (p.deck ?? 0) + film + rise,
    p.z,
    c.width * size,
    c.height * size * 1.55,
    yaw,
    p.deck === undefined && outside(),
    settled,
    p.beneath,
  );
}

// A vertical sheet along the original tangent, never a spray that turns with the camera.
// The base meets the ground. Discard below-ground pixels before the floor transfer.
function eject(c: Picture, cut: Cut, width: number, height: number, altitude = 0) {
  if (cut.deck !== undefined && !supported(terrain, cut.x, cut.z, cut.deck, cut.airborne)) return;
  const { yaw, x, z } = cut,
    bottom = floor(cut) + altitude;
  const a = sin(yaw),
    b = cos(yaw);
  const at = (u: number, v: number): Point => [x + b * u - a * 0.075, bottom + v, z + a * u + b * 0.075];
  g.tile(c, at(-width, height), at(width, height), at(width, 0), at(-width, 0));
}

/** Keep an airborne spray at its native size on the same gravity as a fragment. */
const airborneDrop = (c: Cut, age: number) => (c.airborne ? max(0, c.lift - 6.6 * age * age) : 0);

function spray(c: Cut) {
  if (!visible(c, 22)) return;
  const age = run.t - c.born;
  if (age < 0) return;
  const row = Math.floor(age * 20 + 1e-6);
  const col = 2 * c.tier + Number(c.side > 0);
  const size = clamp(c.height / 46, 0.013, 0.026);
  const altitude = airborneDrop(c, age);
  if (!c.baked && row < 16 && (!prefs.steady || c.tier >= 2)) {
    const cel = bloodCel('spray', col, row, 96);
    eject(cel, c, 128 * size, ((c.height + (c.airborne ? 0 : c.lift)) * 96) / 46, altitude);
  }
  if (row >= 12 && !altitude) lay(bloodCel('spatter', col, Number(age >= dryTime)), c, size, c.yaw, 0, c);
}

function drip(c: Cut) {
  if (!visible(c, 13)) return;
  const age = run.t - c.born;
  const row = Math.floor(age * 20 + 1e-6);
  const tier = clamp(Math.round((c.height - 0.42) / 0.32), 0, 3);
  const distance = [18, 28, 40, 56][tier]!;
  const altitude = airborneDrop(c, age);
  if (row < 8 + 2 * tier) {
    if (!prefs.steady)
      eject(
        bloodCel('drip', 2 * tier + Number(c.side > 0), row, distance + 6),
        c,
        0.4,
        (c.height + (c.airborne ? 0 : c.lift)) * (1 + 6 / distance),
        altitude,
      );
    return;
  }
  if (altitude) return;
  const drift = 0.036 * tier * c.side;
  lay(
    bloodCel('mark', tier, Number(age >= dryTime)),
    {
      x: c.x + drift * cos(c.yaw),
      z: c.z + drift * sin(c.yaw),
      deck: c.deck,
      beneath: c.beneath,
      airborne: c.airborne,
    },
    0.026,
    c.yaw,
    0.001,
    c,
  );
}

export function fieldBlood() {
  if (prefs.blood === false) return;
  const field = surfaceFor(run.fx);
  if (!field) return;
  for (const cut of field.spray) spray(cut);
  for (const cut of field.drips) drip(cut);
  for (const pool of field.pools.values()) {
    if (!visible(pool, 25)) continue;
    const age = run.t - pool.born;
    if (age < 0) continue;
    const tick = Math.floor(age * 20 + 1e-6),
      settled = tick < 24 ? undefined : pool;
    lay(bloodCel('pool', pool.variant, age >= dryTime ? 25 : min(24, tick)), pool, 0.024, pool.yaw, 0.004, settled);
  }
  for (const print of field.prints) {
    if (!visible(print, 14)) continue;
    const row = print.strength + (run.t - print.born >= dryTime ? 3 : 0);
    lay(bloodCel('footprint', print.direction, row), print, 0.032, 0, 0.009, print);
  }
}

// Ease the centre of mass in the direction of the strike. Keep the living body inside
// its hit volume. Dead limbs only displace until the authored landing cel takes weight.
export function stagger(e: Host, y: number, raw: Picture) {
  const wound = surfaceFor(run.fx)?.wounds.get(e.id);
  const lethal = e.hp <= 0,
    bug = e.kind === 'skitter';
  const ground = lethal ? (e.flicker ? flickerGround(e) : Hostiles.groundAt(e.kind, e.id)) : 0;
  const elapsed = lethal ? e.age : run.t - (wound?.latest.born ?? 0);
  const time = lethal ? ground : 0.19;
  const f = clamp(elapsed / time);
  let { x, z } = e;
  let picture = raw;
  if (wound) {
    const cut = wound.latest;
    const push = prefs.steady
      ? 0
      : (lethal ? (bug ? 0.21 : 0.14) : 0.074) * ease(f * 4.5) * (1 - ease((f - 0.3) / 0.7));
    x += push * (sin(cut.yaw) + 0.54 * cut.side * cos(cut.yaw));
    z += push * (-cos(cut.yaw) + 0.54 * cut.side * sin(cut.yaw));
    if (lethal && bug) y += push * 0.33;
    if (prefs.blood !== false && !lethal && visible(e, 18))
      picture = e.flicker
        ? scarred(g, raw, wound.sites, run.t, (stature(e) * enemySize.husk * 112) / 96, 24 / 112)
        : scarred(g, raw, wound.sites, run.t, enemySize[e.kind], Hostiles.foot[e.kind]);
  }
  if (prefs.blood !== false && lethal && elapsed >= ground && visible(e, 25)) {
    const age = elapsed - ground,
      tick = Math.floor(age * 20);
    const col = (bug ? 3 : 6) + (e.id & 1);
    const site = { x: e.x, z: e.z, deck: deckAt(terrain, e.x, e.z, e.lift ?? 0) };
    const pose = wound?.latest.yaw ?? e.downYaw ?? ((e.id % 8) * pi) / 4;
    const cel = bloodCel('pool', col, age >= dryTime ? 25 : min(24, tick));
    lay(cel, site, bug ? 0.032 : 0.028, pose, 0.004, tick < 24 ? undefined : e.id);
    if (tick < 12 && !prefs.steady) lay(bloodCel('scatter', col, tick), site, 0.042, pose, 0.005);
  }
  return { x, y, z, picture };
}

// Keep both halves on the native fall clock. Remove the atlas's lateral
// offset from the camera-facing billboard and put it on the strike axis.
export function severedPart(
  kind: Resident,
  e: Host,
  piece: ReturnType<typeof Hostiles.sever>,
  pose: Spot & { y: number },
) {
  const h = enemySize[kind],
    w = h * Hostiles.aspect[kind];
  const offset = (piece.center * w) / piece.part.width;
  const yaw = e.downYaw ?? 0;
  const flight = bladeFlight(kind, e.bladeCut!, e.age, piece.side);
  const lateral = offset + flight.across;
  const x = pose.x + lateral * cos(yaw) + flight.forward * sin(yaw);
  const z = pose.z + lateral * sin(yaw) - flight.forward * cos(yaw);
  const deck = deckAt(terrain, e.x, e.z, e.lift ?? 0);
  if (deck !== undefined && !supported(terrain, x, z, deck)) return;
  const base = ground({ x, z, deck });
  const y = base + flight.lift + (pose.y - (deck ?? ground(e))) * (1 - ease(e.age / 0.48));
  const radius = (kind === 'skitter' ? 0.52 : 0.4) * (1 - 0.4 * flight.lift);
  groundStamp(
    Hostiles.contactPatch(),
    x,
    (deck ?? 0) + 0.018,
    z,
    radius,
    radius * 0.54,
    yaw,
    deck === undefined && outside(),
  );
  g.sprite(
    piece.part,
    x - offset * cos(g.cam.yaw),
    y - h * Hostiles.foot[kind],
    z - offset * sin(g.cam.yaw),
    w,
    h,
    base + 0.046,
  );
}

// Contact is solved from birth, including on a slow frame. A fragment with a
// downward trajectory cannot skim the floor or stretch below the deck.
export function fragment(a: Particle) {
  const q = run.t - a.born;
  if (q < 0 || q >= a.life || !visible(a, 35)) return;
  const tissue = a.color === '#e7472b' || a.color === '#b43827' || a.color === '#af3440' || a.color === '#ae362e';
  // A soldier's hit throws its blood as streaks.
  if (prefs.blood === false && (tissue || a.color === '#922d31')) return;
  const x = a.x + a.vx * q,
    z = a.z + a.vz * q;
  const ground = floor({ x, z, deck: deckAt(terrain, x, z, a.y) });
  const flight = (a.vy + Math.sqrt(max(0, a.vy * a.vy + 26.4 * (a.y - ground)))) / 13.2;
  if (q >= flight) return;
  const y = max(ground, a.y + a.vy * q - 6.6 * q * q);
  const size = a.size * (1 - q / a.life);
  if (tissue) {
    if (prefs.steady) return;
    const r = size * 1.18;
    const color = a.vx > 1 ? '#b02d37' : a.vz < 0 ? '#650e23' : '#912238';
    g.box(x, y, z, r * 1.15, r * 0.85, r * 2.35, color, a.vx * 3 + q * 11, a.vz + q * 17);
  } else {
    const ttl = min(0.024, flight - q);
    g.rod([x, y, z], [x + a.vx * ttl, max(ground, y + (a.vy - 13.2 * q) * ttl), z + a.vz * ttl], size, a.color, 3);
  }
}
