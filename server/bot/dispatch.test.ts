import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  GUILD,
  LOG_CHANNEL,
  MOD_ROLE,
  OWNER,
  TARGET,
  TEXT_CHANNEL,
  freshDatabase,
  guildCreate,
  standGateway,
} from './botForTests.ts';
import { createCache } from './cache.ts';
import { fakeSql } from './discordForTests.ts';
import { createDispatcher } from './dispatch.ts';
import { moduleOf } from './law/modules.ts';
import { validate } from './law/settings.ts';
import type { EventData, ServerModule } from './modules/module.ts';
import { type Db, writeConfig } from './store.ts';

const author = { id: TARGET, username: 'user12' };
const message = (id: string, content: string, extra: EventData = {}): EventData => ({
  id,
  guild_id: GUILD,
  channel_id: TEXT_CHANNEL,
  author,
  content,
  attachments: [],
  ...extra,
});
const stored = (held: ReturnType<typeof freshDatabase>) =>
  held.raw.prepare('SELECT * FROM guild_snapshot').get() as Record<string, string | number>;

test('dispatch: the snapshot follows roles, channels, members and the bot leaving', async () => {
  const database = freshDatabase();
  const dispatcher = createDispatcher({ database, now: Date.now });
  await dispatcher.dispatch('GUILD_CREATE', guildCreate());
  await dispatcher.dispatch('GUILD_ROLE_CREATE', { guild_id: GUILD, role: { id: '900000000000000040', name: 'New' } });
  await dispatcher.dispatch('CHANNEL_CREATE', { guild_id: GUILD, id: '900000000000000041', name: 'news', type: 5 });
  await dispatcher.dispatch('CHANNEL_CREATE', {
    guild_id: GUILD,
    id: '900000000000000042',
    name: 'a thread',
    type: 11,
  });
  await dispatcher.dispatch('GUILD_MEMBER_ADD', { guild_id: GUILD, user: { id: '5' } });
  await dispatcher.flush();
  await dispatcher.dispatch('GUILD_DELETE', { id: GUILD, unavailable: true });
  // a fresh object, as after an eviction, reads the stored copy as its base
  const fresh = createDispatcher({ database, now: Date.now });
  await fresh.dispatch('GUILD_ROLE_DELETE', { guild_id: GUILD, role_id: MOD_ROLE });
  const row = stored(database);
  const names = (list: unknown) =>
    (JSON.parse(String(list)) as Array<{ name: string }>).map((each) => each.name).sort();
  assert.deepEqual(names(row.roles), ['@everyone', 'New']);
  assert.deepEqual(names(row.channels), ['general', 'mod-log', 'news'], 'threads are never kept');
  assert.equal(row.member_count, 4);
  assert.equal(row.present, 1, 'an outage is not the bot leaving');
  await fresh.dispatch('GUILD_DELETE', { id: GUILD });
  assert.equal(stored(database).present, 0);
});

test('dispatch: READY names every server the bot is in, so one it left while the Gateway was down reads as gone', async () => {
  const database = freshDatabase();
  const dispatcher = createDispatcher({ database, now: Date.now });
  const left = '900000000000000050';
  const leftLater = '900000000000000051';
  for (const [id, name] of [
    [GUILD, 'Harbour'],
    [left, 'Left'],
    [leftLater, 'Left later'],
  ])
    await dispatcher.dispatch('GUILD_CREATE', guildCreate({ id, name }));
  const readyIn = (ids: string[]) => ({ guilds: ids.map((id) => ({ id, unavailable: true })) });
  const presence = () =>
    Object.fromEntries(
      (
        database.raw.prepare('SELECT guild_id, present FROM guild_snapshot').all() as Array<Record<string, unknown>>
      ).map((row) => [String(row.guild_id), row.present]),
    );
  // the same object after a stop and a start, its copies still in memory
  await dispatcher.dispatch('READY', readyIn([GUILD, leftLater]));
  assert.deepEqual(presence(), { [GUILD]: 1, [left]: 0, [leftLater]: 1 });
  assert.equal((await dispatcher.snapshot(left))?.present, false, 'the copy in memory reads as gone too');
  // a fresh object, as after an eviction, knows only the stored copies
  const fresh = createDispatcher({ database, now: Date.now });
  await fresh.dispatch('READY', readyIn([GUILD]));
  assert.deepEqual(presence(), { [GUILD]: 1, [left]: 0, [leftLater]: 0 });
  await fresh.dispatch('READY', {});
  assert.deepEqual(presence(), { [GUILD]: 1, [left]: 0, [leftLater]: 0 }, 'a READY with no list changes nothing');
});

