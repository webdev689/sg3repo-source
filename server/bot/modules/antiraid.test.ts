import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GUILD, LOG_CHANNEL, countOf } from '../botForTests.ts';
import { pruneMemory } from '../kit.ts';
import { moduleHandlers, registryOf } from '../registry.ts';
import type { Actor } from './module.ts';
import { RAID_TOLD_GROUP, RAID_TOLD_ONE_BY_ONE, antiraidModule, startRaid } from './antiraid.ts';
import { invitesModule } from './invites.ts';
import { ALERTS, standSafetyGateway } from './safetyForTests.ts';
import { welcomeModule } from './welcome.ts';

const author = (id: string) => ({ id, username: `user${id.slice(-2)}` });
const raids = (bot: Awaited<ReturnType<typeof standSafetyGateway>>) =>
  countOf(bot.database, 'SELECT COUNT(*) AS count FROM raid_mode');
const titles = (bot: Awaited<ReturnType<typeof standSafetyGateway>>) =>
  bot.discord.postsTo(ALERTS).map((post) => (post.embeds as { title: string }[])[0]?.title);
const owner = { name: 'Owner' } as Actor;

test('raid guard: a wave of joins starts raid mode, raises verification, deals with the joiners, and the clock ends it', async () => {
  const settings = { joinCount: 3, joinSeconds: 30, raidMinutes: 10, raidAction: 'kick', alertChannel: ALERTS };
  const bot = await standSafetyGateway({ antiraid: settings });
  const join = async (id: string) => {
    bot.discord.state.members.set(id, []);
    bot.clock.now += 1000;
    await bot.send('GUILD_MEMBER_ADD', { guild_id: GUILD, user: author(id), roles: [] });
  };
  await join('900000000000000101');
  await join('900000000000000102');
  assert.equal(raids(bot), 0);
  await join('900000000000000103');
  assert.equal(bot.discord.state.level, 3, 'verification raised');
  assert.equal(bot.discord.state.members.has('900000000000000103'), false, 'the joiner who made it a raid is kicked');
  await join('900000000000000104');
  assert.equal(bot.discord.state.members.has('900000000000000104'), false);
  assert.equal(titles(bot)[0], 'Raid mode on');
  bot.clock.now += 11 * 60_000;
  await antiraidModule.minute?.(bot.context);
  assert.equal(bot.discord.state.level, 1, 'verification given back');
  assert.equal(raids(bot), 0);
  assert.equal(titles(bot).at(-1), 'Raid mode off');
});

test('raid guard: set to only report, raid mode reports each joiner in the alert channel and leaves them be', async () => {
  const settings = {
    joinCount: 3,
    joinSeconds: 30,
    raidAction: 'alert',
    raiseVerification: false,
    alertChannel: ALERTS,
  };
  const bot = await standSafetyGateway({ antiraid: settings });
  const joiners = ['900000000000000101', '900000000000000102', '900000000000000103', '900000000000000104'];
  for (const id of joiners) {
    bot.discord.state.members.set(id, []);
    bot.clock.now += 1000;
    await bot.send('GUILD_MEMBER_ADD', { guild_id: GUILD, user: author(id), roles: [] });
  }
  assert.deepEqual(titles(bot), ['Raid mode on', 'Joined in raid mode', 'Joined in raid mode']);
  const reported = bot.discord.postsTo(ALERTS).slice(1);
  assert.deepEqual(
    reported.map((post) => /\d{18}/.exec(JSON.stringify(post.embeds))?.[0]),
    joiners.slice(2),
    'the joiner who made it a raid, and the one after',
  );
  assert.ok(
    joiners.every((id) => bot.discord.state.members.has(id) && !bot.discord.state.timeouts.has(id)),
    'no one is kicked or timed out',
  );
});

