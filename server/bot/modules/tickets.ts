// Tickets: a button opens a private channel that only the member, the staff roles and the bot can see. Closing it
// posts a transcript of its messages as a file in the transcript channel, then deletes the channel; a transcript
// that cannot be posted keeps the ticket open, so no one's words are lost. A ticket channel deleted by hand closes
// its ticket.

import { fillSlots } from '../law/message.ts';
import { type Settings, recordOf, textOf } from '../law/settings.ts';
import {
  BOT_PREFIX,
  type BotContext,
  type Interaction,
  type InteractionReply,
  NO_ANSWER,
  NO_PINGS,
  botUserId,
  cardColour,
  deferred,
  embed,
  holds,
  keepPost,
  optionOf,
  postTo,
  privateReply,
  subcommandOf,
} from '../kit.ts';
import { UNKNOWN } from '../rest.ts';
import type { ServerModule } from './module.ts';

const BIT = Object.freeze({
  MANAGE_CHANNELS: 1n << 4n,
  VIEW: 1n << 10n,
  SEND: 1n << 11n,
  MANAGE_MESSAGES: 1n << 13n,
  EMBED: 1n << 14n,
  ATTACH: 1n << 15n,
  HISTORY: 1n << 16n,
});
const MEMBER_BITS = BIT.VIEW | BIT.SEND | BIT.ATTACH | BIT.HISTORY;
/** The most messages a transcript reads, newest first, before it stops. */
export const TRANSCRIPT_MAX = 1000;
/** A claim older than this, an open with no channel yet or a close under way, was left by work that was cut off. */
const CLAIM_LAPSE_S = 60;

type Member = Interaction['member'];
const staffRolesOf = (config: Settings): string[] =>
  Array.isArray(config.staffRoles) ? config.staffRoles.map(String).filter(Boolean) : [];
const isStaff = (member: Member, config: Settings): boolean =>
  (member?.roles ?? []).some((role) => staffRolesOf(config).includes(role)) ||
  holds(member?.permissions, BIT.MANAGE_CHANNELS);

/** The channel's overwrites: hidden from everyone, open to the member, staff and the bot. */
export function ticketOverwrites(guildId: string, userId: string, staff: readonly string[], botId: string) {
  return [
    { id: guildId, type: 0, allow: '0', deny: String(BIT.VIEW) },
    { id: userId, type: 1, allow: String(MEMBER_BITS), deny: '0' },
    ...staff
      .filter(Boolean)
      .map((roleId) => ({ id: roleId, type: 0, allow: String(MEMBER_BITS | BIT.MANAGE_MESSAGES), deny: '0' })),
    ...(botId ? [{ id: botId, type: 1, allow: String(MEMBER_BITS | BIT.MANAGE_CHANNELS | BIT.EMBED), deny: '0' }] : []),
  ];
}

/** A ticket whose channel is gone is closed, by no one. */
const closeGone = (context: BotContext, guildId: string, channelId: string) =>
  context.database
    .prepare('UPDATE tickets SET closed_at = ? WHERE guild_id = ? AND channel_id = ? AND closed_at = 0')
    .bind(Math.floor(context.now() / 1000), guildId, channelId)
    .run();

/**
 * Close the member's open tickets whose channel Discord no longer has: one deleted by hand where the bot did not hear
 * it, as while the module is off; and let go a claim whose channel was never made. Answers whether it closed any.
 */
async function closeVanished(context: BotContext, guildId: string, userId: string): Promise<boolean> {
  const open = await context.database
    .prepare("SELECT channel_id FROM tickets WHERE guild_id = ? AND user_id = ? AND closed_at = 0 AND channel_id != ''")
    .bind(guildId, userId)
    .all<{ channel_id: string }>();
  const lapsed = await context.database
    .prepare(
      "DELETE FROM tickets WHERE guild_id = ? AND user_id = ? AND closed_at = 0 AND channel_id = '' AND opened_at < ?",
    )
    .bind(guildId, userId, Math.floor(context.now() / 1000) - CLAIM_LAPSE_S)
    .run();
  let closed = lapsed.meta.changes;
  for (const ticket of open.results) {
    const found = await context.rest.get(`/channels/${ticket.channel_id}`);
    if (!found.ok && found.code === UNKNOWN.CHANNEL)
      closed += (await closeGone(context, guildId, ticket.channel_id)).meta.changes;
  }
  return closed > 0;
}

