import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOT_ROLE, GUILD, MOD, MOD_ROLE, TARGET, countOf, guildWithRanks } from '../botForTests.ts';
import { BOT_PERMISSIONS } from '../layout/stargrim.ts';
import { PERMISSION } from '../law/access.ts';
import { recordOf, recordsOf } from '../law/settings.ts';
import { BOT_ID, standEngagement } from './engagementForTests.ts';
import { tempVoiceModule } from './tempVoice.ts';

const HUB = '900000000000000080';
type Stood = Awaited<ReturnType<typeof standEngagement>>;

const voice = (bot: Stood, userId: string, channelId: string | null) =>
  bot.send('VOICE_STATE_UPDATE', {
    guild_id: GUILD,
    user_id: userId,
    channel_id: channelId,
    member: { user: { id: userId, username: `user${userId.slice(-2)}` }, roles: [] },
  });
const roomNow = (bot: Stood) => String(recordOf(bot.database.raw.prepare('SELECT * FROM temp_voice').get()).channel_id);
const rooms = (bot: Stood) => countOf(bot.database, 'SELECT COUNT(*) AS count FROM temp_voice');

test('voice rooms: joining the hub makes a room and moves the member in; the room goes when it empties', async () => {
  const bot = await standEngagement({ tempvoice: { hub: HUB, limit: 4 } }, [tempVoiceModule]);
  await voice(bot, TARGET, HUB);
  const room = roomNow(bot);
  assert.equal(bot.world.state.channels.get(room)?.name, "user12's room");
  assert.equal(bot.world.state.channels.get(room)?.user_limit, 4);
  const moved = bot.world.state.calls.some(
    (call) => call.method === 'PATCH' && recordOf(call.body).channel_id === room,
  );
  assert.ok(moved, 'moved in');
  await voice(bot, TARGET, room);
  await voice(bot, TARGET, null);
  assert.ok(bot.world.state.gone.includes(room));
  assert.equal(rooms(bot), 0);
});

test('voice rooms: a room no one could be moved into goes at once, and one left empty while the bot was away goes on its return', async () => {
  const bot = await standEngagement({ tempvoice: { hub: HUB } }, [tempVoiceModule]);
  bot.world.state.extra = [
    ['PATCH', /^\/guilds\/\d+\/members\/\d+$/, () => Response.json({ code: 50013 }, { status: 403 })],
  ];
  await voice(bot, TARGET, HUB);
  assert.equal(rooms(bot), 0, 'not moved: no room kept');
  assert.equal(bot.world.state.gone.length, 1);
  bot.world.state.extra = [];
  await voice(bot, MOD, HUB);
  const room = roomNow(bot);
  await voice(bot, MOD, room);
  // the bot is away; the member leaves; the server arrives again with no one in voice
  await bot.send('GUILD_CREATE', { ...guildWithRanks(), voice_states: [] });
  assert.ok(bot.world.state.gone.includes(room));
  assert.equal(rooms(bot), 0);
  assert.deepEqual(bot.cache.inVoice(GUILD), [], 'and the cache holds no one who left meanwhile');
});

test('voice rooms: a server Discord reports unavailable keeps its rooms', async () => {
  const bot = await standEngagement({ tempvoice: { hub: HUB } }, [tempVoiceModule]);
  await voice(bot, TARGET, HUB);
  const room = roomNow(bot);
  await voice(bot, TARGET, room);
  await bot.send('GUILD_CREATE', { id: GUILD, unavailable: true });
  assert.equal(bot.world.state.gone.includes(room), false, 'the room is not deleted in an outage');
  assert.equal(rooms(bot), 1, 'the room is still known');
});

test('voice rooms: a room Discord did not delete is still known, and goes when the server arrives again', async () => {
  const bot = await standEngagement({ tempvoice: { hub: HUB } }, [tempVoiceModule]);
  await voice(bot, TARGET, HUB);
  const room = roomNow(bot);
  await voice(bot, TARGET, room);
  bot.world.state.extra = [['DELETE', /^\/channels\/\d+$/, () => Response.json({ message: 'down' }, { status: 500 })]];
  await voice(bot, TARGET, null);
  assert.equal(rooms(bot), 1, 'the room is still known after the failed delete');
  bot.world.state.extra = [];
  await bot.send('GUILD_CREATE', { ...guildWithRanks(), voice_states: [] });
  assert.ok(bot.world.state.gone.includes(room), 'deleted on the next arrival');
  assert.equal(rooms(bot), 0);
});

test("voice rooms: a room is named with the member's name as written, held to Discord's 100 characters", async () => {
  const bot = await standEngagement({ tempvoice: { hub: HUB } }, [tempVoiceModule]);
  const member = (nick: string) => ({ user: { id: TARGET, username: 'jl' }, nick, roles: [] });
  await bot.send('VOICE_STATE_UPDATE', {
    guild_id: GUILD,
    user_id: TARGET,
    channel_id: HUB,
    member: member('Jean-Luc'),
  });
  assert.equal(bot.world.state.channels.get(roomNow(bot))?.name, "Jean-Luc's room");
  await voice(bot, TARGET, roomNow(bot));
  await voice(bot, TARGET, null);
  const long = '_'.repeat(120);
  await bot.send('VOICE_STATE_UPDATE', { guild_id: GUILD, user_id: TARGET, channel_id: HUB, member: member(long) });
  assert.equal(bot.world.state.channels.get(roomNow(bot))?.name, long.slice(0, 100));
});

