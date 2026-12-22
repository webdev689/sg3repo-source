import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PATCH_NOTES_URL, type PatchNote } from '../../../shared/patchNoteFile.ts';
import type { Fetch } from '../rest.ts';
import { standEngagement } from './engagementForTests.ts';
import { messagesOf, noteCard, patchNotesWith } from './patchNotes.ts';

const NOTES_CHANNEL = '900000000000000075';
const PINGS = '900000000000000045';
/** A minute on the given day of November. */
const minuteOf = (day: number, hour = 12, minute = 0) => Date.UTC(2026, 10, day, hour, minute);
const note = (number: number, merged: string, lines = [`Line of ${number}.`]): PatchNote => ({
  number,
  title: `Note ${number}`,
  merged,
  lines,
});

/** One server with the module set as given, the site answering with `notes` (newest first) or `down`. */
async function standNotes(config: object = { channel: NOTES_CHANNEL, role: PINGS }) {
  const site = { notes: [] as PatchNote[], down: false, reads: [] as string[] };
  const fetchNotes: Fetch = (url) => {
    site.reads.push(url);
    return Promise.resolve(site.down ? new Response('down', { status: 503 }) : Response.json({ notes: site.notes }));
  };
  const module = patchNotesWith(fetchNotes);
  const bot = await standEngagement({ patchnotes: config }, [module]);
  const runAt = async (when: number) => {
    bot.clock.now = when;
    await module.minute?.(bot.context);
  };
  const titles = () =>
    bot.world.posts(NOTES_CHANNEL).map((post) => (post.embeds as { title: string }[]).map((card) => card.title));
  return { ...bot, site, runAt, titles };
}

test('patch notes: each update as it comes, the first post covering the day before, the role mentioned once', async () => {
  const bot = await standNotes();
  bot.site.notes = [
    note(3, '2026-11-18T11:00:00Z'),
    note(2, '2026-11-17T18:00:00Z'),
    note(1, '2026-11-17T09:00:00Z', ['Too old for the first post.']),
  ];
  await bot.runAt(minuteOf(18));
  assert.deepEqual(bot.site.reads, [PATCH_NOTES_URL]);
  assert.deepEqual(bot.titles(), [['Note 2', 'Note 3']], 'a first post covers the day before it');
  const [post] = bot.world.posts(NOTES_CHANNEL);
  assert.equal(post?.content, `<@&${PINGS}>`);
  assert.deepEqual(post?.allowed_mentions, { roles: [PINGS] });
  await bot.runAt(minuteOf(18, 12, 1));
  assert.equal(bot.world.posts(NOTES_CHANNEL).length, 1, 'a minute with nothing new posts nothing');
  bot.site.notes = [note(4, '2026-11-18T12:01:30Z'), ...bot.site.notes];
  await bot.runAt(minuteOf(18, 12, 2));
  assert.deepEqual(bot.titles().at(-1), ['Note 4'], 'an update the minute after it comes, and only it');
  assert.equal(bot.world.posts(NOTES_CHANNEL).at(-1)?.content, `<@&${PINGS}>`, 'each post mentions the role');
  bot.site.notes = [note(6, '2026-11-18T12:02:40Z'), note(5, '2026-11-18T12:02:20Z'), ...bot.site.notes];
  await bot.runAt(minuteOf(18, 12, 3));
  assert.deepEqual(bot.titles().at(-1), ['Note 5', 'Note 6'], 'two in one minute come in one post');
  assert.equal(bot.site.reads.length, 4, 'read each minute');
});