const OPEN_ID = `${BOT_PREFIX}tickets:open`;
/** How far back the button is looked for: the channel it lives in is the bot's to post in, so it is near the end. */
const BUTTON_LOOKBACK = 50;

/**
 * The bot's own post of the Open a ticket button among a channel's latest messages, '' when there is none, or null
 * when Discord did not answer.
 */
async function buttonPostIn(context: BotContext, channelId: string): Promise<string | null> {
  const page = await context.rest.get(`/channels/${channelId}/messages`, { query: { limit: BUTTON_LOOKBACK } });
  if (!page.ok && page.down) return null;
  if (!page.ok || !Array.isArray(page.json)) return '';
  const botId = await botUserId(context.rest, String(context.vars.DISCORD_BOT_TOKEN ?? ''));
  const opens = (message: Settings) =>
    JSON.stringify(Array.isArray(message.components) ? message.components : []).includes(`"${OPEN_ID}"`);
  const found = page.json.map(recordOf).find((message) => recordOf(message.author).id === botId && opens(message));
  return found ? String(found.id) : '';
}

async function openTicket(context: BotContext, guildId: string, member: Member, config: Settings): Promise<string> {
  const userId = String(member?.user?.id ?? '');
  // The count and the claim are one statement, so a double press opens one ticket, not two.
  const claim = () =>
    context.database
      .prepare(
        `INSERT INTO tickets (guild_id, channel_id, user_id, opened_at) SELECT ?, '', ?, ?
         WHERE (SELECT COUNT(*) FROM tickets WHERE guild_id = ? AND user_id = ? AND closed_at = 0) < ? RETURNING id`,
      )
      .bind(guildId, userId, Math.floor(context.now() / 1000), guildId, userId, Number(config.maxOpen))
      .first<{ id: number }>();
  const row = (await claim()) ?? ((await closeVanished(context, guildId, userId)) ? await claim() : null);
  if (!row) return 'You have a ticket open already.';
  const botId = await botUserId(context.rest, String(context.vars.DISCORD_BOT_TOKEN ?? ''));
  const made = await context.rest.post(
    `/guilds/${guildId}/channels`,
    {
      name: `ticket-${row.id}`,
      type: 0,
      ...(config.category ? { parent_id: config.category } : {}),
      permission_overwrites: ticketOverwrites(guildId, userId, staffRolesOf(config), botId),
    },
    { reason: `Ticket ${row.id}` },
  );
  if (!made.ok) {
    await context.database.prepare('DELETE FROM tickets WHERE id = ?').bind(row.id).run();
    return 'The bot could not make the ticket channel. It needs Manage Channels.';
  }
  const channelId = String(recordOf(made.json).id);
  await context.database.prepare('UPDATE tickets SET channel_id = ? WHERE id = ?').bind(channelId, row.id).run();
  await postTo(context.rest, channelId, {
    content: fillSlots(config.openText, { user: `<@${userId}>` }).slice(0, 2000),
    allowed_mentions: { users: [userId] },
    components: [
      { type: 1, components: [{ type: 2, style: 4, label: 'Close', custom_id: `${BOT_PREFIX}tickets:close` }] },
    ],
  });
  return `Your ticket is open: <#${channelId}>`;
}

/** Whether message id `id` is later than `than`: ids are snowflakes, so a longer one is later, then by its digits. */
const laterThan = (id: string, than: string) => (id.length !== than.length ? id.length > than.length : id > than);

/**
 * A ticket's messages later than `after`, oldest first, as text, with the newest one's id (`after`, or '0', when there
 * is none); null when Discord would not give a page of them.
 */
export async function transcript(
  context: BotContext,
  channelId: string,
  after = '',
): Promise<{ text: string; last: string } | null> {
  const all: Settings[] = [];
  let before = '';
  while (all.length < TRANSCRIPT_MAX) {
    const page = await context.rest.get(`/channels/${channelId}/messages`, {
      query: { limit: 100, ...(before ? { before } : {}) },
    });
    if (!page.ok) return null;
    const list = Array.isArray(page.json) ? page.json.map(recordOf) : [];
    const newer = after ? list.filter((message) => laterThan(String(message.id), after)) : list;
    all.push(...newer);
    if (newer.length < 100) break;
    before = textOf(list[list.length - 1]?.id ?? '');
  }
  const last = textOf(all[0]?.id ?? (after || '0'));
  const text = all
    .reverse()
    .map((message) => {
      const attached = Array.isArray(message.attachments) ? message.attachments.map(recordOf) : [];
      const files = attached.map((file) => ` [${String(file.url)}]`).join('');
      const author = recordOf(message.author);
      const name = textOf(author.global_name || author.username || '?');
      return `[${String(message.timestamp)}] ${name}: ${textOf(message.content ?? '')}${files}`;
    })
    .join('\n');
  return { text, last };
}

