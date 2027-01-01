// Lasting collections and the current service goal run side by side. The source of
// truth for ownership is always the vessel, never the displayed goal or its progress.
import { itemName, skins, spareCargo } from '../../shared/crew/cargo.ts';
import { marketKey, priceOf, type MarketItem } from '../../shared/crew/market.ts';
import { presets } from '../../shared/crew/marketBanners.ts';
import { outfits } from '../../shared/crew/marketStock.ts';
import { nextTask } from './commandHonours.ts';
import type { MissionKind } from '../../shared/rooms/rally.ts';
import { titleOf } from '../../shared/crew/titles.ts';
import type { RecordOfService } from './commandPopulation.ts';
import { roll } from './commandTemper.ts';

export type Wishlist = [key: string, shards: number, coat: number, banner: number];
const catalogue: MarketItem[] = [
  ...outfits.map(({ id, name }) => ({ kind: 'outfit' as const, id, name })),
  ...presets.slice(1).map(([name], i) => ({ kind: 'glyph' as const, id: i + 1, name })),
  ...skins.map((id) => ({ kind: 'skin' as const, id, name: itemName(id) })),
];
const byKey = new Map(catalogue.map((item) => [marketKey(item), item]));
const ranks = new Map<string, MarketItem[]>();
function tastes(name: string) {
  let choices = ranks.get(name);
  if (!choices) {
    const seed = Array.from(name).reduce((value, letter) => roll(value + letter.charCodeAt(0)), 0);
    choices = catalogue
      .map((item, i) => ({ item, rank: roll(seed + i) }))
      .sort((a, b) => a.rank - b.rank)
      .map(({ item }) => item);
    ranks.set(name, choices);
  }
  return choices;
}

// Select from the full rotation rather than buying whatever happens to be cheapest.
// An expended weapon finish may be sought again once a new gun can take it.
export function wishlist(record: RecordOfService) {
  const crew = record.hold!.crew;
  const issued = new Set(crew.soldiers.flatMap((member) => [member.weapon, member.secondary]));
  const canFinish = crew.guns.some((gun) => issued.has(gun.id) && !gun.skin && !gun.loan && !gun.lost && !gun.locked);
  const coats = crew.market?.outfits ?? [];
  const banners = crew.market?.glyphs ?? [];
  const wanted = tastes(crew.commander).find((item) => {
    if (item.kind === 'outfit') return !coats.includes(item.id);
    if (item.kind === 'glyph') return !banners.includes(item.id);
    return (
      item.kind === 'skin' && canFinish && !crew.guns.some((gun) => gun.skin === item.id) && !spareCargo(crew, item.id)
    );
  });
  record.wishes = [wanted ? marketKey(wanted) : '', crew.shards ?? 0, coats.at(-1) ?? 0, banners.at(-1) ?? 0];
  return record.wishes[0];
}

export function regalia(record: RecordOfService) {
  const title = record.honours?.[0];
  const coat = record.wishes?.[2];
  const glyph = record.wishes?.[3];
  return {
    ...(title && titleOf(title) && { title }),
    ...(coat && { outfit: coat }),
    ...(glyph && { glyph }),
  };
}

export function pursuit(record: RecordOfService, kind: 'title' | 'cosmetic') {
  if (kind === 'title') {
    const [earned, wanted, task, progress, target] = record.honours ?? [0, 0, '', 0, 0];
    const title = titleOf(wanted);
    const step = title?.tasks.find((t) => t.id === task);
    if (title && step)
      return 'I’m after ' + title.name + '. ' + step.name + ' is at ' + progress + ' of ' + target + '. ' + step.words;
    const current = titleOf(earned);
    return current ? 'I’m wearing ' + current.name + '.' : 'I haven’t picked a title to chase yet.';
  }
  const target = record.wishes && byKey.get(record.wishes[0]);
  if (!target) return 'Nothing on my list at the Atelier right now.';
  const value = priceOf(target);
  const progress = record.wishes![1];
  const saved = progress === 1 ? 'one Shard' : progress + ' Shards';
  return progress >= value
    ? 'I’m waiting for ' + target.name + ' to come back to the Atelier.'
    : 'I’m saving for ' + target.name + '. I’ve got ' + saved + '. The regular price is ' + value + '.';
}

// A title can steer a vote among legal missions. The mission planner still checks
// every player's ceiling, closed fronts and an agreed difficulty before launch.
export function soughtKind(record: RecordOfService, choices: readonly MissionKind[]) {
  const task = nextTask(record);
  if (!task) return;
  const title = titleOf(record.honours?.[1]);
  const kinds = task.when?.kind ?? title?.tasks.find((rule) => rule.when?.kind)?.when?.kind;
  if (kinds) return choices.find((kind) => kinds.includes(kind));
  return;
}

export function challengeFloor(record: RecordOfService) {
  const levels = nextTask(record)?.when?.level;
  if (!levels?.length || record.temper?.goal === 'Regroup' || record.losses || (record.temper?.fatigue ?? 0) > 55)
    return 0;
  return Math.min(...levels.map(Number));
}

export function jointTask(record: RecordOfService) {
  const task = nextTask(record);
  return task?.moment === 'rescue' || task?.moment === 'stand' || !!task?.when?.home;
}
