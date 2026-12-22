import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fenceOf, gamePlace, isGamePage, launcherPlace, opensInBrowser, permits, staysInWindow } from './fences.ts';
import { LIVE_GAME } from './gameAddress.ts';

const game = gamePlace(LIVE_GAME);

test("the game's pages are those under its path at its origin", () => {
  assert.equal(isGamePage('https://stargrim.com/play/', game), true);
  assert.equal(isGamePage(LIVE_GAME, game), true);
  assert.equal(isGamePage('https://stargrim.com/play', game), true);
  assert.equal(isGamePage('https://stargrim.com/play/?at=raum#code=1', game), true);
  assert.equal(isGamePage('https://stargrim.com/player', game), false);
  assert.equal(isGamePage('https://stargrim.com/', game), false);
  assert.equal(isGamePage('http://stargrim.com/play/', game), false);
  assert.equal(isGamePage('https://stargrim.com.example/play/', game), false);
});

test("a dev server's game is every page at its origin", () => {
  const dev = gamePlace('http://localhost:5173/');
  assert.equal(isGamePage('http://localhost:5173/?spawn=', dev), true);
  assert.equal(isGamePage('http://localhost:5174/', dev), false);
});

test("the windows stay on the game's pages and the launcher's, and nothing else", () => {
  assert.deepEqual(launcherPlace(game), { origin: 'https://stargrim.com', path: '/launcher/' });
  assert.equal(staysInWindow('https://stargrim.com/play/', game), true);
  assert.equal(staysInWindow('https://stargrim.com/launcher/', game), true);
  assert.equal(staysInWindow('https://stargrim.com/launcher/?story=2', game), true);
  assert.equal(staysInWindow('https://stargrim.com/', game), false);
  assert.equal(staysInWindow('https://stargrim.com/panel/', game), false);
  assert.equal(staysInWindow('https://stargrim.com.example/launcher/', game), false);
  assert.equal(staysInWindow('not an address', game), false);
});

test('a sign-in with Discord goes and comes back in the window, by those doors alone', () => {
  assert.equal(staysInWindow('https://discord.com/oauth2/authorize?client_id=1', game), true);
  assert.equal(staysInWindow('https://discord.com/login', game), true);
  assert.equal(staysInWindow('https://stargrim-accounts.owner.workers.dev/v1/discord/callback?code=1', game), true);
  for (const address of [
    'https://stargrim-accounts.owner.workers.dev/v1/me',
    'http://stargrim-accounts.owner.workers.dev/v1/discord/callback',
    'https://stargrim-accounts.owner.workers.dev.example/v1/discord/callback',
    'https://other.owner.workers.dev/v1/discord/callback',
    'http://discord.com/login',
    'https://discord.com.example/login',
    'https://discord.gg/invite',
  ])
    assert.equal(staysInWindow(address, game), false, address);
});

test("only a web address goes to the player's browser", () => {
  assert.equal(opensInBrowser('https://stargrim.com/'), true);
  assert.equal(opensInBrowser('http://example.com/a'), true);
  assert.equal(opensInBrowser('file:///etc/passwd'), false);
  assert.equal(opensInBrowser('javascript:alert(1)'), false);
  assert.equal(opensInBrowser('ms-settings:privacy'), false);
  assert.equal(opensInBrowser('https://user@example.com/'), false);
  assert.equal(opensInBrowser('https://:secret@example.com/'), false);
});

test('the game may hold the pointer and the screen; nothing else is granted, and nothing to another page', () => {
  assert.equal(permits('pointerLock', 'https://stargrim.com/play/', game), true);
  assert.equal(permits('fullscreen', 'https://stargrim.com', game), true);
  assert.equal(permits('media', 'https://stargrim.com/play/', game), false);
  assert.equal(permits('notifications', 'https://stargrim.com/play/', game), false);
  assert.equal(permits('pointerLock', 'https://discord.com/', game), false);
  assert.equal(permits('pointerLock', '', game), false);
});

test("only the game's top page is fenced: a frame inside a sign-in's page goes where its page sends it", () => {
  assert.equal(fenceOf('https://stargrim.com/play/', true, game), 'stay');
  assert.equal(fenceOf('https://example.com/', true, game), 'browser');
  assert.equal(fenceOf('file:///etc/passwd', true, game), 'refuse');
  assert.equal(fenceOf('https://hcaptcha.example/challenge', false, game), 'stay');
});
