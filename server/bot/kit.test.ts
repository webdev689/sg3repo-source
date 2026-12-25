import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GUILD, LOG_CHANNEL, MOD, TARGET, TEXT_CHANNEL, standGateway } from './botForTests.ts';
import {
  type BotContext,
  DEFERRAL_WAIT_MS,
  REPLY,
  createConfigCache,
  deferred,
  durationWords,
  embed,
  holds,
  optionOf,
  parseDuration,
  pruneMemory,
  snowflakeTime,
  subcommandOf,
  topPosition,
} from './kit.ts';
import { recordOf, textOf } from './law/settings.ts';
import { interactionFrom, standEngagement } from './modules/engagementForTests.ts';
import { levelsModule } from './modules/levels.ts';
import { suggestModule } from './modules/polls.ts';
import { ticketsModule } from './modules/tickets.ts';
import type { CallOptions, RestResult } from './rest.ts';
import type { Db } from './store.ts';

test('kit: durations as people type them, and as the bot says them', () => {
  assert.equal(parseDuration('90s'), 90);
  assert.equal(parseDuration(' 1D 12h '), 129_600, 'case and spaces do not matter');
  assert.equal(parseDuration('1w'), 604_800);
  for (const bad of ['', '10', 'ten minutes', '5y', '0m', null]) assert.equal(parseDuration(bad), null, String(bad));
  assert.equal(durationWords(129_600), '1 day 12 hours');
  assert.equal(durationWords(3_661), '1 hour 1 minute', 'two parts at most');
  assert.equal(durationWords(0), '0 seconds');
});

test("kit: a slash command's option is found however deep its subcommand put it", () => {
  const interaction = {
    data: { options: [{ name: 'start', type: 1, options: [{ name: 'prize', type: 3, value: 'A ship' }] }] },
  };
  assert.equal(optionOf(interaction, 'prize'), 'A ship');
  assert.equal(optionOf(interaction, 'none'), undefined);
  assert.equal(subcommandOf(interaction), 'start');
  assert.equal(subcommandOf({}), '');
});

test('kit: permissions, role rank, ids and embeds held to their bounds', () => {
  assert.equal(holds(String(1n << 13n), 1n << 13n), true);
  assert.equal(holds(String(1n << 3n), 1n << 40n), true, 'an administrator holds every bit');
  assert.equal(holds('not a number', 1n), false);
  assert.equal(
    topPosition(
      [
        { id: 'a', position: 3 },
        { id: 'b', position: 7 },
      ],
      ['a', 'b', 'gone'],
    ),
    7,
  );
  assert.equal(snowflakeTime(String(1000n << 22n)), 1420070401000);
  const card = embed({ title: 't'.repeat(300), fields: [{ name: '', value: '' }] });
  assert.equal(card.title?.length, 256);
  assert.deepEqual(card.fields, [{ name: '-', value: '-', inline: false }]);
  const memory = new Map<string, unknown>([
    ['old', 1],
    ['new', 999_000],
  ]);
  pruneMemory(memory, 1_000_000, 10_000);
  assert.deepEqual([...memory.keys()], ['new']);
});

test("kit: a deferred answer says so at once and draws its work through the interaction's own token", async () => {
  const bot = await standGateway({});
  const later: Promise<unknown>[] = [];
  const context: BotContext = { ...bot.context, later: (work) => void later.push(work) };
  const interaction = { application_id: '900000000000000099', token: 'interaction-token' };
  const answer = deferred(context, interaction, () => Promise.resolve({ content: 'Done.' }));
  assert.deepEqual(answer, { type: REPLY.DEFERRED, data: { flags: 64 } });
  const broken = deferred(context, interaction, () => Promise.reject(new Error('boom')));
  assert.equal(broken.type, REPLY.DEFERRED);
  await Promise.all(later);
  const edits = bot.discord.calls.filter((call) => call.method === 'PATCH');
  assert.equal(edits[0]?.path, '/api/v10/webhooks/900000000000000099/interaction-token/messages/@original');
  assert.deepEqual(
    edits.map((call) => (JSON.parse(call.body) as { content: string }).content),
    ['Done.', 'Something went wrong. Try again in a minute.'],
  );
});