/**
 * Post in the transcript channel what was written in a ticket after `after`, the newest message an earlier transcript
 * held; nothing when nothing was. Answers why it could not, or '', and the newest message posted.
 */
async function postTranscript(
  context: BotContext,
  guildId: string,
  ticket: { readonly id: number; readonly user_id: string; readonly transcribed_to: string },
  channelId: string,
  closerId: string,
  logChannel: string,
): Promise<{ refused: string; last: string }> {
  const after = ticket.transcribed_to;
  const read = await transcript(context, channelId, after);
  if (read === null) return { refused: 'Ticket still open: the bot could not read it, try again soon.', last: after };
  if (after && !read.text) return { refused: '', last: after };
  const form = new FormData();
  form.append(
    'payload_json',
    JSON.stringify({
      embeds: [
        embed({
          title: `Ticket ${ticket.id} closed`,
          color: await cardColour(context, guildId),
          description: `Opened by <@${ticket.user_id}>, closed by <@${closerId}>.${after ? ' What was written since its last transcript.' : ''}`,
        }),
      ],
      allowed_mentions: NO_PINGS,
    }),
  );
  form.append('files[0]', new Blob([read.text], { type: 'text/plain' }), `ticket-${ticket.id}.txt`);
  const posted = await context.rest.call('POST', `/channels/${logChannel}/messages`, { form });
  return posted.ok
    ? { refused: '', last: read.last }
    : {
        refused: `The bot could not post the transcript in <#${logChannel}>, so the ticket stays open. It needs to send messages and attach files there.`,
        last: after,
      };
}

async function closeTicket(
  context: BotContext,
  guildId: string,
  channelId: string,
  member: Member,
  config: Settings,
): Promise<string> {
  const nowS = Math.floor(context.now() / 1000);
  // a close claimed long ago whose channel still stands was cut off before the delete, so it may be pressed again
  const ticket = await context.database
    .prepare('SELECT * FROM tickets WHERE channel_id = ? AND guild_id = ? AND (closed_at = 0 OR closed_at < ?)')
    .bind(channelId, guildId, nowS - CLAIM_LAPSE_S)
    .first<{ id: number; user_id: string; transcribed_to: string; closed_at: number }>();
  if (!ticket) return 'This is not an open ticket.';
  const userId = String(member?.user?.id ?? '');
  if (userId !== ticket.user_id && !isStaff(member, config))
    return 'Only the member who opened it, or staff, can close a ticket.';
  // The close is claimed first, so two presses of Close at once post one transcript; the newest message posted is read
  // as claimed, so a Close that read the ticket before another reopened it posts only what is newer.
  const claimed = await context.database
    .prepare('UPDATE tickets SET closed_at = ?, closed_by = ? WHERE id = ? AND closed_at = ? RETURNING transcribed_to')
    .bind(nowS, userId, ticket.id, ticket.closed_at)
    .first<{ transcribed_to: string }>();
  if (!claimed) return 'This ticket is closing already.';
  const held = { ...ticket, transcribed_to: claimed.transcribed_to };
  const { refused, last } = config.logChannel
    ? await postTranscript(context, guildId, held, channelId, userId, textOf(config.logChannel))
    : { refused: '', last: held.transcribed_to };
  // A ticket whose transcript or channel Discord refused stays open, so Close can be pressed again; a channel already
  // gone is closed. It keeps the newest message posted, so the next Close posts only what is written after it.
  const deleted =
    !refused && (await context.rest.del(`/channels/${channelId}`, { reason: `Ticket ${ticket.id} closed` }));
  if (deleted && (deleted.ok || deleted.status === 404)) return 'Closed.';
  await context.database
    .prepare("UPDATE tickets SET closed_at = 0, closed_by = '', transcribed_to = ? WHERE id = ?")
    .bind(last, ticket.id)
    .run();
  return refused || 'The bot could not delete this channel, so the ticket stays open. Try again in a minute.';
}

