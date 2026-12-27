import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GUILD, TEXT_CHANNEL } from '../botForTests.ts';
import { ANNOUNCE_SHAPE } from '../law/communityShape.ts';
import { blankEmbed } from '../law/message.ts';
import { salvage, validate } from '../law/settings.ts';
import { actorOf, standCommunity } from './communityForTests.ts';
import { standEngagement } from './engagementForTests.ts';
import { type Announcement, LATE_MAX_MS, announceModule, announcement, channelsOf, lastDue } from './announce.ts';

const NEWS = '900000000000000034';
const ROLE_A = '900000000000000041';
const words = (content: string) => ({ content, embeds: [], buttons: [] });
const NEWS_ITEM: Announcement = {
  name: 'news',
  channels: [TEXT_CHANNEL, NEWS, TEXT_CHANNEL],
  message: {
    content: 'Patch day',
    embeds: [
      blankEmbed({ title: 'v2', color: '#336699', thumbnail: '{server_icon}', footer: '{server}' }),
      blankEmbed({ title: 'Fixes', fields: [{ name: 'Bugs', value: 'Fewer', inline: true }] }),
    ],
    buttons: [],
  },
  mode: 'new',
  ping: 'role',
  role: ROLE_A,
  repeat: 'daily',
  at: '12:00',
  weekday: '1',
};
const RULES: Announcement = { ...NEWS_ITEM, name: 'rules', channels: [TEXT_CHANNEL], message: words('Rule one') };
const EDITED: Announcement = { ...RULES, ping: 'none', role: '', repeat: 'once', at: '', mode: 'edit' };
type Bot = Awaited<ReturnType<typeof standCommunity>>;
const sendOf = (bot: Bot) => {
  const send = announceModule.actions?.send;
  assert.ok(send);
  return (name: string, messages: Announcement[]) => send(bot.context, GUILD, { name }, actorOf(), { messages });
};
const titlesOf = (post: Record<string, unknown> | undefined) =>
  ((post?.embeds ?? []) as Array<{ title: string }>).map((card) => card.title);

test('announcements: when each schedule falls due, in UTC', () => {
  const now = Date.UTC(2026, 10, 18, 12, 30); // a Wednesday
  assert.equal(lastDue({ repeat: 'daily', at: '12:00' }, now), Date.UTC(2026, 10, 18, 12, 0));
  assert.equal(lastDue({ repeat: 'daily', at: '13:00' }, now), Date.UTC(2026, 10, 17, 13, 0));
  assert.equal(lastDue({ repeat: 'hourly', at: '00:45' }, now), Date.UTC(2026, 10, 18, 11, 45));
  assert.equal(lastDue({ repeat: 'weekly', at: '09:00', weekday: '1' }, now), Date.UTC(2026, 10, 16, 9, 0));
  assert.equal(lastDue({ repeat: 'once', at: '2026-11-18 12:15' }, now), Date.UTC(2026, 10, 18, 12, 15));
  assert.equal(lastDue({ repeat: 'once', at: '12:15' }, now), 0, 'once needs a date');
  assert.equal(lastDue({ repeat: 'never', at: '12:00' }, now), 0);
});

test('announcements: a time no clock shows is refused and has no due time, and no due time is ever still to come', () => {
  const saves = (time: string) => validate(ANNOUNCE_SHAPE.schema, { messages: [{ ...RULES, at: time }] }).ok;
  for (const good of ['00:00', '09:30', '19:59', '23:59', '2026-11-18 20:15']) assert.equal(saves(good), true, good);
  const wednesday = Date.UTC(2026, 10, 18);
  for (const bad of ['24:00', '24:30', '23:75', '12:75', '99:99', '2026-11-18 24:30']) {
    assert.equal(saves(bad), false, bad);
    for (const repeat of ['once', 'hourly', 'daily', 'weekly'] as const)
      assert.equal(lastDue({ repeat, at: bad, weekday: '3' }, wednesday + 23 * 3_600_000), 0, `${repeat} ${bad}`);
  }
  assert.equal(saves('2028-02-29 12:00'), true);
  for (const bad of ['2026-02-31', '2026-02-29', '2026-04-31', '2026-13-01', '2026-01-00'])
    assert.equal(saves(`${bad} 12:00`), false, `${bad}: no calendar has it`);
  for (let now = wednesday; now < wednesday + 7 * 86_400_000; now += 17 * 60_000)
    for (const repeat of ['hourly', 'daily', 'weekly'] as const)
      assert.ok(lastDue({ repeat, at: '23:59', weekday: '3' }, now) <= now, `${repeat} at ${now}`);
});

