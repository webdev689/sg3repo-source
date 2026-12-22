import assert from 'node:assert/strict';
import { test } from 'node:test';
import { moduleOf } from '../law/modules.ts';
import { validate } from '../law/settings.ts';
import { GUILD } from '../botForTests.ts';
import { standCommunity } from './communityForTests.ts';
import { gameModule } from './game.ts';
import { FACTIONS_MINUTE, FACTION_CHANGES_A_SWEEP } from './factionRoles.ts';

const CRIMSON = '900000000000000201';
const JOVIAN = '900000000000000202';
const OTHER = '900000000000000209';
const FACTIONS = [
  { faction: 'Crimson', role: CRIMSON },
  { faction: 'Jovian', role: JOVIAN },
  { faction: 'Dorset', role: '' },
];
/** A minute of the clock when the faction roles are swept. */
const SWEEP_AT = Date.UTC(2026, 10, 25, 12, FACTIONS_MINUTE);

/** The accounts' binding, answering each member's faction from `pledged` (absent: linked to no account). */
function fakeAccounts(pledged: Map<string, string | null>) {
  const asked: string[][] = [];
  const state = { down: false };
  return {
    asked,
    state,
    linked: () => Promise.resolve(null),
    pledges(discordIds: string[]): Promise<Record<string, string | null>> {
      asked.push(discordIds);
      if (state.down) return Promise.reject(new Error('the accounts are down'));
      const linked = discordIds.filter((id) => pledged.has(id));
      return Promise.resolve(Object.fromEntries(linked.map((id) => [id, pledged.get(id) ?? null])));
    },
  };
}

/** The game module on with the faction roles, these members in the server, and the clock at a sweep's minute. */
async function standFactions(members: Record<string, string[]>, pledged: Map<string, string | null>) {
  const accounts = fakeAccounts(pledged);
  const bot = await standCommunity({ game: { factions: FACTIONS } }, [gameModule], { ACCOUNTS: accounts });
  for (const [id, roles] of Object.entries(members)) bot.world.members.set(id, { roles: [...roles] });
  bot.clock.now = SWEEP_AT;
  const sweep = async (laterMs = 0) => {
    bot.clock.now = SWEEP_AT + laterMs;
    await gameModule.minute?.(bot.context);
  };
  const rolesOf = (id: string) => bot.world.members.get(id)?.roles ?? [];
  return { ...bot, accounts, sweep, rolesOf };
}

test("factions: a linked member who joins gets their faction's role; one not linked gets none", async () => {
  const bot = await standFactions({}, new Map([['900000000000000301', 'Jovian']]));
  for (const id of ['900000000000000301', '900000000000000302'])
    await bot.send('GUILD_MEMBER_ADD', { guild_id: GUILD, user: { id, username: 'ann' }, roles: [] });
  assert.deepEqual(bot.rolesOf('900000000000000301'), [JOVIAN]);
  assert.deepEqual(bot.rolesOf('900000000000000302'), []);
});

test('factions: a sweep moves a switched faction, takes them from the unlinked and unpledged, and keeps other roles', async () => {
  const members = {
    '900000000000000301': [CRIMSON],
    '900000000000000302': [JOVIAN, OTHER],
    '900000000000000303': [CRIMSON],
    '900000000000000304': [CRIMSON, OTHER],
    '900000000000000305': [],
  };
  const pledged = new Map<string, string | null>([
    ['900000000000000301', 'Jovian'],
    ['900000000000000303', null],
    ['900000000000000304', 'Dorset'],
    ['900000000000000305', 'Crimson'],
  ]);
  const bot = await standFactions(members, pledged);
  bot.world.members.set('900000000000000306', { roles: [CRIMSON], bot: true });
  await bot.sweep();
  assert.deepEqual(bot.rolesOf('900000000000000301'), [JOVIAN], 'a switch of faction moves the role');
  assert.deepEqual(bot.rolesOf('900000000000000302'), [OTHER], 'unlinked loses the faction role, keeps the other');
  assert.deepEqual(bot.rolesOf('900000000000000303'), [], 'pledged to none holds no faction role');
  assert.deepEqual(bot.rolesOf('900000000000000304'), [OTHER], 'a faction with no role set gives none');
  assert.deepEqual(bot.rolesOf('900000000000000305'), [CRIMSON]);
  assert.deepEqual(bot.rolesOf('900000000000000306'), [CRIMSON], 'a bot is never touched');
  assert.equal(bot.accounts.asked.length, 1, 'one ask of the accounts for the page');
  assert.ok(!bot.accounts.asked.flat().includes('900000000000000306'), 'a bot is not asked about');
});

