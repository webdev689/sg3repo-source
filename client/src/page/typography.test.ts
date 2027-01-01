import assert from 'node:assert/strict';
import { test } from 'node:test';
import { artAt } from '../platform/art.ts';
import { faces, loadedFaces } from '../platform/fonts.ts';
import { STYLE } from './menuLook.ts';
import { pauseStyle, focusInk, tabInk } from './pauseStyle.ts';
import { briefingStyle } from './briefingStyle.ts';
import { outcomeStyle } from './outcomeStyle.ts';
import { unionStyle } from './unionStyle.ts';
import { exchangeStyle } from './exchangeStyle.ts';
import { arrangeStyle } from './unionArrange.ts';
import { inspectionCloseInk, inspectionCrossInk } from './starfarerStyle.ts';
import { inspectionActionInk, selectedTabInk } from './starfarerSurface.ts';
import { typeInk } from './panelInk.ts';
import { deployedAt } from './pausedForTests.ts';
import { fieldInventory, inspectItem } from './pauseInventory.ts';

test('page and worker request the same three approved assets for headings, labels and counters', async (t) => {
  const urls = [artAt('fonts/dm-mono'), artAt('fonts/barlow'), artAt('fonts/space-grotesk')];
  class StubFace {
    readonly family: string;
    readonly source: string | ArrayBuffer;
    constructor(family: string, source: string | ArrayBuffer) {
      this.family = family;
      this.source = source;
    }
    load() {
      return Promise.resolve(this);
    }
  }
  const original = globalThis.FontFace;
  t.after(() => {
    if (original) globalThis.FontFace = original;
    else Reflect.deleteProperty(globalThis, 'FontFace');
  });
  globalThis.FontFace = StubFace as unknown as typeof FontFace;
  t.mock.method(globalThis, 'fetch', (url: string) => Promise.resolve(new Response(url)));
  const page = faces() as unknown as StubFace[];
  const worker = (await loadedFaces()) as unknown as StubFace[];
  assert.deepEqual(
    page.map((face) => face.family),
    ['DM', 'Barlow', 'Space'],
  );
  assert.deepEqual(
    page.map((face) => face.source),
    urls.map((url) => `url(${url}) format("woff2")`),
  );
  assert.deepEqual(
    worker.map((face) => face.family),
    page.map((face) => face.family),
  );
  assert.deepEqual(
    worker.map((face) => new TextDecoder().decode(face.source as ArrayBuffer)),
    urls,
  );
});

test('the portable ID, campaign, briefing and debrief share the same heading, label and reading roles', () => {
  assert.equal(typeInk, '--title:Barlow, sans-serif;--label:Space, sans-serif;--reading:DM, monospace;');
  for (const style of [STYLE, pauseStyle, briefingStyle, outcomeStyle, unionStyle]) {
    assert.ok(style.includes(typeInk));
    for (const role of ['title', 'label', 'reading']) assert.ok(style.includes(`var(--${role})`));
  }
  assert.match(STYLE, /\.pRecovered strong\{[^}]*var\(--reading\)/);
  assert.match(pauseStyle, /\.pSlot span\{[^}]*var\(--label\)/);
  assert.match(pauseStyle, /\.pSlot b\{[^}]*var\(--reading\)/);
  assert.match(pauseStyle, /\.sfStats b\{[^}]*var\(--reading\)/);
});

test('weapon inspection marks only the measured stats as readings, leaving the feed as a label', () => {
  const primary = {
    name: 'Sentry',
    icon: 12,
    mag: 24,
    ammo: 15,
    interval: 0.32,
    reload: 1.56,
    feed: 'magazine',
    active: true,
    action: 'idle',
  };
  const { equipment } = fieldInventory(deployedAt('operation', { primary }));
  const html = inspectItem(equipment.find(({ id }) => id === 'Primary')!);
  assert.ok(html.includes('<b>Magazine</b>'));
  assert.ok(html.includes('<b class="pReading">188 RPM</b>'));
  assert.ok(html.includes('<b class="pReading">1.56 s</b>'));
});

test('the Union hall, Unionmaster and fitting tray reuse the kit controls and separate labels from readings', () => {
  for (const treatment of [
    focusInk,
    tabInk,
    inspectionCloseInk,
    inspectionCrossInk,
    inspectionActionInk,
    selectedTabInk,
  ]) {
    assert.ok(pauseStyle.includes(treatment));
    assert.ok(unionStyle.includes(treatment));
  }
  assert.match(tabInk, /text-transform:uppercase/);
  // The Unionmaster's rack, card and hold are the faction exchange's own rules.
  assert.ok(
    unionStyle.includes(exchangeStyle.replaceAll('#envoy[data-market]', '#envoy').replaceAll('#envoy', '#unionHall')),
  );
  assert.match(STYLE, /#envoy \.fxHold,#unionHall \.fxHold\) \.cgGrid\{/);
  assert.match(unionStyle, /#unionHall small\{[^}]*var\(--label\)/);
  assert.match(unionStyle, /#unionHall \.uhItem\{[^}]*var\(--title\)/);
  assert.match(unionStyle, /#unionHall :is\(\.uhNumber,[^{]*\{font-family:var\(--reading\)/);
  assert.match(unionStyle, /#unionHall input::placeholder\{[^}]*var\(--label\)/);
  assert.match(pauseStyle, /:is\(#pause,#unionHall\) \.sfReading b\{[^}]*var\(--reading\)/);
  for (const side of ['top', 'right', 'bottom', 'left'])
    assert.ok(unionStyle.includes('env(safe-area-inset-' + side + ')'));
  assert.doesNotMatch(arrangeStyle, /#unionHall\[data-fitting\]\{[^}]*max-height:100dvh/);
});
