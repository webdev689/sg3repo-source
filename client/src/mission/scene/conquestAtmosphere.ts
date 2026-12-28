// Light and ash over a command post. Both follow the field clock and the wind at their
// source. There is no screen overlay, particle history or additional render pass.
import type { ConquestState } from '../../rules/operation.ts';
import { cl, cos, hypot, max, min, sin, sm, tau } from '../field/kit.ts';
import { wisp } from '../field/paint.ts';
import { weatherAt } from '../operations/front.ts';
import { shining } from '../operations/siteKit.ts';
import type { G, Point } from '../render/g.ts';
import type { Floor } from '../vehicles/vehicle.ts';
import type { BattleView } from './conquestEffects.ts';

type Field = Pick<ConquestState<unknown>, 'posts' | 'combined' | 'theater' | 'won' | 't'>;

function wind(g: G, x: number, z: number) {
  const air = g.cam.atmosphere,
    weather = air?.weather;
  const [dx, dz] = weather?.wave ?? [1, 0];
  const front = weather && !weather.fixed ? weatherAt(weather.wave, x, z) : (air?.front ?? 0);
  return { dx, dz, front, rain: weather?.climate === 1 ? front : 0 };
}

/** A single parachute flare. A cut-off post, power failure or breach takes precedence
 * over the light raised when a post changes hands. Don't compete with Fleetfall. */
function signal({ posts, theater, t, won }: Field) {
  if (!theater || won !== null || theater.event === 2) return;
  const { event, x, z, started, ends } = theater;
  if (event === 1 || event === 3 || event === 5 || event === 6 || event === 8) {
    const span = min(17, ends - started);
    if (t >= started && t < started + span) return { x, z, age: t - started, span };
    return;
  }
  let changed = t - 12;
  let source;
  for (const post of posts) {
    if (post.holder && post.changed !== null && post.changed > 0 && post.changed > changed && post.changed <= t) {
      source = post;
      changed = post.changed;
    }
  }
  return source ? { x: source.x, z: source.z, age: t - changed, span: 12 } : undefined;
}

/** A vented canopy, layered with alternating gores and four shrouds. */
function canopy(g: G, at: Point, open: number, sway: number) {
  const [x, y, z] = at;
  const hem = (i: number, r: number, h: number): Point => [
    x + sway + cos((tau * i) / 8) * r * open,
    y + open * (h - sway * cos((tau * i) / 8) * 0.36),
    z + sin((tau * i) / 8) * r * open,
  ];
  for (let i = 0; i < 8; i++) {
    const skirt = hem(i, 1.65, 3.45);
    g.quad(skirt, hem(i + 1, 1.65, 3.45), hem(i + 1, 1.1, 4.34), hem(i, 1.1, 4.34), i % 2 ? 0x9a6440 : 0xd9ad76);
    g.quad(
      hem(i, 1.1, 4.34),
      hem(i + 1, 1.1, 4.34),
      hem(i + 1, 0.19, 4.63),
      hem(i, 0.19, 4.63),
      i % 2 ? 0x88512d : 0xaa8258,
    );
    if (i % 2 === 0) g.rod(skirt, at, 0.019, 0x523c34, 3);
  }
}

