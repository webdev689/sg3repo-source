import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addressKey, addressOf, networkKey } from './address.ts';
import { API, accounts } from './accountsForTests.ts';
import { HOUR } from './limits.ts';

const newGuest = (world: ReturnType<typeof accounts>, from: string) => world.ask('POST', '/v1/guest', { from });

test('an IPv4 address is counted whole', () => {
  assert.equal(addressKey('203.0.113.9'), '203.0.113.9');
  assert.equal(networkKey('203.0.113.9'), '203.0.113.9');
});

test('an IPv6 address is counted by its /64, however it is written', () => {
  assert.equal(addressKey('2001:db8:85a3:0042:1000:8a2e:370:7334'), '2001:db8:85a3:42::/64');
  assert.equal(addressKey('2001:DB8::1'), addressKey('2001:db8:0:0:ffff::9'), 'one network, one count');
  assert.equal(addressKey('::1'), '0:0:0:0::/64');
});

test('an IPv6 address that maps an IPv4 address is counted as that address, however it is written', () => {
  for (const mapped of ['::ffff:203.0.113.9', '0:0:0:0:0:FFFF:203.0.113.9', '::ffff:cb00:7109']) {
    assert.equal(addressKey(mapped), '203.0.113.9', mapped);
    assert.equal(networkKey(mapped), '203.0.113.9', mapped);
  }
  assert.equal(addressKey('::ffff:198.51.100.1'), '198.51.100.1', 'not a count shared by every one');
});

test('new guests from IPv6 are counted by the /48, the block one holder is given', () => {
  assert.equal(networkKey('2001:db8:4c:ff::1'), '2001:db8:4c::/48');
  assert.equal(networkKey('2001:db8:4c::1'), networkKey('2001:db8:4c:ffff:1::1'));
});

test('new guests are ten an hour from one network', async () => {
  const world = accounts();
  for (let each = 0; each < 10; each++) assert.equal((await newGuest(world, '198.51.100.1')).status, 200);
  const eleventh = await newGuest(world, '198.51.100.1');
  assert.deepEqual(
    [eleventh.status, eleventh.body['error']],
    [429, 'Too many new players from your network: wait 44 minutes.'],
  );
  assert.equal((await newGuest(world, '198.51.100.2')).status, 200, 'another network');
  world.clock.now += HOUR;
  assert.equal((await newGuest(world, '198.51.100.1')).status, 200, 'the next hour');
});

test('the /64s of one IPv6 /48 share its ten new guests an hour', async () => {
  const world = accounts();
  for (let each = 0; each < 10; each++)
    assert.equal((await newGuest(world, `2001:db8:4c:${each.toString(16)}::1`)).status, 200);
  assert.equal((await newGuest(world, '2001:db8:4c:ff::1')).status, 429, 'another /64 of the same /48');
  assert.equal((await newGuest(world, '2001:db8:4d::1')).status, 200, 'another /48');
});

test('new guests are 500 an hour from everywhere, and a network past its ten spends none of them', async () => {
  const world = accounts();
  for (let network = 0; network < 50; network++) {
    const made = await Promise.all(Array.from({ length: 10 }, () => newGuest(world, `198.51.${network}.1`)));
    for (const each of made) assert.equal(each.status, 200);
    assert.equal((await newGuest(world, `198.51.${network}.1`)).status, 429, 'past its ten');
  }
  const everywhere = await newGuest(world, '192.0.2.7');
  assert.deepEqual(
    [everywhere.status, everywhere.body['error']],
    [429, 'Too many new players this hour: wait 44 minutes.'],
    'a first try, so no word of tries',
  );
  world.clock.now += HOUR;
  assert.equal((await newGuest(world, '192.0.2.7')).status, 200, 'the next hour');
});

test('new guests are counted at Cloudflare by address with sign-ins, before the database is reached', async () => {
  const world = accounts();
  const counts = new Map<string, number>();
  let statements = 0;
  const { database } = world.deps;
  Object.assign(world.deps, {
    signIns: {
      limit: ({ key }: { key: string }) => {
        counts.set(key, (counts.get(key) ?? 0) + 1);
        return Promise.resolve({ success: (counts.get(key) ?? 0) <= 2 });
      },
    },
    database: { ...database, prepare: (sql: string) => ((statements += 1), database.prepare(sql)) },
  });
  assert.equal((await newGuest(world, '2001:db8:4c:1::1')).status, 200);
  assert.equal((await world.signIn('Mariner', 'long enough', '2001:db8:4c:1::2')).status, 401, 'the same /64');
  const before = statements;
  const slowed = await newGuest(world, '2001:db8:4c:1::3');
  assert.deepEqual([slowed.status, slowed.body['error']], [429, 'Too many sign-ins from here: wait a minute.']);
  assert.equal(statements, before, 'refused before the database is asked');
  assert.equal((await newGuest(world, '2001:db8:4c:2::1')).status, 200, 'another network');
});

test('a request without an address from Cloudflare is counted as one from nowhere', () => {
  assert.equal(addressOf(new Request(API)), 'nowhere');
  assert.equal(addressOf(new Request(API, { headers: { 'CF-Connecting-IP': '203.0.113.9' } })), '203.0.113.9');
});