test('voice rooms: a room stays while anyone is still in it', async () => {
  const bot = await standEngagement({ tempvoice: { hub: HUB } }, [tempVoiceModule]);
  await voice(bot, TARGET, HUB);
  const room = roomNow(bot);
  await voice(bot, TARGET, room);
  await voice(bot, MOD, room);
  await voice(bot, TARGET, null);
  assert.equal(bot.world.state.gone.includes(room), false, 'one member is still there');
  await voice(bot, MOD, null);
  assert.ok(bot.world.state.gone.includes(room));
});

test('voice rooms: a mute or a camera turned on while still in the hub makes no second room', async () => {
  const bot = await standEngagement({ tempvoice: { hub: HUB } }, [tempVoiceModule]);
  const made = () =>
    bot.world.state.calls.filter((call) => call.method === 'POST' && call.path === `/guilds/${GUILD}/channels`).length;
  await voice(bot, TARGET, HUB);
  await voice(bot, TARGET, HUB);
  assert.equal(made(), 1);
  await voice(bot, TARGET, null);
  await voice(bot, TARGET, HUB);
  assert.equal(made(), 2, 'joining the hub anew does');
});

test('voice rooms: leaving a channel someone is still in asks the database nothing', async () => {
  const bot = await standEngagement({ tempvoice: { hub: HUB } }, [tempVoiceModule]);
  const lounge = '900000000000000081';
  await voice(bot, TARGET, lounge);
  await voice(bot, MOD, lounge);
  let asked = 0;
  const prepare = bot.database.prepare.bind(bot.database);
  bot.database.prepare = (sql) => (asked++, prepare(sql));
  await voice(bot, TARGET, null);
  assert.equal(asked, 0);
});

test("voice rooms: a room takes its category's permissions, with its owner's laid over them", async () => {
  const category = '900000000000000082';
  const stood = async (permission_overwrites: object[] | null) => {
    const bot = await standEngagement({ tempvoice: { hub: HUB, category } }, [tempVoiceModule]);
    if (permission_overwrites) bot.world.state.channels.set(category, { id: category, type: 4, permission_overwrites });
    await voice(bot, TARGET, HUB);
    return bot;
  };
  const roomIn = (bot: Stood) => bot.world.state.channels.get(roomNow(bot));
  const bits = String((1n << 4n) | (1n << 20n) | (1n << 24n));
  const owner = { id: TARGET, type: 1, allow: bits, deny: '0' };
  const hidden = { id: GUILD, type: 0, allow: '0', deny: String(1n << 10n) };
  assert.deepEqual(roomIn(await stood([hidden]))?.permission_overwrites, [hidden, owner]);
  assert.deepEqual(roomIn(await stood([]))?.permission_overwrites, [owner], 'an open category adds nothing');
  const quiet = { id: TARGET, type: 1, allow: '1024', deny: String((1n << 20n) | (1n << 21n)) };
  const over = { ...owner, allow: String(BigInt(bits) | 1024n), deny: String(1n << 21n) };
  assert.deepEqual(roomIn(await stood([hidden, quiet]))?.permission_overwrites, [hidden, over]);
  assert.equal(rooms(await stood(null)), 0, 'a category that cannot be read makes no room, never an open one');
});

test('voice rooms: a room leaves out what its category sets and the bot may not, but never what keeps it private', async () => {
  const category = '900000000000000082';
  const deafen = 1n << 23n;
  const invited = BOT_PERMISSIONS.reduce((all, name) => all | PERMISSION[name], 0n);
  const { CONNECT, MANAGE_ROLES, VIEW_CHANNEL } = PERMISSION;
  /** What the bot asks for in a category staff run, where it holds `held` in the server. */
  const asked = async (held: bigint) => {
    const bot = await standEngagement({ tempvoice: { hub: HUB, category } }, [tempVoiceModule]);
    const role = recordsOf(guildWithRanks().roles).find(({ id }) => id === BOT_ROLE);
    await bot.send('GUILD_ROLE_UPDATE', { guild_id: GUILD, role: { ...role, permissions: String(held) } });
    bot.world.state.members.set(BOT_ID, [BOT_ROLE]);
    const permission_overwrites = [
      { id: GUILD, type: 0, allow: '0', deny: String(VIEW_CHANNEL | deafen) },
      { id: MOD_ROLE, type: 0, allow: String(CONNECT | VIEW_CHANNEL | MANAGE_ROLES | deafen), deny: '0' },
      { id: TARGET, type: 1, allow: String(deafen), deny: String(deafen) },
    ];
    bot.world.state.channels.set(category, { id: category, type: 4, permission_overwrites });
    await voice(bot, TARGET, HUB);
    const made = bot.world.state.channels.get(roomNow(bot))!.permission_overwrites as Record<string, string>[];
    return made.map(({ allow = '', deny = '' }) => [BigInt(allow), BigInt(deny)]);
  };
  const owner = PERMISSION.MANAGE_CHANNELS | CONNECT | PERMISSION.MOVE_MEMBERS;
  const plain = [
    [0n, VIEW_CHANNEL],
    [CONNECT | VIEW_CHANNEL, 0n],
    [owner, 0n],
  ];
  assert.deepEqual(await asked(invited), plain, 'as invited');
  assert.deepEqual(await asked(0n), plain, 'with nothing: Discord is to refuse a private room, not to open it');
  const whole = await asked(PERMISSION.ADMINISTRATOR);
  assert.deepEqual(whole[1], [CONNECT | VIEW_CHANNEL | MANAGE_ROLES | deafen, 0n], 'an administrator sets all of it');
});
