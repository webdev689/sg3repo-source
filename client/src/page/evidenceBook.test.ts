import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Evidence, EvidenceSaid } from '../platform/fieldEvidence.ts';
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

const trace: Evidence = {
  kind: 'trace',
  id: 'trace/cave',
  print: 'cut',
  who: 'Rail support',
  world: 'Mire',
  site: 'Nine Bell Mine',
  room: 'Drill head',
  district: 'Basalt flues',
  text: 'A mark on a beam.',
};
const drawing: Evidence = {
  ...trace,
  id: 'trace/wreck',
  print: 'pencil',
  who: 'Folded drawing',
  site: 'Mercy of Kestrel',
  room: 'Crew bunks',
  text: 'A child’s picture.',
};
const entry: EvidenceSaid = { kind: 'evidence', alias: 'Kestrel', slot: 0, online: false, page: trace };
const deck = pausedAt('orbit', { context: 'vessel', alias: entry.alias });

test('one entry per find across landings and browser reloads, isolated by owner, slot and service', () => {
  const { storage, data } = browser();
  const second = commanderStorage(storage, 1);
  assert.ok(fileEvidence(storage, entry));
  assert.ok(fileEvidence(storage, { ...entry, page: { ...trace, world: 'Tern' } }));
  assert.equal(data.size, 1);
  assert.deepEqual(vesselBook(deck, storage)!.pages, [trace]);
  assert.equal(vesselBook({ ...deck, alias: 'Other' }, storage)!.pages.length, 0);
  assert.equal(vesselBook(deck, second)!.pages.length, 0);
  assert.equal(vesselBook({ ...deck, online: true }, storage)!.pages.length, 0);
  assert.equal(fileEvidence(storage, { ...entry, slot: 4 }), false);
  assert.ok(fileEvidence(storage, { ...entry, slot: 1, page: drawing }));
  assert.ok(fileEvidence(storage, { ...entry, slot: 1, page: trace, online: true }));
  forgetCommander(second, entry.alias);
  assert.equal(vesselBook(deck, second)!.pages.length, 0);
  assert.deepEqual(vesselBook({ ...deck, online: true }, second)!.pages, [trace]);
  assert.deepEqual(vesselBook(deck, storage)!.pages, [trace]);
  forgetCommander(second, entry.alias, true);
  assert.equal(vesselBook({ ...deck, online: true }, second)!.pages.length, 0);
});

