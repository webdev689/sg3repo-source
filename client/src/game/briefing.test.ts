import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { landing } from '../mission/operations/landings.ts';
import type { MissionGround } from '../mission/operations/missionGround.ts';
import type { BriefingChoice, BriefingSaid } from '../platform/briefing.ts';
import type { Pad } from '../platform/input.ts';
import type { MenuSaid } from '../platform/messages.ts';
import { missionSeed } from '../mission/operations/missionAt.ts';
import { Briefing } from './briefing.ts';
import type { Place } from './deployment.ts';
import { fileOf, KIT, padOf, runAt, shellAt } from './shellForTests.ts';

const site = { at: 'kestrel/high-kite', world: 'Kestrel', site: 'High Kite' };
const names = ['OffscreenCanvas', 'ImageData', 'createImageBitmap'] as const;
const kept = names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
let closed = 0;
beforeEach(() => {
  closed = 0;
  const pen = new Proxy({}, { get: () => () => undefined, set: () => true });
  const made = {
    OffscreenCanvas: class {
      getContext = () => pen;
    },
    ImageData: class {},
    createImageBitmap: () => Promise.resolve({ close: () => void closed++ }),
  };
  for (const name of names) Object.defineProperty(globalThis, name, { configurable: true, value: made[name] });
});
afterEach(() => {
  for (const [name, was] of kept)
    if (was) Object.defineProperty(globalThis, name, was);
    else Reflect.deleteProperty(globalThis, name);
});

function pad() {
  const said: (BriefingSaid | null)[] = [],
    gone: [Place, MissionGround][] = [],
    page = {
      pad: null as Pad | null,
      menus: (each: MenuSaid) => void (each.kind === 'briefing' && said.push(each.said)),
    };
  const { shell } = shellAt('orbit', { profile: fileOf({ cleared: true, save: 'orbit' }), p: runAt('orbit').p });
  const briefing = new Briefing(
    page,
    KIT.guns,
    (place, ground) => void gone.push([place, ground]),
    () => 20_000,
  );
  const ask = (...asked: BriefingChoice[]) =>
    briefing.holds(
      shell,
      asked.map((each) => ({ kind: 'briefing', asked: each })),
    );
  /** The map as the page is told of it, once its picture is made. */
  const map = async () => {
    await new Promise(setImmediate);
    const last = said.at(-1)!;
    assert.ok('map' in last);
    return last;
  };
  return { said, gone, page, shell, briefing, ask, map };
}

test('the briefing opens at once, its map follows, and the squad goes down on that ground where it picked', async () => {
  const { said, gone, shell, briefing, ask, map } = pad();
  briefing.open(shell, site);
  const [first] = said;
  assert.ok(first && 'open' in first);
  assert.deepEqual([first.open.kind, first.open.level, first.open.frags, first.open.patches], ['open', 1, 2, 3]);
  ask({ action: 'go', squad: [] });
  assert.equal(gone.length, 0, 'nobody goes down before there is a map');
  const { map: shown, drop } = await map();
  assert.equal(shown.jobs.length, 3);
  assert.ok(shown.camps.length > 6, 'every camp and post is on it');
  assert.ok(Math.hypot(drop.x - shown.middle.x, drop.z - shown.middle.z) < shown.reach);

  const asked = { x: shown.middle.x + 60, z: shown.middle.z - 90 };
  ask({ action: 'aim', x: 0, z: 0 }, { action: 'aim', ...asked });
  const aim = said.at(-1)!;
  assert.ok('aim' in aim && aim.aim.asked.x === asked.x, 'only the last point looked at is answered');
  ask({ action: 'drop', ...asked });
  const set = said.at(-1)!;
  assert.ok('drop' in set && !('map' in set));
  assert.equal(ask({ action: 'go', squad: [] }), false);
  assert.equal(said.at(-1), null);
  assert.equal(briefing.active, false);
  const [place, ground] = gone[0]!,
    { shape } = landing(site.at)!;
  assert.deepEqual([place.kind, place.level, place.shape], ['open', 1, shape]);
  // The rules' own orders say where: form, seed, arrival and level first, then the landing.
  const view = new DataView(ground.orders.buffer, ground.orders.byteOffset);
  const near = [16, 20].map((byte) => view.getInt32(byte, true) / 1000);
  assert.ok(Math.hypot(near[0]! - set.drop.x, near[1]! - set.drop.z) < 0.01);
});

test('another mission takes the place of the one being pictured, and what was picked is there the next time', async () => {
  const { said, gone, shell, briefing, ask, map } = pad();
  briefing.open(shell, site);
  ask();
  ask({ action: 'mission', mission: 'open', level: 3 }, { action: 'mission', mission: 'hold', level: 4 });
  const { map: shown, drop } = await map();
  assert.equal(closed, 1, 'the picture nobody saw is let go');
  assert.equal(said.filter((each) => each && 'map' in each).length, 1);
  assert.deepEqual([shown.kind, shown.level, shown.arrival, shown.gates.length], ['hold', 4, 120, 8]);
  assert.equal(drop.fixed, true);
  const before = said.length;
  ask({ action: 'drop', x: 0, z: 0 }, { action: 'aim', x: 0, z: 0 });
  assert.equal(said.length, before, 'the landing in a walled place is not picked');
  ask({ action: 'go', squad: [] });
  assert.deepEqual([gone[0]![0].kind, gone[0]![0].level], ['hold', 4]);
  briefing.open(shell, site);
  const again = said.at(-1)!;
  assert.ok('open' in again && again.open.kind === 'hold' && again.open.level === 4);
});

test('the button that leaves the briefing does nothing on the deck, and a rejoin closes it once', () => {
  const { said, page, shell, briefing, ask } = pad();
  briefing.open(shell, site);
  page.pad = padOf([1]);
  assert.equal(ask({ action: 'leave' }), false);
  assert.equal(shell.bindings[1], true);
  briefing.leave();
  assert.equal(said.filter((each) => each === null).length, 1);
});

test('a site has another mission each day and once one is won, and the same one until then', () => {
  const place = { seed: 77 };
  assert.equal(missionSeed(place, 20_000, 0), missionSeed(place, 20_000, 0));
  const seeds = [0, 1, 2].flatMap((day) => [0, 1, 2].map((won) => missionSeed(place, 20_000 + day, won)));
  assert.equal(new Set(seeds).size, 9);
  for (const seed of seeds) assert.ok(Number.isInteger(seed) && seed >= 0 && seed < 2 ** 31);
});
