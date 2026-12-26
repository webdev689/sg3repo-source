import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GUILD, LOG_CHANNEL, TARGET, TEXT_CHANNEL, countOf, guildCreate, standGateway } from './botForTests.ts';
import { standCommunity } from './modules/communityForTests.ts';
import { standEngagement } from './modules/engagementForTests.ts';
import { levelsModule } from './modules/levels.ts';
import { ALERTS, standSafetyGateway } from './modules/safetyForTests.ts';
import { starboardModule } from './modules/starboard.ts';

const THREAD = '900000000000000201';
const LISTED = '900000000000000202';
const SYNCED = '900000000000000203';
const thread = (id: string, over: object = {}) => ({ id, type: 11, guild_id: GUILD, parent_id: TEXT_CHANNEL, ...over });
const author = { id: TARGET, username: 'user12' };
const message = (id: string, content: string, channel = THREAD) => ({
  id,
  guild_id: GUILD,
  channel_id: channel,
  author,
  member: { roles: [] },
  content,
  attachments: [],
});

test("threads: each one's channel is kept as Discord names it, and forgotten with the thread or its channel", async () => {
  const bot = await standGateway({});
  const parents = () => [THREAD, LISTED, SYNCED].map((id) => bot.cache.threadParent(id));
  await bot.send('GUILD_CREATE', guildCreate({ threads: [thread(LISTED, { guild_id: undefined })] }));
  await bot.send('THREAD_CREATE', thread(THREAD));
  await bot.send('THREAD_LIST_SYNC', { guild_id: GUILD, threads: [thread(SYNCED, { parent_id: LOG_CHANNEL })] });
  assert.deepEqual(parents(), [TEXT_CHANNEL, TEXT_CHANNEL, LOG_CHANNEL]);
  assert.ok(
    !(await bot.dispatcher.snapshot(GUILD))?.channels.some((each) => each.id === THREAD),
    'the pickers have none',
  );
  await bot.send('THREAD_DELETE', thread(LISTED));
  await bot.send('CHANNEL_DELETE', { guild_id: GUILD, id: LOG_CHANNEL, name: 'mod-log', type: 0 });
  assert.deepEqual(parents(), [TEXT_CHANNEL, null, null]);
});

test('threads: auto-mod leaves alone the threads of a channel it leaves alone, and reads the rest', async () => {
  const bot = await standSafetyGateway({ automod: { invites: 'warn', exemptChannels: [TEXT_CHANNEL] } });
  await bot.send('THREAD_CREATE', thread(THREAD));
  await bot.send('THREAD_CREATE', thread(LISTED, { parent_id: LOG_CHANNEL }));
  await bot.send('MESSAGE_CREATE', message('100000000000000001', 'discord.gg/other'));
  await bot.send('MESSAGE_CREATE', message('100000000000000002', 'discord.gg/other', LISTED));
  assert.deepEqual(bot.discord.state.deleted, ['100000000000000002']);
});

test("threads: a channel never logged keeps its threads' edits and deletions out of the log", async () => {
  const bot = await standSafetyGateway({ logs: { messageChannel: ALERTS, ignoreChannels: [TEXT_CHANNEL] } });
  await bot.send('THREAD_CREATE', thread(THREAD));
  await bot.send('MESSAGE_CREATE', message('100000000000000001', 'between the staff'));
  assert.equal(bot.cache.getMessage('100000000000000001'), null, 'nor are their words kept');
  await bot.send('MESSAGE_UPDATE', message('100000000000000001', 'between the staff, still'));
  await bot.send('MESSAGE_DELETE', { id: '100000000000000001', guild_id: GUILD, channel_id: THREAD });
  await bot.send('MESSAGE_DELETE_BULK', { ids: ['100000000000000002'], guild_id: GUILD, channel_id: THREAD });
  assert.deepEqual(bot.discord.postsTo(ALERTS), []);
});

test('threads: a channel that gives no experience gives none in its threads', async () => {
  const bot = await standCommunity({ levels: { noXpChannels: [TEXT_CHANNEL] } }, [levelsModule]);
  await bot.send('THREAD_CREATE', thread(THREAD));
  await bot.send('MESSAGE_CREATE', message('100000000000000001', 'hi'));
  assert.equal(countOf(bot.database, 'SELECT COUNT(*) AS count FROM levels'), 0);
});

test('threads: a message in a thread of a channel never shown is not read for the starboard', async () => {
  const starboard = { channel: ALERTS, threshold: 1, ignoreChannels: [TEXT_CHANNEL] };
  const bot = await standEngagement({ starboard }, [starboardModule]);
  await bot.send('THREAD_CREATE', thread(THREAD));
  const star = { message_id: '100000000000000001', user_id: TARGET, emoji: { name: '⭐' } };
  await bot.send('MESSAGE_REACTION_ADD', { guild_id: GUILD, channel_id: THREAD, ...star });
  assert.equal(bot.world.state.calls.length, 0);
});
