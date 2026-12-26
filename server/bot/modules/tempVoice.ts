// Voice rooms: joining the hub channel makes the member a voice room of their own, which they may rename and manage,
// and moves them into it. When the last member leaves, the room is deleted. Who sits where is the Gateway's cache.
// A room no one could be moved into goes at once, and one left empty while the bot was away goes when it is back.

import { PERMISSION, basePermissions, bitsOf } from '../law/access.ts';
import { fillSlots } from '../law/message.ts';
import { recordOf, recordsOf, textOf } from '../law/settings.ts';
import { type BotContext, botUserId } from '../kit.ts';
import { idsOf } from './moderationCases.ts';
import type { EventHandler, ServerModule } from './module.ts';

/** Manage Channels, Connect and Move Members: the owner may rename the room, lock it and still get in, and run it. */
const ROOM_OWNER_BITS = PERMISSION.MANAGE_CHANNELS | PERMISSION.CONNECT | PERMISSION.MOVE_MEMBERS;
/** What keeps a room private, asked for even where the bot lacks it: Discord then refuses the room, never opens one. */
const PRIVATE_BITS = PERMISSION.VIEW_CHANNEL | PERMISSION.CONNECT;
const VOICE = 2;

async function dropRoom(context: BotContext, roomId: string): Promise<void> {
  const deleted = await context.rest.del(`/channels/${roomId}`, { reason: 'Voice room empty' });
  // kept while Discord does not answer, so the server's next arrival deletes it
  if (!deleted.ok && deleted.down) return;
  await context.database.prepare('DELETE FROM temp_voice WHERE channel_id = ?').bind(roomId).run();
}

/** What the bot may set on a channel. Discord refuses one that sets a permission the bot does not hold in the server,
 *  and Manage Roles from any but an administrator. All of them while it is not known what the bot holds. */
async function settable(context: BotContext, guildId: string): Promise<bigint> {
  const [botId, snapshot] = await Promise.all([
    botUserId(context.rest, String(context.vars.DISCORD_BOT_TOKEN ?? '')),
    context.snapshot(guildId),
  ]);
  const member = botId && snapshot ? await context.rest.get(`/guilds/${guildId}/members/${botId}`) : null;
  if (!snapshot || !member?.ok) return PERMISSION.ALL;
  const server = { id: guildId, owner_id: snapshot.ownerId, roles: snapshot.roles };
  const held = basePermissions(server, { user_id: botId, roles: idsOf(recordOf(member.json).roles) });
  return held === PERMISSION.ALL ? held : (held & ~PERMISSION.MANAGE_ROLES) | PRIVATE_BITS;
}

/**
 * A room's permissions: its category's as far as the bot may set them, which a channel made with any of its own would
 * not take, and over them the owner's. Null while the category cannot be read: a private category never gets a room
 * open to everyone.
 */
async function roomOverwrites(context: BotContext, guildId: string, categoryId: string, ownerId: string) {
  const category = categoryId ? await context.rest.get(`/channels/${categoryId}`) : null;
  if (category && !category.ok) return null;
  const taken = recordsOf(recordOf(category?.json).permission_overwrites);
  const may = taken.length ? await settable(context, guildId) : 0n;
  const theirs = taken.find((over) => over.id === ownerId);
  return [
    ...taken
      .filter((over) => over !== theirs)
      .map(({ id, type, allow, deny }) => ({
        ...{ id, type },
        ...{ allow: String(bitsOf(allow) & may), deny: String(bitsOf(deny) & may) },
      })),
    {
      id: ownerId,
      type: 1,
      allow: String((bitsOf(theirs?.allow) & may) | ROOM_OWNER_BITS),
      deny: String(bitsOf(theirs?.deny) & may & ~ROOM_OWNER_BITS),
    },
  ];
}

/** The server arrives with everyone in voice now: a room with no one in it was left while the bot was away. */
const onGuild: EventHandler = async (context, data) => {
  if (data.unavailable) return;
  const states = recordsOf(data.voice_states);
  const seated = new Set(states.map((state) => textOf(state.channel_id ?? '')));
  const rooms = await context.database
    .prepare('SELECT channel_id FROM temp_voice WHERE guild_id = ?')
    .bind(String(data.id))
    .all<{ channel_id: string }>();
  for (const room of rooms.results) if (!seated.has(String(room.channel_id))) await dropRoom(context, room.channel_id);
};

const onVoice: EventHandler = async (context, data, config) => {
  const guildId = String(data.guild_id);
  const userId = String(data.user_id);
  const left = textOf(recordOf(data.previous).channelId ?? '');
  const joined = data.channel_id ? textOf(data.channel_id) : '';
  // a mute, a deafen or a camera comes as the same event, the channel unchanged: only a move is read here
  if (left === joined) return;
  if (left && !(context.cache?.inVoice(guildId) ?? []).some((seat) => seat.channelId === left)) {
    const room = await context.database
      .prepare('SELECT channel_id FROM temp_voice WHERE channel_id = ?')
      .bind(left)
      .first();
    if (room) await dropRoom(context, left);
  }
  if (!config.hub || joined !== config.hub) return;
  const member = recordOf(data.member);
  const user = recordOf(member.user);
  // a channel's name is shown as it is, never read as markdown, so the member's name goes in unescaped
  const name = fillSlots(config.name, {
    name: textOf(member.nick || user.global_name || user.username || 'Member'),
  }).slice(0, 100);
  const limit = Number(config.limit) || 0;
  const permission_overwrites = await roomOverwrites(context, guildId, textOf(config.category ?? ''), userId);
  if (!permission_overwrites) return;
  const made = await context.rest.post(
    `/guilds/${guildId}/channels`,
    {
      name,
      type: VOICE,
      ...(config.category ? { parent_id: config.category } : {}),
      ...(limit ? { user_limit: limit } : {}),
      permission_overwrites,
    },
    { reason: 'Voice room' },
  );
  if (!made.ok) return;
  const roomId = String(recordOf(made.json).id);
  await context.database
    .prepare('INSERT INTO temp_voice (channel_id, guild_id, owner_id, made_at) VALUES (?, ?, ?, ?)')
    .bind(roomId, guildId, userId, Math.floor(context.now() / 1000))
    .run();
  const moved = await context.rest.patch(
    `/guilds/${guildId}/members/${userId}`,
    { channel_id: roomId },
    { reason: 'Voice room' },
  );
  // not moved (no Move Members, or they left the hub first): no one will ever leave the room, so it goes now
  if (!moved.ok) await dropRoom(context, roomId);
};

export const tempVoiceModule: ServerModule = {
  id: 'tempvoice',
  events: { GUILD_CREATE: onGuild, VOICE_STATE_UPDATE: onVoice },
};
