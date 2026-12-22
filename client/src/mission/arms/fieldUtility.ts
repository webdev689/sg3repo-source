// The room selects the controlled actor's item. A carried item owns the weapon slot
// even on an empty cel. Looking at an inventory card never equips or consumes it.
import { supplyTier } from '../../platform/supplyGrades.ts';
import type { ArtName } from '../../platform/art.ts';
import { artPicture, retryMs } from '../fetch.ts';
import type { Edges } from '../scene/screen.ts';
import type { WeaponState } from './guns.ts';
import { drawConsumable, type Consumable } from './consumable.ts';
import { drawRepairTool, type RepairView } from './repairTool.ts';

export type UtilityItem = (Consumable & { grade: number }) | (RepairView & { kind: 'repairTool' });
export interface FieldUtility {
  readonly item: UtilityItem;
  readonly held: boolean;
  /** Field count for the equipped item, including all its stacks. */
  readonly stock: number;
}

const icons = {
  medkit: 'mission/utility/medpatch-icon',
  ammoCrate: 'mission/utility/crate-icon',
  repairTool: 'mission/utility/repair-icon',
} as const satisfies Record<UtilityItem['kind'], ArtName>;

function carrySheet(item: UtilityItem): ArtName {
  const grade = supplyTier(item.grade);
  if (item.kind === 'repairTool') return 'mission/utility/tool';
  return item.kind === 'medkit' ? `mission/utility/medpatch-${grade}` : `mission/utility/crate-${grade}`;
}

/** Each atlas is decoded once per worker, on demand. A late decode can only populate
 * its own cache key. Only the current snapshot decides what appears on screen. */
export function utilityArt(load = artPicture) {
  const pictures = new Map<ArtName, ImageBitmap>();
  const pending = new Map<ArtName, Promise<void>>();
  function request(key: ArtName) {
    let task = pending.get(key);
    if (!task) {
      task = load(key)
        .then((image) => {
          pictures.set(key, image);
        })
        .catch((error) => {
          pending.delete(key);
          throw error;
        });
      pending.set(key, task);
    }
    return task;
  }
  function prepare(item: UtilityItem) {
    const jobs = [request(icons[item.kind]), request(carrySheet(item))];
    if (item.kind === 'repairTool') jobs.push(request('mission/utility/grip'));
    return Promise.all(jobs);
  }
  function icon(ctx: OffscreenCanvasRenderingContext2D, item: UtilityItem, x: number, y: number, size: number) {
    const art = pictures.get(icons[item.kind]);
    if (art) ctx.drawImage(art, 96 * supplyTier(item.grade), 0, 96, 96, x, y, size, size);
  }
  function draw(ctx: OffscreenCanvasRenderingContext2D, e: Edges, state: WeaponState, item: UtilityItem, tone: number) {
    const sheet = pictures.get(carrySheet(item));
    if (!sheet) return;
    if (item.kind === 'repairTool') {
      const grip = pictures.get('mission/utility/grip');
      if (grip) drawRepairTool(ctx, e, state, { tool: sheet, grip }, item, tone);
    } else drawConsumable(ctx, sheet, item, state, e);
  }
  return { prepare, icon, draw };
}
export const fieldArt = utilityArt();

let selected = '',
  retryAt = Infinity;
/** Start loading on a selection change, even while the firearm is still raised, and again a while after a failure. */
export function selectUtility(slot: FieldUtility | undefined) {
  const key = slot ? carrySheet(slot.item) : '';
  if (key === selected && performance.now() < retryAt) return;
  selected = key;
  retryAt = Infinity;
  if (slot)
    void fieldArt.prepare(slot.item).catch((error: unknown) => {
      retryAt = performance.now() + retryMs;
      console.error('Could not load field utility', error);
    });
}

export function heldUtility(slot: FieldUtility | undefined, state: WeaponState, tone: number) {
  if (
    !slot?.held ||
    state.outsideView ||
    state.action === 'frag' ||
    state.action === 'throw' ||
    state.motion?.kind === 'climb' ||
    state.motion?.kind === 'mantle' ||
    state.blade ||
    (state.orbitalWrist ?? 0) > 0
  )
    return;
  if (slot.item.kind === 'medkit' && tone === 6) return;
  return slot.item;
}
