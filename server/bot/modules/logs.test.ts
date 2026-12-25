import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GUILD, LOG_CHANNEL, MOD, MOD_ROLE, TARGET, TEXT_CHANNEL } from '../botForTests.ts';
import { createDispatcher } from '../dispatch.ts';
import type { Settings } from '../law/settings.ts';
import { moduleHandlers, registryOf } from '../registry.ts';
import { type Fetch, createRest } from '../rest.ts';
import { WAITING_MAX } from './logs.ts';
import type { EventData } from './module.ts';
import { moderate } from './moderationCases.ts';
import { ALERTS, SAFETY, standSafetyGateway } from './safetyForTests.ts';

const author = (id: string) => ({ id, username: `user${id.slice(-2)}` });
const message = (id: string, content: string, extra: Settings = {}) => ({
  id,
  guild_id: GUILD,
  channel_id: TEXT_CHANNEL,
  author: author(TARGET),
  member: { roles: [] },
  content,
  attachments: [],
  ...extra,
});
type Card = { title: string; description: string; fields?: { name: string; value: string }[] };
const cardsIn = (bot: Awaited<ReturnType<typeof standSafetyGateway>>, channel: string) =>
  bot.discord.postsTo(channel).map((post) => (post.embeds as Card[])[0]);

test('logs: an edit shows the words before and after; a deletion shows the words and files the message had', async () => {
  const bot = await standSafetyGateway({ logs: { messageChannel: LOG_CHANNEL } });
  const first = message('100000000000000001', 'first words', { attachments: [{ url: 'https://cdn.example/x.png' }] });
  await bot.send('MESSAGE_CREATE', first);
  const edit = { id: '100000000000000001', guild_id: GUILD, channel_id: TEXT_CHANNEL, author: author(TARGET) };
  await bot.send('MESSAGE_UPDATE', { ...edit, content: 'second words' });
  const [edited] = cardsIn(bot, LOG_CHANNEL);
  assert.equal(edited?.title, 'Message edited');
  assert.deepEqual(
    edited?.fields?.map((field) => field.value),
    ['first words', 'second words'],
  );
  await bot.send('MESSAGE_DELETE', { id: '100000000000000001', guild_id: GUILD, channel_id: TEXT_CHANNEL });
  const gone = cardsIn(bot, LOG_CHANNEL)[1];
  assert.equal(gone?.title, 'Message deleted');
  assert.deepEqual(
    gone?.fields?.map((field) => field.value),
    ['second words', 'https://cdn.example/x.png'],
  );
  assert.equal(bot.cache.getMessage('100000000000000001'), null, 'a deleted message leaves the cache');
  await bot.send('MESSAGE_DELETE', { id: '100000000000000009', guild_id: GUILD, channel_id: TEXT_CHANNEL });
  assert.match(cardsIn(bot, LOG_CHANNEL)[2]?.description ?? '', /did not see this message/);
});

test('logs: words are kept only where logs are on, and an ignored channel is never logged', async () => {
  const off = await standSafetyGateway({});
  await off.send('MESSAGE_CREATE', message('100000000000000001', 'private'));
  assert.equal(off.cache.getMessage('100000000000000001'), null);
  const bot = await standSafetyGateway({ logs: { messageChannel: LOG_CHANNEL, ignoreChannels: [TEXT_CHANNEL] } });
  await bot.send('MESSAGE_CREATE', message('100000000000000001', 'a'));
  const where = { id: '100000000000000001', guild_id: GUILD, channel_id: TEXT_CHANNEL };
  await bot.send('MESSAGE_UPDATE', { ...where, content: 'b', author: author(TARGET) });
  await bot.send('MESSAGE_DELETE', where);
  await bot.send('MESSAGE_DELETE_BULK', { ids: [where.id], guild_id: GUILD, channel_id: TEXT_CHANNEL });
  assert.deepEqual(bot.discord.postsTo(LOG_CHANNEL), []);
});