test('kit: a result Discord has no deferral for yet is sent once more a second later; any other refusal is not', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const bot = await standGateway({});
  const interaction = { application_id: '900000000000000099', token: 'interaction-token' };
  const sentFor = async (answers: RestResult[]) => {
    const sent: unknown[] = [];
    const later: Promise<unknown>[] = [];
    const call = (_method: string, _path: string, options?: CallOptions) => {
      sent.push(recordOf(options?.json).content);
      return Promise.resolve(answers[sent.length - 1] ?? answers.at(-1) ?? assert.fail());
    };
    const context = {
      ...bot.context,
      rest: { ...bot.context.rest, call },
      later: (work: Promise<unknown>) => void later.push(work),
    };
    deferred(context, interaction, () => Promise.resolve({ content: 'Refused.' }));
    for (let turn = 0; turn < 5; turn++) await new Promise((resolve) => setImmediate(resolve));
    const before = sent.length;
    t.mock.timers.tick(DEFERRAL_WAIT_MS);
    await Promise.all(later);
    return [before, sent];
  };
  const refusal = (status: number, code = 0): RestResult => ({
    ok: false,
    status,
    code,
    down: status !== 403,
    message: '',
  });
  const early: RestResult = { ...refusal(404, 10015), down: false } as RestResult;
  const taken: RestResult = { ok: true, status: 200, json: {} };
  assert.deepEqual(await sentFor([early, taken]), [1, ['Refused.', 'Refused.']]);
  assert.deepEqual(await sentFor([early]), [1, ['Refused.', 'Refused.']], 'once more, and no more');
  for (const answer of [taken, refusal(403), refusal(503)])
    assert.deepEqual(await sentFor([answer]), [1, ['Refused.']]);
});

test('kit: settings saved while the old ones are being read are read again, not kept over', async () => {
  const { database } = await standGateway({ automod: { links: 'off' } });
  let release: (() => void) | undefined;
  let held = true;
  const slow: Db = {
    prepare(sql) {
      const statement = database.prepare(sql);
      if (!held || !sql.includes('FROM guild_config')) return statement;
      const first = async <T>(): Promise<T | null> => {
        const row = await bound.first<T>();
        await new Promise<void>((resolve) => (release = resolve));
        return row;
      };
      let bound = statement;
      return { ...statement, bind: (...values) => ((bound = statement.bind(...values)), { ...bound, first }) };
    },
  };
  const configs = createConfigCache(slow, () => 0, 60_000);
  const linksIn = (read: Awaited<ReturnType<typeof configs.get>>) => read?.config.links;
  const reading = configs.get(GUILD, 'automod');
  while (!release) await new Promise((resolve) => setImmediate(resolve));
  database.raw.prepare("UPDATE guild_config SET config = json_set(config, '$.links', 'delete')").run();
  configs.forget(GUILD, 'automod');
  held = false;
  release();
  assert.equal(linksIn(await reading), 'off');
  assert.equal(linksIn(await configs.get(GUILD, 'automod')), 'delete');
});

test('the card colour is the edge of every card that has no colour of its own', async () => {
  const modules = [levelsModule, suggestModule, ticketsModule];
  const settings = {
    core: { accent: '#336699' },
    levels: {},
    suggest: { channel: TEXT_CHANNEL },
    tickets: { panelChannel: TEXT_CHANNEL, logChannel: LOG_CHANNEL },
  };
  const bot = await standEngagement(settings, modules);
  bot.database.raw.prepare('INSERT INTO levels (guild_id, user_id, xp) VALUES (?, ?, 60)').run(GUILD, TARGET);
  const colours: unknown[] = [];
  const keep = (message: unknown) => colours.push(recordOf((recordOf(message).embeds as unknown[])[0]).color);
  for (const name of ['rank', 'leaderboard']) {
    const answer = await levelsModule.command?.(bot.context, interactionFrom(TARGET, { name }), {});
    keep(answer?.data);
  }
  const idea = interactionFrom(TARGET, { name: 'suggest', options: [{ type: 3, name: 'idea', value: 'More boats' }] });
  await suggestModule.command?.(bot.context, idea, await bot.configOf('suggest'));
  await bot.settle();
  const tickets = await bot.configOf('tickets');
  const actor = { id: MOD, name: 'Mod', roles: [], permissions: 0n, owner: true, mayGive: () => null };
  await ticketsModule.actions?.post?.(bot.context, GUILD, {}, actor, tickets);
  bot.world.posts(TEXT_CHANNEL).forEach(keep);
  const press = (word: string, channelId = TEXT_CHANNEL) =>
    ticketsModule.component?.(
      bot.context,
      interactionFrom(TARGET, { customId: 'bot:tickets', channelId }),
      [word],
      tickets,
    );
  await press('open');
  await bot.settle();
  const [channelId = ''] = bot.world.state.channels.keys();
  await press('close', channelId);
  await bot.settle();
  const form = bot.world.state.calls.find((call) => call.path === `/channels/${LOG_CHANNEL}/messages`)?.body;
  assert.ok(form instanceof FormData);
  keep(JSON.parse(textOf(form.get('payload_json'))));
  assert.deepEqual(colours, Array(5).fill(0x336699));
});