test('the comparison keeps its first record on another visit and merges a new discovery before saving the pin', () => {
  const { storage } = browser();
  fileEvidence(storage, entry);
  fileEvidence(storage, { ...entry, page: drawing });
  const left = vesselBook(deck, storage)!;
  assert.equal(left.page?.print, 'pencil');
  const letter: Evidence = {
    id: 'copy/Blue ice',
    kind: 'copy',
    world: 'Tern',
    district: 'Blue ice',
    site: 'Nine Bell Mine',
    room: 'Tool store',
    who: 'Lamp receipt',
    text: 'One lamp.',
  };
  fileEvidence(storage, { ...entry, page: letter });
  left.turn('pin');
  const both = vesselBook(deck, storage)!;
  assert.deepEqual(both.pinned, drawing);
  assert.deepEqual(both.page, letter);
  assert.deepEqual(both.sections, ['All', 'Papers', 'Drawings']);
  both.turn('previous');
  assert.deepEqual(both.page, trace);
  both.turn('next');
  assert.deepEqual(both.page, letter);
  both.turn('Drawings');
  assert.deepEqual(both.page, trace);
  const comparison = evidenceContents(both);
  assert.equal(comparison.match(/class="evDrawing/g)?.length, 2);
  assert.match(comparison, /child’s picture/);
  assert.doesNotMatch(comparison, /One lamp/);
  both.turn('pin');
  assert.equal(vesselBook(deck, storage)!.pinned, undefined);
  assert.deepEqual(both.page, trace, 'unpin keeps the chosen record visible');
});

test('only known commanders aboard see their own recovered entries, even with a passed-in book', () => {
  const { storage } = browser();
  const empty = vesselBook(deck, storage)!;
  assert.match(evidenceContents(empty), /No records yet/);
  assert.doesNotMatch(evidenceContents(empty), /Drawings|Rail support/);
  const foreign: Evidence = { ...trace, text: '<img src=x onerror=run()>', room: '<script></script>' };
  fileEvidence(storage, { ...entry, page: foreign });
  const book = vesselBook(deck, storage)!;
  const render = (run: typeof deck) => pausedCard(run, freshPrefs(false), false, null, null, {}, undefined, true, book);
  const page = render(deck);
  assert.match(page, /aria-controls="evCard"/);
  assert.match(page, /id="evClose"/);
  assert.match(page, /&lt;img/);
  assert.doesNotMatch(page, /<img src=x|<script>/);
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
  for (const raw of ['bad JSON', 'null', '{"pages":[{}]}', JSON.stringify({ pages: [trace, trace] })]) {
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
  fileEvidence(storage, entry);
  fileEvidence(storage, { ...entry, page: drawing });
  const book = vesselBook(deck, full)!;
  book.turn('pin');
  assert.ok(book.failed);
  assert.doesNotMatch(evidenceContents(book), /Saved in this browser/);
  assert.equal(vesselBook(deck, storage)!.pinned, undefined);
});

test('the index jumps to the exact recovered page without filing or exposing an unseen connection', () => {
  const { storage } = browser();
  for (const page of [
    trace,
    drawing,
    { ...drawing, id: 'trace/derelict', who: 'Carbon copy', print: 'carbon' } as Evidence,
  ])
    fileEvidence(storage, { ...entry, page });
  const book = vesselBook(deck, storage)!;
  book.turn('pin');
  book.turn('browse');
  const listing = evidenceContents(book);
  assert.match(listing, /aria-expanded="true"/);
  assert.equal(listing.match(/data-ev="entry-/g)?.length, 2);
  assert.match(listing, /Pinned · Carbon copy/);
  assert.doesNotMatch(listing, /Bunk alarm|Recorder|Lamp receipt/);
  for (const invalid of ['entry-2', 'entry--1', 'entry-0.1', 'entry-a', 'entry-']) {
    book.turn(invalid);
    assert.ok(book.browsing);
  }
  book.turn('entry-1');
  assert.equal(book.browsing, false);
  assert.deepEqual(book.page, trace);
  assert.equal(book.pinned?.id, 'trace/derelict');
  assert.equal(evidenceContents(book).match(/class="evDrawing/g)?.length, 2);
  book.turn('browse');
  assert.match(evidenceContents(book), /data-ev="entry-1" aria-current="true"/);
  book.turn('browse');
  assert.deepEqual(book.page, trace);
  assert.equal(vesselBook(deck, storage)!.pages.length, 3);
});

test('pinning a lone category keeps the other side readable and prevents an empty filter', () => {
  const { storage } = browser();
  fileEvidence(storage, entry);
  fileEvidence(storage, {
    ...entry,
    page: {
      id: 'roll/Blue ice/c',
      kind: 'roll',
      room: 'Register',
      who: 'Crew roll',
      site: 'Nine Bell Mine',
      world: 'Mire',
      district: 'Blue ice',
      text: 'A note in the margin.',
    },
  });
  const book = vesselBook(deck, storage)!;
  book.turn('Papers');
  book.turn('pin');
  assert.equal(book.pinned?.id, 'roll/Blue ice/c');
  assert.equal(book.section, 'All');
  assert.deepEqual(book.page, trace);
  assert.deepEqual(book.sections, ['All', 'Drawings']);
  book.turn('Papers');
  assert.deepEqual(book.page, trace);
  book.turn('pin');
  assert.deepEqual(book.page, trace);
  assert.ok(book.sections.includes('Papers'));
});

test('a stale dialog cannot overwrite a newer pin or report a pin on a deleted shelf as saved', () => {
  const { storage, data } = browser();
  fileEvidence(storage, entry);
  fileEvidence(storage, { ...entry, page: drawing });
  const left = vesselBook(deck, storage)!;
  const right = vesselBook(deck, storage)!;
  left.turn('pin');
  right.turn('next');
  right.turn('pin');
  assert.ok(right.failed);
  assert.deepEqual(vesselBook(deck, storage)!.pinned, drawing);
  assert.doesNotMatch(evidenceContents(right), /Saved in this browser/);
  const old = vesselBook(deck, storage)!;
  data.clear();
  old.turn('pin');
  assert.equal(old.failed, true);
  assert.equal(data.size, 0);
});

test('a write cannot make the archive larger than its own reader accepts', () => {
  const { storage, data } = browser();
  const oversized = { ...trace, id: 'trace/other', spare: 'x'.repeat(450000) };
  assert.ok(fileEvidence(storage, entry));
  const before = data.get(evidenceKey(entry.alias, false));
  assert.equal(fileEvidence(storage, { ...entry, page: oversized }), false);
  assert.equal(data.get(evidenceKey(entry.alias, false)), before);
  assert.deepEqual(vesselBook(deck, storage)!.pages, [trace]);
  assert.equal(fileEvidence(storage, { ...entry, page: { ...trace, id: 'trace/  ' } }), false);
});

test('the recovered index escapes untrusted labels, location and text as carefully as the reader', () => {
  const { storage } = browser();
  const foreign = { ...trace, who: '<b>Here</b>', site: '<script>', district: '<svg>', text: '<img src=x>' };
  fileEvidence(storage, { ...entry, page: foreign });
  fileEvidence(storage, { ...entry, page: drawing });
  const book = vesselBook(deck, storage)!;
  book.turn('browse');
  const html = evidenceContents(book);
  assert.match(html, /&lt;b&gt;Here/);
  assert.doesNotMatch(html, /<script>|<svg>|<img src=x>/);
});

test('a reader can set out a personal chain of papers without disclosing a later find', () => {
  const { storage } = browser();
  const put = (id: string, kind: 'desk' | 'locker', text: string) =>
    fileEvidence(storage, {
      ...entry,
      page: {
        id,
        kind,
        text,
        room: 'Stores',
        district: 'White shelf',
        site: 'Mercy of Kestrel',
        world: 'Rusk',
        who: 'Paper',
      },
    });
  assert.ok(put('desk/1', 'desk', 'The girl in seat six gave her name as Ren.'));
  assert.ok(put('locker/2', 'locker', 'Ren wears one blue mitten in the photograph.'));
  const book = vesselBook(deck, storage)!;
  book.turn('pin');
  book.turn('Matches');
  assert.equal(book.page?.id, 'desk/1');
  assert.equal(evidenceContents(book).match(/<mark>Ren<\/mark>/g)?.length, 2);
  assert.doesNotMatch(evidenceContents(book), /year 38|Linked/);
  book.turn('link');
  assert.ok(put('desk/3', 'desk', 'In year 38, the first classroom opened.'));
  book.turn('swap');
  const fresh = vesselBook(deck, storage)!;
  fresh.turn('Linked');
  assert.deepEqual(
    fresh.list.map((note) => note.id),
    ['locker/2'],
  );
  fresh.turn('All');
  assert.equal(fresh.page?.id, 'desk/3');
  fresh.turn('link');
  fresh.turn('Linked');
  assert.equal(fresh.list.length, 2);
  fresh.turn('swap');
  assert.equal(fresh.list.length, 1);
  fresh.turn('link');
  assert.equal(fresh.section, 'All');
  assert.equal(fresh.linked.size, 0);
  fresh.turn('pin');
  fresh.turn('Linked');
  assert.deepEqual(
    fresh.list.map((note) => note.id),
    ['locker/2', 'desk/1'],
  );
  assert.equal(vesselBook({ ...deck, online: true }, storage)!.linked.size, 0);
});

test('a comparison never turns a stale pin, a forged link or a partial clock into a lead', () => {
  const { storage, data } = browser();
  for (const [i, text] of ['We left at 04:13.', 'We left at 04:10.', '<img> Ren clocked out at 04:10.'].entries()) {
    fileEvidence(storage, {
      ...entry,
      page: {
        kind: 'desk',
        id: 'desk/' + i,
        who: 'Clock',
        site: 'The Ice House',
        world: 'Rusk',
        district: 'Low orbit',
        room: 'Cargo',
        text,
      },
    });
  }
  const first = vesselBook(deck, storage)!;
  first.turn('pin');
  const stale = vesselBook(deck, storage)!;
  first.turn('Matches');
  assert.deepEqual(
    first.list.map((note) => note.id),
    ['desk/1'],
  );
  assert.match(evidenceContents(first), /&lt;img&gt; Ren clocked out at <mark>04:10/);
  first.turn('swap');
  stale.turn('link');
  assert.ok(stale.failed);
  assert.equal(stale.linked.size, 0);
  const key = evidenceKey(entry.alias, false);
  const raw = data.get(key)!;
  const malformed = JSON.stringify({ ...JSON.parse(raw), links: [['desk/0', 'desk/missing']] });
  data.set(key, malformed);
  assert.ok(vesselBook(deck, storage)!.unavailable);
  assert.equal(fileEvidence(storage, entry), false);
  assert.equal(data.get(key), malformed);
});

test('the memorial can only read recovered rolls and voices from this commander and service', () => {
  const { storage, data } = browser();
  const personal = commanderStorage(storage, 0);
  const roll: Evidence = {
    kind: 'roll',
    world: 'Tern',
    site: 'Kestrel',
    room: 'Hold',
    who: 'Purser',
    text: 'Crew roll',
    id: 'roll/14',
    district: 'Cold harbor',
  };
  assert.ok(fileEvidence(storage, entry));
  assert.ok(fileEvidence(storage, { ...entry, page: roll }));
  assert.ok(fileEvidence(storage, { ...entry, online: true, page: { ...roll, id: 'roll/15' } }));
  const before = [...data];
  assert.deepEqual(courtFinds(personal, entry.alias, false), [roll]);
  assert.deepEqual(
    courtFinds(personal, entry.alias, true)?.map((item) => item.id),
    ['roll/15'],
  );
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