test('logs: a bulk deletion lists the words the bot saw', async () => {
  const bot = await standSafetyGateway({ logs: { messageChannel: LOG_CHANNEL } });
  await bot.send('MESSAGE_CREATE', message('100000000000000001', 'one'));
  await bot.send('MESSAGE_CREATE', message('100000000000000002', 'two'));
  const ids = ['100000000000000001', '100000000000000002', '100000000000000003'];
  await bot.send('MESSAGE_DELETE_BULK', { ids, guild_id: GUILD, channel_id: TEXT_CHANNEL });
  const [card] = cardsIn(bot, LOG_CHANNEL);
  assert.equal(card?.title, '3 messages deleted at once');
  assert.match(card?.description ?? '', /\*\*user12\*\*: one\n\*\*user12\*\*: two/);
});

test('logs: joins with account age, role and nickname changes, leaves with roles, and voice moves', async () => {
  const bot = await standSafetyGateway({ logs: { memberChannel: LOG_CHANNEL, voiceChannel: ALERTS } });
  await bot.send('GUILD_MEMBER_ADD', { guild_id: GUILD, user: author(TARGET), roles: [] });
  assert.equal(cardsIn(bot, LOG_CHANNEL)[0]?.title, 'Member joined');
  assert.equal(cardsIn(bot, LOG_CHANNEL)[0]?.fields?.[0]?.name, 'Account age');
  await bot.send('GUILD_MEMBER_UPDATE', { guild_id: GUILD, user: author(TARGET), roles: [MOD_ROLE], nick: 'Newname' });
  assert.deepEqual(
    cardsIn(bot, LOG_CHANNEL)[1]?.fields?.map((field) => field.name),
    ['Nickname', 'Roles given'],
  );
  await bot.send('GUILD_MEMBER_REMOVE', { guild_id: GUILD, user: author(TARGET) });
  assert.equal(cardsIn(bot, LOG_CHANNEL)[2]?.fields?.[0]?.value, `<@&${MOD_ROLE}>`);
  const voice = (channel: string | null) =>
    bot.send('VOICE_STATE_UPDATE', {
      guild_id: GUILD,
      user_id: TARGET,
      channel_id: channel,
      member: { user: author(TARGET) },
    });
  await voice('900000000000000060');
  await voice('900000000000000061');
  await voice(null);
  assert.deepEqual(
    cardsIn(bot, ALERTS).map((card) => card?.description.replace(/user12 \(\d+\) /, '')),
    [
      'joined <#900000000000000060>.',
      'moved from <#900000000000000060> to <#900000000000000061>.',
      'left <#900000000000000061>.',
    ],
  );
});

test('logs: bans, channels and roles made or deleted go to the server channel', async () => {
  const bot = await standSafetyGateway({ logs: { serverChannel: LOG_CHANNEL } });
  await bot.send('GUILD_BAN_ADD', { guild_id: GUILD, user: author(TARGET) });
  await bot.send('GUILD_BAN_REMOVE', { guild_id: GUILD, user: author(TARGET) });
  await bot.send('CHANNEL_CREATE', { guild_id: GUILD, id: '900000000000000070', name: 'new-room', type: 0 });
  await bot.send('CHANNEL_DELETE', { guild_id: GUILD, id: '900000000000000070', name: 'new-room', type: 0 });
  const role = { id: '900000000000000071', name: 'Crew', color: 0, position: 1, permissions: '0' };
  await bot.send('GUILD_ROLE_CREATE', { guild_id: GUILD, role });
  await bot.send('GUILD_ROLE_DELETE', { guild_id: GUILD, role_id: role.id });
  assert.deepEqual(
    cardsIn(bot, LOG_CHANNEL).map((card) => card?.title),
    ['Member banned', 'Member unbanned', 'Channel made', 'Channel deleted', 'Role made', 'Role deleted'],
  );
});

test('logs: a ban or an unban the bot made is a case in the mod log, and not told again in the server log', async () => {
  const bot = await standSafetyGateway({ logs: { serverChannel: ALERTS }, moderation: { logChannel: LOG_CHANNEL } });
  const config = (await bot.context.config(GUILD, 'moderation'))?.config ?? {};
  const mod = { id: MOD, name: 'user10' };
  const act = { guildId: GUILD, user: { id: TARGET, name: 'user12' }, mod, reason: '', config };
  const word = (type: string) => bot.send(type, { guild_id: GUILD, user: author(TARGET) });
  await moderate(bot.context, { ...act, action: 'ban' });
  await word('GUILD_BAN_ADD');
  await moderate(bot.context, { ...act, action: 'unban' });
  await word('GUILD_BAN_REMOVE');
  assert.equal(cardsIn(bot, LOG_CHANNEL).length, 2);
  assert.deepEqual(cardsIn(bot, ALERTS), []);
  await word('GUILD_BAN_ADD');
  await word('GUILD_BAN_REMOVE');
  const titles = cardsIn(bot, ALERTS).map((card) => card?.title);
  assert.deepEqual(titles, ['Member banned', 'Member unbanned'], 'the same by hand is told');
});

