import assert from 'node:assert/strict';
import { test } from 'node:test';
import { counters } from '../../../shared/crew/market.ts';
import { REF_SCREEN } from '../mission/scene/screen.ts';
import type { MenuSaid, Paused } from '../platform/messages.ts';
import type { Store } from '../platform/platform.ts';
import { BRIDGE_Z } from '../platform/vessel.ts';
import { chart } from './conquestJourneyForTests.ts';
import { CourtDirectory, shopTarget } from './courtDirectory.ts';
import { consoleWall, CrewConsole } from './crewConsole.ts';
import { FirstWatch } from './firstWatch.ts';
import { GalaxyRoute } from './galaxyRoute.ts';
import { HomeRoute } from './homeRoute.ts';
import { Operations, operationsWall } from './operations.ts';
import { fileOf, key, shellAt, VIEW } from './shellForTests.ts';
import { deckBearing, stationHint } from './watchDeck.ts';
import type { Platform } from '../platform/platform.ts';

const profile = fileOf({
  cleared: true,
  save: 'orbit',
  pledge: 'Dorset',
  intro: { seed: 2026, commander: true, vessel: 'Ash', livery: 0 },
});
const speaker = counters.indexOf('convenience');
const keys = { touch: false };
const place = { target: -1 };
function fixture(saved?: string) {
  const records = new Map<string, unknown>();
  const said: MenuSaid[] = [];
  const store: Store = {
    read: (key) => Promise.resolve(records.get(key) ?? saved),
    keep: (key, value) => {
      records.set(key, value);
      return Promise.resolve();
    },
  };
  const platform = {
    store,
    menus: (msg: MenuSaid) => void said.push(msg),
    view: VIEW,
    pad: null,
    lock() {},
    sound: { score() {} },
  };
  const make = () => new FirstWatch(platform, () => 0);
  return { platform, said, records, make };
}

test('real deck stations take the commander from boarding to Intel with no order, purchase or warp', async () => {
  const { platform, make, said } = fixture('board');
  const watch = make();
  const { shell, said: menus } = shellAt('orbit', { profile }, false);
  Object.assign(shell.out, { watch });
  const signal = { glyphs: {} };
  const crew = new CrewConsole(platform, signal);
  const operations = new Operations(platform, signal);
  const map = new GalaxyRoute({} as GPUDevice, platform, signal);
  const frame = () => watch.aboard(shell, map, 'Raum', crew.active, false, false);
  const stand = (x: number, z: number, yaw: number) => Object.assign(shell.run!.p, { x, z, yaw, pitch: 0 });
  const use = (station: typeof crew | typeof operations) => station.step(shell, REF_SCREEN, [key('e')]);
  const before = JSON.stringify(profile);
  frame();
  await Promise.resolve();
  frame();
  assert.equal(watch.station, 'crew');
  const actor = stand(0.4, 0, -Math.PI / 2);
  assert.equal(deckBearing(actor, 'crew').ready, false);
  use(crew);
  frame();
  assert.equal(crew.active, false);
  assert.match(watch.objective(keys)!.hint, /passage/);
  stand(0.4, 0, Math.PI / 2);
  assert.equal(deckBearing(actor, 'crew').to, consoleWall.station);
  frame();
  assert.match(watch.objective(keys)!.hint, /press E/);
  use(crew);
  frame();
  assert.equal(crew.active, true);
  assert.equal(watch.station, 'operations');
  assert.equal(crew.holds(shell, [{ kind: 'envoy', action: 'leave' }]), false);
  assert.equal(deckBearing(actor, 'operations').to.x, 0, 'lead through the door');
  stand(-3.4, 12.7, -Math.PI / 2);
  assert.equal(deckBearing(actor, 'operations').to, operationsWall.station);
  assert.equal(deckBearing(actor, 'operations').ready, true);
  use(operations);
  const open = menus.filter((msg) => msg.kind === 'menu').at(-1)?.menu;
  assert.ok(open?.kind === 'operations' && open.reviewOrdnance);
  frame();
  shell.choose({ kind: 'resume' });
  assert.equal(watch.station, 'table');
  use(operations);
  const again = menus.filter((msg) => msg.kind === 'menu').at(-1)?.menu;
  assert.ok(again?.kind === 'operations' && !again.reviewOrdnance, 'ordinary visits reopen the vessel');
  shell.choose({ kind: 'resume' });
  stand(0, BRIDGE_Z - 2, Math.PI);
  assert.ok(deckBearing(actor, 'table').to.x > 0);
  assert.match(stationHint('table', false, false, actor), /passage side/);
  stand(0, BRIDGE_Z + 2.1, 0);
  assert.ok(deckBearing(actor, 'table').ready);
  assert.match(stationHint('table', false, true, actor), /press A/);
  const { state, activate } = chart();
  watch.deck(profile, { chart: state });
  assert.equal(watch.objective(keys)?.step, 8);
  const back = make();
  back.deck(profile);
  await Promise.resolve();
  assert.equal(back.objective(keys)?.step, 8);
  activate('cell-tern', 'details');
  back.deck(profile, { chart: state, briefing: true });
  assert.ok(back.active);
  back.deck(profile, { chart: state });
  back.deck(profile, { chart: state });
  assert.equal(said.filter((msg) => msg.kind === 'news').length, 1);
  assert.equal(back.active, false);
  assert.equal(back.change('replay', profile), true);
  assert.equal(back.objective(keys, place)?.step, 1);
  assert.equal(back.change('replay', profile), false);
  assert.equal(state.plan ?? state.course, undefined);
  assert.equal(JSON.stringify(profile), before);
  assert.equal(shell.take().acts, undefined);
});

