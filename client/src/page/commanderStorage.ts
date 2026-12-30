// The browser's storage as one commander sees it. What the page keeps for a commander here (their banner glyph, their
// crew) is keyed by callsign, and an account's four commanders share one, so past the first slot each key is the
// slot's own. The first slot's keys are the ones every commander had before the slots.
import { crewKeys } from '../../../shared/crew/starfarer.ts';
import { bannerKey, oldBannerKey } from './commanderBanner.ts';

/** The slot prefix belongs to commanderStorage. The same alias can play alone or online. */
export const evidenceKey = (alias: string, online: boolean) =>
  'stargrim.evidence.v1.' + (online ? 'room.' : 'solo.') + encodeURIComponent(alias);

export const mailKey = (alias: string, online: boolean) =>
  'stargrim.mail.v1.' + (online ? 'room.' : 'solo.') + encodeURIComponent(alias);

/** Which of a commander's titles the player has opened, so the rest are marked new. */
export const titlesKey = (alias: string) => 'stargrim.titles.v1.' + encodeURIComponent(alias);

type Kept = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** The key as the browser sees it, including on storage events from another window. */
export const commanderKey = (slot: number, key: string) => (slot === 0 ? key : `slot-${slot + 1}.${key}`);

/** `storage` as the commander in `slot` has it. */
export function commanderStorage(storage: () => Kept, slot: number): () => Kept {
  if (slot === 0) return storage;
  const own = (key: string) => commanderKey(slot, key);
  return () => {
    const kept = storage();
    return {
      getItem: (key) => kept.getItem(own(key)),
      setItem: (key, value) => kept.setItem(own(key), value),
      removeItem: (key) => kept.removeItem(own(key)),
    };
  };
}

/** Drops what `storage` keeps for the commander `alias`, so one who takes their slot starts with none of it. */
export function forgetCommander(storage: () => Kept, alias: string, online = false): void {
  try {
    const kept = storage();
    kept.removeItem(evidenceKey(alias, online));
    kept.removeItem(mailKey(alias, online));
    // Only the accounts give titles.
    if (online) kept.removeItem(titlesKey(alias));
    // Online crews live on the server. These three keys belong to the local commander.
    if (!online) {
      const { primary, legacy } = crewKeys(alias);
      for (const key of [primary, primary + '.backup', legacy]) kept.removeItem(key);
    }
    kept.removeItem(bannerKey(alias, online));
    // Retire the former shared key without resetting the other profile's preference.
    const old = kept.getItem(oldBannerKey(alias));
    if (old !== null) {
      kept.removeItem(oldBannerKey(alias));
      const other = bannerKey(alias, !online);
      if (kept.getItem(other) === null) kept.setItem(other, old);
    }
  } catch {
    // Storage that is refused kept nothing.
  }
}
