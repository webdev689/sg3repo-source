import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PROTOCOL } from '../../generated/messages/ts/version.ts';
import { CLOSES } from '../../shared/rooms/closes.ts';
import { COURT, missionRoom, runRoom, soloRoom, vesselRoom } from '../../shared/rooms/roomNames.ts';
import type { Counter } from '../accounts/limits.ts';
import { COPY_FULL, companyIn, copyAsked, front, joinCopy, soloIn } from './front.ts';

/** A player's own room, as the accounts name it. */
const UUID = '0b6c1f0e-5a2d-4c1b-9f43-7d0e2a9c8b11';
const ROOM = runRoom(UUID);
/** Cloudflare's count of joins, letting every one through. */
const UNCOUNTED: Counter = { limit: () => Promise.resolve({ success: true }) };
const LOCAL = { PAGES: '', COMMIT: '', JOINS: UNCOUNTED, NETWORK_JOINS: UNCOUNTED };

/** A join as a page on the loopback address asks it, with what a test changes. */
function join(path = `/room/${ROOM}?v=${PROTOCOL}`, headers: Record<string, string> = {}): Request {
  return new Request(`https://rooms.test${path}`, {
    headers: { Upgrade: 'websocket', Origin: 'http://127.0.0.1:5173', ...headers },
  });
}

test('a join of a room that exists, from an allowed page on this build, goes to its room', async () => {
  for (const room of [ROOM, COURT, vesselRoom(UUID), soloRoom(UUID)])
    assert.deepEqual(await front(join(`/room/${room}?v=${PROTOCOL}`), LOCAL), { room }, room);
});

test('a join of the city goes to the copy it names, else its first with a place, and is told when none has one', async () => {
  const asked: string[] = [];
  const full = (copies: number) => (copy: string, request: Request) => {
    const { copy: named, back } = copyAsked(request.url);
    asked.push(`${copy} as ${named}${back ? ', back' : ''}`);
    return Promise.resolve(new Response(copy, { status: asked.length > copies ? 200 : COPY_FULL }));
  };
  const city = (more = '') => join(`/room/${COURT}?v=${PROTOCOL}${more}`);
  assert.equal(await (await joinCopy(city(), full(2)))?.text(), 'court-3');
  assert.deepEqual(asked.splice(0), ['court-1 as 1', 'court-2 as 2', 'court-3 as 3']);
  assert.equal(await (await joinCopy(city('&copy=3&back'), full(1)))?.text(), 'court-1');
  assert.deepEqual(
    asked.splice(0),
    ['court-3 as 3, back', 'court-1 as 1'],
    'only their own copy is told of their place',
  );
  for (const none of ['&copy=0', '&copy=33', '&copy=1.5', '&copy=all'])
    assert.equal(await (await joinCopy(city(none), full(0)))?.text(), 'court-1', none);
  assert.equal(await joinCopy(city('&copy=3'), full(Infinity)), null);
});

test('the health answer names the commit and the protocol, for any page, never kept', async () => {
  const decided = await front(new Request('https://rooms.test/health'), { ...LOCAL, COMMIT: 'abc123' });
  assert.ok('answer' in decided);
  assert.deepEqual(await decided.answer.json(), { ok: true, commit: 'abc123', protocol: PROTOCOL });
  assert.equal(decided.answer.headers.get('cache-control'), 'no-store');
  assert.equal(decided.answer.headers.get('access-control-allow-origin'), '*');
});

test('a room that does not exist is refused with words the page reads, before any room is made', async () => {
  for (const room of ['nowhere', 'probe', 'court-2', 'run', 'run-', `${ROOM}0`, 'vessel', `${vesselRoom(UUID)}0`])
    assert.deepEqual(await front(join(`/room/${room}?v=${PROTOCOL}`), LOCAL), { refuse: CLOSES.unknownRoom }, room);
});

test('a page built on another protocol is told to reload, before any room is made', async () => {
  for (const asked of [`?v=${PROTOCOL ^ 1}`, '']) {
    assert.deepEqual(await front(join(`/room/${ROOM}${asked}`), LOCAL), { refuse: CLOSES.updated }, asked);
  }
});

test('a page the rooms do not list is refused, and with none listed only the loopback address is allowed', async () => {
  const status = async (request: Request, pages = '') => {
    const decided = await front(request, { ...LOCAL, PAGES: pages });
    return 'answer' in decided ? decided.answer.status : 0;
  };
  assert.equal(await status(join(undefined, { Origin: 'https://elsewhere.test' })), 403);
  assert.equal(await status(join(undefined, { Origin: 'http://localhost:8080' })), 0);
  assert.equal(await status(join(undefined, { Origin: 'http://localhost:8080' }), 'https://game.test'), 403);
  assert.equal(
    await status(join(undefined, { Origin: 'https://game.test' }), 'https://other.test https://game.test'),
    0,
  );
  const unsaid = new Request(`https://rooms.test/room/${ROOM}?v=${PROTOCOL}`, { headers: { Upgrade: 'websocket' } });
  assert.equal(await status(unsaid), 403, 'no origin at all');
});

