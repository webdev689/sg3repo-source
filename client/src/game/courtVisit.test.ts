import { stockSignal } from './courtView.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { begin } from '../../../shared/war/war.ts';
import { courtPulse } from './courtConditions.ts';
import { courtSeats, courtHeight, departures, onWing } from '../gpu/courtAnnex.ts';
import { lens } from '../gpu/raumPath.ts';
import { CommanderLens } from './commanderLens.ts';
import { cityGuide } from './courtGuide.ts';
import { departuresTarget } from './courtDirectory.ts';
import { courtSeat, courtUse } from './courtUse.ts';
import { calls } from '../platform/lastShiftCalls.ts';
import { records } from '../platform/lastShiftRecords.ts';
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
    const use = courtSeat(visitor, undefined, [], '', []);
    assert.ok(use?.kind === 'seat' && use.seat === bench);
    assert.equal(courtSeat(visitor, bench, [], '', [])?.kind, 'stand');
  }
});

test('Memorial and board require a close approach facing the fixture', () => {
  const use = (x: number, z: number, yaw = 0, pitch = 0) =>
    courtUse({ x, z, yaw }, [], [], lens([x, 1.65, z], yaw, pitch, 0, 1.095), 16 / 9)?.kind;
  assert.equal(use(0, 20), undefined);
  assert.equal(use(0, 5), 'memorial');
  assert.equal(use(0, 5, Math.PI), undefined);
  assert.equal(use(8, 11.5), undefined, 'no prompt at the old tree');
  assert.equal(use(0, 5.5, 0, 1.34), undefined, 'looking into the sky');
  const { x, z, width } = departures;
  assert.equal(use(x + width / 2 + 0.3, z + 0.1, -Math.PI / 2), undefined, 'along the end cap');
  assert.equal(use(x, z + 3, 0, 1.35), undefined, 'looking up above the sign');
  assert.equal(use(x, z + 3, 0, -1.32), undefined, 'looking down at the street');
  for (const side of [-1, 1]) {
    const yaw = side > 0 ? 0 : Math.PI;
    assert.equal(use(x, z + side * 3, yaw), 'board');
    assert.equal(use(x, z + side * 3, yaw + Math.PI), side > 0 ? undefined : 'memorial');
    assert.equal(use(x, z + side * 5, yaw), undefined);
    for (const edge of [-1, 1]) {
      const end = x + edge * (width / 2 - 0.15);
      assert.equal(use(end, z + side, yaw), 'board');
      assert.equal(use(end, z + side, yaw + edge * side * 0.52), undefined, 'looking past the edge');
      for (const height of [1.35, 1.67, 1.99, 2.49]) {
        const pitch = Math.atan2(height - 1.65, 0.54 - 0.16);
        assert.equal(use(end, z + side * 0.54, yaw, pitch), 'board', 'heading and all three rows');
      }
    }
  }
});

test('a directory pin stops at either face and only asks for a turn while the panel is outside aim', () => {
  const guide = cityGuide({ people: [], blocks: [] });
  for (const side of [-1, 1]) {
    const player = { x: departures.x, z: departures.z + side * 4, yaw: (side < 0 ? Math.PI : 0) + 0.62 };
    const first = guide.follow(player, departuresTarget)!;
    assert.ok(first.arrived && first.turn);
    player.yaw += first.angle;
    const onTarget = guide.follow(player, departuresTarget)!;
    assert.ok(onTarget.arrived && !onTarget.turn);
    player.z = departures.z + side;
    assert.equal(guide.follow(player, departuresTarget)?.distance, 0);
  }
});

test('aiming the shoulder camera at either edge works even when the body points past it', () => {
  const guide = cityGuide({ people: [], blocks: [] });
  for (const side of [-1, 1]) {
    const player = {
      x: departures.x - side * 2,
      z: departures.z + side,
      yaw: (side === 1 ? 0 : Math.PI) - 0.32,
      pitch: 0,
      y: 1.65,
    };
    const shot = new CommanderLens().place(player, 0, false, () => 1, 0, true, true)!;
    const camera = lens([shot.x, shot.y, shot.z], shot.yaw, shot.pitch, 0, shot.fov);
    assert.equal(guide.follow(player, departuresTarget)?.turn, true);
    assert.equal(guide.follow(player, departuresTarget, camera)?.turn, false);
    assert.equal(courtUse(player, [], [], camera, 16 / 9)?.kind, 'board');
  }
});

