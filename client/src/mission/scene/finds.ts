// Search and transfer belong to the room. The world and wrist read the same personal source.
import { weaponLabel } from '../../../../shared/crew/weaponNames.ts';
import { FOUNDRY_MODELS, type Foundry } from '../../../../shared/armory.ts';
import { isGoods, isPart, type ItemKey, itemName, materials } from '../../../../shared/crew/cargo.ts';
import { type CargoSlot, type SupplyKind, supplyKinds } from '../../../../shared/cargo.ts';
import { isThrowable, type Throwable, throwables, utilities } from '../../../../shared/crew/supplies.ts';
import { fieldValue, recoveredStock } from '../../../../shared/fieldCargo.ts';
import { isHeavy } from '../../rules/ordnance.ts';
import type { Finds, FoundThing } from '../../rules/operation.ts';
import { goodsName } from '../../platform/itemFacts.ts';
import { lootColor, lootName, lootTier } from '../../platform/loot.ts';
import { missionOf } from '../activeMission.ts';
import { oreState, parcel } from '../findSource.ts';
import { sealed } from '../operations/searchMotion.ts';
import { searchPoint } from '../operations/searchPlaces.ts';
import { inView } from '../render/geometry.ts';
import { g, field, near, prefs, profile, run, viewSides, type Field } from './frame.ts';
import { relief } from './level.ts';
import type { Place } from './sortieTasks.ts';
import { drawStore } from './stores.ts';
import { drawOre } from './ore.ts';

const seen = 160;
/** Supplies and workshop goods share the wrist's general cargo mark. */
const bagged = (kind: string): kind is Throwable | 'repairTool' | ItemKey =>
  isThrowable(kind) || kind === 'repairTool' || isGoods(kind);
function foundry(): Foundry | undefined {
  const maker = run?.armory?.foundry || profile?.starter;
  return maker && !isHeavy(maker) ? maker : undefined;
}
export function foundModel(one: FoundThing, maker?: Foundry) {
  if (!maker || one.item?.kind !== 'weapon' || one.item.variant === undefined) return;
  return FOUNDRY_MODELS[maker][one.item.variant >> 1];
}

// A closed container's generic Alloy code is a wire placeholder, never a preview of its stock.
export function findInk(one: FoundThing) {
  const kind = one.item?.kind ?? one.kind;
  if (one.container || bagged(kind)) return;
  return lootColor({ kind, tier: one.item?.tier ?? 0 });
}

const supplyName = (kind: SupplyKind) =>
  kind === 'medkit' ? lootName({ kind, tier: 0 }) : kind === 'repairTool' ? utilities.repairTool : throwables[kind];

/** Name the visible stack, including its actual quantity. The source can
 * contain more than the pack can take, so never promise all of it will fit. */
export function quickLabel(items: readonly CargoSlot[]) {
  const first = items[0]!;
  const { kind, count, tier } = first;
  const name = isGoods(kind)
    ? goodsName(kind, count)
    : kind === 'repairTool' || kind === 'medkit' || isThrowable(kind)
      ? supplyName(kind)
      : lootName({ kind, tier });
  const label = (count > 1 ? count + ' ' : '') + name;
  return items.length > 1 ? label + ' +' + (items.length - 1) + ' more' : label;
}

export function searchPrompt(one: FoundThing, maker?: Foundry) {
  const ore = oreState(one);
  if (ore === 'intact') return 'Mine Alloy ore';
  if (ore === 'broken' && !one.container && one.item?.kind === 'alloy') return 'Recover ' + one.item.count + ' Alloy';
  if (sealed(one)) {
    const clue = one.seals === 1 ? 'locker' : one.seals === 2 ? 'desk' : 'desk and locker';
    return 'Vault locked · Search the ' + clue;
  }
  if (one.container)
    return (
      (one.searched ? 'Reopen ' : 'Search ') +
      (one.cache === 'vault' ? 'crew vault' : one.cache === 'hold' ? 'hidden tray' : one.container) +
      (one.storey === undefined ? '' : ' · Floor ' + (one.storey + 1))
    );
  // The original loose pile can now be a different item, including materials from a field dismantle.
  const { kind, count } = one.item ?? one;
  if (kind === 'weapon') {
    const tier = one.item ? lootTier(one.item.tier) + ' ' : '';
    return 'Inspect ' + tier + weaponLabel(foundModel(one, maker) ?? 'weapon', one.item?.weapon);
  }
  if (kind === 'repairTool') return 'Inspect ' + utilities.repairTool;
  if (isThrowable(kind) || kind === 'medkit') {
    const name = kind === 'medkit' ? lootName({ kind, tier: 0 }) : throwables[kind] + ' grenade';
    return 'Inspect ' + lootTier(one.item!.tier) + ' ' + name;
  }
  if (isPart(kind)) return 'Inspect ' + lootTier(one.item!.tier) + ' ' + itemName(kind);
  return 'Inspect ' + count + ' ' + (isGoods(kind) ? goodsName(kind, count) : lootName({ kind, tier: 0 }));
}

export function takes({ x, z }: Place, finds: Finds['finds']): string {
  // Only the room can test line of sight against all current walls, bodies and vehicles. Older
  // recordings have no explicit target, so use the closest untaken find only as a fallback.
  let closest: FoundThing | undefined;
  let distance = Infinity;
  for (const one of finds) {
    if (one.taken !== null) continue;
    if (one.target) return searchPrompt(one, foundry());
    // Fixed fittings always have a room-selected target. Never guess through a slab.
    if (one.y !== undefined) continue;
    const next = (one.x - x) ** 2 + (one.z - z) ** 2;
    if (next < distance) {
      closest = one;
      distance = next;
    }
  }
  return closest ? searchPrompt(closest, foundry()) : '';
}