test('raid guard: a large raid set to only report is told one by one at first, then in groups, never a post each', async () => {
  const settings = {
    joinCount: 3,
    joinSeconds: 600,
    raidAction: 'alert',
    raiseVerification: false,
    alertChannel: ALERTS,
  };
  const bot = await standSafetyGateway({ antiraid: settings });
  for (let joiner = 0; joiner < 42; joiner++) {
    const id = String(900000000000000200n + BigInt(joiner));
    bot.discord.state.members.set(id, []);
    bot.clock.now += 1000;
    await bot.send('GUILD_MEMBER_ADD', { guild_id: GUILD, user: author(id), roles: [] });
  }
  const told = titles(bot);
  assert.equal(told.filter((title) => title === 'Joined in raid mode').length, RAID_TOLD_ONE_BY_ONE);
  // 40 joined in raid mode: five one by one, then one post for each full group of the rest
  const grouped = Math.floor((40 - RAID_TOLD_ONE_BY_ONE) / RAID_TOLD_GROUP);
  assert.equal(told.filter((title) => title === `${RAID_TOLD_GROUP} more joined in raid mode`).length, grouped);
  assert.ok(told.length < 10, `a raid of 40 is a few posts, not one each: ${told.length}`);
});

test('raid guard: joins spread wider than the window never start raid mode', async () => {
  const bot = await standSafetyGateway({ antiraid: { joinCount: 3, joinSeconds: 10, alertChannel: ALERTS } });
  for (const id of ['900000000000000101', '900000000000000102', '900000000000000103']) {
    bot.clock.now += 6000;
    await bot.send('GUILD_MEMBER_ADD', { guild_id: GUILD, user: author(id), roles: [] });
  }
  assert.equal(raids(bot), 0);
});

test('raid guard: a very new account is dealt with as set; the panel starts and ends raid mode', async () => {
  const settings = { minAccountDays: 7, youngAction: 'timeout', raiseVerification: false, alertChannel: ALERTS };
  const bot = await standSafetyGateway({ antiraid: settings });
  const newId = String(BigInt(Date.now() - 1420070400000 - 3_600_000) << 22n);
  bot.discord.state.members.set(newId, []);
  await bot.send('GUILD_MEMBER_ADD', { guild_id: GUILD, user: author(newId), roles: [] });
  assert.ok(bot.discord.state.timeouts.has(newId));
  const [alert] = bot.discord.postsTo(ALERTS);
  assert.match((alert?.embeds as { description: string }[])[0]?.description ?? '', /1 hour old/);
  const config = (await bot.context.config(GUILD, 'antiraid'))?.config ?? {};
  const started = await antiraidModule.actions?.start?.(bot.context, GUILD, { minutes: 5 }, owner, config);
  assert.match(started?.message ?? '', /on for 5 minutes/);
  const ended = await antiraidModule.actions?.end?.(bot.context, GUILD, {}, owner, config);
  assert.equal(ended?.message, 'Raid mode is off.');
  assert.equal(bot.discord.state.level, 1, 'left alone when the setting is off');
});

test('raid guard: two starts at once, a press beside a burst of joins, start raid mode once and fail neither', async () => {
  const bot = await standSafetyGateway({ antiraid: { raiseVerification: true, alertChannel: ALERTS } });
  const config = (await bot.context.config(GUILD, 'antiraid'))?.config ?? {};
  const both = await Promise.all([
    startRaid(bot.context, GUILD, config, 10, 'One.'),
    startRaid(bot.context, GUILD, config, 20, 'Two.'),
  ]);
  assert.deepEqual(
    both.map((started) => started.ok),
    [true, true],
  );
  assert.equal(raids(bot), 1);
  assert.equal(bot.discord.postsTo(ALERTS).length, 1, 'said once');
  const raised = bot.discord.state.calls.filter((call) => call.method === 'PATCH' && call.path === `/guilds/${GUILD}`);
  assert.ok(raised.length <= 1, 'the verification level raised at most once');
});

test('raid guard: raid mode stays on while Discord cannot give the verification level back, then gives it', async () => {
  for (const who of ['the clock', 'the panel']) {
    const bot = await standSafetyGateway({ antiraid: { raiseVerification: true, alertChannel: ALERTS } });
    const config = (await bot.context.config(GUILD, 'antiraid'))?.config ?? {};
    const end = () =>
      who === 'the clock'
        ? antiraidModule.minute?.(bot.context)
        : antiraidModule.actions?.end?.(bot.context, GUILD, {}, owner, config);
    await startRaid(bot.context, GUILD, config, 10, 'One.');
    assert.equal(bot.discord.state.level, 3, 'verification raised');
    const down = () => Response.json({ message: 'down' }, { status: 500 });
    bot.discord.state.extra.push(['PATCH', /^\/guilds\/\d+$/, down]);
    bot.clock.now += 11 * 60_000;
    const answered = await end();
    if (answered) assert.deepEqual(answered, { ok: false, message: 'Discord did not answer. Try again in a minute.' });
    assert.equal(raids(bot), 1, `${who} keeps raid mode, with the level to give back, while Discord does not answer`);
    bot.discord.state.extra.length = 0;
    bot.clock.now += 60_000;
    await end();
    assert.equal(bot.discord.state.level, 1, 'the level given back once Discord answers');
    assert.equal(raids(bot), 0);
  }
});