test('announcements: two cannot be saved with one name, and a save that has them still loads', () => {
  const twins = { messages: [RULES, { ...NEWS_ITEM, name: 'rules' }] };
  const checked = validate(ANNOUNCE_SHAPE.schema, twins);
  assert.deepEqual(checked.ok ? [] : checked.errors, [
    { path: 'messages[1].name', message: 'Another announcement has this name.' },
  ]);
  assert.equal((salvage(ANNOUNCE_SHAPE.schema, twins).messages as unknown[]).length, 2);
  assert.equal(validate(ANNOUNCE_SHAPE.schema, { messages: [RULES, NEWS_ITEM] }).ok, true);
});

test('announcements: words and embeds, the server filled in, and only the named mention allowed', () => {
  const snapshot = { guildId: GUILD, name: 'Harbour_Town', icon: 'ic0n' };
  const message = announcement(NEWS_ITEM, snapshot, Date.UTC(2026, 10, 18));
  assert.equal(message?.content, `<@&${ROLE_A}> Patch day`);
  assert.deepEqual(message?.allowed_mentions, { roles: [ROLE_A] });
  assert.deepEqual(titlesOf(message), ['v2', 'Fixes']);
  const icon = `https://cdn.discordapp.com/icons/${GUILD}/ic0n.png?size=256`;
  assert.deepEqual(message?.embeds[0]?.thumbnail, { url: icon });
  assert.deepEqual(message?.embeds[0]?.footer, { text: 'Harbour_Town' });
  assert.deepEqual(announcement({ ...NEWS_ITEM, ping: 'none' }, snapshot, 0)?.allowed_mentions, { parse: [] });
  const everyone = announcement({ ...NEWS_ITEM, ping: 'everyone' }, snapshot, 0);
  assert.deepEqual(everyone?.allowed_mentions, { parse: ['everyone'] });
  const alone = announcement({ ...NEWS_ITEM, ping: 'everyone', message: words('') }, snapshot, 0);
  assert.equal(alone, null, 'a mention alone says nothing');
  const cards = { content: '', embeds: (NEWS_ITEM.message as { embeds: unknown[] }).embeds };
  const carded = announcement({ ...NEWS_ITEM, ping: 'none', message: cards }, snapshot, 0);
  assert.equal(carded && 'content' in carded, false, 'embeds alone carry no empty words');
  assert.deepEqual(channelsOf(NEWS_ITEM), [TEXT_CHANNEL, NEWS], 'each channel once');
});

test('announcements: each falls due once in every channel it names, a stale one is skipped, a refusal is told', async () => {
  const bot = await standCommunity({ announce: { messages: [NEWS_ITEM] } }, [announceModule]);
  let reads = 0;
  const counting = { ...bot.context, snapshot: (guildId: string) => (reads++, bot.context.snapshot(guildId)) };
  bot.clock.now = Date.UTC(2026, 10, 18, 11, 0);
  await announceModule.minute?.(counting);
  assert.equal(reads, 0, 'nothing is built while nothing is due');
  bot.clock.now = Date.UTC(2026, 10, 18, 12, 5);
  await announceModule.minute?.(counting);
  await announceModule.minute?.(counting);
  assert.deepEqual([bot.posts(TEXT_CHANNEL).length, bot.posts(NEWS).length], [1, 1], 'sent once for the day, in each');
  assert.equal(reads, 1, 'built when due, and not again once sent');
  assert.deepEqual(titlesOf(bot.posts(NEWS)[0]), ['v2', 'Fixes']);
  bot.clock.now = Date.UTC(2026, 10, 19, 13, 0);
  await announceModule.minute?.(bot.context);
  assert.equal(bot.posts(TEXT_CHANNEL).length, 1, 'an hour late is skipped');
  const send = sendOf(bot);
  assert.deepEqual(await send('news', [NEWS_ITEM]), { ok: true, message: 'Sent in 2 channels.' });
  assert.equal((await send('none', [NEWS_ITEM])).ok, false);
  bot.world.closed.add(NEWS);
  const half = 'The bot posted in only 1 of 2 channels.';
  assert.deepEqual(await send('news', [NEWS_ITEM]), { ok: false, message: half });
  bot.world.closed.add(TEXT_CHANNEL);
  const none = { ok: false, message: 'The bot could not post in those channels.' };
  assert.deepEqual(await send('news', [NEWS_ITEM]), none);
  const quiet = { ok: false, message: 'It has nothing to say yet.' };
  assert.deepEqual(await send('news', [{ ...NEWS_ITEM, message: words('') }]), quiet);
  const nowhere = { ok: false, message: 'Choose its channels first.' };
  assert.deepEqual(await send('news', [{ ...NEWS_ITEM, channels: [] }]), nowhere);
});