function onComponent(
  context: BotContext,
  interaction: Interaction,
  words: readonly string[],
  config: Settings,
): Promise<InteractionReply> {
  const guildId = String(interaction.guild_id);
  if (words[0] === 'open')
    return Promise.resolve(
      deferred(context, interaction, async () => ({
        content: await openTicket(context, guildId, interaction.member, config),
      })),
    );
  if (words[0] === 'close')
    return Promise.resolve(
      deferred(context, interaction, async () => ({
        content: await closeTicket(context, guildId, String(interaction.channel_id), interaction.member, config),
      })),
    );
  return Promise.resolve(privateReply('That is not a ticket button.'));
}

/** /ticket close, add or remove, inside a ticket. */
async function onCommand(context: BotContext, interaction: Interaction, config: Settings): Promise<InteractionReply> {
  const guildId = String(interaction.guild_id);
  const channelId = String(interaction.channel_id);
  const sub = subcommandOf(interaction);
  if (sub === 'close')
    return deferred(context, interaction, async () => ({
      content: await closeTicket(context, guildId, channelId, interaction.member, config),
    }));
  const ticket = await context.database
    .prepare('SELECT id FROM tickets WHERE channel_id = ? AND guild_id = ? AND closed_at = 0')
    .bind(channelId, guildId)
    .first();
  if (!ticket) return privateReply('Use this inside an open ticket.');
  if (!isStaff(interaction.member, config)) return privateReply('Only staff can change who is in a ticket.');
  const userId = textOf(optionOf(interaction, 'member') ?? '');
  const path = `/channels/${channelId}/permissions/${userId}`;
  return deferred(context, interaction, async () => {
    const done =
      sub === 'add'
        ? await context.rest.put(path, { type: 1, allow: String(MEMBER_BITS), deny: '0' })
        : await context.rest.del(path);
    if (!done.ok) return { content: 'The bot could not change that.' };
    return {
      content: sub === 'add' ? `<@${userId}> can see this ticket now.` : `<@${userId}> can no longer see this ticket.`,
    };
  });
}

const WHO = [{ type: 6, name: 'member', description: 'Who', required: true }];

export const ticketsModule: ServerModule = {
  id: 'tickets',
  commands: [
    {
      name: 'ticket',
      description: 'Manage this ticket',
      type: 1,
      contexts: [0],
      options: [
        { type: 1, name: 'close', description: 'Close it' },
        { type: 1, name: 'add', description: 'Let a member see it', options: WHO },
        { type: 1, name: 'remove', description: 'Take a member out of it', options: WHO },
      ],
    },
  ],
  command: onCommand,
  component: onComponent,
  events: {
    async CHANNEL_DELETE(context, data) {
      if (data.guild_id && data.id) await closeGone(context, textOf(data.guild_id), textOf(data.id));
    },
  },
  views: {
    async open(context, guildId) {
      const rows = await context.database
        .prepare('SELECT * FROM tickets WHERE guild_id = ? ORDER BY id DESC LIMIT 50')
        .bind(guildId)
        .all<{ id: number; user_id: string; closed_at: number; opened_at: number }>();
      return {
        rows: rows.results.map((row) => ({
          id: Number(row.id),
          user: String(row.user_id),
          state: row.closed_at ? 'Closed' : 'Open',
          when: Number(row.opened_at),
        })),
      };
    },
  },
  actions: {
    async post(context, guildId, _input, _actor, config) {
      if (!config.panelChannel) return { ok: false, message: 'Choose the channel for the button first.' };
      const channel = textOf(config.panelChannel);
      const message = {
        embeds: [
          embed({
            title: textOf(config.panelTitle ?? ''),
            description: textOf(config.panelText ?? ''),
            color: await cardColour(context, guildId),
          }),
        ],
        components: [{ type: 1, components: [{ type: 2, style: 1, label: 'Open a ticket', custom_id: OPEN_ID }] }],
      };
      // Posting again, after its words are changed, updates the button already there rather than adding another.
      const kept = await buttonPostIn(context, channel);
      if (kept === null) return { ok: false, message: NO_ANSWER };
      const { edited, fault } = await keepPost(context.rest, channel, kept, message);
      return { ok: !fault, message: fault || (edited ? 'The button is updated.' : 'The button is posted.') };
    },
  },
};