test('logs: a ban Discord will not say it made is told by its word of it, in the one log or the other', async () => {
  const [BAN, VOID] = [/\/bans\/\d+$/, () => Response.json({ message: 'gateway timeout' }, { status: 504 })];
  const toldOf = async (word: 'late' | 'early') => {
    const bot = await standSafetyGateway({ logs: { serverChannel: ALERTS }, moderation: { logChannel: LOG_CHANNEL } });
    const banned = () => bot.send('GUILD_BAN_ADD', { guild_id: GUILD, user: author(TARGET) });
    const put = async () => (word === 'early' && (await banned()), VOID());
    bot.discord.state.extra = [
      ['PUT', BAN, put],
      ['GET', BAN, VOID],
    ];
    const act = { guildId: GUILD, user: { id: TARGET, name: 'user12' }, mod: { id: MOD, name: 'user10' }, reason: '' };
    const done = await moderate(bot.context, { ...act, action: 'ban', config: { logChannel: LOG_CHANNEL } });
    if (word === 'late') await banned();
    return { ok: done.ok, cases: cardsIn(bot, LOG_CHANNEL).length, server: cardsIn(bot, ALERTS).length };
  };
  assert.deepEqual(await toldOf('late'), { ok: false, cases: 0, server: 1 }, 'with no case, as one made by hand');
  assert.deepEqual(await toldOf('early'), { ok: true, cases: 1, server: 0 }, 'the word is answer enough for a case');
});

test("logs: with bots left out, their messages' deletions are not logged, alone or among others", async () => {
  const bot = await standSafetyGateway({ logs: { messageChannel: LOG_CHANNEL, ignoreBots: true } });
  const robot = { author: { ...author('900000000000000150'), bot: true } };
  await bot.send('MESSAGE_CREATE', message('100000000000000001', 'beep', robot));
  await bot.send('MESSAGE_CREATE', message('100000000000000002', 'boop', robot));
  await bot.send('MESSAGE_CREATE', message('100000000000000003', 'words'));
  const where = { guild_id: GUILD, channel_id: TEXT_CHANNEL };
  await bot.send('MESSAGE_DELETE', { id: '100000000000000001', ...where });
  assert.deepEqual(cardsIn(bot, LOG_CHANNEL), []);
  await bot.send('MESSAGE_DELETE_BULK', { ids: ['100000000000000002', '100000000000000003'], ...where });
  const [card] = cardsIn(bot, LOG_CHANNEL);
  assert.equal(card?.title, '1 message deleted');
  assert.doesNotMatch(card?.description ?? '', /boop/);
});

/** The rig with every post to the log channel held until `pass` lets that many go, or `settle` all: the events reach
 *  `dispatch`, as the Gateway's queue hands them over, and `posted` holds the words of each line sent, in order. */
async function slowLogs(settings: Record<string, Settings>) {
  const bot = await standSafetyGateway(settings);
  let passed = 0;
  let release = () => {};
  const posted: string[] = [];
  const slow: Fetch = async (url, init) => {
    if (url.endsWith(`/channels/${LOG_CHANNEL}/messages`) && typeof init?.body === 'string') {
      posted.push((JSON.parse(init.body) as { embeds: Card[] }).embeds[0]?.description ?? '');
      const place = posted.length;
      while (place > passed) await new Promise<void>((resolve) => (release = resolve));
    }
    return bot.discord.fetch(url, init);
  };
  const later: Promise<unknown>[] = [];
  const rest = createRest({ token: 'bot-token-for-tests', fetch: slow });
  const context = { ...bot.context, rest, later: (work: Promise<unknown>) => void later.push(work) };
  const dispatcher = createDispatcher({ database: bot.database, now: () => bot.clock.now, cache: bot.cache });
  dispatcher.use(moduleHandlers(context, registryOf(SAFETY)));
  const pass = async (count: number) => {
    passed += count;
    release();
    while (posted.length <= passed) await new Promise((resolve) => setImmediate(resolve));
  };
  const settle = () => ((passed = Infinity), release(), Promise.all(later.splice(0)));
  const dispatch = (type: string, data: EventData) => dispatcher.dispatch(type, data);
  return { ...bot, rest, dispatch, posted, pass, settle };
}

