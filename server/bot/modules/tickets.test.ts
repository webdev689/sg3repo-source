import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GUILD, MOD, MOD_ROLE, TARGET, countOf } from '../botForTests.ts';
import { recordOf } from '../law/settings.ts';
import { BOT_ID, type ExtraRoute, interactionFrom, standEngagement } from './engagementForTests.ts';
import { ticketOverwrites, ticketsModule, transcript } from './tickets.ts';

const LOGS = '900000000000000071';
const OTHER = '900000000000000013';
type Stood = Awaited<ReturnType<typeof standEngagement>>;

const lastAnswer = (bot: Stood) => String(recordOf(bot.world.state.edits.at(-1)).content);
const press = async (bot: Stood, userId: string, words: string[], roles: string[] = [], channelId?: string) => {
  const config = await bot.configOf('tickets');
  const pressed = interactionFrom(userId, {
    roles,
    customId: `bot:tickets:${words.join(':')}`,
    ...(channelId ? { channelId } : {}),
  });
  await ticketsModule.component?.(bot.context, pressed, words, config);
  await bot.settle();
};

test('tickets: hidden from everyone, open to the member, staff and the bot', () => {
  const over = ticketOverwrites(GUILD, TARGET, [MOD_ROLE], BOT_ID);
  assert.deepEqual(
    over.map((each) => [each.id, each.allow === '0' ? 'deny' : 'allow']),
    [
      [GUILD, 'deny'],
      [TARGET, 'allow'],
      [MOD_ROLE, 'allow'],
      [BOT_ID, 'allow'],
    ],
  );
});

test('tickets: a private channel for the member, one at a time, closed by them or staff with a transcript', async () => {
  const bot = await standEngagement({ tickets: { staffRoles: [MOD_ROLE], logChannel: LOGS, maxOpen: 1 } }, [
    ticketsModule,
  ]);
  await press(bot, TARGET, ['open']);
  const ticket = recordOf(bot.database.raw.prepare('SELECT * FROM tickets').get());
  const channelId = String(ticket.channel_id);
  assert.equal(bot.world.state.channels.get(channelId)?.name, 'ticket-1');
  assert.match(lastAnswer(bot), /Your ticket is open/);
  assert.match(String(bot.world.posts(channelId)[0]?.content), new RegExp(`Hello <@${TARGET}>`));
  await press(bot, TARGET, ['open']);
  assert.match(lastAnswer(bot), /open already/);
  await press(bot, OTHER, ['close'], [], channelId);
  assert.match(lastAnswer(bot), /Only the member who opened it/);
  await press(bot, MOD, ['close'], [MOD_ROLE], channelId);
  const posted = bot.world.state.calls.some(
    (call) => call.method === 'POST' && call.path === `/channels/${LOGS}/messages`,
  );
  assert.ok(posted, 'a transcript was posted');
  assert.ok(bot.world.state.gone.includes(channelId));
  assert.equal(recordOf(bot.database.raw.prepare('SELECT closed_by FROM tickets').get()).closed_by, MOD);
  const listed = await ticketsModule.views?.open?.(bot.context, GUILD, new URLSearchParams());
  assert.equal(recordOf(listed?.rows[0]).state, 'Closed');
});

test('tickets: a claim left with no channel by work cut off is let go, so the member can open a ticket', async () => {
  const bot = await standEngagement({ tickets: { maxOpen: 1 } }, [ticketsModule]);
  const longAgoS = Math.floor(bot.clock.now / 1000) - 120;
  bot.database.raw
    .prepare("INSERT INTO tickets (guild_id, channel_id, user_id, opened_at) VALUES (?, '', ?, ?)")
    .run(GUILD, TARGET, longAgoS);
  await press(bot, TARGET, ['open']);
  assert.match(lastAnswer(bot), /Your ticket is open/, 'a ticket opened in place of the claim with no channel');
  assert.equal(countOf(bot.database, 'SELECT COUNT(*) AS count FROM tickets'), 1);
});

test('tickets: a close left half done by work cut off can be pressed again, and deletes the channel', async () => {
  const bot = await standEngagement({ tickets: { maxOpen: 1 } }, [ticketsModule]);
  await press(bot, TARGET, ['open']);
  const channelId = String(recordOf(bot.database.raw.prepare('SELECT channel_id FROM tickets').get()).channel_id);
  bot.database.raw.prepare('UPDATE tickets SET closed_at = ?').run(Math.floor(bot.clock.now / 1000) - 120);
  await press(bot, TARGET, ['close'], [], channelId);
  assert.equal(lastAnswer(bot), 'Closed.', 'the close finished');
  assert.ok(bot.world.state.gone.includes(channelId), 'the channel deleted');
});

