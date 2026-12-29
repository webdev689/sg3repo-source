// The archive is personal, like the banner. Neither a shared ship nor a Company leader owns it.
import { sources, type Evidence, type EvidenceSaid } from '../platform/fieldEvidence.ts';
import { changeLink, keywords, neighbours, validLinks, type Pair } from './evidenceLinks.ts';
import { slotOf } from '../../../shared/rooms/roomNames.ts';
import { commanderStorage, evidenceKey } from './commanderStorage.ts';
import { pauseContext } from '../platform/missionAccess.ts';
import type { Paused } from '../platform/messages.ts';

type Store = () => Pick<Storage, 'getItem' | 'setItem'>;
type Shelf = { pages: Evidence[]; pin: string | null; links?: Pair[] };
const maxPages = 256;
const maxSize = 450000;

function valid(entry: unknown): entry is Evidence {
  if (!entry || typeof entry !== 'object') return false;
  const item = entry as Partial<Evidence>;
  return (
    typeof item.kind === 'string' &&
    Object.hasOwn(sources, item.kind) &&
    [item.world, item.district, item.room, item.who, item.site, item.text, item.id].every(
      (value) => typeof value === 'string' && !!value.trim() && value.length <= 240,
    ) &&
    !!item.id?.startsWith(item.kind + '/') &&
    !!item.id.slice(item.kind.length + 1).trim() &&
    (item.kind === 'trace'
      ? !!item.print && ['pencil', 'cut', 'carbon'].includes(item.print)
      : item.print === undefined)
  );
}

function read(kept: Store, key: string): Shelf | null {
  try {
    const raw = kept().getItem(key);
    if (raw === null) return { pages: [], pin: null };
    if (raw.length > maxSize) return null;
    const saved = JSON.parse(raw) as Shelf;
    if (!Array.isArray(saved.pages) || saved.pages.length > maxPages || !saved.pages.every(valid)) return null;
    const ids = new Set(saved.pages.map((page) => page.id));
    if (ids.size !== saved.pages.length) return null;
    if (saved.links !== undefined && !validLinks(saved.links, ids)) return null;
    return { pages: saved.pages, pin: saved.pin && ids.has(saved.pin) ? saved.pin : null, links: saved.links ?? [] };
  } catch {
    return null;
  }
}

function save(kept: Store, key: string, update: (current: Shelf) => boolean | null) {
  const book = read(kept, key);
  if (!book) return false;
  // A duplicate is already filed. A pin from a deleted shelf or another
  // tab's stale comparison must never be reported as a successful write.
  const changed = update(book);
  if (changed === null) return false;
  if (!changed) return true;
  if (book.pages.length > maxPages) return false;
  try {
    const raw = JSON.stringify(book);
    if (raw.length > maxSize) return false;
    kept().setItem(key, raw);
    return true;
  } catch {
    return false;
  }
}

export function fileEvidence(storage: () => Storage, { slot, alias, page, online }: EvidenceSaid) {
  if (!valid(page) || !alias || slotOf(slot) === null) return false;
  const kept = commanderStorage(storage, slot);
  return save(kept, evidenceKey(alias, online), (book) => {
    if (book.pages.some((old) => old.id === page.id)) return false;
    book.pages.unshift(page);
    return true;
  });
}

const sections = {
  All: () => true,
  Papers: ({ kind }: Evidence) =>
    kind === 'document' ||
    kind === 'letter' ||
    kind === 'copy' ||
    kind === 'roll' ||
    kind === 'manifest' ||
    kind === 'desk' ||
    kind === 'locker',
  Recordings: ({ kind }: Evidence) => kind === 'recording',
  Drawings: ({ kind }: Evidence) => kind === 'trace',
  Objects: ({ kind }: Evidence) => kind === 'detail' || kind === 'keepsake',
};
export type Section = keyof typeof sections | 'Linked' | 'Matches';