test('patch notes: a minute the site is down is tried again the next, and nothing it held back is lost', async () => {
  const bot = await standNotes();
  bot.site.notes = [note(2, '2026-11-18T10:00:00Z')];
  bot.site.down = true;
  await bot.runAt(minuteOf(18));
  assert.equal(bot.world.posts(NOTES_CHANNEL).length, 0);
  bot.site.down = false;
  await bot.runAt(minuteOf(18, 12, 1));
  assert.deepEqual(bot.titles(), [['Note 2']], 'tried again the next minute');
  bot.site.notes = [note(4, '2026-11-20T10:00:00Z'), note(3, '2026-11-19T10:00:00Z'), ...bot.site.notes];
  bot.site.down = true;
  await bot.runAt(minuteOf(20));
  bot.site.down = false;
  await bot.runAt(minuteOf(20, 12, 1));
  assert.deepEqual(bot.titles().at(-1), ['Note 3', 'Note 4'], 'what came while it was down comes after');
});

test('patch notes: with no channel, nothing is posted; with no role, no one is mentioned', async () => {
  const unset = await standNotes({ channel: '', role: PINGS });
  unset.site.notes = [note(2, '2026-11-18T10:00:00Z')];
  await unset.runAt(minuteOf(18));
  assert.equal(unset.world.posts(NOTES_CHANNEL).length, 0);
  const quiet = await standNotes({ channel: NOTES_CHANNEL, role: '' });
  quiet.site.notes = [note(2, '2026-11-18T10:00:00Z')];
  await quiet.runAt(minuteOf(18));
  const [post] = quiet.world.posts(NOTES_CHANNEL);
  assert.equal(post?.content, undefined);
  assert.deepEqual(post?.allowed_mentions, { parse: [] });
});

test("patch notes: a note's lines are a list shown as written, and cards fill messages as Discord takes them", () => {
  const card = noteCard(note(5, '2026-11-18T10:00:00Z', ['Fixed *the* [map].', 'A second line.']));
  assert.equal(card.description, '- Fixed \\*the\\* \\[map\\].\n- A second line.');
  assert.equal(card.timestamp, '2026-11-18T10:00:00Z');
  const twelve = Array.from({ length: 12 }, (_unused, index) => noteCard(note(index, '2026-11-18T10:00:00Z')));
  assert.deepEqual(
    messagesOf(twelve).map((cards) => cards.length),
    [10, 2],
    'ten cards a message',
  );
  const long = Array.from({ length: 3 }, (_unused, index) =>
    noteCard(
      note(
        index,
        '2026-11-18T10:00:00Z',
        Array.from({ length: 12 }, () => 'x'.repeat(200)),
      ),
    ),
  );
  assert.deepEqual(
    messagesOf(long).map((cards) => cards.length),
    [2, 1],
    'no message past 6000 characters',
  );
});

test('patch notes: a post Discord does not answer is made the next minute; one it refuses is not tried again', async () => {
  const bot = await standNotes();
  bot.site.notes = [note(2, '2026-11-18T10:00:00Z')];
  const answering = bot.context.rest.post.bind(bot.context.rest);
  const fails = (status: number) => () =>
    Promise.resolve({ ok: false, status, code: 0, down: status >= 500, message: 'no' } as const);
  Object.assign(bot.context.rest, { post: fails(503) });
  await bot.runAt(minuteOf(18));
  Object.assign(bot.context.rest, { post: answering });
  await bot.runAt(minuteOf(18, 12, 1));
  assert.deepEqual(bot.titles(), [['Note 2']]);
  bot.site.notes = [note(3, '2026-11-18T12:01:30Z'), ...bot.site.notes];
  Object.assign(bot.context.rest, { post: fails(403) });
  await bot.runAt(minuteOf(18, 12, 2));
  Object.assign(bot.context.rest, { post: answering });
  await bot.runAt(minuteOf(18, 12, 3));
  assert.deepEqual(bot.titles(), [['Note 2']]);
});

test('patch notes: a post Discord took without its answer arriving is not made again', async () => {
  const bot = await standNotes();
  bot.site.notes = [note(2, '2026-11-18T10:00:00Z')];
  const back = bot.world.outage(true);
  await bot.runAt(minuteOf(18));
  back();
  await bot.runAt(minuteOf(18, 12, 1));
  await bot.runAt(minuteOf(18, 12, 2));
  assert.deepEqual(bot.titles(), [['Note 2']], 'asked again with the same nonce, Discord makes no second');
});
