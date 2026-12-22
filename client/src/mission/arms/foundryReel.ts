// The Foundry selection is a range film. Feed display-only snapshots to
// the active field renderer. No inventory, damage, RNG or room inputs.
import type { Foundry, ArmoryState } from '../../platform/armory.ts';
import { artTable } from '../fetch.ts';
import { Hostiles } from '../hostiles/hostiles.ts';
import { selectView } from './firearmAtlas.ts';
import { drawFirearm } from './firearms.ts';
import { drawRange } from './foundryReelRange.ts';
import type { WeaponState } from './guns.ts';
import { ironView, type Pulse } from './kick.ts';
import { pose } from './pose.ts';

type Catalog = {
  founders: Record<Foundry, { arms: string[] }>;
  types: Pick<ArmoryState, 'mag' | 'reload' | 'damage' | 'range' | 'rpm' | 'capacity'>[];
};
type Take = { armory: ArmoryState; shots: readonly Pulse[] };
const duration = 5.5,
  unload = 2.6; // Leave time for the powered sniper's 1s trigger recovery.

/** One take starts at the hip, then sights in for a follow-up. The burst
 * action's three rounds use the interval in crates/mission/src/armory.rs. */
export function rangeTake(book: Catalog, foundry: Foundry, variant: number): Take | undefined {
  const spec = book.types[variant],
    weapon = book.founders[foundry]?.arms[variant >> 1];
  if (!spec || !weapon) return;
  const { mag, reload, damage, range, rpm, capacity } = spec;
  const interval = 60 / rpm / (variant === 1 ? 2.25 : 1);
  const armory: ArmoryState = {
    foundry,
    weapon,
    variant,
    sight: 0,
    mag,
    reload,
    damage,
    range,
    rpm,
    capacity,
    interval,
    commit: reload,
    rounds: mag,
    loadedRounds: mag,
    reserve: foundry === 'Crimson' ? capacity : capacity - mag,
    heat: 0,
    pressure: 1,
    shot: -1,
  };
  const shots: Pulse[] = [];
  const rounds = variant === 1 ? 3 : Math.max(1, Math.floor(0.53 / interval));
  for (const start of [0.42, 1.56]) {
    for (let i = 0; i < rounds; i++) {
      const born = start + i * interval;
      shots.push({
        born,
        start: born,
        seed: Math.round(born * 60),
        kind: foundry,
        beam: foundry === 'Saturnian',
        distance: 4,
        x: 0,
        y: 1.1,
        z: -4,
        yaw: 0,
        impact: true,
        organic: false,
      });
    }
  }
  return { armory, shots };
}

export function rangeFrame({ armory, shots }: Take, seconds: number, steady: boolean) {
  const time = Number.isFinite(seconds) ? Math.max(seconds, 0) % duration : 0;
  const lastIndex = shots.findLastIndex((shot) => shot.start <= time);
  const last = shots[lastIndex];
  const shot = last ? time - last.start : -1;
  const loading = time >= unload && time < unload + armory.reload;
  const ready = time >= unload + armory.reload;
  const rounds = ready ? armory.mag : armory.mag - (lastIndex + 1);
  const action = loading ? 'reload' : shot >= 0 && shot < armory.interval ? 'fire' : 'idle';
  const age = loading ? time - unload : ready ? 0 : Math.max(0, shot);
  const state: WeaponState = {
    gun: armory.foundry,
    action,
    aim: +(time >= 1.17 && time < 2.27),
    age,
    time,
    ammo: rounds,
    steady,
    hud: false,
    armory: { ...armory, rounds, shot: ready ? -1 : shot },
  };
  return { time, state, phase: time / duration };
}

/** Only sound a fresh ignition passed by this frame. After a stall, replaying
 * missed rounds would produce a single loud volley during the wrong pose. */
export function rangeReport({ armory, shots }: Take, after: number, seconds: number) {
  const cycle = Math.floor(seconds / duration);
  const shot = shots.findLast((pulse) => cycle * duration + pulse.start <= seconds);
  if (!shot) return;
  const at = cycle * duration + shot.start;
  if (at <= after || seconds - at > 0.07) return;
  return { voice: 'fire' + armory.weapon + (armory.variant % 2), at };
}

let catalog: Catalog | undefined;
let pending: Promise<void> | undefined;
let retryAt = 0;
let take: Take | undefined;

/** Call on the game thread with the panel's own 16:9 canvas. The game
 * prepares firearms on boot. Decode only the currently displayed view. */
export function drawFoundryReel(
  ctx: OffscreenCanvasRenderingContext2D,
  faction: Foundry,
  seconds: number,
  variant = 2,
  steady = false,
  report?: { after: number; emit: (voice: string, at: number) => void },
  shake = 1,
): boolean {
  if (!catalog) {
    if (performance.now() < retryAt) return false;
    pending ??= Promise.all([artTable<Catalog>('mission/arms/catalog'), Hostiles.ready])
      .then(([book]) => {
        catalog = book;
      })
      .catch(() => {
        // Keep browsing responsive if a catalog request drops. Avoid
        // repeating a failed network operation at the presentation rate.
        pending = undefined;
        retryAt = performance.now() + 5000;
      });
    return false;
  }
  if (!take || take.armory.foundry !== faction || take.armory.variant !== variant) {
    take = rangeTake(catalog, faction, variant);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }
  if (!take || !selectView(take.armory.weapon, take.armory.sight)) return false;
  const { time, state, phase } = rangeFrame(take, seconds, steady);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.scale(ctx.canvas.width / 768, ctx.canvas.height / 432);
  drawRange(ctx, state, take.shots, time, phase, shake);
  const view = ironView(state.aim > 0.5, 432, faction, state.armory);
  ctx.translate(384 - 384 * view.scale, view.y);
  ctx.scale(view.scale, view.scale);
  const [act, age] = pose(state)!;
  drawFirearm(ctx, state, 2, act, age);
  ctx.restore();
  if (report) {
    const cue = rangeReport(take, report.after, seconds);
    if (cue) report.emit(cue.voice, cue.at);
  }
  return true;
}
