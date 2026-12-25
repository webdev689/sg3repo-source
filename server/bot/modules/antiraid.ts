// The raid guard. Joins are counted in the Gateway object's memory; enough inside the window starts raid mode, kept in
// the database so a restart does not end it. In raid mode, each new member is reported, timed out or kicked, and the
// server's verification level can be raised and given back when the clock ends raid mode. Very new accounts can be
// dealt with at any time.

import { recordOf, type Settings, textOf } from '../law/settings.ts';
import { type BotContext, NO_ANSWER, durationWords, embed, postTo, snowflakeTime, userLabel } from '../kit.ts';
import type { EventData, EventHandler, ServerModule } from './module.ts';
import { COLOURS } from '../law/message.ts';

/** Discord's verification level that asks for a verified phone. */
export const VERIFY_HIGH = 3;
/** How long a new account's time-out lasts. */
export const YOUNG_TIMEOUT_S = 86_400;
/** The raids one clock tick ends. */
const ENDS_A_TICK = 25;

interface RaidRow {
  readonly guild_id: string;
  readonly started_at: number;
  readonly until_s: number;
  readonly prior_level: number;
}

const raidOf = (context: BotContext, guildId: string) =>
  context.database.prepare('SELECT * FROM raid_mode WHERE guild_id = ?').bind(guildId).first<RaidRow>();

/** The raid as read for each event under way: every module that heeds it as a member comes or goes shares one read. */
const readFor = new WeakMap<EventData, Promise<RaidRow | null>>();

function raidFor(context: BotContext, data: EventData): Promise<RaidRow | null> {
  const held = readFor.get(data);
  if (held) return held;
  const read = raidOf(context, String(data.guild_id));
  readFor.set(data, read);
  // one that fails is not shared: the next module asks for itself, so a raider is still dealt with
  read.catch(() => readFor.delete(data));
  return read;
}

/** Whether raid mode is on, as an event is handled. Nothing posts for each member who comes or goes meanwhile: the
 *  Gateway hears one event at a time, and a post's rate limit would hold the time-outs of those who join after. */
export const raidOn = async (context: BotContext, data: EventData): Promise<boolean> =>
  !!(await raidFor(context, data));

const DEALT_WORDS: Readonly<Record<string, string>> = { alert: 'reported', kick: 'kicked', timeout: 'timed out' };

/** Start raid mode, or lengthen it if it is on. Answers words for whoever started it. */
export async function startRaid(context: BotContext, guildId: string, config: Settings, minutes: number, why: string) {
  const nowS = Math.floor(context.now() / 1000);
  const untilS = nowS + minutes * 60;
  // The row is claimed first: of two starts at once (a panel press beside a burst of joins), one starts raid mode
  // and the other lengthens it, and neither fails.
  const claimed = await context.database
    .prepare(
      'INSERT INTO raid_mode (guild_id, started_at, until_s, prior_level) VALUES (?, ?, ?, -1) ON CONFLICT(guild_id) DO NOTHING RETURNING guild_id',
    )
    .bind(guildId, nowS, untilS)
    .first();
  if (!claimed) {
    await context.database
      .prepare('UPDATE raid_mode SET until_s = MAX(until_s, ?) WHERE guild_id = ?')
      .bind(untilS, guildId)
      .run();
    return { ok: true, message: 'Raid mode was already on; it now lasts longer.' };
  }
  let prior = -1;
  if (config.raiseVerification) {
    const guild = await context.rest.get(`/guilds/${guildId}`);
    const level = guild.ok ? Number(recordOf(guild.json).verification_level) : VERIFY_HIGH;
    if (level < VERIFY_HIGH) {
      const raised = await context.rest.patch(
        `/guilds/${guildId}`,
        { verification_level: VERIFY_HIGH },
        { reason: 'Raid mode' },
      );
      if (raised.ok) prior = level;
    }
  }
  if (prior >= 0)
    await context.database
      .prepare('UPDATE raid_mode SET prior_level = ? WHERE guild_id = ?')
      .bind(prior, guildId)
      .run();
  const dealt = DEALT_WORDS[String(config.raidAction)] ?? 'kicked';
  await postTo(context.rest, textOf(config.alertChannel ?? ''), {
    embeds: [
      embed({
        title: 'Raid mode on',
        color: COLOURS.hot,
        description: `${why} For ${durationWords(minutes * 60)}, members who join are ${dealt}.`,
        timestamp: context.now(),
      }),
    ],
  });
  return { ok: true, message: `Raid mode is on for ${durationWords(minutes * 60)}.` };
}

export async function endRaid(context: BotContext, guildId: string, config: Settings, why: string) {
  const raid = await raidOf(context, guildId);
  if (!raid) return { ok: false, message: 'Raid mode is not on.' };
  if (Number(raid.prior_level) >= 0) {
    const given = await context.rest.patch(
      `/guilds/${guildId}`,
      { verification_level: Number(raid.prior_level) },
      { reason: 'Raid mode ended' },
    );
    // The row holds the level to give back, so it is kept while Discord does not answer: the clock tries again the
    // next minute, and a person is told to. A refusal is final.
    if (!given.ok && given.down) return { ok: false, message: NO_ANSWER };
  }
  await context.database.prepare('DELETE FROM raid_mode WHERE guild_id = ?').bind(guildId).run();
  await postTo(context.rest, textOf(config.alertChannel ?? ''), {
    embeds: [embed({ title: 'Raid mode off', color: COLOURS.ice, description: why, timestamp: context.now() })],
  });
  return { ok: true, message: 'Raid mode is off.' };
}

