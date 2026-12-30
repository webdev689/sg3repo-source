import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Menu, ToPage } from '../platform/messages.ts';
import { freshPrefs } from '../platform/preferences.ts';
import { pausedAt } from './pausedForTests.ts';
import { rookieGamers } from './rookieGamers.ts';
import { Score } from './score.ts';

const settled = () => new Promise<void>((resolve) => setImmediate(resolve));

/** A real page-side sound host and the game's own messages. Only the SDK, the page and the source of those messages
 *  stand in for the browser. */
function visit(init = Promise.resolve({ ok: true })) {
  const calls: string[] = [];
  const record = (name: string) => () => {
    calls.push(name);
    return Promise.resolve();
  };
  let mute: (value: boolean) => void = () => assert.fail('no mute listener');
  const portal = Object.assign(new EventTarget(), {
    rg: {
      init({ game }: { game: string }) {
        calls.push(game);
        return init;
      },
      game: { loaded: record('loaded'), gameplayStart: record('start'), gameplayStop: record('stop') },
      audio: {
        muted: () => true,
        onChange(heard: (muted: boolean) => void) {
          mute = heard;
        },
      },
    },
  });
  const page = Object.assign(new EventTarget(), { hidden: false });
  const worker = new EventTarget();
  const score = new Score();
  const sound = rookieGamers('stargrim', worker, score, portal, page);
  const send = (data: ToPage) => worker.dispatchEvent(new MessageEvent('message', { data }));
  return {
    calls,
    portal,
    score,
    sound,
    send,
    mute: (value: boolean) => mute(value),
    menu: (menu: Menu | null) => send({ kind: 'menu', menu, prefs: freshPrefs(false) }),
    hide: (hidden: boolean) => {
      page.hidden = hidden;
      page.dispatchEvent(new Event('visibilitychange'));
    },
  };
}

test('only the first playable load is reported, and the title is not play', async () => {
  const { calls, send, menu } = visit();
  await settled();
  send({ kind: 'loading', loading: { kind: 'signal' } });
  send({ kind: 'playing', where: 'title' });
  assert.deepEqual(calls, ['stargrim']);
  send({ kind: 'loading', loading: null });
  send({ kind: 'loading', loading: null });
  menu({ kind: 'account', online: false, discord: false });
  menu(null);
  assert.deepEqual(calls, ['stargrim', 'loaded']);
  send({ kind: 'playing', where: 'raum' });
  send({ kind: 'playing', where: 'mission' });
  send({ kind: 'briefing', said: { count: 2 } });
  menu(pausedAt('search'));
  menu(pausedAt('search'));
  menu(null);
  menu({ kind: 'defeat', respawn: 'search' });
  assert.deepEqual(calls, ['stargrim', 'loaded', 'start', 'stop', 'start', 'stop']);
});

test('a late handshake sees only the current activity, including a menu over a mission', async () => {
  const { calls, send, menu } = visit();
  send({ kind: 'playing', where: 'mission' });
  send({ kind: 'loading', loading: null });
  menu(pausedAt('search'));
  await settled();
  assert.deepEqual(calls, ['stargrim', 'loaded']);
  menu(null);
  send({ kind: 'playing', where: 'title' });
  assert.deepEqual(calls, ['stargrim', 'loaded', 'start', 'stop']);
});

test('a hidden page and the back-forward cache stop play without undoing a pause or reviving a lost game', async () => {
  const { calls, send, menu, portal, hide } = visit();
  await settled();
  send({ kind: 'loading', loading: null });
  send({ kind: 'playing', where: 'orbit' });
  hide(true);
  menu(pausedAt('orbit'));
  hide(false);
  assert.deepEqual(calls, ['stargrim', 'loaded', 'start', 'stop']);
  menu(null);
  portal.dispatchEvent(new Event('pagehide'));
  hide(false);
  portal.dispatchEvent(new Event('pageshow'));
  send({ kind: 'lost', why: 'device' });
  send({ kind: 'playing', where: 'orbit' });
  assert.deepEqual(calls, ['stargrim', 'loaded', 'start', 'stop', 'start', 'stop', 'start', 'stop']);
});

test('the portal mute coexists with the game pause and page visibility', async () => {
  const { sound, score, mute } = visit();
  await settled();
  sound.hidden(false);
  assert.ok(score.state().paused);
  sound.hidden(true);
  mute(false);
  assert.ok(score.state().paused);
  sound.hidden(false);
  assert.ok(!score.state().paused);
  sound.run([{ kind: 'pause', paused: true }]);
  mute(true);
  mute(false);
  assert.ok(score.state().paused);
  sound.run([{ kind: 'pause', paused: false }]);
  assert.ok(!score.state().paused);
});

test('no playable load is claimed after a failed boot, missing SDK or refused handshake', async () => {
  const failed = visit();
  failed.send({ kind: 'loading', loading: { kind: 'failed', why: 'missing assets' } });
  const refused = visit(Promise.resolve({ ok: false }));
  const unavailable = visit(Promise.reject(new Error('offline')));
  const page = Object.assign(new EventTarget(), { hidden: false });
  rookieGamers('stargrim', new EventTarget(), new Score(), new EventTarget(), page);
  await settled();
  for (const run of [refused, unavailable]) run.send({ kind: 'loading', loading: null });
  for (const run of [failed, refused, unavailable]) assert.deepEqual(run.calls, ['stargrim']);
});