function illuminate(g: G, source: NonNullable<ReturnType<typeof signal>>, see: BattleView, floor: Floor) {
  const { x, z, age, span } = source;
  const { dx, dz, front } = wind(g, x, z);
  const rise = cl(age / 1.4),
    fall = max(0, age - 1.4);
  const drift = fall * (1.4 + front * 1.05);
  const at: Point = [x + dx * drift, floor(x, z) + 8 + 39 * rise * (2 - rise) - 1.75 * fall, z + dz * drift];
  if (!see(at, 13, 420)) return;
  const off = hypot(at[0] - g.cam.x, at[1] - g.cam.y, at[2] - g.cam.z);
  const burn = sm((span - age) / 1.9) * sm((age - 0.12) / 0.66) * sm((off - 7) / 13);
  if (burn <= 0) return;
  const open = sm((age - 1.05) / 0.53);
  if (open > 0.03 && off < 220) canopy(g, at, open, 0.39 * sin(age * 2.5) * open);
  const flame = burn * (0.95 + 0.05 * sin(age * 7.3));
  // A hot centre and a broad halo in wet weather. Leave the single point light free
  // for muzzle flashes later in the frame.
  g.glow(...at, (6 + 4 * front) * burn, '#ff8b3b', 0.58 * flame);
  g.glow(...at, max(1.55, off * 0.01) * burn, '#fff5bd', 1.7 * flame);
  if (off < 95) g.light(...at, '#ffbb69', 0.42 * burn, 68);
  for (let i = 0; i < 6; i++) {
    const u = (i / 6 + age * 0.43) % 1;
    const spread = u * (3 + front * 2.5);
    const size = burn * (0.8 + u * 3.1) * sm((1 - u) * 3.6);
    if (size < 0.06) continue;
    g.sprite(wisp(0), at[0] + dx * spread, at[1] + u * (open * 13 - 6), at[2] + dz * spread, size * 1.22, size);
    const drop: Point = [
      at[0] + dx * u + 0.35 * sin(i * 4.1) * u,
      at[1] - u * u * 4,
      at[2] + dz * u + 0.41 * cos(i * 7.2) * u,
    ];
    g.glow(...drop, 0.26 * burn, '#ffc467', 1.37 * (1 - u) * flame);
  }
}

/** Hot flecks spiral out into a cooler, windblown ash shower. Rain extinguishes them
 * earlier. Everything is local to an actual fire and fades before reaching the eye. */
function cinders(g: G, [x, y, z]: Point, t: number) {
  const { dx, dz, front, rain } = wind(g, x, z);
  const seed = x * 0.7 + z * 0.33;
  for (let i = 0; i < 16; i++) {
    const a = seed + i * 2.39996;
    const u = (i / 16 + t * (0.14 + 0.045 * sin(a))) % 1;
    const spread = 0.3 + u * (1.85 + sin(a * 3));
    const gust = u * u * (9 + front * 9);
    const px = x + cos(a + u * 6) * spread + dx * gust;
    const pz = z + sin(a + u * 6) * spread + dz * gust;
    const py = y + u * (13 + sin(a * 9) * 4 - u * 8);
    const off = hypot(px - g.cam.x, py - g.cam.y, pz - g.cam.z);
    if (off < 3 || off > 105) continue;
    const size = sm(u * 9) * sm((1 - u) * 5) * sm((off - 3) / 4) * sm((105 - off) / 28);
    const heat = sm(1 - u * (1.25 + rain * 2.4));
    if (heat > 0.12) g.glow(px, py, pz, 0.29 * size, '#ff833b', heat * 1.6);
    const w = (0.052 + 0.032 * sin(a * 9)) * size;
    g.tri(
      [px - w, py, pz],
      [px + w, py + 0.4 * w, pz - w],
      [px + w * sin(t * 5 + a), py + 1.7 * w, pz + w],
      heat > 0.2 ? shining(0xffad44) : 0x594842,
    );
  }
}

export function battlefieldAir(g: G, state: Field, steady: boolean, see: BattleView, floor: Floor) {
  if (steady || !state.theater) return;
  const light = signal(state);
  if (light) illuminate(g, light, see, floor);
  // At most two visible sources, regardless of the size of the battle.
  let fires = 0;
  const add = (x: number, y: number, z: number) => {
    const at: Point = [x, y, z];
    if (see(at, 22, 105)) {
      cinders(g, at, state.t);
      fires++;
    }
  };
  for (const asset of state.combined?.assets ?? []) {
    if (asset.kind === 'smoke') add(asset.x, asset.y + 1.15, asset.z);
    if (fires === 2) return;
  }
  for (const [i, post] of state.posts.entries()) {
    if (state.theater.damaged & (1 << i)) add(post.x, floor(post.x, post.z) + 10, post.z);
    if (fires === 2) return;
  }
}
