import { factions } from '../../../shared/crew/portrait.ts';
import { emblems } from '../platform/envoys.ts';
import { artPicture } from './fetch.ts';

type Faction = (typeof factions)[number];
const held = new Map<Faction, ImageBitmap>();

/** The approved transparent envoy marks shared by the ship painter, Court and command posts. */
export const badgeOf = (army: Faction) => held.get(army);

/** Ask once more on failure, and again the next time the army is needed. */
export async function loadBadge(army: Faction): Promise<ImageBitmap | null> {
  const id = emblems[factions.indexOf(army)]!,
    mark = held.get(army) ?? (await artPicture(id).catch(() => artPicture(id).catch(() => null)));
  if (mark) held.set(army, mark);
  return mark;
}

export function insignia(): Promise<(ImageBitmap | null)[]> {
  return Promise.all(factions.map(loadBadge));
}
