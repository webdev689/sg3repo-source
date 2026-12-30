import { stockSignal } from './courtView.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { begin } from '../../../shared/war/war.ts';
import { courtPulse } from './courtConditions.ts';
import { courtSeats, courtHeight, departures, onWing } from '../gpu/courtAnnex.ts';
import { courtUse } from './courtUse.ts';
import { calls } from '../mission/operations/shiftRadio.ts';
import { CourtMemorial, memorialPages, memorialLayout } from './courtMemorial.ts';
import type { BlurbLine } from '../platform/messages.ts';
import type { CourtArchive } from '../platform/courtPulse.ts';
import type { InputEvent } from '../platform/input.ts';

test('The Court reflects actual campaign reports, not client scores or disconnected drills', () => {
  const war = begin(301);
  const loss = {
    ...war,
    news: [
      { at: 301, what: 'took' as const, place: 'tern/cold-harbor', from: 'Crimson' as const, by: 'Lattice' as const },
    ],
    fronts: [],
    axis: null,
  };
  const after = courtPulse(301 * 3600, loss, true, true);
  assert.equal(after.refugees, true);
  assert.equal(after.wounded, true);
  assert.equal(after.victory, false);
  assert.equal(after.wards[0], -1);
  assert.match(after.bulletin, /Lattice took Cold Harbor on Tern/);
  assert.equal(courtPulse(303 * 3600, loss).bulletin, '');
  assert.equal(courtPulse(302 * 3600, null).refugees, false);
  const freed = courtPulse(301 * 3600, {
    ...loss,
    news: [{ at: 301, what: 'saved', place: 'tern/cold-harbor', by: 'Jovian', from: 'Lattice' }],
  });
  assert.equal(freed.wards[1], 1);
  assert.ok(freed.victory);
  assert.ok(!freed.refugees);
  const siege = courtPulse(301 * 3600, { ...war, axis: { planet: 'tern', until: 305, took: 1 } });
  assert.ok(siege.alert && siege.axis && !siege.victory);
});

test('Weather is bounded and continuous across the common clock, and players with different records see the same sky', () => {
  let min = 1,
    max = 0;
  for (let i = 0; i < 300; i++) {
    const a = courtPulse(i * 240, null, true, false),
      b = courtPulse(i * 240 + 0.001, null, false, true);
    for (const k of ['night', 'wind', 'fog', 'rain'] as const) {
      assert.ok(a[k] >= 0 && a[k] <= 1);
      assert.ok(Math.abs(a[k] - b[k]) < 0.0001);
    }
    min = Math.min(min, a.rain);
    max = Math.max(max, a.rain);
  }
  assert.equal(min, 0);
  assert.equal(max, 1);
});

test('Balconies have two sloped approaches, no lateral exits and two ends per table', () => {
  for (const direction of [-1, 1]) {
    for (let k = 0; k <= 85; k++) {
      const x = direction * (9.5 + k / 10);
      assert.ok(onWing(x, -76.5));
      assert.ok(!onWing(x, -74));
      assert.ok(Math.abs(courtHeight(x, -76.5) - (2.45 * k) / 85) < 0.0001);
    }
    assert.equal(courtHeight(direction * 21, -78), 2.45);
    assert.equal(courtHeight(direction * 21, -55), 0);
  }
  assert.equal(courtSeats.length, 12);
  for (const bench of courtSeats) {
    const visitor = {
      x: bench.x + Math.sin(bench.yaw) * 0.65,
      z: bench.z - Math.cos(bench.yaw) * 0.65,
      yaw: bench.yaw + Math.PI,
    };
    const use = courtUse(visitor, undefined, [], '', []);
    assert.ok(use?.kind === 'seat' && use.seat === bench);
    assert.equal(courtUse(visitor, bench, [], '', [])?.kind, 'stand');
  }
});

test('Memorial and board require a close approach facing the fixture', () => {
  const use = (x: number, z: number, yaw = 0) => courtUse({ x, z, yaw }, undefined, [], '', [])?.kind;
  assert.equal(use(0, 20), undefined);
  assert.equal(use(0, 5), 'memorial');
  assert.equal(use(0, 5, Math.PI), undefined);
  assert.equal(use(8, 11.5), undefined, 'no prompt at the old tree');
  const { x, z, width } = departures;
  for (const side of [-1, 1]) {
    const yaw = side > 0 ? 0 : Math.PI;
    assert.equal(use(x, z + side * 3, yaw), 'board');
    assert.equal(use(x, z + side * 3, yaw + Math.PI), side > 0 ? undefined : 'memorial');
    assert.equal(use(x, z + side * 5, yaw), undefined);
    for (const edge of [-1, 1]) assert.equal(use(x + edge * (width / 2 - 0.15), z + side, yaw), 'board');
  }
});