test('tickets: a double press opens one ticket', async () => {
  const bot = await standEngagement({ tickets: { maxOpen: 1 } }, [ticketsModule]);
  await Promise.all([press(bot, TARGET, ['open']), press(bot, TARGET, ['open'])]);
  assert.equal(countOf(bot.database, 'SELECT COUNT(*) AS count FROM tickets'), 1);
});

test('tickets: only staff add a member, and only inside an open ticket', async () => {
  const bot = await standEngagement({ tickets: { staffRoles: [MOD_ROLE] } }, [ticketsModule]);
  await press(bot, TARGET, ['open']);
  const channelId = String(recordOf(bot.database.raw.prepare('SELECT channel_id FROM tickets').get()).channel_id);
  const config = await bot.configOf('tickets');
  const add = (userId: string, roles: string[], inside: string) =>
    ticketsModule.command?.(
      bot.context,
      interactionFrom(userId, {
        name: 'ticket',
        roles,
        channelId: inside,
        options: [{ type: 1, name: 'add', options: [{ type: 6, name: 'member', value: OTHER }] }],
      }),
      config,
    );
  assert.match(String((await add(MOD, [MOD_ROLE], '900000000000000077'))?.data?.content), /inside an open ticket/);
  assert.match(String((await add(TARGET, [], channelId))?.data?.content), /Only staff/);
  const added = await add(MOD, [MOD_ROLE], channelId);
  assert.deepEqual([added?.type, added?.data], [5, { flags: 64 }], 'answered at once, before Discord is asked');
  await bot.settle();
  assert.match(lastAnswer(bot), /can see this ticket now/);
  const put = bot.world.state.calls.find(
    (call) => call.method === 'PUT' && call.path.endsWith(`/permissions/${OTHER}`),
  );
  assert.equal(recordOf(put?.body).type, 1);
});

test('tickets: a transcript is every message, oldest first, paged back past the first hundred', async () => {
  const bot = await standEngagement({ tickets: {} }, [ticketsModule]);
  const ROOM = '900000000000000075';
  const said = (index: number) => ({
    id: String(500 + index),
    timestamp: `t${index}`,
    author: { username: `u${index}` },
    content: `line ${index}`,
    attachments: index === 0 ? [{ url: 'https://cdn.example/a.png' }] : [],
  });
  // Discord lists newest first: 101 messages, a full page then one more
  const newestFirst = Array.from({ length: 101 }, (_unused, index) => said(100 - index));
  let pages = 0;
  bot.world.state.extra = [
    [
      'GET',
      new RegExp(`^/channels/${ROOM}/messages$`),
      () => Response.json(pages++ ? newestFirst.slice(100) : newestFirst.slice(0, 100)),
    ],
  ];
  const lines = String((await transcript(bot.context, ROOM))?.text).split('\n');
  assert.equal(pages, 2);
  assert.equal(lines.length, 101);
  assert.equal(lines[0], '[t0] u0: line 0 [https://cdn.example/a.png]');
  assert.equal(lines.at(-1), '[t100] u100: line 100');
});

test('tickets: two presses of Close at once post one transcript', async () => {
  const bot = await standEngagement({ tickets: { logChannel: LOGS } }, [ticketsModule]);
  await press(bot, TARGET, ['open']);
  const channelId = String(recordOf(bot.database.raw.prepare('SELECT channel_id FROM tickets').get()).channel_id);
  await Promise.all([press(bot, TARGET, ['close'], [], channelId), press(bot, TARGET, ['close'], [], channelId)]);
  const posted = bot.world.state.calls.filter(
    (call) => call.method === 'POST' && call.path === `/channels/${LOGS}/messages`,
  );
  assert.equal(posted.length, 1);
});

test('tickets: a ticket whose channel was deleted by hand is closed, so its member can open another', async () => {
  const bot = await standEngagement({ tickets: { maxOpen: 1 } }, [ticketsModule]);
  const openChannel = () =>
    String(recordOf(bot.database.raw.prepare('SELECT channel_id FROM tickets WHERE closed_at = 0').get()).channel_id);
  await press(bot, TARGET, ['open']);
  await bot.send('CHANNEL_DELETE', { guild_id: GUILD, id: openChannel(), type: 0 });
  await press(bot, TARGET, ['open']);
  assert.match(lastAnswer(bot), /Your ticket is open/, 'the deletion the bot heard closed the first');
  // deleted while the bot heard nothing: Discord no longer knows the channel
  bot.world.state.gone.push(openChannel());
  await press(bot, TARGET, ['open']);
  assert.match(lastAnswer(bot), /Your ticket is open/, 'a channel Discord says is gone is not counted');
  await press(bot, TARGET, ['open']);
  assert.match(lastAnswer(bot), /open already/, 'a channel still there is');
  assert.equal(countOf(bot.database, 'SELECT COUNT(*) AS count FROM tickets WHERE closed_at = 0'), 1);
});