test('inspection follows the nearest visible account and hands control back when they move or leave', () => {
  const player = { x: departures.x, z: departures.z + 3, yaw: 0 };
  const cam = lens([player.x, 1.65, player.z], 0, 0, 0, 1.095);
  const peer = { ...player, id: 'crew', name: ' Ari ', level: 14, account: 'pilot', z: player.z - 1 };
  const far = { ...peer, id: 'far', account: 'pilot2', z: player.z - 2 };
  assert.deepEqual(courtUse(player, [far, peer], [], cam, 16 / 9), {
    name: 'Inspect Ari',
    kind: 'inspect',
    id: '@pilot',
  });
  assert.equal(courtUse(player, [{ ...peer, x: player.x + 1 }], [], cam, 16 / 9)?.kind, 'board');
  assert.equal(courtUse(player, [{ ...peer, account: null }], [], cam, 16 / 9)?.kind, 'board');
  assert.equal(courtUse(player, [], [], cam, 16 / 9)?.kind, 'board');
});

const { opened } = calls.cave;
const heard = opened.map(([duration, speaker, text]) => ({ speaker, text, duration, channel: 'recording' as const }));
const who = heard.at(-1)!.speaker;
const document = {
  id: 'recording/cave',
  world: 'Tern',
  district: 'Basalt flues',
  site: 'Nine Bell Mine',
  room: 'Winch house',
  who,
  text: 'What an older story said here.',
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
test('Only a recovered recording plays, once per activation. Leaving and changing tabs silence replay', () => {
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
  assert.deepEqual(output, [heard[0]]);
  panel.step([key('Tab')], null, view, 0.1);
  assert.equal(output.at(-1), null);
  panel.step([key('Enter')], null, view, 0.2);
  assert.equal(panel.honoring, true);
  panel.step([key('Escape')], null, view, 0.1);
  assert.equal(panel.active, false);
  assert.equal(panel.honoring, false);
  const [, rolls, recordings] = memorialPages({ ...archive, finds: [{ ...document, id: 'recording/9' }] });
  assert.deepEqual([rolls, recordings], [[], []], 'an older story has no page here');
});

test('A recording plays whole, each voice in turn, and rests on the last word of the one who stayed', () => {
  const output: (BlurbLine | null)[] = [];
  const told: string[] = [];
  const panel = new CourtMemorial(
    (x) => output.push(x),
    (x) => told.push(x),
  );
  const roll = { ...document, id: 'roll/cave', kind: 'roll' as const, who: 'Crew roll' };
  panel.update({ ...archive, finds: [roll, document] });
  panel.open(null);
  panel.step([key('ArrowDown')], null, view, 0);
  assert.equal(panel.page?.detail, records.cave.names.join(', '));
  panel.step([key('ArrowDown')], null, view, 0);
  assert.deepEqual([panel.page?.title, panel.page?.detail], [who, heard.at(-1)!.text]);
  panel.step([key('e')], null, view, 0);
  const whole = heard.reduce((sum, line) => sum + line.duration, 0);
  for (let t = 0; t < whole + 3; t += 0.1) panel.step([], null, view, 0.1);
  assert.deepEqual(output, heard);
  assert.deepEqual(
    told.slice(-heard.length),
    heard.map((line) => line.speaker + '. ' + line.text),
  );
  panel.step([key('e')], null, view, 0.1);
  panel.step([], null, view, heard[0]!.duration);
  assert.equal(output.at(-1)?.text, heard[1]!.text);
  panel.step([key('e')], null, view, 0.1);
  assert.equal(output.at(-1), null, 'the same key stops it partway');
  panel.step([], null, view, 30);
  assert.equal(output.at(-1), null);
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
    assert.deepEqual(panel.page?.lines?.at(-1)?.speaker, who);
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
  const sync = { kind: 'envoy', action: 'stock', id: 'atelier', ahead: -5000 } as const;
  const order = { ...sync, ahead: 3000, prepared: 'skin' } as const;
  assert.deepEqual(stockSignal([order, sync]), { ...order, ahead: -5000 });
  assert.deepEqual(stockSignal([sync, order]), order);
  assert.deepEqual(stockSignal([order, { ...sync, id: 'Crimson' }]), { ...sync, id: 'Crimson' });
});