test('pausing in Sol Court consumes the closing press and restores this exact stop after reload', async () => {
  const { platform, make, records } = fixture('envoy');
  const watch = make();
  const { shell, said } = shellAt('meeting', { profile, age: 19, paused: true }, false);
  Object.assign(shell.out, { watch });
  const home = new HomeRoute(
    platform as unknown as Platform,
    () => Promise.resolve({ canBoard: () => true, draw() {} }),
    undefined,
    watch,
  );
  home.enter(shell);
  await Promise.resolve();
  home.step(shell, 0, []);
  home.step(shell, 58, []);
  home.step(shell, 0.1, [key('p')]);
  const pause = said.filter((msg) => msg.kind === 'menu').at(-1)?.menu;
  assert.ok(pause?.kind === 'paused' && pause.firstWatch === 'stop');
  home.step(shell, 0.1, [key('n')], [{ kind: 'firstWatch', action: 'stop' }]);
  home.step(shell, 2, []);
  assert.equal(shell.route, '');
  assert.equal(home.transferAge, -1);
  assert.equal(watch.active, false);
  watch.meet(3, false);
  assert.deepEqual([...records.values()], ['paused/envoy']);
  home.stop();
  const resumed = make();
  resumed.deck(profile);
  await Promise.resolve();
  assert.equal(resumed.objective(keys), undefined);
  assert.equal(resumed.change('resume', { ...profile, alias: 'Someone else' }), false);
  assert.equal(resumed.change('resume', profile), true);
  assert.equal(resumed.destination, 3);
  assert.match(resumed.objective(keys, { target: 3, speaker: 3 })!.hint, /Press E/);
  assert.match(resumed.objective({ touch: true }, { target: 3, speaker: 3 })!.hint, /Tap/);
});

test('opt in from old saves, skip unavailable stations, and give mission pads priority', async () => {
  const file = fileOf({ cleared: true, save: 'orbit' });
  for (const saved of [undefined, 'skipped', 'unknown', 'paused/bad']) {
    const { make } = fixture(saved);
    const watch = make();
    watch.deck(file);
    await Promise.resolve();
    assert.equal(watch.active, false);
    const menu = { kind: 'paused', context: 'vessel' } as Paused;
    const offered = watch.present(menu, file);
    assert.ok(offered.kind === 'paused' && offered.firstWatch === 'start');
    for (const context of ['deployment', 'intro'] as const) {
      const other = { ...menu, context };
      assert.equal(watch.present(other, file), other);
    }
    assert.ok(watch.change('start', file));
    assert.equal(watch.objective(keys, place)?.total, 6);
    watch.meet(speaker, true);
    watch.meet(1, false);
    watch.deck(file, { assigned: true });
    assert.equal(watch.station, undefined);
    assert.equal(watch.objective(keys), undefined);
    watch.deck(file);
    assert.equal(watch.station, 'table');
    assert.equal(watch.objective(keys)?.step, 5);
  }
});

test('a paused tour releases its automatic pin and leaves a manual choice alone', () => {
  const dir = new CourtDirectory();
  const open = (name: string) => dir.read([key(name)], null, [], VIEW, false, { x: 0, y: 0, w: 0, h: 0 });
  dir.guide(2);
  dir.releaseGuide();
  assert.equal(dir.snapshot(VIEW).target, -1);
  open('Tab');
  open('Enter');
  const manual = dir.snapshot(VIEW).target;
  assert.equal(manual, shopTarget('black'));
  dir.releaseGuide();
  assert.equal(dir.snapshot(VIEW).target, manual);
});

test('the guide rounds either side of the table and counts metres to the destination', () => {
  for (const sign of [-1, 1]) {
    const actor = { x: sign * 0.15, y: 1.65, z: BRIDGE_Z - 2.2, yaw: Math.PI, pitch: 0 };
    assert.deepEqual(deckBearing(actor, 'glass').to, { x: 0, z: BRIDGE_Z });
    for (let i = 0; i < 7; i++) {
      const marker = deckBearing(actor, 'crew');
      assert.equal(marker.distance, Math.hypot(actor.x - consoleWall.station.x, actor.z - consoleWall.station.z));
      if (marker.to.z > -6) break;
      assert.equal(Math.sign(marker.to.x), sign);
      const mid = { x: (actor.x + marker.to.x) / 2, z: (actor.z + marker.to.z) / 2 };
      assert.ok(Math.hypot(mid.x, mid.z - BRIDGE_Z) > 1.91);
      Object.assign(actor, marker.to);
    }
    assert.ok(actor.z > BRIDGE_Z && Math.abs(actor.x) < 1.3);
    assert.equal(deckBearing(actor, 'table').to.z, BRIDGE_Z);
  }
  const turned = { x: -6.1, y: 1.65, z: 13, yaw: Math.PI / 2, pitch: 0 };
  assert.equal(deckBearing(turned, 'operations').to.x, operationsWall.x);
});