test("dispatch: a join or a leave moves the count in memory, written at most once a minute and by the alarm's flush", async () => {
  const database = freshDatabase();
  const clock = { now: Date.now() };
  const dispatcher = createDispatcher({ database, now: () => clock.now });
  await dispatcher.dispatch('GUILD_CREATE', guildCreate());
  for (let i = 0; i < 5; i++)
    await dispatcher.dispatch('GUILD_MEMBER_ADD', { guild_id: GUILD, user: { id: String(100 + i) } });
  assert.equal(stored(database).member_count, 3, 'five joins within the minute wrote nothing');
  assert.equal((await dispatcher.snapshot(GUILD))?.memberCount, 8, 'the count in memory is current');
  await dispatcher.flush();
  assert.equal(stored(database).member_count, 8);
  clock.now += 61_000;
  await dispatcher.dispatch('GUILD_MEMBER_REMOVE', { guild_id: GUILD, user: { id: '100' } });
  assert.equal(stored(database).member_count, 7, 'a minute on, the next change is written at once');
});

test('dispatch: a snapshot whose write fails is written by the next flush, and holds up nothing else', async () => {
  const database = freshDatabase();
  const away = new Set<string>();
  const failing: Db = {
    prepare(sql) {
      const statement = database.prepare(sql);
      if (!sql.includes('INSERT INTO guild_snapshot')) return statement;
      const bind = (id: unknown, ...rest: unknown[]) =>
        away.has(String(id))
          ? { ...statement, run: () => Promise.reject(new Error('away')) }
          : statement.bind(id, ...rest);
      return { ...statement, bind };
    },
  };
  const cache = createCache(fakeSql());
  const lines: string[] = [];
  const dispatcher = createDispatcher({ database: failing, now: Date.now, cache, log: (line) => lines.push(line) });
  const other = '900000000000000051';
  cache.putVoice(GUILD, 'ghost', TEXT_CHANNEL, 1);
  for (const id of [GUILD, other]) away.add(id);
  const seat = { user_id: TARGET, channel_id: TEXT_CHANNEL };
  await dispatcher.dispatch('GUILD_CREATE', guildCreate({ voice_states: [seat] }));
  await dispatcher.dispatch('GUILD_CREATE', guildCreate({ id: other, name: 'Cove' }));
  assert.deepEqual(
    cache.inVoice(GUILD).map((held) => held.userId),
    [TARGET],
    'the voice seats are taken all the same',
  );
  const names = () =>
    (database.raw.prepare('SELECT name FROM guild_snapshot ORDER BY name').all() as { name: string }[]).map(
      (row) => row.name,
    );
  away.delete(other);
  await dispatcher.flush();
  assert.deepEqual(names(), ['Cove'], 'one that still fails stops no other');
  away.clear();
  await dispatcher.flush();
  assert.deepEqual(names(), ['Cove', 'Harbour']);
  assert.equal(lines.length, 3, 'each failed write is logged once');
});