test('a room asked for without a WebSocket is refused, and any other address is not found', async () => {
  const answered = async (request: Request) => {
    const decided = await front(request, LOCAL);
    return 'answer' in decided ? decided.answer.status : 0;
  };
  assert.equal(await answered(new Request(`https://rooms.test/room/${ROOM}?v=${PROTOCOL}`)), 426);
  assert.equal(await answered(join('/rooms')), 404);
  assert.equal(await answered(join(`/room/${ROOM}/more`)), 404);
});

test('joins from one address past what Cloudflare counts are refused as crowded, before any room is made', async () => {
  const counts = new Map<string, number>();
  const JOINS: Counter = {
    limit: ({ key }) => {
      counts.set(key, (counts.get(key) ?? 0) + 1);
      return Promise.resolve({ success: (counts.get(key) ?? 0) <= 2 });
    },
  };
  const from = (address: string) => front(join(undefined, { 'CF-Connecting-IP': address }), { ...LOCAL, JOINS });
  assert.deepEqual(await from('2001:db8:4c:1::1'), { room: ROOM });
  assert.deepEqual(await from('2001:db8:4c:1::2'), { room: ROOM }, 'the same /64');
  assert.deepEqual(await from('2001:db8:4c:1::3'), { refuse: CLOSES.crowded });
  assert.deepEqual(await from('2001:db8:4c:2::1'), { room: ROOM }, 'another network');
  assert.deepEqual([...counts.keys()], ['2001:db8:4c:1::/64', '2001:db8:4c:2::/64']);
});

test('the rooms of a Company’s own name it, a commander’s own missions name them, and no other room does', () => {
  assert.deepEqual(companyIn(vesselRoom(UUID)), { company: UUID, place: 'vessel' });
  assert.deepEqual(companyIn(missionRoom(UUID)), { company: UUID, place: 'mission' });
  for (const room of [ROOM, COURT, '', 'vessel-', soloRoom(UUID)]) assert.equal(companyIn(room), null, room);
  assert.equal(soloIn(soloRoom(UUID)), UUID);
  for (const room of [ROOM, COURT, '', 'solo-', missionRoom(UUID)]) assert.equal(soloIn(room), null, room);
});

test('joins of the shared places are counted apart, so they never keep a home out of its own stories', async () => {
  const keys: string[] = [];
  const count: Counter = {
    limit: ({ key }) => (keys.push(key), Promise.resolve({ success: !key.startsWith('court') })),
  };
  const settings = { ...LOCAL, JOINS: count, NETWORK_JOINS: count };
  const from = (path: string) => front(join(path, { 'CF-Connecting-IP': '203.0.113.7' }), settings);
  assert.deepEqual(await from(`/room/court?v=${PROTOCOL}`), { refuse: CLOSES.crowded });
  assert.deepEqual(await from(`/room/${vesselRoom(UUID)}?v=${PROTOCOL}`), { refuse: CLOSES.crowded });
  assert.deepEqual(await from(`/room/${soloRoom(UUID)}?v=${PROTOCOL}`), { refuse: CLOSES.crowded });
  assert.deepEqual(await from(`/room/${ROOM}?v=${PROTOCOL}`), { room: ROOM });
  assert.deepEqual(keys, ['court 203.0.113.7', 'court 203.0.113.7', 'court 203.0.113.7', '203.0.113.7', '203.0.113.7']);
});

test('joins from the /64s of one IPv6 /48 past what Cloudflare counts by network are refused as crowded', async () => {
  const counts = new Map<string, number>();
  const NETWORK_JOINS: Counter = {
    limit: ({ key }) => {
      counts.set(key, (counts.get(key) ?? 0) + 1);
      return Promise.resolve({ success: (counts.get(key) ?? 0) <= 2 });
    },
  };
  const from = (address: string) =>
    front(join(undefined, { 'CF-Connecting-IP': address }), { ...LOCAL, NETWORK_JOINS });
  assert.deepEqual(await from('2001:db8:4c:1::1'), { room: ROOM });
  assert.deepEqual(await from('2001:db8:4c:2::1'), { room: ROOM }, 'another /64 of the same /48');
  assert.deepEqual(await from('2001:db8:4c:3::1'), { refuse: CLOSES.crowded });
  assert.deepEqual(await from('2001:db8:4d::1'), { room: ROOM }, 'another /48');
  assert.deepEqual([...counts.keys()], ['2001:db8:4c::/48', '2001:db8:4d::/48']);
});

test("a join Cloudflare's count by address refuses spends none of its network's", async () => {
  let counted = 0;
  const NETWORK_JOINS: Counter = { limit: () => ((counted += 1), Promise.resolve({ success: true })) };
  const JOINS: Counter = { limit: () => Promise.resolve({ success: false }) };
  assert.deepEqual(await front(join(), { ...LOCAL, JOINS, NETWORK_JOINS }), { refuse: CLOSES.crowded });
  assert.equal(counted, 0);
});
