// The Foundry selection is a range film. Feed display-only snapshots to
// the active field renderer. No inventory, damage, RNG or room inputs.
import { gunSounds } from '../../../../shared/armory.ts';
import { weaponClass, type Foundry, type ArmoryState } from '../../platform/armory.ts';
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
  // Put the sniper target farther down the lane so the scoped shot frames the body.
  const distance = weaponClass(variant) === 'sniper' ? 8 : 4;
  const rounds = variant === 1 ? 3 : Math.max(1, Math.floor(0.53 / interval));
  for (const start of [0.42, 1.56]) {
    for (let i = 0; i < rounds; i++) {
      const born = start + i * interval;
      shots.push({
        born,
        seed: Math.round(born * 60),
        kind: foundry,
        beam: foundry === 'Saturnian',
        distance,
        x: 0,
        y: 1.1,
        z: -distance,
        yaw: 0,
        impact: true,
        organic: false,
      });
    }
  }
  return { armory, shots };
}

// The unmodified soldier's 17/s raise in tick.rs. Let the lens settle on either
// side of the authored sight change, without blending the weapon exposures.
function rangeAim(time: number, steady: boolean) {
  if (steady) return +(time >= 1.17 && time < 2.27);
  if (time < 1.13 || time >= unload) return 0;
  const raised = time < 2.23;
  const left = Math.exp(-17 * (time - (raised ? 1.13 : 2.23)));
  return raised ? (left < 0.001 ? 1 : 1 - left) : left;
}

export function rangeFrame({ armory, shots }: Take, seconds: number, steady: boolean) {
  // Test the same absolute deadlines as the sound cues. Modulo alone can
  // round the first frame of a later shot or reload back into the prior pose.
  const elapsed = Number.isFinite(seconds) ? Math.max(seconds, 0) : 0;
  const start = Math.floor(elapsed / duration) * duration;
  const lastIndex = shots.findLastIndex((shot) => start + shot.born <= elapsed);
  const last = shots[lastIndex];
  const time = Math.max(elapsed - start, last?.born ?? 0);
  const shot = last ? time - last.born : -1;
  const ready = elapsed >= start + (unload + armory.reload);
  const loading = elapsed >= start + unload && !ready;
  const spent = lastIndex + 1;
  const crimson = armory.foundry === 'Crimson';
  const rounds = ready ? armory.mag : armory.mag - spent;
  const reserve = armory.capacity - spent - (crimson ? 0 : rounds);
  const pressure = shot < 0 ? 1 : Math.min(1, shot / Math.max(0.76, (1.45 * 60) / armory.rpm));
  const action = loading ? 'reload' : shot >= 0 && shot < armory.interval ? 'fire' : 'idle';
  const age = loading ? elapsed - (start + unload) : ready ? 0 : Math.max(0, shot);
  const state: WeaponState = {
    gun: armory.foundry,
    action,
    aim: rangeAim(time, steady),
    age,
    time,
    ammo: rounds,
    steady,
    armory: { ...armory, rounds, shot, reserve, pressure, heat: crimson ? 1 - rounds / armory.mag : 0 },
  };
  return { time, state, phase: time / duration };
}

/** Only sound a fresh shot or reload passed by this frame. After a stall, replaying
 * missed rounds would produce a single loud volley during the wrong pose. */
export function rangeReport({ armory, shots }: Take, after: number, seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return;
  const start = Math.floor(seconds / duration) * duration;
  const loading = seconds >= start + unload;
  const cue = loading ? unload : shots.findLast((pulse) => start + pulse.born <= seconds)?.born;
  if (cue === undefined) return;
  const at = start + cue;
  if (at <= after || seconds - at > 0.07) return;
  return { voice: gunSounds(armory)[loading ? 'reload' : 'fire'], at };
}

let catalog: Catalog | undefined;
let target: Awaited<ReturnType<typeof Hostiles.rangeTarget>> | undefined;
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
  if (!catalog || !target) {
    if (performance.now() < retryAt) return false;
    pending ??= Promise.all([artTable<Catalog>('mission/arms/catalog'), Hostiles.rangeTarget()])
      .then(([book, husk]) => {
        target = husk;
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
  drawRange(ctx, state, take.shots, time, phase, target, shake);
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