test("dispatch: a module's settings are read against the snapshot in memory, and again once its channels move", async () => {
  const database = freshDatabase();
  let snapshotReads = 0;
  let reads = 0;
  const counting: Db = {
    prepare(sql) {
      if (sql.startsWith('SELECT')) reads++;
      if (/SELECT .* FROM guild_snapshot/.test(sql)) snapshotReads++;
      return database.prepare(sql);
    },
  };
  const dispatcher = createDispatcher({ database: counting, now: Date.now });
  const news = '900000000000000041';
  const emoji = '900000000000000077';
  const keep = async (moduleId: string, config: Record<string, unknown>) => {
    const checked = validate(moduleOf(moduleId)?.schema ?? {}, config);
    assert.ok(checked.ok);
    const write = { guildId: GUILD, moduleId, config: checked.value, enabled: true, rev: 0, by: OWNER, nowS: 1 };
    await writeConfig(database, write);
  };
  // saved with a channel and an emoji the Gateway has yet to hear of, as a layout being built saves them
  await keep('logs', { messageChannel: news, voiceChannel: LOG_CHANNEL });
  const buttons = [{ label: 'Play', emoji: `<:star:${emoji}>`, url: 'https://stargrim.com/' }];
  await keep('welcome', { joinMessage: { content: 'Hi', embeds: [], buttons } });
  await keep('automod', { links: 'delete' });
  await keep('levels', {});
  await dispatcher.dispatch('GUILD_CREATE', guildCreate());
  const read = async (moduleId: string) => (await dispatcher.config(GUILD, moduleId))?.config ?? {};
  for (const moduleId of ['logs', 'welcome', 'automod', 'levels']) await read(moduleId);
  assert.equal(snapshotReads, 0);
  assert.deepEqual([(await read('logs')).messageChannel, (await read('logs')).voiceChannel], ['', LOG_CHANNEL]);
  const channel = { guild_id: GUILD, id: news, name: 'news', type: 0 };
  await dispatcher.dispatch('CHANNEL_CREATE', channel);
  assert.equal((await read('logs')).messageChannel, news, 'its channel heard of, the setting is whole');
  const before = reads;
  await dispatcher.dispatch('CHANNEL_UPDATE', { ...channel, name: 'news-12', position: 4 });
  assert.equal((await read('logs')).messageChannel, news);
  assert.equal(reads, before, 'a channel renamed or moved changes no setting, so none is read again');
  await dispatcher.dispatch('CHANNEL_DELETE', channel);
  assert.equal((await read('logs')).messageChannel, '');
  await dispatcher.dispatch('GUILD_CREATE', guildCreate({ channels: [channel] }));
  assert.equal((await read('logs')).messageChannel, news);
  const shown = async () =>
    ((await read('welcome')).joinMessage as { buttons: { emoji: string }[] }).buttons.map((button) => button.emoji);
  assert.deepEqual(await shown(), ['']);
  await dispatcher.dispatch('GUILD_EMOJIS_UPDATE', { guild_id: GUILD, emojis: [{ id: emoji, name: 'star' }] });
  assert.deepEqual(await shown(), [`<:star:${emoji}>`]);
  await dispatcher.dispatch('GUILD_UPDATE', { id: GUILD, name: 'Harbour', emojis: [] });
  assert.deepEqual(await shown(), ['']);
});

test("dispatch: the server's own emoji come with GUILD_CREATE, follow its updates, and only usable ones are kept", async () => {
  const database = freshDatabase();
  const dispatcher = createDispatcher({ database, now: Date.now });
  const emojis = [
    { id: '900000000000000077', name: 'star', animated: false },
    { id: '900000000000000078', name: 'gone', available: false },
    { name: '😀' },
  ];
  await dispatcher.dispatch('GUILD_CREATE', guildCreate({ emojis }));
  const emojiOf = async () => (await dispatcher.snapshot(GUILD))?.emojis;
  assert.deepEqual(await emojiOf(), [{ id: '900000000000000077', name: 'star', animated: false }]);
  await dispatcher.dispatch('GUILD_EMOJIS_UPDATE', {
    guild_id: GUILD,
    emojis: [{ id: '900000000000000079', name: 'spin', animated: true }],
  });
  assert.deepEqual(await emojiOf(), [{ id: '900000000000000079', name: 'spin', animated: true }]);
  await dispatcher.dispatch('GUILD_UPDATE', {
    id: GUILD,
    name: 'Harbour',
    emojis: [{ id: '900000000000000080', name: 'new' }],
  });
  assert.deepEqual(
    (await emojiOf())?.map((emoji) => emoji.id),
    ['900000000000000080'],
    'a server update carries them',
  );
});

test("dispatch: a message's words are kept only where logs are on, and an edit or a deletion carries what it was", async () => {
  const off = await standGateway({});
  await off.send('MESSAGE_CREATE', message('100000000000000001', 'private'));
  assert.equal(off.cache.getMessage('100000000000000001'), null, 'chat is not stored where no one asked for it');
  const seen: EventData[] = [];
  const watcher: ServerModule = {
    id: 'logs',
    events: {
      MESSAGE_UPDATE: (_context, data) => Promise.resolve(void seen.push(data)),
      MESSAGE_DELETE: (_context, data) => Promise.resolve(void seen.push(data)),
    },
  };
  const bot = await standGateway({ logs: { messageChannel: LOG_CHANNEL } }, [watcher]);
  await bot.send(
    'MESSAGE_CREATE',
    message('100000000000000001', 'first words', { attachments: [{ url: 'https://cdn/x.png' }] }),
  );
  await bot.send('MESSAGE_UPDATE', { id: '100000000000000001', guild_id: GUILD, content: 'second words' });
  assert.equal((seen[0]?.previous as { content: string }).content, 'first words', 'the edit carries the words before');
  await bot.send('MESSAGE_DELETE', { id: '100000000000000001', guild_id: GUILD });
  assert.deepEqual(seen[1]?.previous, {
    id: '100000000000000001',
    guildId: GUILD,
    channelId: TEXT_CHANNEL,
    authorId: TARGET,
    author: 'user12',
    bot: false,
    content: 'second words',
    files: ['https://cdn/x.png'],
    at: bot.clock.now,
  });
  assert.equal(bot.cache.getMessage('100000000000000001'), null, 'a deleted message leaves the cache');
  await bot.send('MESSAGE_DELETE', { id: '100000000000000009', guild_id: GUILD });
  assert.equal(seen[2]?.previous, null, 'a message the bot did not see carries nothing');
});

