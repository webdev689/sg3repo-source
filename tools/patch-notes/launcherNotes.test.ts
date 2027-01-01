import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { PatchNote } from '../../shared/patchNoteFile.ts';
import { CATEGORY, CHANGES, type Feed, IMAGE, feedWith, launcherNoteOf, revisionOf } from './launcherNotes.ts';

const FEED_URL = new URL('../../site/launcher/dispatch.json', import.meta.url);
/** ChatGPT's feed as the repository holds it, with the stories that name its notes. */
type Dispatch = Feed & { readonly stories: readonly { readonly related: string }[] };
const dispatch = () => JSON.parse(readFileSync(FEED_URL, 'utf8')) as Dispatch;
const note = (number: number, merged: string, lines = [`Line of ${number}.`]): PatchNote => ({
  number,
  title: `Note ${number}`,
  merged,
  lines,
});

test("a pull request's note leads with its first line, its others listed under one heading, dated the day it merged", () => {
  assert.deepEqual(launcherNoteOf(note(61, '2026-12-19T23:59:59Z', ['The map opens.', 'Doors close.', 'Fog lifts.'])), {
    id: 'pr-61',
    date: '2026-12-19',
    category: CATEGORY,
    title: 'Note 61',
    image: IMAGE,
    lead: 'The map opens.',
    sections: [[CHANGES, ['Doors close.', 'Fog lifts.']]],
  });
  assert.deepEqual(launcherNoteOf(note(62, '2026-12-20T00:00:01+01:00')).sections, [], 'one line is a lead alone');
  assert.equal(launcherNoteOf(note(62, '2026-12-20T00:00:01+01:00')).date, '2026-12-19', 'the day in UTC');
});

test("the category and the picture are among those ChatGPT's own notes use", () => {
  const own = dispatch().notes;
  assert.ok(own.some((given) => given.category === CATEGORY));
  assert.ok(own.some((given) => given.image === IMAGE));
});

test('the revision sorts after every one before it, as the launcher compares them, ChatGPT changing its own or not', () => {
  const steps: readonly (readonly [string, string])[] = [
    ['2026-12-18.1', '2026-12-17T09:00:00Z'],
    ['2026-12-18.1', '2026-12-18T00:00:00Z'],
    ['2026-12-18.1', '2026-12-18T09:30:05Z'],
    ['2026-12-18.2', '2026-12-18T09:30:05Z'],
    ['2026-12-18.2', '2026-12-19T01:00:00Z'],
    ['2026-12-18.2', '2026-12-19T23:00:00Z'],
    ['2026-12-19.1', '2026-12-19T23:00:00Z'],
    ['2026-12-21.1', '2026-12-19T23:00:00Z'],
    ['2026-12-21.1', '2026-12-21T00:10:00Z'],
  ];
  const revisions = steps.map(([given, merged]) => revisionOf(given, note(1, merged)));
  assert.deepEqual(revisions, [
    '2026-12-18.1',
    '2026-12-18.1000000',
    '2026-12-18.1093005',
    '2026-12-18.2093005',
    '2026-12-19.0010000',
    '2026-12-19.0230000',
    '2026-12-19.1230000',
    '2026-12-21.1',
    '2026-12-21.1001000',
  ]);
  for (const [index, revision] of revisions.entries()) {
    assert.match(revision, /^\d{4}-\d{2}-\d{2}\.\d+$/, "the kit's checker's form");
    if (index > 0) assert.ok(revision > (revisions[index - 1] ?? ''), `${revision} sorts after the one before`);
  }
});