/** Deal with one member: report (nothing more), time out for `timeoutS`, or kick. */
async function deal(
  context: BotContext,
  guildId: string,
  userId: string,
  how: unknown,
  timeoutS: number,
  reason: string,
) {
  const member = `/guilds/${guildId}/members/${userId}`;
  if (how === 'kick') await context.rest.del(member, { reason });
  if (how === 'timeout') {
    const until = new Date(context.now() + timeoutS * 1000).toISOString();
    await context.rest.patch(member, { communication_disabled_until: until }, { reason });
  }
}

/** Tell the alert channel of one member who joined, with their account's age. */
async function report(context: BotContext, config: Settings, title: string, user: Settings, ageMs: number) {
  await postTo(context.rest, textOf(config.alertChannel ?? ''), {
    embeds: [
      embed({
        title,
        color: COLOURS.gold,
        description: `${userLabel(user)}: the account is ${durationWords(ageMs / 1000)} old.`,
        timestamp: context.now(),
      }),
    ],
  });
}

/** How many joiners raid mode set to only report tells one by one, before it tells them in groups. */
export const RAID_TOLD_ONE_BY_ONE = 5;
/** How many joiners each later post counts, so a large raid is a few posts rather than one each, which would hold the
 *  Gateway's one queue on the channel's rate limit for minutes. */
export const RAID_TOLD_GROUP = 25;

/** Tell of one more joiner in raid mode: the first few one by one, then one post for each full group. */
async function tellJoiner(
  context: BotContext,
  config: Settings,
  told: { key: string; nowMs: number },
  user: Settings,
  ageMs: number,
): Promise<void> {
  const memory = context.memory ?? new Map<string, unknown>();
  const held = memory.get(told.key);
  // one entry with `at`, the shape the core's memory pruning reads an entry's age by
  const count = (Array.isArray(held) ? Number(recordOf(held[0]).count) || 0 : 0) + 1;
  memory.set(told.key, [{ at: told.nowMs, count }]);
  if (count <= RAID_TOLD_ONE_BY_ONE) return report(context, config, 'Joined in raid mode', user, ageMs);
  if ((count - RAID_TOLD_ONE_BY_ONE) % RAID_TOLD_GROUP !== 0) return;
  await postTo(context.rest, textOf(config.alertChannel ?? ''), {
    embeds: [
      embed({ title: `${RAID_TOLD_GROUP} more joined in raid mode`, color: COLOURS.gold, timestamp: context.now() }),
    ],
  });
}

const events: Readonly<Record<string, EventHandler>> = {
  async GUILD_MEMBER_ADD(context, data, config) {
    const user = recordOf(data.user);
    if (user.bot) return;
    const userId = String(user.id);
    const guildId = String(data.guild_id);
    const now = context.now();
    const memory = context.memory ?? new Map<string, unknown>();
    const key = `antiraid:${guildId}`;
    const windowMs = Number(config.joinSeconds) * 1000;
    const held = memory.get(key);
    // held as entries with `at`, the shape the core's memory pruning reads a list's age by
    const joins = (Array.isArray(held) ? (held as { at: number }[]) : []).filter((join) => now - join.at <= windowMs);
    joins.push({ at: now });
    memory.set(key, joins);
    let raid = await raidFor(context, data);
    if (!raid && joins.length >= Number(config.joinCount)) {
      const why = `${joins.length} members joined within ${durationWords(Number(config.joinSeconds))}.`;
      await startRaid(context, guildId, config, Number(config.raidMinutes), why);
      readFor.delete(data);
      raid = await raidFor(context, data);
    }
    const ageMs = now - snowflakeTime(userId);
    if (raid) {
      const left = Math.max(60, Number(raid.until_s) - Math.floor(now / 1000));
      await deal(context, guildId, userId, config.raidAction, left, 'Raid mode');
      // a kick or a time-out shows in Discord's audit log; a joiner only reported is told of here
      if (config.raidAction === 'alert')
        await tellJoiner(
          context,
          config,
          { key: `antiraid-told:${guildId}:${raid.started_at}`, nowMs: now },
          user,
          ageMs,
        );
      return;
    }
    const youngDays = Number(config.minAccountDays) || 0;
    if (youngDays <= 0 || ageMs >= youngDays * 86_400_000) return;
    await deal(context, guildId, userId, config.youngAction, YOUNG_TIMEOUT_S, 'A very new account');
    await report(context, config, 'New account joined', user, ageMs);
  },
};

/** End the raids whose time is up. */
async function minute(context: BotContext): Promise<void> {
  const due = await context.database
    .prepare('SELECT guild_id FROM raid_mode WHERE until_s <= ? LIMIT ?')
    .bind(Math.floor(context.now() / 1000), ENDS_A_TICK)
    .all<{ guild_id: string }>();
  for (const row of due.results ?? []) {
    const found = await context.config(String(row.guild_id), 'antiraid');
    await endRaid(context, String(row.guild_id), found?.config ?? {}, 'Its time is up.');
  }
}

export const antiraidModule: ServerModule = {
  id: 'antiraid',
  events,
  minute,
  actions: {
    start: (context, guildId, input, actor, config) =>
      startRaid(context, guildId, config, Number(input.minutes), `Started by ${actor.name}.`),
    end: (context, guildId, _input, actor, config) => endRaid(context, guildId, config, `Ended by ${actor.name}.`),
  },
};