const [duration, who, text] = calls['Cinder coast'].a.opened;
const document = {
  id: 'recording/9',
  world: 'Tern',
  district: 'Cinder coast',
  site: 'Mercy of Kestrel',
  room: 'Bridge',
  who,
  text,
  kind: 'recording' as const,
};
const archive: CourtArchive = {
  fallen: [],
  finds: [document],
  decorated: false,
  missingCrew: false,
  missingEvidence: false,
};
const view = { width: 920, height: 412, ratio: 1 };
const key = (name: string): InputEvent => ({ kind: 'key', key: name, code: name, repeat: false, down: true });
test('Only actually recovered, authored voice lines play, once per activation. Leaving and changing tabs silence replay', () => {
  const output: (BlurbLine | null)[] = [];
  const panel = new CourtMemorial(
    (x) => output.push(x),
    () => {},
  );
  panel.update(archive);
  panel.open(null);
  panel.step([key('ArrowUp')], null, view, 0);
  assert.equal(output.length, 0);
  panel.step([key('e')], null, view, 0);
  assert.deepEqual(output, [{ speaker: who, text, duration, channel: 'recording' }]);
  panel.step([key('Tab')], null, view, 0.1);
  assert.equal(output.at(-1), null);
  panel.step([key('Enter')], null, view, 0.2);
  assert.equal(panel.honoring, true);
  panel.step([key('Escape')], null, view, 0.1);
  assert.equal(panel.active, false);
  assert.equal(panel.honoring, false);
  assert.equal(
    memorialPages({ ...archive, finds: [{ ...document, text: 'Unverified entry.' }] })[2]?.[0]?.line,
    undefined,
  );
});

test('The memorial owns its touch gesture and keeps the full control inside the display insets', () => {
  for (const screen of [
    { width: 1620, height: 960, ratio: 3, safe: [4, 18, 12, 32] as const },
    view,
    { width: 1024, height: 768, ratio: 1 },
    { width: 3440, height: 1440, ratio: 1 },
  ]) {
    const { buttons } = memorialLayout(screen);
    const [top = 0, right = 0, bottom = 0, left = 0] = 'safe' in screen ? screen.safe : [];
    for (const button of buttons) {
      assert.ok(button.h >= 44 && button.w >= 44);
      assert.ok(button.x >= left && button.y >= top);
      assert.ok(button.x + button.w <= screen.width / screen.ratio - right);
      assert.ok(button.y + button.h <= screen.height / screen.ratio - bottom);
    }
    const tap = (i: number, phase: 'down' | 'up'): InputEvent => ({
      kind: 'pointer',
      type: 'touch',
      phase,
      button: 0,
      x: buttons[i]!.x + 6,
      y: buttons[i]!.y + 6,
      id: 9,
    });
    const panel = new CourtMemorial(
      () => {},
      () => {},
    );
    panel.update(archive);
    panel.open(null);
    panel.step([tap(2, 'down'), tap(6, 'up')], null, screen, 0.1);
    assert.equal(panel.active, true);
    assert.ok(!Boolean(panel.page));
    panel.step([tap(2, 'down'), tap(2, 'up')], null, screen, 0.1);
    assert.deepEqual(panel.page?.line?.speaker, who);
  }
});

test('The newest report for a region wins and a live alert overrides celebration', () => {
  const war = begin(301);
  const place = 'tern/cold-harbor';
  const saved = { at: 301, what: 'saved', place, by: 'Crimson', from: 'Lattice' } as const;
  const lost = { at: 301, what: 'took', place, by: 'Lattice', from: 'Crimson' } as const;
  const news = [{ ...lost, at: 302 }, saved, lost];
  const freed = courtPulse(301 * 3600, { ...war, news, fronts: [], axis: null });
  assert.equal(freed.victory, true);
  assert.equal(freed.refugees, false);
  assert.match(freed.bulletin, /Crimson saved Cold Harbor/);
  const reversed = courtPulse(301 * 3600, { ...war, news: [lost, saved], fronts: [], axis: null });
  assert.equal(reversed.refugees, true);
  assert.equal(reversed.victory, false);
  const front = { ...war.fronts[0]!, attacker: 'Lattice' as const, bar: 0.71, ends: 305 };
  const siege = courtPulse(301 * 3600, { ...war, news, fronts: [front], axis: null });
  assert.equal(siege.alert, true);
  assert.equal(siege.victory, false);
});

test('Refreshing an unchanged record preserves playback, but losing the entry stops it immediately', () => {
  const output: (BlurbLine | null)[] = [];
  const panel = new CourtMemorial(
    (line) => output.push(line),
    () => {},
  );
  panel.update(archive);
  panel.open(null);
  for (const action of ['ArrowUp', 'e', 'ArrowRight']) panel.step([key(action)], null, view, 0);
  panel.update({ ...archive });
  assert.equal(output.length, 1);
  panel.update({ ...archive, finds: [] });
  assert.equal(output.at(-1), null);
  assert.equal(panel.page, undefined);
  panel.step([key('Tab'), key('Enter')], null, view, 0);
  panel.step([key('e')], null, view, 0);
  assert.ok(panel.honoring);
  panel.suspend();
  assert.equal(panel.honoring, false);
  assert.ok(panel.active);
});

test('A same-frame receipt keeps the latest stock clock even across a correction backwards', () => {
  const sync = { kind: 'envoy', action: 'stock', id: 'black', ahead: -5000 } as const;
  const order = { ...sync, ahead: 3000, prepared: 'skin' } as const;
  assert.deepEqual(stockSignal([order, sync]), { ...order, ahead: -5000 });
  assert.deepEqual(stockSignal([sync, order]), order);
  assert.deepEqual(stockSignal([order, { ...sync, id: 'tailor' }]), { ...sync, id: 'tailor' });
});