export function foundLine({ cargo }: Finds): string {
  const items = cargo?.pack.items ?? [];
  const held = fieldValue(items);
  const line = (['credits', 'alloy', 'shards', 'weapon'] as const).flatMap((kind) => {
    const count = held[kind];
    const label = kind === 'weapon' && count > 1 ? 'Weapons' : lootName({ kind, tier: 0 });
    return count ? [count + ' ' + label] : [];
  });
  const { goods, ...carried } = recoveredStock(items);
  const supplies = Object.values(carried).reduce((sum, count) => sum + count, 0);
  let [stock, rest] = [0, 0];
  for (const { item, count } of goods)
    if (materials.some((each) => each === item)) stock += count;
    else rest += count;
  if (stock) line.push(stock + ' ' + goodsName('material', stock));
  if (rest) line.push(rest + ' Cargo');
  if (supplies === 1) line.push('1 ' + supplyName(supplyKinds.find((kind) => carried[kind])!));
  else if (supplies) line.push(supplies + ' Supplies');
  return line.length ? 'Found: ' + line.join(', ') : '';
}

// The geometry has stable identities for the life of this field. Re-indexing the entire city each frame would cost
// more than painting the nearby finds. Only old recordings need an x/z lookup and the fallback bag.
const fittings = new WeakMap<Field, Map<string, number>>();
const key = ({ x, z }: Place) => Math.round(x * 1000) + '/' + Math.round(z * 1000);
// One symbol per position. An unopened cache on this floor takes precedence over its neighbours.
export function mapFinds(finds: Finds['finds'], feet: number, land?: Field) {
  const marks = new Map<string, { find: FoundThing; rise: number }>();
  for (const find of finds) {
    if (
      find.taken !== null ||
      (land && find.solid !== undefined && (!land.solids[find.solid] || !land.stands(find.solid)))
    )
      continue;
    const gap = (find.y ?? feet) - feet;
    const rise = Math.abs(gap) < 1.5 ? 0 : gap;
    const id = key(find);
    const previous = marks.get(id);
    if (!previous || find.target || (!previous.find.target && Math.abs(rise) < Math.abs(previous.rise)))
      marks.set(id, { find, rise });
  }
  return marks.values();
}
function fitting(land: Field, find: FoundThing) {
  if (find.solid !== undefined)
    return land.solids[find.solid] && land.stands(find.solid) ? land.solids[find.solid] : null;
  if (!find.container || find.container === 'crate' || find.container === 'satchel') return;
  let map = fittings.get(land);
  if (!map) {
    map = new Map();
    land.solids.forEach(({ x, z, yaw, storage }, i) => {
      if (storage) map!.set(key(searchPoint(x, z, yaw)), i);
    });
    fittings.set(land, map);
  }
  const index = map.get(key(find));
  return index === undefined ? undefined : land.stands(index) ? land.solids[index] : null;
}

export function drawFinds(finds: Finds['finds']) {
  if (!finds.length) return;
  const view = viewSides();
  const state = missionOf(run);
  const use = state?.use;
  const progress = !prefs.steady && use?.does === 'take' && use.seconds > 0 ? use.held / use.seconds : 0;
  for (const [id, one] of finds.entries()) {
    const { x, z, taken, container } = one;
    const distance = near(x, z);
    const ore = oreState(one);
    // An opened ground grid turns into a satchel when only its extras remain.
    // Unlike an authored container it has no furniture bearing. Preserve its
    // original orientation and visibility through every subsequent transfer.
    const loose = !!ore || !container || (container === 'satchel' && one.searched && one.yaw === undefined);
    if (distance >= (loose ? seen : 64)) continue;
    const held = one.target ? progress : 0;
    const inspecting = state?.cargo?.index === id;
    if (loose) {
      if (!ore && taken !== null) continue;
      // The same site can have a different view index after walking past a building.
      const yaw = Math.sin(x * 13.73 + z * 7.91) * Math.PI;
      const y = relief(x, z);
      if (distance > 3 && !inView(view, x, y + 0.4, z, 1.28)) continue;
      if (ore) {
        drawOre(g, x, y, z, yaw, ore, held, distance, relief);
        if (ore === 'intact' || taken !== null) continue;
      }
      // Unclaimed goods stay at the original interaction point, resting on the split base.
      const caseGun = parcel(one) === 'weapon case';
      const searched = one.searched || !!ore || (!!one.item && one.item.kind !== one.kind);
      drawStore(
        g,
        { ...one, yaw, container: caseGun ? 'crate' : 'satchel', searched },
        y + (ore ? 0.13 : 0),
        true,
        held,
        inspecting,
        { ink: findInk(one), weapon: caseGun },
      );
      continue;
    }
    if (one.y !== undefined && !one.target && Math.abs((run.p.motion?.height ?? relief(x, z)) - one.y) >= 1.5) continue;
    const part = field && fitting(field, one);
    if (one.solid !== undefined && part === null) continue;
    // Anchor the lamp to the cabinet itself. A slope, pavement or blast can move the floor in front.
    drawStore(g, one, part ? part.y - part.h / 2 : (one.y ?? relief(x, z)), part !== null, held, inspecting);
  }
}