export class EvidenceBook {
  readonly pages: readonly Evidence[];
  browsing = false;
  private readonly setPin: ((pin: string | null) => boolean) | undefined;
  private readonly setLink: ((pair: Pair, add: boolean) => boolean) | undefined;
  private readonly links: Pair[];
  private readonly words = new Map<Evidence, Set<string>>();
  readonly temporary: boolean;
  readonly unavailable: boolean;
  failed = false;
  pinned: Evidence | undefined;
  section: Section = 'All';
  index = 0;
  constructor(
    saved: Shelf | null,
    setPin?: (pin: string | null) => boolean,
    setLink?: (pair: Pair, add: boolean) => boolean,
  ) {
    this.pages = saved?.pages ?? [];
    this.unavailable = !saved;
    this.pinned = this.pages.find((entry) => entry.id === saved?.pin);

    for (const entry of this.pages) this.words.set(entry, keywords(entry));
    this.links = saved?.links?.slice() ?? [];
    this.setLink = setLink;
    this.temporary = !setPin;
    this.setPin = setPin;
  }
  get sections() {
    // A pinned page stays visible across filters. Do not offer a category
    // with nothing left to put beside it.
    const names: Section[] = (Object.keys(sections) as (keyof typeof sections)[]).filter((key) =>
      this.pages.some((page) => page !== this.pinned && sections[key](page)),
    );
    if (this.linked.size) names.push('Linked');
    if (this.pinned && this.pages.some((page) => page !== this.pinned && this.matches(page))) names.push('Matches');
    return names;
  }
  get linked() {
    return neighbours(this.links, this.pinned);
  }
  private matches(page: Evidence) {
    const pin = this.pinned;
    if (!pin) return false;
    const terms = this.words.get(pin)!;
    for (const word of this.words.get(page)!) if (terms.has(word)) return true;
    return false;
  }
  get list() {
    const section = this.section;
    const linked = section === 'Linked' ? this.linked : null;
    return this.pages.filter(
      (page) =>
        page !== this.pinned &&
        (section === 'Linked'
          ? linked!.has(page.id)
          : section === 'Matches'
            ? this.matches(page)
            : sections[section](page)),
    );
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
    } else if ((action === 'pin' || action === 'swap' || action === 'link') && !this.browsing) {
      const before = this.page;
      const pin = this.pinned;
      if (!before || (!pin && action !== 'pin')) return;
      if (action === 'link' && pin) {
        const pair: Pair = before.id < pin.id ? [before.id, pin.id] : [pin.id, before.id];
        const add = !this.linked.has(before.id);
        this.failed = this.setLink?.(pair, add) === false || changeLink(this.links, pair, add) === null;
      } else {
        const next = pin && action === 'pin' ? undefined : before;
        this.failed = this.setPin?.(next?.id ?? null) === false;
        if (!this.failed) this.pinned = next;
      }
      if (this.failed) return;
      if (!this.list.length || (action === 'swap' && pin && !this.list.includes(pin))) this.section = 'All';
      const visible = action === 'swap' && pin ? pin : before;
      const keep = this.list.indexOf(visible);
      this.index = keep < 0 ? Math.min(this.index, Math.max(0, this.list.length - 1)) : keep;
    } else if (this.sections.some((name) => action === name)) {
      if (this.section === action) return;
      this.section = action as Section;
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
  const key = evidenceKey(run.alias, !!run.online);
  const saved = read(kept, key);
  let expected = saved?.pin ?? null;
  return new EvidenceBook(
    saved,
    (pin) => {
      const ok = save(kept, key, (book) => {
        if (book.pin !== expected || (pin && !book.pages.some((page) => page.id === pin))) return null;
        book.pin = pin;
        return true;
      });
      if (ok) expected = pin;
      return ok;
    },
    (pair, add) =>
      save(kept, key, (book) => {
        // Merge unrelated work from other tabs. A stale pin cannot create a
        // connection the reader is no longer comparing on this shelf.
        if (
          book.pin !== expected ||
          !pair.includes(expected ?? '') ||
          !pair.every((id) => book.pages.some((page) => page.id === id))
        )
          return null;
        return changeLink((book.links ??= []), pair, add);
      }),
  );
}

/** Read only the recovered rolls and voices. A court visit can never move the
 * vessel's pins, add a page, or open a different commander's archive. */
export function courtFinds(kept: Store, alias: string, online: boolean) {
  const shelf = alias ? read(kept, evidenceKey(alias, online)) : null;
  return shelf?.pages.filter(({ kind }) => kind === 'roll' || kind === 'recording') ?? null;
}
