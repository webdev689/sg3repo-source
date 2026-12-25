import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GUILD, MOD_ROLE, TARGET, TEXT_CHANNEL } from '../botForTests.ts';
import { ROLEMENUS_SHAPE } from '../law/communityShape.ts';
import { emojiOf } from '../law/message.ts';
import { salvage, validate } from '../law/settings.ts';
import type { RestResult } from '../rest.ts';
import { actorOf, interactionFrom, standCommunity } from './communityForTests.ts';
import { type Menu, applyChoice, menuMessage, roleMenusModule } from './roleMenus.ts';

const ROLE_A = '900000000000000041';
const ROLE_B = '900000000000000042';
const MENU: Menu = {
  name: 'colours',
  channel: TEXT_CHANNEL,
  title: 'Colours',
  description: '',
  style: 'buttons',
  mode: 'toggle',
  options: [
    { role: ROLE_A, label: 'Red', emoji: '🔴' },
    { role: ROLE_B, label: '', emoji: '<:blue:900000000000000099>' },
  ],
};
type Component = { custom_id: string; label: string; emoji?: unknown; max_values?: number };
const componentsOf = (message: ReturnType<typeof menuMessage>) =>
  (message.components[0]?.components ?? []) as Component[];

test('role menus: the message each style is posted as', () => {
  const names = new Map([[ROLE_B, 'Blue']]);
  const buttons = componentsOf(menuMessage(MENU, names, 0x336699));
  assert.deepEqual(
    buttons.map((button) => [button.custom_id, button.label]),
    [
      [`bot:rolemenus:colours:${ROLE_A}`, 'Red'],
      [`bot:rolemenus:colours:${ROLE_B}`, 'Blue'],
    ],
  );
  assert.deepEqual(buttons[1]?.emoji, { id: '900000000000000099', name: 'blue', animated: false });
  const list = componentsOf(menuMessage({ ...MENU, style: 'select', mode: 'unique' }, names, 0x336699));
  assert.equal(list[0]?.max_values, 1);
  const reactions = menuMessage({ ...MENU, style: 'reactions' }, names, 0x336699);
  assert.deepEqual(reactions.components, []);
  assert.match(String(reactions.embeds[0]?.description), /🔴 Red/);
  assert.equal(emojiOf(''), null);
});

test('role menus: a press toggles, one-at-a-time takes the others, kept roles stay, and only offered roles move', async () => {
  const bot = await standCommunity({}, []);
  bot.world.members.set(TARGET, { roles: [] });
  const member = () => [...(bot.world.members.get(TARGET)?.roles ?? [])];
  const choose = (menu: Menu, roles: string[], how: 'press' | 'pick' = 'press') =>
    applyChoice(bot.context, GUILD, TARGET, member(), menu, roles, how);
  await choose(MENU, [ROLE_A]);
  assert.deepEqual(member(), [ROLE_A]);
  await choose(MENU, [ROLE_A]);
  assert.deepEqual(member(), []);
  bot.world.members.set(TARGET, { roles: [ROLE_A] });
  await choose({ ...MENU, mode: 'unique' }, [ROLE_B]);
  assert.deepEqual(member(), [ROLE_B]);
  await choose({ ...MENU, mode: 'keep' }, [ROLE_B]);
  assert.deepEqual(member(), [ROLE_B], 'a kept role is not taken back');
  await choose(MENU, [MOD_ROLE]);
  assert.deepEqual(member(), [ROLE_B], 'a role the menu does not offer is never given');
  await choose(MENU, [ROLE_A], 'pick');
  assert.deepEqual(member(), [ROLE_A], "a pick sets the menu's roles to the ones picked");
  await choose(MENU, [ROLE_B, MOD_ROLE], 'pick');
  assert.deepEqual(member(), [ROLE_B], 'a pick never gives a role the menu does not offer');
});

