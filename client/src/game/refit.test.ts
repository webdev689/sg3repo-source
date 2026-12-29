import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ordnance, ordnanceKinds } from '../platform/ordnance.ts';
import { RANK_ALLOY, unlockAlloy } from '../platform/ordnancePrices.ts';
import { LEVEL_ALLOY, levelsOf, modules, withLevel } from '../platform/vesselModules.ts';
import { missionFrom } from '../rules/mission.ts';
import { fileOf, runAt, shellAt } from './shellForTests.ts';

const MODULE = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
const PLAIN = { assist: false, story: false, steady: false };
const intro = { seed: 742, vessel: 'Night Watch', livery: 5, commander: true };
const profile = fileOf({ intro, cleared: true, save: 'orbit', pledge: 'Dorset' });
const tried = { kind: 'refit', part: 'ship', vessel: 'Far Meridian', livery: 30, interior: 9, modules: 0 } as const;

test('a vessel in service is tried, saved and left from its large screen, which the deck alone never hears', () => {
  const { shell, said, asked } = shellAt('orbit', { profile });
  shell.choose(tried);
  shell.choose({ kind: 'commission', name: 'Early', livery: 1 });
  shell.choose({ kind: 'module', module: 0, level: 1 });
  assert.deepEqual([shell.take(), shell.refit.shown], [{}, null]);
  shell.refit.enter();
  assert.ok(shell.refit.open && !shell.playable());
  shell.choose(tried);
  assert.deepEqual([shell.refit.shown, shell.profile], [tried, profile], 'what is tried is nowhere else');
  shell.choose({ ...tried, livery: 48 });
  shell.choose({ ...tried, interior: 32 });
  shell.choose({ kind: 'commission', name: 'Ab', livery: 30 });
  assert.deepEqual([shell.refit.shown, shell.take()], [tried, {}]);
  shell.choose({ kind: 'commission', name: 'Far Meridian', livery: 30, interior: 32 });
  shell.choose({ kind: 'commission', name: 'Far Meridian', livery: 30, interior: 9 });
  assert.deepEqual(shell.take(), { acts: [{ commission: { name: 'Far Meridian', livery: 30, interior: 9 } }] });
  const menus = said.length;
  shell.stepped(runAt('orbit', { profile, t: 5 }), []);
  assert.equal(said.length, menus, 'nothing changed, so nothing is said');
  const kept = { ...profile, intro: { ...intro, vessel: 'Far Meridian', livery: 30 } };
  shell.stepped(runAt('orbit', { profile: kept, t: 6 }), []);
  const menu = said.at(-1);
  assert.ok(menu?.kind === 'menu' && menu.menu?.kind === 'operations');
  assert.deepEqual([menu.menu.name, menu.menu.livery, shell.route], ['Far Meridian', 30, 'operations']);
  shell.choose({ kind: 'resume' });
  assert.deepEqual([shell.route, asked.at(-1)], ['', 'lock true'], 'the pointer is the deck’s again');
});

/** A new run holds the file at the title. Only the crossing restores it as the active profile. */
function resumeOrbit(saved: unknown) {
  const mission = missionFrom(MODULE);
  mission.make(saved, PLAIN, 1847);
  mission.tick({ acts: ['begin'] });
  for (let tick = 0; tick < 160 && mission.state()?.step === 'crossing'; tick++) mission.tick();
  assert.equal(mission.state()?.step, 'orbit');
  return mission;
}

/** A commander aboard their vessel with `alloy`, in the rules themselves, and what they ask for there. */
function orbit(alloy: number, fitted = 0) {
  const file = { version: 3, save: 'orbit', cleared: true, alias: 'Kestrel', starter: 'Dorset', pledge: 'Dorset' };
  const armory = { foundry: 'Dorset', variant: 8, sight: 0 };
  const aboard = { seed: 1, vessel: 'Rook', livery: 0, commander: true, rack: 8, ...(fitted && { modules: fitted }) };
  const mission = resumeOrbit({ ...file, armory, intro: aboard, haul: { bank: { alloy } } });
  const { shell } = shellAt('orbit', { profile: mission.profile()! });
  shell.refit.enter();
  const ask = (choice: Parameters<typeof shell.choose>[0]) => {
    shell.choose(choice);
    mission.tick(shell.take());
    const { intro: now, haul } = mission.profile()!;
    return { levels: levelsOf(now?.modules), ranks: now?.ordnance ?? {}, alloy: haul?.bank.alloy ?? 0 };
  };
  return Object.assign(ask, { file: () => mission.profile()!, events: () => mission.events() });
}

