import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DesktopAsk, DesktopBridge, DesktopGraphics, DesktopInfo } from '../platform/desktop.ts';
import { appPart, AppPart, bindApp, drawingWords, updateWords } from './menuDesktop.ts';

const graphics: DesktopGraphics = {
  chosen: 'auto',
  choices: ['auto', 'd3d12', 'd3d11'],
  launched: 'd3d12',
  running: '',
  adapter: '',
  held: false,
  restart: null,
};

const windows: DesktopInfo = {
  version: '2026.1125.1230',
  platform: 'windows',
  graphics: { ...graphics, running: 'D3D12', adapter: 'NVIDIA GeForce RTX 4070' },
  update: { state: 'none' },
};

/** The App part's words, its markup dropped. */
const words = (info: DesktopInfo | null) =>
  appPart(info)
    .replace(/<[^>]*>/g, ' | ')
    .replace(/( \| )+/g, ' | ')
    .trim();

test('what the app draws with is said as far as the game has learned it', () => {
  assert.equal(drawingWords(graphics), 'Drawing with Direct3D 12.');
  assert.equal(
    drawingWords({ ...graphics, running: 'D3D11', adapter: 'AMD Radeon RX 7800 XT' }),
    'Drawing with Direct3D 11 on AMD Radeon RX 7800 XT.',
  );
  assert.equal(drawingWords({ ...graphics, launched: 'auto' }), '');
  assert.equal(drawingWords({ ...graphics, launched: 'auto', adapter: 'Apple M3' }), 'Drawing on Apple M3.');
});

test('an update is said by where it stands, and nothing where there is none', () => {
  assert.equal(updateWords({ state: 'none' }), '');
  assert.equal(
    updateWords({ state: 'downloading', version: '2026.1201.930', percent: 40 }),
    'Downloading version 2026.1201.930: 40%.',
  );
  assert.equal(
    updateWords({ state: 'ready', version: '2026.1201.930' }),
    'Version 2026.1201.930 installs when you close the app.',
  );
  assert.equal(
    updateWords({ state: 'manual', version: '2026.1201.930' }),
    'Version 2026.1201.930 is released. Download it to update.',
  );
});

test('in a browser Settings has no App part', () => {
  assert.equal(appPart(null), '');
});

test('on Windows the App part offers the graphics API, says what it draws with, and the version', () => {
  assert.match(
    words(windows),
    /^\| App \| Graphics API \| Auto \| Direct3D 12 \| Direct3D 11 \| Drawing with Direct3D 12 on NVIDIA GeForce RTX 4070\. \| Version 2026\.1125\.1230 \|$/,
  );
  assert.match(appPart(windows), /<option value="auto" selected>/);
});

test('on Linux and the Mac there is no choice to make, only what the app draws with', () => {
  const linux = {
    ...windows,
    platform: 'linux',
    graphics: { ...windows.graphics, choices: ['auto'], launched: 'vulkan', running: 'vulkan', adapter: 'AMD 7800' },
  } satisfies DesktopInfo;
  assert.doesNotMatch(words(linux), /Graphics API/);
  assert.match(words(linux), /Drawing with Vulkan on AMD 7800\./);
});

test('a choice whose every way failed, or a restart waiting, says so', () => {
  const held = { ...windows, graphics: { ...windows.graphics, chosen: 'd3d11', held: true } } satisfies DesktopInfo;
  assert.match(words(held), /Direct3D 11 could not start on this card\. Using another\./);
  const again: DesktopInfo = { ...windows, graphics: { ...windows.graphics, launched: 'vulkan', restart: 'vulkan' } };
  assert.match(words(again), /Restart to reach Vulkan another way\./);
});

test("an adapter's name is the driver's words, never markup", () => {
  const odd = { ...windows, graphics: { ...windows.graphics, adapter: '<img src=x onerror=alert(1)>' } };
  assert.doesNotMatch(appPart(odd), /<img/);
  assert.match(appPart(odd), /&lt;img src=x onerror=alert\(1\)&gt;/);
});

/** The App part's presses and choice, as a page would hold them, and what pressing them asks of the app. */
function bound(info: DesktopInfo) {
  const markup = appPart(info);
  const controls = new Map<string, { value: string; onchange?: () => void; onclick?: () => void }>();
  for (const id of ['graphicsApi', 'appDownload', 'appRestart'])
    if (markup.includes(`id="${id}"`)) controls.set(id, { value: '' });
  const asked: DesktopAsk[] = [];
  const desktop: DesktopBridge = { info: () => info, onInfo: () => undefined, ask: (ask) => void asked.push(ask) };
  bindApp(
    { querySelector: (selector: string) => controls.get(selector.slice(1)) ?? null } as unknown as ParentNode,
    desktop,
  );
  return { controls, asked };
}

test('picking a graphics API asks the app for it; a restart or update offers its press', () => {
  const choosing = bound(windows);
  const api = choosing.controls.get('graphicsApi');
  assert.ok(api?.onchange);
  api.value = 'd3d11';
  api.onchange();
  assert.deepEqual(choosing.asked, [{ ask: 'graphics', api: 'd3d11' }]);
  assert.ok(!choosing.controls.has('appRestart') && !choosing.controls.has('appDownload'), 'nothing to press');

  const restart: DesktopInfo = { ...windows, graphics: { ...windows.graphics, chosen: 'd3d11', restart: 'd3d11' } };
  const restarting = bound(restart);
  assert.match(words(restart), /Restart to draw with Direct3D 11\./);
  restarting.controls.get('appRestart')?.onclick?.();
  assert.deepEqual(restarting.asked, [{ ask: 'restart' }]);

  const manual = bound({ ...windows, update: { state: 'manual', version: '2026.1201.930' } });
  assert.ok(!manual.controls.has('appRestart'));
  manual.controls.get('appDownload')?.onclick?.();
  assert.deepEqual(manual.asked, [{ ask: 'download' }]);

  const ready = bound({ ...windows, update: { state: 'ready', version: '2026.1201.930' } });
  ready.controls.get('appRestart')?.onclick?.();
  assert.deepEqual(ready.asked, [{ ask: 'restart' }]);
});

test('an update downloading counts up in its line, and leaves an open list of graphics APIs standing', () => {
  let info = windows;
  let tell: () => void = () => undefined;
  let markup = '';
  let built = 0;
  const line = { textContent: '' };
  const part = {
    set innerHTML(html: string) {
      [markup, built] = [html, built + 1];
      line.textContent = '';
    },
    contains: () => false,
    querySelector: (selector: string) => (selector === '#appUpdate' && markup.includes('id="appUpdate"') ? line : null),
  };
  const page = { getElementById: (id: string) => (id === 'app' ? part : null), activeElement: null };
  const app = new AppPart(page as unknown as Document, {
    info: () => info,
    onInfo: (heard) => void (tell = () => heard(info)),
    ask: () => undefined,
  });
  const update = (now: DesktopInfo['update']) => {
    info = { ...info, update: now };
    tell();
  };
  app.fill();
  update({ state: 'downloading', version: '2026.1201.930', percent: 0 });
  assert.equal(built, 2, 'the line is new');
  for (let percent = 1; percent <= 100; percent++) {
    update({ state: 'downloading', version: '2026.1201.930', percent });
    assert.equal(line.textContent, `Downloading version 2026.1201.930: ${percent}%.`);
  }
  assert.equal(built, 2, 'the part stands through the download');
  update({ state: 'ready', version: '2026.1201.930' });
  assert.equal(built, 3);
  assert.match(markup, /installs when you close the app\..*id="appRestart"/, 'and its press comes as it is ready');
});