test('announcements: set to edit, the second send changes the first post; a post deleted is posted afresh', async () => {
  const bot = await standCommunity({ announce: { messages: [EDITED] } }, [announceModule]);
  const send = sendOf(bot);
  assert.deepEqual(await send('rules', [EDITED]), { ok: true, message: 'Sent.' });
  const [first] = bot.posts(TEXT_CHANNEL);
  const changed = { ...EDITED, message: words('Rule one, and two') };
  assert.deepEqual(await send('rules', [changed]), { ok: true, message: 'Updated.' });
  assert.equal(bot.posts(TEXT_CHANNEL).length, 1, 'no second post');
  const edit = bot.world.edits.at(-1);
  const cleared = [edit?.id, edit?.content, edit?.components];
  assert.deepEqual(cleared, [first?.id, 'Rule one, and two', []], 'an edit clears what the message no longer has');
  bot.world.deleted.add(String(first?.id));
  assert.deepEqual(await send('rules', [EDITED]), { ok: true, message: 'Sent.' });
  assert.equal(bot.posts(TEXT_CHANNEL).length, 2);
  const kept = bot.database.raw.prepare('SELECT message_id FROM announce_posts').get() as { message_id: string };
  assert.equal(kept.message_id, bot.posts(TEXT_CHANNEL)[1]?.id, 'the new post is the one edited next');
  assert.deepEqual(await send('rules', [{ ...EDITED, mode: 'new' }]), { ok: true, message: 'Sent.' });
  assert.equal(bot.posts(TEXT_CHANNEL).length, 3, 'set to post, it posts');
});

test('announcements: link buttons are posted, in rows of five, and an edit brings in the ones added since', async () => {
  const link = (label: string) => ({ label, emoji: '', url: `https://example.com/${label}` });
  const labels = ['A', 'B', 'C', 'D', 'E', 'F'];
  const linked = (count: number): Announcement => ({
    ...EDITED,
    message: { ...words('Links'), buttons: labels.slice(0, count).map(link) },
  });
  const rowsOf = (post: Record<string, unknown> | undefined) =>
    ((post?.components ?? []) as { components: { label: string; url: string }[] }[]).map((row) =>
      row.components.map((button) => button.label),
    );
  const bot = await standCommunity({ announce: { messages: [linked(4)] } }, [announceModule]);
  const send = sendOf(bot);
  assert.deepEqual(await send('rules', [linked(4)]), { ok: true, message: 'Sent.' });
  assert.deepEqual(rowsOf(bot.posts(TEXT_CHANNEL)[0]), [['A', 'B', 'C', 'D']]);
  assert.deepEqual(await send('rules', [linked(6)]), { ok: true, message: 'Updated.' });
  assert.deepEqual(rowsOf(bot.world.edits.at(-1)), [['A', 'B', 'C', 'D', 'E'], ['F']], 'the sixth on a row of its own');
});

test('announcements: an edit refused by an outage posts no second copy; only a post that is gone is posted anew', async () => {
  const bot = await standCommunity({ announce: { messages: [EDITED] } }, [announceModule]);
  const send = sendOf(bot);
  await send('rules', [EDITED]);
  bot.world.editsDown = true;
  const none = { ok: false, message: 'The bot could not post in those channels.' };
  assert.deepEqual(await send('rules', [EDITED]), none);
  assert.equal(bot.posts(TEXT_CHANNEL).length, 1, 'no second copy while Discord is down');
  bot.world.editsDown = false;
  assert.deepEqual(await send('rules', [EDITED]), { ok: true, message: 'Updated.' });
});

