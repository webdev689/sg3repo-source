import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Evidence, EvidenceSaid } from '../platform/fieldEvidence.ts';
import { storyPages } from '../platform/lastShiftRecords.ts';
import { commanderStorage, evidenceKey, forgetCommander } from './commanderStorage.ts';
import { courtFinds, fileEvidence, vesselBook } from './evidenceBook.ts';
import { evidenceContents } from './evidenceCard.ts';
import { pausedAt } from './pausedForTests.ts';
import { pausedCard } from './menuPauseText.ts';
import { freshPrefs } from './menuText.ts';

function browser() {
  const data = new Map<string, string>();
  const storage = () => ({
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    clear: () => data.clear(),
    key: (index: number) => [...data.keys()][index] ?? null,
    length: data.size,
  });
  return { data, storage };
}

const sites = { wreck: 'Mercy of Kestrel', cave: 'Nine Bell Mine', derelict: 'The Ice House' };
const found = (id: string): Evidence => {
  const { kind, place, who, text } = storyPages.find((page) => page.id === id)!;
  return { id, kind, who, text, world: 'Mire', site: sites[place], room: 'Drill head', district: 'Basalt flues' };
};
const log = found('document/cave');
const roll = found('roll/cave');
const voice = found('recording/cave');
const ship = found('roll/derelict');
/** Pages an earlier story left in the browser: other kinds, other ids, and a pin and a link between two of them. */
const older = {
  pages: [
    { ...log, id: 'trace/cave', kind: 'trace', print: 'cut', who: 'Rail support', text: 'A mark on a beam.' },
    { ...log, id: 'roll/Basalt flues/a', kind: 'roll', text: 'A name no one remembers.' },
    { ...log, id: 'recording/Basalt flues/b', kind: 'recording', who: 'M. Saye', text: 'An older voice.' },
  ],
  pin: 'trace/cave',
  links: [['roll/Basalt flues/a', 'trace/cave']],
};
const entry: EvidenceSaid = { kind: 'evidence', alias: 'Kestrel', slot: 0, online: false, page: log };
const deck = pausedAt('orbit', { context: 'vessel', alias: entry.alias });

test('one entry per find across landings and browser reloads, isolated by owner, slot and service', () => {
  const { storage, data } = browser();
  const second = commanderStorage(storage, 1);
  assert.ok(fileEvidence(storage, entry));
  assert.ok(fileEvidence(storage, { ...entry, page: { ...log, world: 'Tern' } }));
  assert.equal(data.size, 1);
  assert.deepEqual(vesselBook(deck, storage)!.pages, [log]);
  assert.equal(vesselBook({ ...deck, alias: 'Other' }, storage)!.pages.length, 0);
  assert.equal(vesselBook(deck, second)!.pages.length, 0);
  assert.equal(vesselBook({ ...deck, online: true }, storage)!.pages.length, 0);
  assert.equal(fileEvidence(storage, { ...entry, slot: 4 }), false);
  assert.ok(fileEvidence(storage, { ...entry, slot: 1, page: ship }));
  assert.ok(fileEvidence(storage, { ...entry, slot: 1, online: true }));
  forgetCommander(second, entry.alias);
  assert.equal(vesselBook(deck, second)!.pages.length, 0);
  assert.deepEqual(vesselBook({ ...deck, online: true }, second)!.pages, [log]);
  assert.deepEqual(vesselBook(deck, storage)!.pages, [log]);
  forgetCommander(second, entry.alias, true);
  assert.equal(vesselBook({ ...deck, online: true }, second)!.pages.length, 0);
});

test('an older story stays in the browser untouched and unseen, beside what the new one finds', () => {
  const { storage, data } = browser();
  const key = evidenceKey(entry.alias, false);
  data.set(key, JSON.stringify(older));
  assert.deepEqual(vesselBook(deck, storage)!.pages, []);
  assert.match(evidenceContents(vesselBook(deck, storage)!), /No records yet/);
  assert.deepEqual(courtFinds(commanderStorage(storage, 0), entry.alias, false), []);
  assert.ok(fileEvidence(storage, entry));
  assert.deepEqual(vesselBook(deck, storage)!.pages, [log]);
  assert.deepEqual(JSON.parse(data.get(key)!), { ...older, pages: [log, ...older.pages] });
});

test('the story reads in its own order, place by place, however it was found, in the words the game has now', () => {
  const { storage } = browser();
  for (const page of [ship, voice, { ...roll, who: 'Tally', text: 'An earlier wording.' }, log])
    assert.ok(fileEvidence(storage, { ...entry, page }));
  const book = vesselBook(deck, storage)!;
  assert.deepEqual(book.pages, [log, roll, voice, ship]);
  assert.deepEqual(book.sections, ['All', sites.cave, sites.derelict]);
  book.turn(sites.derelict);
  assert.deepEqual(book.list, [ship]);
  book.turn('next');
  assert.deepEqual(book.page, ship);
  book.turn(sites.wreck);
  assert.equal(book.section, sites.derelict, 'a place with nothing found has no filter');
  book.turn('All');
  assert.deepEqual(book.page, log);
  book.turn('previous');
  assert.deepEqual(book.page, ship);
  assert.match(evidenceContents(book), /4 \/ 4/);
});

