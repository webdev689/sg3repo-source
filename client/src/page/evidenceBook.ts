// The archive is personal, like the banner. Neither a shared ship nor a Company leader owns it.
import type { Evidence, EvidenceSaid } from '../platform/fieldEvidence.ts';
import { storyPages } from '../platform/lastShiftRecords.ts';
import { slotOf } from '../../../shared/rooms/roomNames.ts';
import { commanderStorage, evidenceKey } from './commanderStorage.ts';
import { pauseContext } from '../platform/missionAccess.ts';
import type { Paused } from '../platform/messages.ts';

type Store = () => Pick<Storage, 'getItem' | 'setItem'>;
type Shelf = { pages: Evidence[] };
const maxPages = 256;
const maxSize = 450000;

// A shelf also holds what earlier stories left on it, of kinds no longer found. They stay there, and are not shown.
function valid(entry: unknown): entry is Evidence {
  if (!entry || typeof entry !== 'object') return false;
  const item = entry as Partial<Evidence>;
  return (
    [item.kind, item.world, item.district, item.room, item.who, item.site, item.text, item.id].every(
      (value) => typeof value === 'string' && !!value.trim() && value.length <= 240,
    ) &&
    !!item.id?.startsWith(item.kind + '/') &&
    !!item.id.slice(item.kind!.length + 1).trim()
  );
}

function read(kept: Store, key: string): Shelf | null {
  try {
    const raw = kept().getItem(key);
    if (raw === null) return { pages: [] };
    if (raw.length > maxSize) return null;
    const saved = JSON.parse(raw) as Shelf;
    if (!Array.isArray(saved.pages) || saved.pages.length > maxPages || !saved.pages.every(valid)) return null;
    return new Set(saved.pages.map((page) => page.id)).size === saved.pages.length ? saved : null;
  } catch {
    return null;
  }
}

export function fileEvidence(storage: () => Storage, { slot, alias, page, online }: EvidenceSaid) {
  if (!valid(page) || !alias || slotOf(slot) === null) return false;
  const kept = commanderStorage(storage, slot);
  const key = evidenceKey(alias, online);
  const shelf = read(kept, key);
  if (!shelf) return false;
  if (shelf.pages.some((old) => old.id === page.id)) return true;
  shelf.pages.unshift(page);
  if (shelf.pages.length > maxPages) return false;
  try {
    const raw = JSON.stringify(shelf);
    if (raw.length > maxSize) return false;
    kept().setItem(key, raw);
    return true;
  } catch {
    return false;
  }
}

/** The story's pages on a shelf, in the order it is told and in the words the game has now. */
const told = (shelf: Shelf | null) =>
  storyPages.flatMap(({ id, who, text }) => {
    const kept = shelf?.pages.find((page) => page.id === id);
    return kept ? [{ ...kept, who, text }] : [];
  });

export class EvidenceBook {
  readonly pages: readonly Evidence[];
  readonly unavailable: boolean;
  browsing = false;
  section = 'All';
  index = 0;
  constructor(shelf: Shelf | null) {
    this.pages = told(shelf);
    this.unavailable = !shelf;
  }
  /** Everything, and each place the player has brought something back from. */
  get sections() {
    return ['All', ...new Set(this.pages.map((page) => page.site))];
  }
  get list() {
    return this.pages.filter((page) => this.section === 'All' || page.site === this.section);
  }
  get page() {
    return this.list[this.index];
  }
  turn(action: string) {
    if (action === 'browse') {
      if (this.pages.length > 1) this.browsing = !this.browsing;
    } else if (this.browsing && /^entry-[0-9]+$/.test(action)) {
      const index = Number(action.slice(6));
      if (!this.list[index]) return;
      this.index = index;
      this.browsing = false;
    } else if (this.sections.includes(action)) {
      if (this.section === action) return;
      this.section = action;
      this.index = 0;
    } else if (!this.browsing) {
      const size = this.list.length;
      if (size && (action === 'next' || action === 'previous'))
        this.index = (this.index + size + (action === 'next' ? 1 : -1)) % size;
    }
  }
}

export function vesselBook(run: Paused, kept: Store) {
  if (pauseContext(run) !== 'vessel' || !run.alias || run.anonymous) return;
  return new EvidenceBook(read(kept, evidenceKey(run.alias, !!run.online)));
}

/** Read only the recovered rolls and voices. A court visit can never add a page, or open a different commander's
 *  archive. */
export function courtFinds(kept: Store, alias: string, online: boolean) {
  const shelf = alias ? read(kept, evidenceKey(alias, online)) : null;
  return shelf && told(shelf).filter(({ kind }) => kind !== 'document');
}