test('announcements: a save forgets the posts of announcements renamed, no longer edited, or moved', async () => {
  const bot = await standCommunity({ announce: { messages: [EDITED] } }, [announceModule]);
  await sendOf(bot)('rules', [EDITED]);
  const id = String(bot.posts(TEXT_CHANNEL)[0]?.id);
  const rows = () =>
    (bot.database.raw.prepare('SELECT message_id FROM announce_posts').all() as Array<{ message_id: string }>).map(
      (row) => row.message_id,
    );
  assert.deepEqual(rows(), [id]);
  await announceModule.saved?.(bot.context, GUILD, { messages: [EDITED] }, true);
  assert.deepEqual(rows(), [id], 'kept while it still edits there');
  await announceModule.saved?.(bot.context, GUILD, { messages: [{ ...EDITED, mode: 'new' }] }, true);
  assert.deepEqual(rows(), [''], 'set to post, only when it went out is kept');
  await announceModule.saved?.(bot.context, GUILD, { messages: [{ ...EDITED, name: 'server-rules' }] }, true);
  assert.deepEqual(rows(), [''], "a rename forgets the old name's post, and not yet when it went out");
  bot.clock.now += LATE_MAX_MS + 60_000;
  await announceModule.saved?.(bot.context, GUILD, { messages: [{ ...EDITED, name: 'server-rules' }] }, true);
  assert.deepEqual(rows(), [], 'which counts for a quarter hour');
});

test('announcements: one renamed after it went out is not sent again for the same time; one added beside it is sent', async () => {
  const daily = { ...RULES, ping: 'everyone' as const, role: '' };
  const added = { ...daily, name: 'second', channels: [NEWS] };
  const bot = await standEngagement({ announce: { messages: [daily, added] } }, [announceModule]);
  const minuteWith = async (messages: Announcement[], day: number, past: number) => {
    bot.database.raw
      .prepare("UPDATE guild_config SET config = json_set(config, '$.messages', json(?)) WHERE module = 'announce'")
      .run(JSON.stringify(messages));
    bot.dispatcher.forget(GUILD, 'announce');
    await announceModule.saved?.(bot.context, GUILD, { messages }, true);
    bot.clock.now = Date.UTC(2026, 10, day, 12, past);
    await announceModule.minute?.(bot.context);
  };
  const counts = () => [bot.world.posts(TEXT_CHANNEL).length, bot.world.posts(NEWS).length];
  await minuteWith([daily], 18, 0);
  assert.deepEqual(counts(), [1, 0]);
  await minuteWith([daily, added], 18, 3);
  assert.deepEqual(counts(), [1, 1], 'one added after its time still goes out within the quarter hour');
  await minuteWith([{ ...daily, name: 'renamed' }, added], 18, 5);
  assert.deepEqual(counts(), [1, 1], 'no second ping to everyone for the same noon');
  await minuteWith([{ ...daily, name: 'renamed' }, added], 19, 0);
  assert.deepEqual(counts(), [2, 2], 'the next day both go out');
  await minuteWith([daily, added], 19, 5);
  assert.deepEqual(counts(), [2, 2], 'nor one for a rename back to its first name');
});

test("announcements: one saved for another server's channel is never sent; the bot reads back only its own", async () => {
  const theirs = '800000000000000031';
  const item = { ...RULES, ping: 'everyone' as const, repeat: 'hourly' as const, at: '12:05' };
  const bot = await standCommunity({ announce: { messages: [item] } }, [announceModule]);
  // written straight into the store, as a save could have before the panel refused another server's channel
  bot.database.raw
    .prepare(
      "UPDATE guild_config SET config = json_set(config, '$.messages[0].channels[0]', ?) WHERE module = 'announce'",
    )
    .run(theirs);
  bot.dispatcher.forget(GUILD, 'announce');
  bot.clock.now = Date.UTC(2026, 10, 18, 12, 6);
  await announceModule.minute?.(bot.context);
  assert.equal(bot.posts(theirs).length, 0);
  const read = (await bot.settingsOf('announce')).messages as Announcement[];
  assert.deepEqual(read[0]?.channels, []);
});

test('announcements: one due while Discord is down goes out once it answers, and once to each channel', async () => {
  const plain = { ...NEWS_ITEM, ping: 'none' as const, role: '' };
  const items = [plain, { ...plain, name: 'edited', channels: [TEXT_CHANNEL], mode: 'edit' as const }];
  const bot = await standEngagement({ announce: { messages: items } }, [announceModule]);
  const minute = async (past: number) => {
    bot.clock.now = Date.UTC(2026, 10, 18, 12, past);
    await announceModule.minute?.(bot.context);
  };
  const counts = () => [bot.world.posts(TEXT_CHANNEL).length, bot.world.posts(NEWS).length];
  const back = bot.world.outage();
  await minute(0);
  await minute(1);
  back();
  // one channel alone does not answer: the other is told now, and not again when this one is
  bot.world.state.extra.push(['POST', new RegExp(`/channels/${NEWS}/`), () => new Response(null, { status: 503 })]);
  await minute(2);
  await minute(3);
  assert.deepEqual(counts(), [2, 0]);
  back();
  for (let past = 4; past < 20; past++) await minute(past);
  assert.deepEqual(counts(), [2, 1]);
  bot.clock.now = Date.UTC(2026, 10, 19, 12, 0);
  await announceModule.minute?.(bot.context);
  assert.deepEqual(counts(), [3, 2], 'the next day it goes out to each, the edited one in place');
});

