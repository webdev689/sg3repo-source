// Private like the memorial. The commander shelf supplies the slot, never the ship's owner.
import { DELIVERY_LIMIT } from '../../../shared/crew/deliveries.ts';
import { slotOf } from '../../../shared/rooms/roomNames.ts';
import type { Letter, MailSaid } from '../platform/mail.ts';
import { commanderStorage, mailKey } from './commanderStorage.ts';

type Shelf = () => Pick<Storage, 'getItem' | 'setItem'>;
export interface Mail extends Letter {
  readonly read: boolean;
}
type Stored = (Mail & { kind: 'conquest' }) | (Pick<Mail, 'at' | 'id' | 'read'> & { kind: 'delivery' });
// No private delivery text or currency amounts in browser storage. A marker becomes visible
// only when this page has the corresponding receipt from an authenticated crew read.
const receipts = new Map<string, { alias: string; letter: Letter }>();
let generation = 0;
export function clearDeliveries() {
  generation++;
  receipts.clear();
  for (const change of listeners) change();
}
const campaigns = 64;
const maxLength = 450000;
const listeners = new Set<() => void>();
const words = (value: unknown, length: number) => typeof value === 'string' && !!value.trim() && value.length <= length;
function letter(value: unknown): value is Letter {
  if (!value || typeof value !== 'object') return false;
  const { kind, id, sender, subject, body, at: stamp } = value as Letter;
  return (
    (kind === 'delivery' || kind === 'conquest') &&
    words(id, 160) &&
    words(sender, 72) &&
    words(subject, 120) &&
    words(body, 1024) &&
    Number.isSafeInteger(stamp) &&
    stamp >= 0 &&
    stamp <= 8.64e15
  );
}
function validMarker(item: Stored) {
  return (
    !!item &&
    typeof item.read === 'boolean' &&
    (item.kind === 'delivery' ? words(item.id, 160) && Number.isSafeInteger(item.at) && item.at > 0 : letter(item))
  );
}
function existing(storage: Shelf, key: string): Stored[] | null {
  try {
    const raw = storage().getItem(key);
    if (raw === null) return [];
    if (raw.length > maxLength) return null;
    const saved = JSON.parse(raw) as Stored[];
    if (!Array.isArray(saved) || saved.length > campaigns + DELIVERY_LIMIT || !saved.every(validMarker)) return null;
    return saved;
  } catch {
    return null;
  }
}
function write(storage: Shelf, key: string, items: readonly Stored[]) {
  try {
    const raw = JSON.stringify(items);
    if (raw.length > maxLength) return false;
    storage().setItem(key, raw);
    return true;
  } catch {
    return false;
  }
}

/** War bulletins age out separately. A flurry of attacks cannot evict a deposit. */
export function fileMail(storage: () => Storage, { slot, alias, letters }: MailSaid): boolean {
  if (!alias || slotOf(slot) === null || !letters.every(letter)) return false;
  const shelf = commanderStorage(storage, slot);
  const key = mailKey(alias, true);
  const before = existing(shelf, key);
  if (!before) return false;
  // Each authenticated crew response includes the complete receipt list. A former commander
  // using this alias could otherwise crowd out valid mail with newer, invisible read markers.
  const incomingReceipts = letters.filter(({ kind }) => kind === 'delivery');
  const active = new Set(incomingReceipts.map(({ id }) => id));
  if (
    active.size > DELIVERY_LIMIT ||
    active.size !== incomingReceipts.length ||
    incomingReceipts.some((entry) => entry.at <= 0 || !entry.id.startsWith('dev/' + slot + '/' + entry.at + '/'))
  )
    return false;
  const entries = new Map(
    before
      .filter(({ kind, id }) => !active.size || kind === 'conquest' || active.has(id))
      .map((item) => [item.id, item]),
  );
  let arrived = false;
  for (const incoming of letters) {
    const old = entries.get(incoming.id);
    const { id, kind } = incoming;
    const read = old?.read ?? false;
    if (kind === 'delivery') {
      const prior = receipts.get(id);
      if (
        !prior ||
        prior.alias !== alias ||
        prior.letter.subject !== incoming.subject ||
        prior.letter.body !== incoming.body
      )
        arrived = true;
      entries.set(id, { id, kind, at: incoming.at, read });
    } else entries.set(id, { ...incoming, kind, read });
  }
  let war = campaigns,
    dev = DELIVERY_LIMIT;
  const next = [...entries.values()]
    .sort((a, b) => b.at - a.at)
    .filter(({ kind }) => (kind === 'delivery' ? dev-- > 0 : war-- > 0));
  const changed = JSON.stringify(next) !== JSON.stringify(before);
  if (!changed && !arrived) return true;
  if (changed && !write(shelf, key, next)) return false;
  // Publish the in-memory records only after the shelf has accepted its markers.
  if (active.size) {
    for (const { id, kind } of before)
      if (kind === 'delivery' && !active.has(id) && receipts.get(id)?.alias === alias) receipts.delete(id);
    for (const item of incomingReceipts) receipts.set(item.id, { alias, letter: item });
  }
  for (const change of listeners) change();
  return true;
}

export function openMailbox(storage: Shelf, alias: string, localCrew: boolean) {
  const key = mailKey(alias, !localCrew);
  const session = generation;
  const saved = alias ? existing(storage, key) : null;
  const messages: Mail[] = [];
  for (const item of saved ?? []) {
    if (item.kind === 'conquest') messages.push(item);
    else {
      const receipt = receipts.get(item.id);
      if (!localCrew && receipt?.alias === alias && receipt.letter.at === item.at)
        messages.push({ ...receipt.letter, read: item.read });
    }
  }
  return {
    messages: messages as readonly Mail[],
    missing: !saved,
    read(id: string): boolean {
      if (session !== generation || !messages.some((message) => message.id === id)) return false;
      // Another tab or a new dispatch may have changed the shelf since this panel was drawn.
      const now = existing(storage, key);
      if (!now?.some((message) => message.id === id)) return false;
      const marked = <T extends Mail | Stored>(mail: T): T => (mail.id === id ? { ...mail, read: true } : mail);
      if (!write(storage, key, now.map(marked))) return false;
      messages.splice(0, messages.length, ...messages.map(marked));
      return true;
    },
  };
}

/** A panel only listens while mounted. Re-read this specific shelf if the same data was changed in another tab. */
export function watchMailbox(storage: Shelf, alias: string, localCrew: boolean, changed: () => void) {
  const read = () => JSON.stringify(openMailbox(storage, alias, localCrew).messages);
  let before = read();
  const check = () => {
    const after = read();
    if (before === after) return;
    before = after;
    changed();
  };
  listeners.add(check);
  if (typeof window !== 'undefined') window.addEventListener('storage', check);
  return () => {
    listeners.delete(check);
    if (typeof window !== 'undefined') window.removeEventListener('storage', check);
  };
}