test('role menus: publishing posts, then edits; a reactions menu reacts and answers reactions', async () => {
  const bot = await standCommunity({ rolemenus: { menus: [{ ...MENU, style: 'reactions' }] } }, [roleMenusModule]);
  const config = await bot.settingsOf('rolemenus');
  const publish = roleMenusModule.actions?.publish;
  assert.ok(publish);
  const posted = await publish(bot.context, GUILD, { name: 'colours' }, actorOf(), config);
  assert.equal(posted.message, 'The menu was posted.');
  assert.deepEqual(bot.world.reactions, ['🔴', 'blue:900000000000000099']);
  const again = await publish(bot.context, GUILD, { name: 'colours' }, actorOf(), config);
  assert.equal(again.message, 'The menu was updated.');
  assert.equal(bot.posts(TEXT_CHANNEL).length, 1, 'publishing again edits the same message');
  const messageId = bot.posts(TEXT_CHANNEL)[0]?.id;
  bot.world.members.set(TARGET, { roles: [] });
  const emoji = { name: 'blue', id: '900000000000000099' };
  await bot.send('MESSAGE_REACTION_ADD', { guild_id: GUILD, message_id: messageId, user_id: TARGET, emoji });
  assert.deepEqual(bot.world.members.get(TARGET)?.roles, [ROLE_B]);
  await bot.send('MESSAGE_REACTION_REMOVE', { guild_id: GUILD, message_id: messageId, user_id: TARGET, emoji });
  assert.deepEqual(bot.world.members.get(TARGET)?.roles, []);
  const press = interactionFrom(TARGET, { custom_id: `bot:rolemenus:colours:${ROLE_A}` }, { type: 3 });
  const pressed = await roleMenusModule.component?.(bot.context, press, ['colours', ROLE_A], config);
  assert.equal(pressed?.data?.flags, 64);
  await bot.settle();
  assert.equal(bot.world.answers.at(-1)?.content, `Given: <@&${ROLE_A}>.`);
  const gone = await roleMenusModule.component?.(bot.context, press, ['gone', ROLE_A], config);
  assert.equal(gone?.data?.content, 'This menu is no longer offered.');
});

test('role menus: only a reactions menu answers reactions, and with none no reaction asks the database anything', async () => {
  const bot = await standCommunity({ rolemenus: { menus: [MENU] } }, [roleMenusModule]);
  const config = await bot.settingsOf('rolemenus');
  await roleMenusModule.actions?.publish?.(bot.context, GUILD, { name: 'colours' }, actorOf(), config);
  bot.world.members.set(TARGET, { roles: [ROLE_B] });
  const messageId = bot.posts(TEXT_CHANNEL)[0]?.id;
  const react = (type: string, emoji: object) =>
    bot.send(type, { guild_id: GUILD, message_id: messageId, user_id: TARGET, emoji });
  let asked = 0;
  const prepare = bot.database.prepare.bind(bot.database);
  bot.database.prepare = (sql) => (asked++, prepare(sql));
  await react('MESSAGE_REACTION_ADD', { name: '🔴' });
  await react('MESSAGE_REACTION_REMOVE', { name: 'blue', id: '900000000000000099' });
  assert.deepEqual(bot.world.members.get(TARGET)?.roles, [ROLE_B], 'the buttons alone change its roles');
  assert.equal(asked, 0);
});

test('role menus: an emoji set with the sign some keyboards end it with is the same emoji', async () => {
  const options = [{ role: ROLE_A, label: 'Star', emoji: '⭐\uFE0F' }];
  const bot = await standCommunity({ rolemenus: { menus: [{ ...MENU, style: 'reactions', options }] } }, [
    roleMenusModule,
  ]);
  const config = await bot.settingsOf('rolemenus');
  await roleMenusModule.actions?.publish?.(bot.context, GUILD, { name: 'colours' }, actorOf(), config);
  bot.world.members.set(TARGET, { roles: [] });
  const reaction = { message_id: bot.posts(TEXT_CHANNEL)[0]?.id, user_id: TARGET, emoji: { name: '⭐' } };
  await bot.send('MESSAGE_REACTION_ADD', { guild_id: GUILD, ...reaction });
  assert.deepEqual(bot.world.members.get(TARGET)?.roles, [ROLE_A]);
});

test('role menus: where one is chosen at a time, a new role Discord refuses leaves the member the one they had', async () => {
  const bot = await standCommunity({}, []);
  bot.world.members.set(TARGET, { roles: [ROLE_A] });
  bot.world.refusedRoles.add(ROLE_B);
  for (const how of ['press', 'pick'] as const) {
    const change = await applyChoice(bot.context, GUILD, TARGET, [ROLE_A], { ...MENU, mode: 'unique' }, [ROLE_B], how);
    assert.deepEqual([change.given, change.taken, change.notGiven, change.notTaken], [[], [], [ROLE_B], []], how);
    assert.deepEqual(bot.world.members.get(TARGET)?.roles, [ROLE_A]);
  }
});

test('role menus: a reaction from a member Discord cannot read changes no role', async () => {
  const menus = [{ ...MENU, style: 'reactions', mode: 'unique' }];
  const bot = await standCommunity({ rolemenus: { menus } }, [roleMenusModule]);
  const config = await bot.settingsOf('rolemenus');
  await roleMenusModule.actions?.publish?.(bot.context, GUILD, { name: 'colours' }, actorOf(), config);
  bot.world.members.set(TARGET, { roles: [ROLE_A] });
  const down: RestResult = { ok: false, status: 503, code: 0, down: true, message: 'down' };
  const rest = bot.context.rest;
  const away = {
    ...bot.context,
    rest: { ...rest, get: (path: string) => (path.includes('/members/') ? Promise.resolve(down) : rest.get(path)) },
  };
  const emoji = { name: 'blue', id: '900000000000000099' };
  const reaction = { guild_id: GUILD, message_id: bot.posts(TEXT_CHANNEL)[0]?.id, user_id: TARGET, emoji };
  await roleMenusModule.events?.MESSAGE_REACTION_ADD?.(away, reaction, config);
  assert.deepEqual(bot.world.members.get(TARGET)?.roles, [ROLE_A], 'no role given while the member is unknown');
});