test('announcements: a save while one channel is still tried does not send it again where it went out', async () => {
  for (const [before, after, name] of [
    ['new', 'new', 'news'],
    ['edit', 'new', 'news'],
    ['new', 'edit', 'news'],
    ['new', 'new', 'renamed'],
    ['edit', 'edit', 'renamed'],
  ] as const) {
    const item = { ...NEWS_ITEM, ping: 'none' as const, role: '', mode: before };
    const bot = await standEngagement({ announce: { messages: [item] } }, [announceModule]);
    bot.world.state.extra.push(['POST', new RegExp(`/channels/${NEWS}/`), () => new Response(null, { status: 503 })]);
    bot.clock.now = Date.UTC(2026, 10, 18, 12, 0);
    await announceModule.minute?.(bot.context);
    const messages = [{ ...item, mode: after, name }];
    bot.database.raw
      .prepare("UPDATE guild_config SET config = json_set(config, '$.messages', json(?)) WHERE module = 'announce'")
      .run(JSON.stringify(messages));
    bot.dispatcher.forget(GUILD, 'announce');
    await announceModule.saved?.(bot.context, GUILD, { messages }, true);
    bot.world.state.extra.length = 0;
    // Discord holds a nonce for a few minutes only
    for (const post of bot.world.posts(TEXT_CHANNEL)) delete post.nonce;
    bot.clock.now += 10 * 60_000;
    await announceModule.minute?.(bot.context);
    const posts = [bot.world.posts(TEXT_CHANNEL).length, bot.world.posts(NEWS).length];
    assert.deepEqual(posts, [1, 1], `from ${before} to ${after}, saved as ${name}`);
  }
});

test('announcements: a post Discord took without an answer is not made twice', async () => {
  const item = { ...NEWS_ITEM, ping: 'none' as const, role: '', channels: [NEWS] };
  const bot = await standEngagement({ announce: { messages: [item] } }, [announceModule]);
  const back = bot.world.outage(true);
  bot.clock.now = Date.UTC(2026, 10, 18, 12, 0);
  await announceModule.minute?.(bot.context);
  back();
  bot.clock.now += 60_000;
  await announceModule.minute?.(bot.context);
  assert.equal(bot.world.posts(NEWS).length, 1);
});

test('announcements: one edited in place on its second day, saved while the other channel is tried, is not posted again', async () => {
  for (const [after, name] of [
    ['edit', 'renamed'],
    ['new', 'news'],
  ] as const) {
    const item = { ...NEWS_ITEM, ping: 'none' as const, role: '', mode: 'edit' as const };
    const bot = await standEngagement({ announce: { messages: [item] } }, [announceModule]);
    bot.clock.now = Date.UTC(2026, 10, 18, 12, 0);
    await announceModule.minute?.(bot.context);
    bot.world.state.extra.push([
      'PATCH',
      /^\/channels\/900000000000000034\//,
      () => new Response(null, { status: 503 }),
    ]);
    bot.clock.now = Date.UTC(2026, 10, 19, 12, 0);
    await announceModule.minute?.(bot.context);
    const messages = [{ ...item, mode: after, name }];
    bot.database.raw
      .prepare("UPDATE guild_config SET config = json_set(config, '$.messages', json(?)) WHERE module = 'announce'")
      .run(JSON.stringify(messages));
    bot.dispatcher.forget(GUILD, 'announce');
    await announceModule.saved?.(bot.context, GUILD, { messages }, true);
    bot.world.state.extra.length = 0;
    bot.clock.now += 60_000;
    await announceModule.minute?.(bot.context);
    const posts = [bot.world.posts(TEXT_CHANNEL).length, bot.world.posts(NEWS).length];
    assert.deepEqual(posts, [1, 2], `to ${after}, saved as ${name}`);
  }
});
