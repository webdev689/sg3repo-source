import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ADMIN_ROLE, GUILD, MOD, MOD_ROLE, OWNER, TARGET, TEXT_CHANNEL, countOf } from '../botForTests.ts';
import { type Settings, recordOf } from '../law/settings.ts';
import { type ExtraRoute, standEngagement } from './engagementForTests.ts';
import { starboardModule } from './starboard.ts';

const STARS = '900000000000000070';
const OTHER = '900000000000000013';
const STARRED = '100000000000000001';
const VIEW = String(1n << 10n);
const hidden = { id: GUILD, type: 0, allow: '0', deny: VIEW };
const shownTo = (id: string) => ({ id, type: 0, allow: VIEW, deny: '0' });

/** A server whose starboard and its channel for talk are open to everyone, and a message there with `starred`'s stars,
 *  which Discord names as `emoji`. */
async function standStars(config: Settings, emoji = '⭐') {
  const bot = await standEngagement({ starboard: { channel: STARS, ...config } }, [starboardModule]);
  const starred = { count: 2, users: [MOD, OTHER] };
  /** What Discord answers for a channel: one no one has set is not found. */
  const channel = (id: string, permission_overwrites: object[], more: Settings = {}) =>
    bot.world.state.channels.set(id, { id, type: 0, permission_overwrites, ...more });
  channel(STARS, []);
  channel(TEXT_CHANNEL, []);
  const message = (channelId: string | undefined) => ({
    id: STARRED,
    channel_id: channelId,
    author: { id: TARGET, username: 'user12' },
    content: 'a fine screenshot',
    timestamp: new Date().toISOString(),
    reactions: [{ emoji: { name: emoji }, count: starred.count }],
  });
  bot.world.state.extra = [
    [
      'GET',
      new RegExp(`^/channels/\\d+/messages/${STARRED}$`),
      (_body, path) => Response.json(message(path.split('/')[2])),
    ],
    ['GET', /\/reactions\//, () => Response.json(starred.users.map((id) => ({ id })))],
  ];
  const react = (channelId = TEXT_CHANNEL, type = 'MESSAGE_REACTION_ADD', name = emoji) =>
    bot.send(type, { guild_id: GUILD, channel_id: channelId, message_id: STARRED, user_id: MOD, emoji: { name } });
  /** The posts the board holds once a message in a channel is starred. */
  const shown = async (channelId: string) => {
    bot.database.raw.exec('DELETE FROM starboard_posts');
    const before = bot.world.posts(STARS).length;
    await react(channelId);
    return bot.world.posts(STARS).length - before;
  };
  return { bot, starred, channel, react, shown };
}

test("starboard: shown at the threshold without the author's own star, kept counted, and taken down below it", async () => {
  const { bot, starred, react } = await standStars({ threshold: 2 });
  starred.users = [TARGET, MOD];
  await react();
  assert.equal(bot.world.posts(STARS).length, 0, "two stars, one the author's own, is one");
  starred.count = 3;
  starred.users = [TARGET, MOD, OTHER];
  await react();
  assert.match(String(bot.world.posts(STARS)[0]?.content), /\*\*2\*\*/);
  starred.count = 4;
  starred.users.push(OWNER);
  await react();
  assert.match(String(recordOf(bot.world.state.edits.at(-1)).content), /\*\*3\*\*/);
  assert.equal(bot.world.posts(STARS).length, 1, 'the same post is edited');
  starred.count = 1;
  starred.users = [OTHER];
  await react(TEXT_CHANNEL, 'MESSAGE_REACTION_REMOVE');
  assert.equal(countOf(bot.database, 'SELECT COUNT(*) AS count FROM starboard_posts'), 0);
  assert.ok(
    bot.world.state.calls.some((call) => call.method === 'DELETE' && call.path.startsWith(`/channels/${STARS}/`)),
  );
});

test('starboard: another emoji, an ignored channel and the board itself are never counted', async () => {
  const { bot, react } = await standStars({ threshold: 1, ignoreChannels: [TEXT_CHANNEL] });
  await react(TEXT_CHANNEL);
  await react(STARS);
  await react(OTHER, 'MESSAGE_REACTION_ADD', '🔥');
  assert.equal(bot.world.state.calls.length, 0, 'Discord is never asked');
});

test('starboard: a star set with the sign some keyboards end it with counts the plain stars Discord names', async () => {
  const { bot, starred, react } = await standStars({ threshold: 1, emoji: '⭐\uFE0F' });
  starred.users = [TARGET, MOD];
  await react();
  assert.match(String(bot.world.posts(STARS)[0]?.content), /\*\*1\*\*/, "the author's own is still left out");
  const asked = bot.world.state.calls.find((call) => call.path.includes('/reactions/'));
  assert.ok(asked?.path.endsWith(`/reactions/${encodeURIComponent('⭐')}`), 'asked for as Discord names it');
});

test('starboard: a board post Discord fails to edit is left as it is, never posted twice', async () => {
  const { bot, starred, react } = await standStars({ threshold: 1 });
  await react();
  assert.equal(bot.world.posts(STARS).length, 1, 'shown on the board');
  const down: ExtraRoute = ['PATCH', /\/messages\/\d+$/, () => Response.json({ message: 'down' }, { status: 500 })];
  bot.world.state.extra.push(down);
  starred.count = 3;
  await react();
  assert.equal(bot.world.posts(STARS).length, 1, 'no second post of the message while the edit fails');
});

test('starboard: a message from a channel not open to all who see the board is never shown on it', async () => {
  const { bot, channel, shown, react } = await standStars({ threshold: 1 });
  const ticket = '900000000000000081';
  channel(ticket, [hidden, shownTo(MOD_ROLE), { id: TARGET, type: 1, allow: VIEW, deny: '0' }]);
  assert.equal(await shown(ticket), 0, 'a ticket');
  assert.equal(await shown(TEXT_CHANNEL), 1, 'an open channel');
  assert.equal(await shown('900000000000000082'), 0, 'a channel that cannot be read');
  const thread = '900000000000000083';
  channel(thread, [], { type: 11, parent_id: TEXT_CHANNEL });
  assert.equal(await shown(thread), 1, 'a thread in an open channel');
  channel(thread, [], { type: 11, parent_id: ticket });
  assert.equal(await shown(thread), 0, 'a thread in a hidden one');
  channel(thread, [], { type: 12, parent_id: TEXT_CHANNEL });
  assert.equal(await shown(thread), 0, 'a private thread');
  // one already shown, whose channel was closed since
  await shown(TEXT_CHANNEL);
  channel(TEXT_CHANNEL, [hidden]);
  const edits = bot.world.state.edits.length;
  await react();
  assert.equal(bot.world.state.edits.length, edits, 'its new words do not reach the board');
});

test('starboard: where a role opens the channels, the board shows what every role that sees it can read', async () => {
  const { bot, channel, shown } = await standStars({ threshold: 1 });
  const [members, staff] = ['900000000000000084', '900000000000000085'];
  channel(STARS, [hidden, shownTo(MOD_ROLE)]);
  channel(members, [hidden, shownTo(MOD_ROLE), shownTo(ADMIN_ROLE)]);
  channel(staff, [hidden, shownTo(ADMIN_ROLE)]);
  const role = (id: string, permissions: string) => ({ id, name: id, position: 0, permissions });
  const rolesAre = (everyone: string, admins: string) =>
    bot.send('GUILD_UPDATE', {
      id: GUILD,
      roles: [role(GUILD, everyone), role(MOD_ROLE, '0'), role(ADMIN_ROLE, admins)],
    });
  await rolesAre(VIEW, '0');
  assert.deepEqual([await shown(members), await shown(staff)], [1, 0]);
  // everyone shut out by the role itself, no channel saying so
  await rolesAre('0', '0');
  channel(STARS, [shownTo(MOD_ROLE)]);
  channel(members, [shownTo(MOD_ROLE)]);
  channel(staff, [shownTo(ADMIN_ROLE)]);
  assert.deepEqual([await shown(members), await shown(staff)], [1, 0]);
  // an administrator sees every channel, whatever it says
  await rolesAre('0', String(1n << 3n));
  assert.deepEqual([await shown(members), await shown(staff)], [1, 0]);
  // a role shut out of a channel open to everyone else, by itself and beside the role that opens the board
  await rolesAre(VIEW, '0');
  channel(members, [{ id: ADMIN_ROLE, type: 0, allow: '0', deny: VIEW }]);
  channel(STARS, []);
  assert.equal(await shown(members), 0);
  channel(STARS, [hidden, shownTo(MOD_ROLE)]);
  assert.equal(await shown(members), 0);
  channel(members, [{ id: ADMIN_ROLE, type: 0, allow: '0', deny: VIEW }, shownTo(MOD_ROLE)]);
  assert.equal(await shown(members), 1, 'whoever sees the board has the role that opens the channel');
});