test("tickets: posting the button again updates the bot's own post in place, and posts anew once it is gone", async () => {
  const SUPPORT = '900000000000000072';
  const bot = await standEngagement({ tickets: { panelChannel: SUPPORT, panelTitle: 'Need help?' } }, [ticketsModule]);
  const actor = { id: MOD, name: 'Mod', roles: [], permissions: 0n, owner: true, mayGive: () => null };
  const post = async () => ticketsModule.actions?.post?.(bot.context, GUILD, {}, actor, await bot.configOf('tickets'));
  assert.equal((await post())?.ok, true);
  const first = bot.world.posts(SUPPORT)[0];
  assert.ok(first, 'the first press posts the button');
  // Discord now holds that post, among a member's message and another bot's button
  const kept = { ...first, id: '900000000000000500', author: { id: BOT_ID } };
  const history = [
    { id: '900000000000000502', author: { id: TARGET }, content: 'hello' },
    { id: '900000000000000501', author: { id: OTHER }, components: first.components },
    kept,
  ];
  bot.world.state.extra.push(['GET', new RegExp(`^/channels/${SUPPORT}/messages$`), () => Response.json(history)]);
  const again = await post();
  assert.deepEqual(again, { ok: true, message: 'The button is updated.' });
  assert.equal(bot.world.posts(SUPPORT).length, 1, 'no second button');
  assert.ok(
    bot.world.state.calls.some(
      (call) => call.method === 'PATCH' && call.path === `/channels/${SUPPORT}/messages/${kept.id}`,
    ),
  );
  const noAnswer = { ok: false, message: 'Discord did not answer. Try again in a minute.' };
  const list = bot.world.state.extra[0];
  assert.ok(list);
  for (const method of ['PATCH', 'GET']) {
    const down = () => new Response(null, { status: 503 });
    bot.world.state.extra = [[method, /\/messages/, down], list];
    assert.deepEqual(await post(), noAnswer, `${method} unanswered`);
    assert.equal(bot.world.posts(SUPPORT).length, 1, 'no second button while Discord is down');
  }
  bot.world.state.extra = [list];
  history.pop();
  assert.equal((await post())?.message, 'The button is posted.');
  assert.equal(bot.world.posts(SUPPORT).length, 2, 'posted anew once the old one is gone');
});

test('tickets: a transcript that cannot be read or posted keeps the ticket and its channel, and says why', async () => {
  const bot = await standEngagement({ tickets: { logChannel: LOGS } }, [ticketsModule]);
  await press(bot, TARGET, ['open']);
  const channelId = String(recordOf(bot.database.raw.prepare('SELECT channel_id FROM tickets').get()).channel_id);
  const refused = () => Response.json({ code: 50013, message: 'Missing Permissions' }, { status: 403 });
  bot.world.state.extra = [['POST', new RegExp(`^/channels/${LOGS}/messages$`), refused]];
  await press(bot, TARGET, ['close'], [], channelId);
  assert.match(lastAnswer(bot), new RegExp(`could not post the transcript in <#${LOGS}>`));
  bot.world.state.extra = [['GET', new RegExp(`^/channels/${channelId}/messages$`), refused]];
  await press(bot, TARGET, ['close'], [], channelId);
  assert.match(lastAnswer(bot), /could not read it/);
  assert.equal(bot.world.state.gone.includes(channelId), false, 'the channel is kept');
  bot.world.state.extra = [];
  await press(bot, TARGET, ['close'], [], channelId);
  assert.equal(lastAnswer(bot), 'Closed.', 'it is still open, and closes once the transcript can be posted');
  assert.ok(bot.world.state.gone.includes(channelId));
});

test('tickets: a channel Discord will not delete keeps the ticket open, so Close can be pressed again, its transcript posted once', async () => {
  const bot = await standEngagement({ tickets: { logChannel: LOGS } }, [ticketsModule]);
  await press(bot, TARGET, ['open']);
  const channelId = String(recordOf(bot.database.raw.prepare('SELECT channel_id FROM tickets').get()).channel_id);
  const refused = () => Response.json({ code: 50013, message: 'Missing Permissions' }, { status: 403 });
  bot.world.state.extra = [['DELETE', new RegExp(`^/channels/${channelId}$`), refused]];
  await press(bot, TARGET, ['close'], [], channelId);
  assert.match(lastAnswer(bot), /could not delete this channel/);
  await press(bot, TARGET, ['close'], [], channelId);
  assert.match(lastAnswer(bot), /could not delete this channel/, 'refused again');
  bot.world.state.extra = [];
  await press(bot, TARGET, ['close'], [], channelId);
  assert.equal(lastAnswer(bot), 'Closed.', 'still open, and closed once the channel can go');
  assert.ok(bot.world.state.gone.includes(channelId));
  const posted = bot.world.state.calls.filter(
    (call) => call.method === 'POST' && call.path === `/channels/${LOGS}/messages`,
  );
  assert.equal(posted.length, 1, 'its transcript posted once, at the first Close');
});