test('dispatch: the words of a message no log could ever show are not kept', async () => {
  const bot = await standGateway({ logs: { messageChannel: LOG_CHANNEL, ignoreChannels: ['900000000000000033'] } });
  await bot.send('MESSAGE_CREATE', message('100000000000000001', 'staff', { channel_id: '900000000000000033' }));
  assert.equal(bot.cache.getMessage('100000000000000001'), null, 'a channel never logged');
  await bot.send('MESSAGE_CREATE', message('100000000000000002', 'hello'));
  assert.equal(bot.cache.getMessage('100000000000000002')?.content, 'hello');
  const nowhere = await standGateway({ logs: { memberChannel: LOG_CHANNEL } });
  await nowhere.send('MESSAGE_CREATE', message('100000000000000001', 'hello'));
  assert.equal(nowhere.cache.getMessage('100000000000000001'), null, 'no channel to log messages to');
});

test('dispatch: a member change carries the nickname and roles before; a voice move carries the seat before', async () => {
  const seen: EventData[] = [];
  const watcher: ServerModule = {
    id: 'logs',
    events: {
      GUILD_MEMBER_UPDATE: (_context, data) => Promise.resolve(void seen.push(data)),
      GUILD_MEMBER_REMOVE: (_context, data) => Promise.resolve(void seen.push(data)),
      VOICE_STATE_UPDATE: (_context, data) => Promise.resolve(void seen.push(data)),
    },
  };
  const bot = await standGateway({ logs: {} }, [watcher]);
  await bot.send('GUILD_MEMBER_ADD', { guild_id: GUILD, user: author, roles: [] });
  await bot.send('GUILD_MEMBER_UPDATE', { guild_id: GUILD, user: author, roles: [MOD_ROLE], nick: 'Newname' });
  await bot.send('GUILD_MEMBER_REMOVE', { guild_id: GUILD, user: author });
  assert.deepEqual(seen[0]?.previous, { nick: '', roles: [] });
  assert.deepEqual(seen[1]?.previous, { nick: 'Newname', roles: [MOD_ROLE] });
  const voice = (channel: string | null) =>
    bot.send('VOICE_STATE_UPDATE', { guild_id: GUILD, user_id: TARGET, channel_id: channel });
  await voice('900000000000000060');
  bot.clock.now += 5_000;
  await voice('900000000000000061');
  await voice(null);
  const seats = seen.slice(2).map((data) => (data.previous as { channelId: string } | null)?.channelId ?? null);
  assert.deepEqual(seats, [null, '900000000000000060', '900000000000000061']);
  assert.equal(bot.cache.getVoice(GUILD, TARGET), null);
});

test('dispatch: a module hears its events only where it is on, with its settings; one that throws stops no other', async () => {
  const heard: string[] = [];
  const modules: ServerModule[] = [
    {
      id: 'welcome',
      events: {
        GUILD_MEMBER_ADD: () => {
          throw new Error('a broken handler');
        },
      },
    },
    {
      id: 'antiraid',
      events: {
        GUILD_MEMBER_ADD: (_context, _data, config) =>
          Promise.resolve(void heard.push(`antiraid ${String(config.joinCount)}`)),
      },
    },
    { id: 'invites', events: { GUILD_MEMBER_ADD: () => Promise.resolve(void heard.push('invites')) } },
  ];
  const bot = await standGateway({ welcome: {}, antiraid: { joinCount: 5 } }, modules);
  await bot.send('GUILD_MEMBER_ADD', { guild_id: GUILD, user: author, roles: [] });
  assert.deepEqual(heard, ['antiraid 5'], 'invites is off here');
  assert.ok(
    bot.lines.some((line) => line.includes('GUILD_MEMBER_ADD handler failed')),
    'the throw is logged',
  );
  await bot.send('GUILD_MEMBER_ADD', { user: author });
  assert.deepEqual(heard, ['antiraid 5'], 'an event of no server reaches no module');
});