test('role menus: a press is answered at once and told later, naming only what Discord did and what it refused', async () => {
  const ROLE_HIGH = '900000000000000043';
  const offered = [...MENU.options, { role: ROLE_HIGH, label: 'Gold', emoji: '' }];
  const bot = await standCommunity({ rolemenus: { menus: [{ ...MENU, style: 'select', options: offered }] } }, [
    roleMenusModule,
  ]);
  bot.world.members.set(TARGET, { roles: [] });
  bot.world.refusedRoles.add(ROLE_HIGH);
  const config = await bot.settingsOf('rolemenus');
  const picked = (values: string[], roles: string[] = []) =>
    interactionFrom(
      TARGET,
      { custom_id: 'bot:rolemenus:colours', values },
      { type: 3, member: { user: { id: TARGET }, roles } },
    );
  const reply = await roleMenusModule.component?.(bot.context, picked([ROLE_A, ROLE_HIGH]), ['colours'], config);
  assert.deepEqual([reply?.type, reply?.data?.flags], [5, 64], 'deferred, and private');
  await bot.settle();
  assert.equal(
    bot.world.answers.at(-1)?.content,
    `Given: <@&${ROLE_A}>. Not given: <@&${ROLE_HIGH}>. The bot needs Manage Roles, and its own role above those.`,
  );
  assert.deepEqual(bot.world.members.get(TARGET)?.roles, [ROLE_A]);
  const same = await roleMenusModule.component?.(bot.context, picked([ROLE_A], [ROLE_A]), ['colours'], config);
  assert.equal(same?.data?.content, 'Nothing changed.', 'nothing to ask Discord is answered at once');
});

test('role menus: two menus cannot be saved with one name, and a save that has them still loads', () => {
  const twins = { menus: [MENU, { ...MENU, title: 'More colours' }] };
  const checked = validate(ROLEMENUS_SHAPE.schema, twins);
  assert.deepEqual(checked.ok ? [] : checked.errors, [
    { path: 'menus[1].name', message: 'Another menu has this name.' },
  ]);
  assert.equal((salvage(ROLEMENUS_SHAPE.schema, twins).menus as unknown[]).length, 2);
  assert.equal(validate(ROLEMENUS_SHAPE.schema, { menus: [MENU, { ...MENU, name: 'sizes' }] }).ok, true);
});

test('role menus: published again while Discord is down posts no second menu; one deleted there is posted anew', async () => {
  const bot = await standCommunity({ rolemenus: { menus: [MENU] } }, [roleMenusModule]);
  const config = await bot.settingsOf('rolemenus');
  const publish = () => roleMenusModule.actions?.publish?.(bot.context, GUILD, { name: 'colours' }, actorOf(), config);
  await publish();
  bot.world.editsDown = true;
  assert.deepEqual(await publish(), { ok: false, message: 'Discord did not answer. Try again in a minute.' });
  assert.equal(bot.posts(TEXT_CHANNEL).length, 1);
  bot.world.editsDown = false;
  assert.equal((await publish())?.message, 'The menu was updated.');
  assert.equal(bot.posts(TEXT_CHANNEL).length, 1);
  bot.world.deleted.add(String(bot.posts(TEXT_CHANNEL)[0]?.id));
  assert.equal((await publish())?.ok, true);
  assert.equal(bot.posts(TEXT_CHANNEL).length, 2);
});

test('role menus: publishing refuses a menu with no channel, no roles, or a reaction with no emoji', async () => {
  const bot = await standCommunity({}, []);
  const publish = roleMenusModule.actions?.publish;
  assert.ok(publish);
  const tried = async (menu: Partial<Menu>, name = 'colours') =>
    (await publish(bot.context, GUILD, { name }, actorOf(), { menus: [{ ...MENU, ...menu }] })).message;
  assert.equal(await tried({}, 'other'), 'No menu named other: save it first.');
  assert.equal(await tried({ channel: '' }), "Choose the menu's channel first.");
  assert.equal(await tried({ options: [] }), 'Add at least one role first.');
  const bare = { style: 'reactions' as const, options: [{ role: ROLE_A, label: 'Red', emoji: '' }] };
  assert.equal(await tried(bare), 'Every role needs an emoji in a reactions menu.');
  bot.world.closed.add(TEXT_CHANNEL);
  assert.equal(await tried({}), 'The bot could not post in that channel.');
});