test('the rules sell every level at the screen’s price, in order, and refuse one Alloy less', () => {
  const all = LEVEL_ALLOY.reduce((sum, price) => sum + price, 0);
  for (const module of modules.keys()) {
    const ask = orbit(all);
    const first = LEVEL_ALLOY[0];
    assert.equal(ask({ kind: 'module', module, level: 2 }).alloy, all, 'not before the one under it');
    assert.equal(orbit(first - 1)({ kind: 'module', module, level: 1 }).alloy, first - 1);
    for (const level of LEVEL_ALLOY.keys()) {
      const { levels, alloy } = ask({ kind: 'module', module, level: level + 1 });
      assert.equal(levels[module], level + 1);
      assert.equal(
        alloy,
        LEVEL_ALLOY.slice(level + 1).reduce((sum, price) => sum + price, 0),
      );
    }
  }
});

test('the rules sell every rank the screen offers, once its own module opens it, and none it does not', () => {
  for (const piece of ordnance.filter((row) => row.ranks.length)) {
    const { id, kind, ranks, issued } = piece;
    const unlock = unlockAlloy(piece);
    const { module } = ordnanceKinds.find((each) => each.id === kind)!;
    for (let rank = issued + 1; rank <= ranks.length; rank++) {
      const price = rank === 1 ? unlock : RANK_ALLOY[rank - 2]!;
      const paid = rank === 1 ? 0 : unlock + RANK_ALLOY.slice(0, rank - 2).reduce((sum, each) => sum + each, 0);
      const opened = withLevel(0, module, rank - 1);
      const others = modules.reduce((sum, _module, index) => (index === module ? sum : withLevel(sum, index, 3)), 0);
      const before = rank === issued + 1 ? {} : { [id]: rank - 1 };
      const buy = (alloy: number, fitted: number) => {
        const ask = orbit(alloy + paid, fitted);
        for (let below = issued + 1; below < rank; below++) ask({ kind: 'ordnance', id, rank: below });
        return ask({ kind: 'ordnance', id, rank });
      };
      const exact = buy(price, opened);
      assert.deepEqual([exact.ranks, exact.alloy], [{ [id]: rank }, 0], id);
      const short = buy(price - 1, opened);
      assert.deepEqual([short.ranks, short.alloy], [before, price - 1], id);
      // A first rank needs only the vessel.
      if (rank > 1) {
        const shut = withLevel(others, module, rank - 2);
        assert.deepEqual(buy(price, shut).ranks, before, `${id} ${rank} needs its own module`);
      }
    }
    const past = orbit(100, 63)({ kind: 'ordnance', id, rank: Math.min(4, ranks.length + 1) });
    assert.deepEqual([past.ranks, past.alloy], [{}, 100], `${id} skips no rank and has none past its last`);
  }
});

test('the Bring buttons put a piece the vessel has in the place pressed, and one it has not nowhere', () => {
  const ask = orbit(100);
  ask({ kind: 'ordnance', id: 'beam', rank: 1 });
  const places = () => ask.file().intro?.brought;
  assert.deepEqual(places(), ['gatling', 'supply', 'beam', 'boost'], 'a piece just unlocked goes down at once');
  ask({ kind: 'bring', place: 1, id: 'barrage' });
  assert.ok(!places()?.includes('barrage'), 'it was never bought');
  ask({ kind: 'bring', place: 1, id: 'beam' });
  assert.deepEqual(places(), ['gatling', 'beam', 'supply', 'boost']);
});

test('a file keeps all four Mastiff guns in separate places with their own purchased ranks', () => {
  const ask = orbit(370, withLevel(0, 0, 3));
  const ids = ['mastiff', 'mastiffAuto', 'mastiffCannon', 'mastiffLauncher'];
  const ranks = { mastiff: 1, mastiffAuto: 2, mastiffCannon: 3, mastiffLauncher: 4 };
  for (const [place, id] of ids.entries()) {
    for (let rank = 1; rank <= place + 1; rank++) ask({ kind: 'ordnance', id, rank });
    ask({ kind: 'bring', place, id });
  }
  const current = ask.file();
  assert.equal(current.haul?.bank.alloy ?? 0, 0);
  assert.deepEqual(current.intro?.ordnance, ranks);
  assert.deepEqual(current.intro?.brought, ids);
  const event = ask.events().findLast((each) => each.kind === 'save');
  assert.ok(event?.kind === 'save');
  const saved: unknown = JSON.parse(event.profile);
  assert.deepEqual(saved, current);
  const { intro } = resumeOrbit(saved).profile()!;
  assert.deepEqual(intro?.ordnance, ranks);
  assert.deepEqual(intro?.brought, ids);
});