test('the index jumps to the exact record and names no place not yet found', () => {
  const { storage } = browser();
  for (const page of [log, roll, voice]) fileEvidence(storage, { ...entry, page });
  const book = vesselBook(deck, storage)!;
  book.turn('browse');
  const listing = evidenceContents(book);
  assert.match(listing, /aria-expanded="true"/);
  assert.equal(listing.match(/data-ev="entry-/g)?.length, 3);
  assert.doesNotMatch(listing, /Ice House|Kestrel/);
  for (const invalid of ['entry-3', 'entry--1', 'entry-0.1', 'entry-a', 'entry-']) {
    book.turn(invalid);
    assert.ok(book.browsing);
  }
  book.turn('entry-2');
  assert.equal(book.browsing, false);
  assert.deepEqual(book.page, voice);
  book.turn('browse');
  assert.match(evidenceContents(book), /data-ev="entry-2" aria-current="true"/);
});

test('only known commanders aboard see their own recovered entries, even with a passed-in book', () => {
  const { storage } = browser();
  const empty = vesselBook(deck, storage)!;
  assert.match(evidenceContents(empty), /No records yet/);
  fileEvidence(storage, { ...entry, page: { ...log, site: '<img src=x onerror=run()>', room: '<script></script>' } });
  const book = vesselBook(deck, storage)!;
  const render = (run: typeof deck) => pausedCard(run, freshPrefs(false), false, null, null, {}, undefined, true, book);
  const page = render(deck);
  assert.match(page, /aria-controls="evCard"/);
  assert.match(page, /id="evClose"/);
  assert.match(page, /&lt;img/);
  assert.doesNotMatch(page, /<img src=x|<script>/);
  fileEvidence(storage, { ...entry, page: { ...roll, district: '<svg>' } });
  const index = vesselBook(deck, storage)!;
  index.turn('browse');
  assert.doesNotMatch(evidenceContents(index), /<script>|<svg>|<img src=x/);
  for (const run of [
    { ...deck, anonymous: true },
    { ...deck, practice: true },
    { ...deck, drill: true },
    pausedAt('pad', { context: 'deployment' }),
    pausedAt('orbit', { context: 'city' }),
  ]) {
    assert.equal(vesselBook(run, storage), undefined);
    assert.doesNotMatch(render(run), /evCard|evOpen/);
  }
});

test('a damaged or unavailable store neither breaks the run nor overwrites a previous archive', () => {
  const { storage, data } = browser();
  const key = evidenceKey(entry.alias, false);
  for (const raw of ['bad JSON', 'null', '{"pages":[{}]}', JSON.stringify({ pages: [log, log] })]) {
    data.set(key, raw);
    assert.ok(vesselBook(deck, storage)!.unavailable);
    assert.equal(fileEvidence(storage, entry), false);
    assert.equal(data.get(key), raw);
  }
  const blocked = (): Storage => {
    throw Error('blocked');
  };
  assert.equal(fileEvidence(blocked, entry), false);
  assert.ok(vesselBook(deck, blocked)!.unavailable);
  const full = () => ({
    ...storage(),
    setItem: () => {
      throw Error('quota');
    },
  });
  data.clear();
  assert.equal(fileEvidence(full, entry), false);
});

test('a write cannot make the archive larger than its own reader accepts', () => {
  const { storage, data } = browser();
  const oversized = { ...log, id: 'document/other', spare: 'x'.repeat(450000) };
  assert.ok(fileEvidence(storage, entry));
  const before = data.get(evidenceKey(entry.alias, false));
  assert.equal(fileEvidence(storage, { ...entry, page: oversized }), false);
  assert.equal(data.get(evidenceKey(entry.alias, false)), before);
  assert.deepEqual(vesselBook(deck, storage)!.pages, [log]);
  assert.equal(fileEvidence(storage, { ...entry, page: { ...log, id: 'document/  ' } }), false);
});

test('the memorial can only read recovered rolls and voices from this commander and service', () => {
  const { storage, data } = browser();
  const personal = commanderStorage(storage, 0);
  assert.ok(fileEvidence(storage, entry));
  assert.ok(fileEvidence(storage, { ...entry, page: roll }));
  assert.ok(fileEvidence(storage, { ...entry, online: true, page: ship }));
  const before = [...data];
  assert.deepEqual(courtFinds(personal, entry.alias, false), [roll]);
  assert.deepEqual(courtFinds(personal, entry.alias, true), [ship]);
  assert.deepEqual(courtFinds(personal, 'Other', false), []);
  assert.deepEqual(courtFinds(commanderStorage(storage, 1), entry.alias, false), []);
  assert.deepEqual(
    courtFinds(
      () => {
        throw Error('no storage');
      },
      entry.alias,
      false,
    ),
    null,
  );
  assert.deepEqual([...data], before);
});