test("raid guard: the joins counted toward a raid outlive the Gateway memory's pruning", async () => {
  const bot = await standSafetyGateway({ antiraid: { joinCount: 3, joinSeconds: 60, alertChannel: ALERTS } });
  for (const id of ['900000000000000101', '900000000000000102']) {
    bot.clock.now += 1000;
    await bot.send('GUILD_MEMBER_ADD', { guild_id: GUILD, user: author(id), roles: [] });
  }
  if (bot.context.memory) pruneMemory(bot.context.memory, bot.clock.now);
  await bot.send('GUILD_MEMBER_ADD', { guild_id: GUILD, user: author('900000000000000103'), roles: [] });
  assert.equal(raids(bot), 1);
});

/** Every module that heeds raid mode as a member joins, in the registry's order; the questions asked of the raid's
 *  row are counted, and the first one asked after `failNext` fails. */
async function standJoins() {
  const greeting = '900000000000000033';
  const bot = await standSafetyGateway({
    antiraid: { joinCount: 3, joinSeconds: 30, raidAction: 'timeout', raiseVerification: false, alertChannel: ALERTS },
    logs: { memberChannel: LOG_CHANNEL },
    welcome: { joinChannel: greeting, leaveChannel: greeting },
    invites: {},
  });
  bot.discord.state.extra = [['GET', /^\/guilds\/\d+\/invites$/, () => Response.json([{ code: 'abc', uses: 1 }])]];
  bot.dispatcher.use(moduleHandlers(bot.context, registryOf([welcomeModule, invitesModule])));
  const asked = { raids: 0, failNext: false };
  const prepare = bot.database.prepare.bind(bot.database);
  bot.database.prepare = (sql) => {
    if (!sql.startsWith('SELECT * FROM raid_mode')) return prepare(sql);
    asked.raids++;
    if (!asked.failNext) return prepare(sql);
    asked.failNext = false;
    return prepare('SELECT * FROM no_such_table WHERE guild_id = ?');
  };
  const say = (type: string, id: string) => {
    bot.discord.state.members.set(id, []);
    return bot.send(type, { guild_id: GUILD, user: author(id), roles: [] });
  };
  const counts = () => ({
    logged: bot.discord.postsTo(LOG_CHANNEL).length,
    greeted: bot.discord.postsTo(greeting).length,
    invites: bot.cache.invites(GUILD).counts.size,
  });
  return { bot, asked, say, counts };
}

test('raid guard: a join or a leave asks once whether raid mode is on, however many modules heed it', async () => {
  const { asked, say, counts } = await standJoins();
  await say('GUILD_MEMBER_ADD', '900000000000000101');
  assert.deepEqual([asked.raids, counts()], [1, { logged: 1, greeted: 1, invites: 1 }]);
  await say('GUILD_MEMBER_REMOVE', '900000000000000101');
  assert.deepEqual([asked.raids, counts()], [2, { logged: 2, greeted: 2, invites: 1 }]);
});

test('raid guard: the join that starts a raid is logged, then dealt with and not greeted', async () => {
  const { bot, say, counts } = await standJoins();
  await say('GUILD_MEMBER_ADD', '900000000000000101');
  await say('GUILD_MEMBER_ADD', '900000000000000102');
  await say('GUILD_MEMBER_ADD', '900000000000000103');
  assert.equal(raids(bot), 1);
  assert.deepEqual([...bot.discord.state.timeouts.keys()], ['900000000000000103']);
  assert.deepEqual(counts(), { logged: 3, greeted: 2, invites: 0 });
});

test('raid guard: a raider is still timed out when the log, which asks first, cannot read whether a raid is on', async () => {
  const { bot, asked, say } = await standJoins();
  await startRaid(bot.context, GUILD, { raidAction: 'timeout' }, 10, 'One.');
  asked.failNext = true;
  await say('GUILD_MEMBER_ADD', '900000000000000101');
  assert.ok(bot.discord.state.timeouts.has('900000000000000101'));
});