test("the notes go in newest first, before ChatGPT's of their day, and the rest of the feed stays as it was", () => {
  const source = dispatch();
  // A guide edit can postdate the latest archived note. Exercise the same-day case explicitly.
  const feed = { ...source, revision: source.notes[0]!.date + '.1' };
  assert.equal(feedWith(feed, []), feed, 'no notes leave the feed alone');
  const [first] = feed.notes;
  assert.ok(first);
  const later = note(71, `${first.date}T12:00:00Z`);
  const earlier = note(70, '2026-12-10T08:00:00Z');
  const filled = feedWith(feed, [later, earlier]);
  assert.deepEqual(filled.notes[0], launcherNoteOf(later), "a pull request's comes before ChatGPT's of its day");
  assert.deepEqual(filled.notes.at(-1), launcherNoteOf(earlier), "and after ChatGPT's of later days");
  assert.deepEqual(
    filled.notes.filter((given) => !given.id.startsWith('pr-')),
    feed.notes,
    "ChatGPT's notes keep their order",
  );
  assert.deepEqual({ ...filled, notes: feed.notes, revision: feed.revision }, feed, 'the stories stay as they are');
  assert.ok(filled.revision > feed.revision);
});

test("the feed filled keeps what the kit's checker and the launcher hold it to", () => {
  const feed = dispatch();
  const pulled = Array.from({ length: 12 }, (_unused, index) =>
    note(100 - index, new Date(Date.UTC(2026, 11, 30 - index, 15)).toISOString(), ['A lead.', 'A line.']),
  );
  const filled = feedWith(feed, pulled);
  const ids = filled.notes.map((given) => given.id);
  assert.equal(new Set(ids).size, ids.length, 'each id once');
  assert.ok(ids.every((id) => /^[a-z0-9-]+$/.test(id)));
  const dates = filled.notes.map((given) => given.date);
  assert.deepEqual(dates, [...dates].sort().reverse(), 'newer notes first');
  for (const given of filled.notes) {
    assert.equal(new Date(given.date).toISOString().slice(0, 10), given.date);
    for (const text of [given.title, given.lead, given.category]) assert.ok(text.trim());
    for (const [heading, points] of given.sections) assert.ok(heading.trim() && points.length > 0);
  }
  assert.ok(
    feed.stories.every((story) => ids.includes(story.related)),
    'every story still names a note',
  );
});

test('it runs as a program on the two files, writing the feed in place', () => {
  const dir = mkdtempSync(join(tmpdir(), 'launcher-notes-'));
  try {
    const notesPath = join(dir, 'patch-notes.json');
    const feedPath = join(dir, 'dispatch.json');
    writeFileSync(notesPath, JSON.stringify({ notes: [note(80, '2026-12-31T10:00:00Z')] }));
    // Pin both dates in this fixture. A new field guide must not move the simulated release into the past.
    const fixture = { ...dispatch(), revision: '2026-12-30.3', notes: [] };
    writeFileSync(feedPath, JSON.stringify(fixture));
    const script = fileURLToPath(new URL('./launcherNotes.ts', import.meta.url));
    const run = spawnSync(process.execPath, [script, notesPath, feedPath], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    const written = JSON.parse(readFileSync(feedPath, 'utf8')) as Feed;
    assert.equal(written.notes[0]?.id, 'pr-80');
    assert.equal(written.revision, '2026-12-31.0100000');
    writeFileSync(notesPath, '{}');
    assert.notEqual(spawnSync(process.execPath, [script, notesPath, feedPath]).status, 0, 'a file of no notes fails');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('short headlines and guides apply only to merged releases and preserve their text and read keys', () => {
  const feed = dispatch();
  const recent = note(441, '2026-12-30T15:59:25Z', ['The lead.', 'From the game.']);
  const older = note(434, '2026-12-30T13:54:51Z');
  const first = feedWith(feed, [recent, older]);
  assert.deepEqual(first.notes[0], { ...launcherNoteOf(recent), title: 'The Last Shift', guideId: 'ice' });
  assert.equal(first.notes[1]?.guideId, 'court');
  assert.ok(!first.notes.some((item) => item.id === 'pr-436'));
  assert.equal(first.notes.length, feed.notes.length + 2);
  const archive = note(416, '2026-12-29T19:31:11Z');
  assert.equal(revisionOf('2026-12-30.1', archive), '2026-12-30.1');
});
