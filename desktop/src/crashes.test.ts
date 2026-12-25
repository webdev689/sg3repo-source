import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  LOG_MOST,
  HANG_BOX,
  LOOP_SPAN_MS,
  goneBox,
  goneLine,
  logLine,
  logWith,
  lostPage,
  restarts,
  restartsHung,
  stopCount,
  triesAgain,
  unreachableBox,
} from './crashes.ts';

test("each question's safe answer is the one Escape and closing the box choose", () => {
  assert.equal(restarts(goneBox('crashed', 1).cancelId), false);
  assert.equal(restartsHung(HANG_BOX.cancelId), false);
  assert.equal(triesAgain(unreachableBox('stargrim.com', 'ERR_INTERNET_DISCONNECTED').cancelId), false);
});

test("an error the game's server answers is said, and tried again at the same address", () => {
  const live = { address: 'https://stargrim.com/play/', origin: 'https://stargrim.com' };
  for (const status of [200, 304, -1]) assert.equal(lostPage('https://stargrim.com/play/', status, live), null);
  for (const status of [404, 503]) {
    const refused = lostPage('https://stargrim.com/launcher/', status, live);
    assert.equal(refused?.again, 'https://stargrim.com/launcher/');
    assert.equal(refused?.box.message, 'Stargrim cannot reach the game');
    assert.match(refused?.box.detail ?? '', new RegExp(`^stargrim\\.com answered with an error \\(${status}\\)\\.`));
    assert.equal(triesAgain(refused?.box.cancelId ?? 0), false);
  }
});

test("a Discord sign-in the accounts refuse goes back to the game, and Discord's own pages speak for themselves", () => {
  const live = { address: 'https://stargrim.com/play/', origin: 'https://stargrim.com' };
  const back = 'https://stargrim-accounts.someone.workers.dev/v1/discord/callback?code=spent&state=old';
  for (const status of [400, 500]) {
    const refused = lostPage(back, status, live);
    assert.equal(refused?.again, live.address);
    assert.match(refused?.box.message ?? '', /sign-in/);
  }
  assert.equal(lostPage(back, 200, live), null);
  for (const status of [200, 404, 503])
    assert.equal(lostPage('https://discord.com/oauth2/authorize', status, live), null);
});

test('Enter restarts a stopped game, and waits on one that stopped answering', () => {
  assert.equal(restarts(goneBox('oom', 1).defaultId), true);
  assert.equal(restartsHung(HANG_BOX.defaultId), false);
  assert.equal(HANG_BOX.buttons[HANG_BOX.defaultId], 'Wait');
});

test("a stop says why in the player's words, and an unknown reason as an unexpected close", () => {
  assert.match(goneBox('oom', 1).detail, /^It ran out of memory\./);
  assert.match(goneBox('something new', 1).detail, /^It closed unexpectedly\./);
});

test('a third stop in two minutes says it keeps stopping, and stops spread out do not', () => {
  const count = stopCount();
  assert.equal(count.stop(0), 1);
  assert.equal(count.stop(1000), 2);
  assert.equal(count.stop(2000), 3);
  assert.match(goneBox('crashed', 3).detail, /stopped 3 times in two minutes/);
  assert.equal(count.stop(2000 + LOOP_SPAN_MS + 1), 1);
  assert.doesNotMatch(goneBox('crashed', 1).detail, /times/);
});

test('a log line says which, why, its exit code and the card', () => {
  assert.equal(
    goneLine('renderer', { reason: 'oom', exitCode: 9 }, 'NVIDIA\nGeForce   RTX'),
    'renderer oom exitCode=9 on NVIDIA GeForce RTX',
  );
  assert.equal(goneLine('gpu', {}), 'gpu unknown exitCode=?');
});

test("each log line is stamped and kept on one line, whatever a page's words hold", () => {
  assert.equal(logLine('graphics: up', Date.UTC(2026, 10, 25)), '2026-11-25T00:00:00.000Z graphics: up\n');
  assert.equal(
    logLine('lost: x\n2026-11-25T00:00:00.000Z forged\r\n', 0),
    '1970-01-01T00:00:00.000Z lost: x 2026-11-25T00:00:00.000Z forged  \n',
  );
});

test('the log keeps its newest whole lines within its most', () => {
  const line = `${'x'.repeat(99)}\n`;
  let log = '';
  for (let index = 0; index < 1000; index++) log = logWith(log, line);
  assert.ok(log.length <= LOG_MOST);
  assert.ok(log.startsWith('x'));
  assert.ok(log.endsWith('\n'));
  assert.equal(log.length % line.length, 0);
});
