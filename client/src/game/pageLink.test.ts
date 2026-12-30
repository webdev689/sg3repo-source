import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ToPage } from '../platform/messages.ts';
import { wardrobeOf } from '../platform/wardrobe.ts';
import { described, PageLink } from './pageLink.ts';
import { fileOf } from './shellForTests.ts';

/** A link whose messages to the page are kept in `sent`. */
function linkSending() {
  const sent: ToPage[] = [];
  return { sent, link: new PageLink((message) => sent.push(message), undefined) };
}

test('solo wardrobe purchases survive reload without changing the look, headwear or another slot', async () => {
  const { link, sent } = linkSending();
  const file = fileOf({ pledge: 'Jovian', wardrobe: { headset: 4, outfit: 2 } });
  const save = JSON.stringify(file);
  const bought = link.localWardrobe(save, 2);
  const other = link.localWardrobe(save, 0);
  const ask = { alias: file.alias, faction: file.pledge };
  assert.deepEqual(sent, [
    { kind: 'ask', name: 'outfits', id: 1, ask: { ...ask, slot: 2 } },
    { kind: 'ask', name: 'outfits', id: 2, ask: { ...ask, slot: 0 } },
  ]);
  link.heard({ kind: 'answer', id: 2, answer: [] });
  link.heard({ kind: 'answer', id: 1, answer: [2] });
  assert.equal(await other, save);
  const opened = await bought;
  const dressed = JSON.parse(opened) as typeof file;
  assert.deepEqual(dressed, { ...file, wardrobe: { headset: 4, outfit: 6 } });
  assert.deepEqual(wardrobeOf(dressed), { outfit: [1, 2, 4], headset: [0, 2] });
  const resumed = link.localWardrobe(opened, 2);
  link.heard({ kind: 'answer', id: 3, answer: [2] });
  assert.equal(await resumed, opened);
});

test('solo play resumes unchanged with an unreadable crew and skips wardrobe requests outside a campaign', async () => {
  const { link, sent } = linkSending();
  for (const save of [
    '{',
    '{}',
    '{"alias":"Wren","practice":true}',
    '{"alias":"Wren","drill":true}',
    '{"alias":"Wren","intro":{"commander":false}}',
  ]) {
    assert.equal(await link.localWardrobe(save, 0), save);
  }
  assert.deepEqual(sent, []);
  const save = JSON.stringify(fileOf());
  const read = link.localWardrobe(save, 0);
  link.heard({ kind: 'answer', id: 1, failed: 'Crew save unreadable.' });
  assert.equal(await read, save);
});

test('what the page says before the game has loaded is kept for it: the view, the input, the pad', () => {
  const { link } = linkSending();
  link.heard({ kind: 'view', view: { width: 300, height: 200, ratio: 1 } });
  link.heard({
    kind: 'input',
    events: [{ kind: 'blur' }],
    pad: { standard: true, buttons: [1], pressed: [true], axes: [] },
  });
  link.heard({ kind: 'input', events: [{ kind: 'wheel', dx: 0, dy: 3 }] });
  assert.deepEqual(link.view, { width: 300, height: 200, ratio: 1 });
  assert.deepEqual(link.takeInput(), [{ kind: 'blur' }, { kind: 'wheel', dx: 0, dy: 3 }]);
  assert.deepEqual(link.takeInput(), [], 'taken once');
  assert.deepEqual(
    link.pad,
    { standard: true, buttons: [1], pressed: [true], axes: [] },
    'a message without the pad leaves it',
  );
  link.heard({ kind: 'input', events: [], pad: null });
  assert.equal(link.pad, null, 'gone with the last pad');
});

test("the page's settings are kept for the game, the last sent, and its menu choices are taken once each", () => {
  const { sent, link } = linkSending();
  const prefs = { steady: true, assist: true, story: false, volume: 0.5, sens: 1, saver: false };
  assert.equal(link.prefs, null);
  link.heard({ kind: 'prefs', prefs: { ...prefs, volume: 0 } });
  link.heard({ kind: 'prefs', prefs });
  link.heard({ kind: 'choice', choice: { kind: 'click' } });
  link.heard({ kind: 'choice', choice: { kind: 'history', origin: 2, path: 3 } });
  assert.deepEqual(link.prefs, prefs);
  assert.deepEqual(link.takeChoices(), [{ kind: 'click' }, { kind: 'history', origin: 2, path: 3 }]);
  assert.deepEqual(link.takeChoices(), [], 'taken once');
  link.menus({ kind: 'skip', label: 'keys' });
  assert.deepEqual(sent, [{ kind: 'skip', label: 'keys' }]);
});

test('the page hidden is heard at once, and each picture of the film replaces the last, which is let go', () => {
  const { sent, link } = linkSending();
  const hidden: boolean[] = [];
  link.onShown((now) => hidden.push(now));
  link.heard({ kind: 'shown', hidden: true });
  assert.deepEqual(hidden, [true]);
  const closed: string[] = [];
  const picture = (name: string) => ({ close: () => closed.push(name) }) as unknown as ImageBitmap;
  const first = picture('first');
  link.heard({ kind: 'film', film: { readyState: 4, currentTime: 1, frame: first } });
  link.heard({ kind: 'film', film: { readyState: 4, currentTime: 2, frame: null } });
  assert.deepEqual(link.film, { readyState: 4, currentTime: 2, frame: first }, 'a word with no picture keeps the last');
  link.heard({ kind: 'film', film: { readyState: 4, currentTime: 3, frame: picture('second') } });
  assert.deepEqual(closed, ['first']);
  link.playFilm(false);
  assert.deepEqual(sent, [{ kind: 'film', play: false }]);
});

test('a page hidden before the game asked is hidden to the game from the start', () => {
  const { link } = linkSending();
  link.heard({ kind: 'shown', hidden: true });
  const heard: boolean[] = [];
  link.onShown((hidden) => heard.push(hidden));
  assert.deepEqual(heard, [true]);
});

test("the game's asks reach the page as their messages", () => {
  const { sent, link } = linkSending();
  link.lock(true);
  link.deviceLost('the driver reset');
  link.showPerf({ frameMs: 16, worstMs: 17, cpuMs: 1, gpuMs: null });
  link.sound.score({ kind: 'fx', voice: 'none yet', pan: 0 });
  link.sound.flush();
  assert.deepEqual(
    sent.map((message) => message.kind),
    ['lock', 'lost', 'perf', 'sound'],
  );
});

test('a fault reaches the page with its name, message and stack, whatever the browser puts in the stack', () => {
  const { sent, link } = linkSending();
  link.fault(new TypeError('a part failed'));
  const said = sent[0];
  assert.ok(said?.kind === 'fault');
  assert.match(said.what, /^TypeError: a part failed\n/);
  const firefox = Object.assign(new Error('no device'), { stack: 'start@gameWorker.ts:1:1' });
  assert.equal(described(firefox), 'Error: no device\nstart@gameWorker.ts:1:1');
  assert.equal(described('a reason that is no error'), 'a reason that is no error');
});

test('a fault that recurs reaches the page once, and different faults up to a limit', () => {
  const { sent, link } = linkSending();
  for (let time = 0; time < 3; time++) link.fault(new TypeError('a handler fails at every message'));
  link.fault('a rejection that is no error');
  link.fault('a rejection that is no error');
  assert.equal(sent.length, 2);
  for (let kind = 0; kind < 100; kind++) link.fault(new Error(`failure ${kind}`));
  assert.equal(sent.length, 32);
});