test('tickets: what is written after a Close Discord would not delete is posted at the Close that deletes it, alone', async () => {
  const bot = await standEngagement({ tickets: { logChannel: LOGS } }, [ticketsModule]);
  await press(bot, TARGET, ['open']);
  const channelId = String(recordOf(bot.database.raw.prepare('SELECT channel_id FROM tickets').get()).channel_id);
  const said = (index: number) => ({ id: String(500 + index), timestamp: `t${index}`, content: `line ${index}` });
  let newestFirst = [said(1), said(0)];
  const read: ExtraRoute = ['GET', new RegExp(`^/channels/${channelId}/messages$`), () => Response.json(newestFirst)];
  const refused = () => Response.json({ code: 50013, message: 'Missing Permissions' }, { status: 403 });
  bot.world.state.extra = [read, ['DELETE', new RegExp(`^/channels/${channelId}$`), refused]];
  await press(bot, TARGET, ['close'], [], channelId);
  assert.match(lastAnswer(bot), /could not delete this channel/);
  newestFirst = [said(2), ...newestFirst];
  bot.world.state.extra = [read];
  await press(bot, TARGET, ['close'], [], channelId);
  assert.equal(lastAnswer(bot), 'Closed.');
  const files = bot.world.state.calls
    .filter((call) => call.method === 'POST' && call.path === `/channels/${LOGS}/messages`)
    .map((call) => (call.body as FormData).get('files[0]') as Blob);
  const texts = await Promise.all(files.map((file) => file.text()));
  assert.deepEqual(texts, ['[t0] ?: line 0\n[t1] ?: line 1', '[t2] ?: line 2'], 'each message posted once');
});

test('tickets: a Close that read the ticket before another Close reopened it posts only what is newer', async () => {
  const bot = await standEngagement({ tickets: { logChannel: LOGS } }, [ticketsModule]);
  await press(bot, TARGET, ['open']);
  const channelId = String(recordOf(bot.database.raw.prepare('SELECT channel_id FROM tickets').get()).channel_id);
  const said = (index: number) => ({ id: String(500 + index), timestamp: `t${index}`, content: `line ${index}` });
  const read: ExtraRoute = [
    'GET',
    new RegExp(`^/channels/${channelId}/messages$`),
    () => Response.json([said(1), said(0)]),
  ];
  const refused = () => Response.json({ code: 50013, message: 'Missing Permissions' }, { status: 403 });
  bot.world.state.extra = [read, ['DELETE', new RegExp(`^/channels/${channelId}$`), refused]];
  // The second Close reads the open ticket, then stalls while the first posts, is refused and reopens it.
  let readIt = () => {};
  let goOn = () => {};
  const wasRead = new Promise<void>((resolve) => (readIt = resolve));
  const stall = new Promise<void>((resolve) => (goOn = resolve));
  const { database } = bot.context;
  const stalled: typeof database = {
    prepare: (sql) => {
      const statement = database.prepare(sql);
      if (!sql.startsWith('SELECT * FROM tickets')) return statement;
      return {
        ...statement,
        bind: (...values) => {
          const bound = statement.bind(...values);
          const first = async <T>() => {
            const row = await bound.first<T>();
            readIt();
            await stall;
            return row;
          };
          return { ...bound, first };
        },
      };
    },
  };
  const second: Array<Promise<unknown>> = [];
  const pressed = interactionFrom(TARGET, { customId: 'bot:tickets:close', channelId });
  const context = { ...bot.context, database: stalled, later: (work: Promise<unknown>) => void second.push(work) };
  second.push(Promise.resolve(ticketsModule.component?.(context, pressed, ['close'], await bot.configOf('tickets'))));
  await wasRead;
  await press(bot, TARGET, ['close'], [], channelId);
  goOn();
  await Promise.all(second);
  const posted = bot.world.state.calls.filter(
    (call) => call.method === 'POST' && call.path === `/channels/${LOGS}/messages`,
  );
  assert.equal(posted.length, 1, 'the transcript is posted once');
});
