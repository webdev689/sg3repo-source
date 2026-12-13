import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PROTOCOL } from '../../generated/messages/ts/version.ts';
import { CLOSES } from '../../shared/rooms/closes.ts';
import { ROOM_NAMES } from '../../shared/rooms/roomNames.ts';
import { front } from './front.ts';

const ROOM = ROOM_NAMES[0] ?? '';
const LOCAL = { PAGES: '', COMMIT: '' };

/** A join as a page on the loopback address asks it, with what a test changes. */
function join(path = `/room/${ROOM}?v=${PROTOCOL}`, headers: Record<string, string> = {}): Request {
  return new Request(`https://rooms.test${path}`, {
    headers: { Upgrade: 'websocket', Origin: 'http://127.0.0.1:5173', ...headers },
  });
}

test('a join of a room that exists, from an allowed page on this build, goes to its room', () => {
  assert.deepEqual(front(join(), LOCAL), { room: ROOM });
});

test('the health answer names the commit and the protocol, for any page, never kept', async () => {
  const decided = front(new Request('https://rooms.test/health'), { PAGES: '', COMMIT: 'abc123' });
  assert.ok('answer' in decided);
  assert.deepEqual(await decided.answer.json(), { ok: true, commit: 'abc123', protocol: PROTOCOL });
  assert.equal(decided.answer.headers.get('cache-control'), 'no-store');
  assert.equal(decided.answer.headers.get('access-control-allow-origin'), '*');
});

test('a room that does not exist is refused with words the page reads, before any room is made', () => {
  assert.deepEqual(front(join(`/room/nowhere?v=${PROTOCOL}`), LOCAL), { refuse: CLOSES.unknownRoom });
});

test('a page built on another protocol is told to reload, before any room is made', () => {
  for (const asked of [`?v=${PROTOCOL ^ 1}`, '']) {
    assert.deepEqual(front(join(`/room/${ROOM}${asked}`), LOCAL), { refuse: CLOSES.updated }, asked);
  }
});

test('a page the rooms do not list is refused, and with none listed only the loopback address is allowed', () => {
  const status = (request: Request, pages = '') => {
    const decided = front(request, { PAGES: pages, COMMIT: '' });
    return 'answer' in decided ? decided.answer.status : 0;
  };
  assert.equal(status(join(undefined, { Origin: 'https://elsewhere.test' })), 403);
  assert.equal(status(join(undefined, { Origin: 'http://localhost:8080' })), 0);
  assert.equal(status(join(undefined, { Origin: 'http://localhost:8080' }), 'https://game.test'), 403);
  assert.equal(status(join(undefined, { Origin: 'https://game.test' }), 'https://other.test https://game.test'), 0);
  const unsaid = new Request(`https://rooms.test/room/${ROOM}?v=${PROTOCOL}`, { headers: { Upgrade: 'websocket' } });
  assert.equal(status(unsaid), 403, 'no origin at all');
});

test('a room asked for without a WebSocket is refused, and any other address is not found', () => {
  const answered = (request: Request) => {
    const decided = front(request, LOCAL);
    return 'answer' in decided ? decided.answer.status : 0;
  };
  assert.equal(answered(new Request(`https://rooms.test/room/${ROOM}?v=${PROTOCOL}`)), 426);
  assert.equal(answered(join('/rooms')), 404);
  assert.equal(answered(join(`/room/${ROOM}/more`)), 404);
});