test('logs: a line still on its way holds up no event after it, and lines go out in the order things happened', async () => {
  const bot = await slowLogs({ logs: { memberChannel: LOG_CHANNEL }, automod: { links: 'delete' } });
  const people = ['900000000000000151', '900000000000000152', '900000000000000153'];
  for (const id of people) await bot.dispatch('GUILD_MEMBER_REMOVE', { guild_id: GUILD, user: author(id) });
  await bot.dispatch('MESSAGE_CREATE', message('100000000000000001', 'https://evil.example/x'));
  assert.deepEqual(bot.discord.state.deleted, ['100000000000000001'], 'auto-mod does not wait for the log');
  assert.equal(bot.posted.length, 1, 'one line at a time');
  await bot.settle();
  assert.deepEqual(
    bot.posted,
    people.map((id) => `user${id.slice(-2)} (${id})`),
  );
});

test('logs: past the most lines that may wait, one line says how many were left out, and the log goes on', async () => {
  const bot = await slowLogs({ logs: { voiceChannel: LOG_CHANNEL } });
  const joined = (i: number) => `<@9100000000000${1000 + i}> joined <#${ALERTS}>.`;
  let next = 0;
  const join = async (count: number) => {
    for (const until = next + count; next < until; next++)
      await bot.dispatch('VOICE_STATE_UPDATE', {
        guild_id: GUILD,
        user_id: `9100000000000${1000 + next}`,
        channel_id: ALERTS,
      });
  };
  await join(WAITING_MAX + 8);
  await bot.pass(WAITING_MAX);
  assert.deepEqual(bot.posted.slice(-2), [joined(WAITING_MAX - 1), 'Left out: 8.']);
  // filled again while that line is still on its way: the next ones left out are told of too
  await join(WAITING_MAX - 1 + 3);
  await bot.settle();
  assert.deepEqual(bot.posted.slice(-2), [joined(2 * WAITING_MAX + 6), 'Left out: 3.']);
  await join(1);
  await bot.settle();
  assert.equal(bot.posted.at(-1), joined(next - 1));
});

test('logs: a line that fails on its way takes none of those after it', async () => {
  const bot = await slowLogs({ logs: { memberChannel: LOG_CHANNEL } });
  const post = bot.rest.post.bind(bot.rest);
  bot.rest.post = () => ((bot.rest.post = post), Promise.reject(new Error('gone wrong')));
  const people = ['900000000000000151', '900000000000000152', '900000000000000153'];
  for (const id of people) await bot.dispatch('GUILD_MEMBER_REMOVE', { guild_id: GUILD, user: author(id) });
  await assert.rejects(bot.settle(), /gone wrong/, 'the Gateway is told of it, and logs it');
  await bot.dispatch('GUILD_MEMBER_REMOVE', { guild_id: GUILD, user: author(TARGET) });
  await bot.settle();
  assert.deepEqual(
    bot.posted,
    [...people.slice(1), TARGET].map((id) => `user${id.slice(-2)} (${id})`),
  );
});

test('logs: in raid mode joins and leaves are not logged one by one', async () => {
  const bot = await standSafetyGateway({ logs: { memberChannel: LOG_CHANNEL } });
  await bot.database
    .prepare('INSERT INTO raid_mode (guild_id, started_at, until_s, prior_level) VALUES (?, 1, 9999999999, -1)')
    .bind(GUILD)
    .run();
  await bot.send('GUILD_MEMBER_ADD', { guild_id: GUILD, user: author(TARGET), roles: [] });
  await bot.send('GUILD_MEMBER_REMOVE', { guild_id: GUILD, user: author(TARGET) });
  assert.equal(cardsIn(bot, LOG_CHANNEL).length, 0);
});