test('factions: while the accounts cannot answer, no role changes', async () => {
  const bot = await standFactions({ '900000000000000301': [CRIMSON] }, new Map([['900000000000000301', 'Jovian']]));
  bot.accounts.state.down = true;
  await bot.sweep();
  await bot.send('GUILD_MEMBER_ADD', { guild_id: GUILD, user: { id: '900000000000000302' }, roles: [] });
  assert.deepEqual(bot.rolesOf('900000000000000301'), [CRIMSON]);
  assert.deepEqual(bot.rolesOf('900000000000000302'), []);
  assert.ok(bot.lines.some((line) => line.includes('the accounts are down')));
});

test('factions: one sweep makes a bounded number of changes, and the next sweep is ten minutes on', async () => {
  const members: Record<string, string[]> = {};
  const pledged = new Map<string, string | null>();
  for (let index = 0; index < FACTION_CHANGES_A_SWEEP + 10; index += 1) {
    const id = String(900000000000001000n + BigInt(index));
    members[id] = [];
    pledged.set(id, 'Crimson');
  }
  const bot = await standFactions(members, pledged);
  const holding = () => Object.keys(members).filter((id) => bot.rolesOf(id).includes(CRIMSON)).length;
  await bot.sweep();
  assert.equal(holding(), FACTION_CHANGES_A_SWEEP);
  await bot.sweep(60_000);
  await bot.sweep(9 * 60_000);
  assert.equal(holding(), FACTION_CHANGES_A_SWEEP, 'no sweep before ten minutes are up');
  await bot.sweep(10 * 60_000);
  assert.equal(holding(), FACTION_CHANGES_A_SWEEP + 10);
});

test('factions: a sweep reads every page of members and asks the accounts a page at a time', async () => {
  const members: Record<string, string[]> = {};
  for (let index = 0; index <= 1000; index += 1) members[String(900000000000010000n + BigInt(index))] = [];
  const last = String(900000000000010000n + 1000n);
  members[last] = [JOVIAN];
  const bot = await standFactions(members, new Map());
  await bot.sweep();
  assert.deepEqual(bot.rolesOf(last), []);
  assert.deepEqual(
    bot.accounts.asked.map((ids) => ids.length),
    [1000, 1],
  );
});

test('factions: a role Discord refuses is logged once a sweep, and the other factions carry on', async () => {
  const members = { '900000000000000301': [], '900000000000000302': [], '900000000000000303': [] };
  const pledged = new Map<string, string | null>([
    ['900000000000000301', 'Crimson'],
    ['900000000000000302', 'Crimson'],
    ['900000000000000303', 'Jovian'],
  ]);
  const bot = await standFactions(members, pledged);
  bot.world.refusedRoles.add(CRIMSON);
  await bot.sweep();
  assert.deepEqual(bot.rolesOf('900000000000000303'), [JOVIAN]);
  assert.equal(bot.lines.filter((line) => line.includes(CRIMSON)).length, 1);
});

test('factions: a faction role deleted from the server is passed over, so the sweep still reaches the other factions', async () => {
  const members: Record<string, string[]> = {};
  const pledged = new Map<string, string | null>();
  for (let index = 0; index < 60; index++) {
    const id = String(900000000000000400n + BigInt(index));
    members[id] = [];
    pledged.set(id, 'Crimson');
  }
  members['900000000000000499'] = [];
  pledged.set('900000000000000499', 'Jovian');
  const bot = await standFactions(members, pledged);
  bot.world.deletedRoles.add(CRIMSON);
  await bot.sweep();
  assert.deepEqual(
    bot.rolesOf('900000000000000499'),
    [JOVIAN],
    'the change budget is not spent on a role that is gone',
  );
  assert.equal(bot.lines.filter((line) => line.includes(CRIMSON)).length, 1);
});

test('factions: a faction is named once at most', () => {
  const schema = moduleOf('game')?.schema ?? {};
  const twice = [
    { faction: 'Crimson', role: CRIMSON },
    { faction: 'Crimson', role: JOVIAN },
  ];
  assert.equal(validate(schema, { factions: twice }).ok, false);
  assert.equal(validate(schema, { factions: FACTIONS }).ok, true);
});
