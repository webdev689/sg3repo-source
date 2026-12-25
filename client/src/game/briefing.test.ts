import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import type { Mustered, Planned, Rally, Say, Start } from '../../../shared/rooms/rally.ts';
import { landing } from '../mission/operations/landings.ts';
import type { MissionGround } from '../mission/operations/missionGround.ts';
import type { BriefingChoice, BriefingSaid } from '../platform/briefing.ts';
import type { Pad } from '../platform/input.ts';
import type { MenuSaid } from '../platform/messages.ts';
import type { MissionFile } from '../rules/mission.ts';
import { missionSeed } from '../mission/operations/missionAt.ts';
import { Briefing } from './briefing.ts';
import type { Place, Play } from './deployment.ts';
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

/** The room of a Company, whose word each test gives, and what it is told. */
class Room {
  rally: Rally | null = null;
  readonly told: Omit<Say, 'at' | 'down'>[] = [];
  readonly bounds: Start[] = [];
  left = 0;
  musters = (say: Omit<Say, 'at' | 'down'>) => void this.told.push(say);
  bound = (start: Start) => void this.bounds.push(start);
  lands = () => undefined;
  tick = () => undefined;
  leave = () => void this.left++;
}
const soldier = {
  name: 'Bram Li',
  call: 'Slip',
  faction: 'Dorset',
  seed: 4,
  points: 0,
  gun: null,
  field: null,
} as const;
const mate = (player: number, more: Partial<Mustered> = {}): Mustered => ({
  ...{ player, account: null, name: `Pilot ${player}`, pledge: null, leads: player === 1, at: 'pads', mark: null },
  ...{ ready: false, down: false, squad: [soldier] },
  ...more,
});
const planned: Planned = { ...{ at: site.at, kind: 'open', level: 2, drop: null, day: 20_000, won: 0 } };
/** The Company as its room tells the commander `player` of it. */
const rallyOf = (player: number, commanders: readonly Mustered[], more: Partial<Rally> = {}): Rally => ({
  ...{ player, commanders, led: true, seat: null, planned, count: null, wait: null, start: null, refused: false },
  ...{ paid: 0, ...more },
});

/** The bank of a commander whose missions paid `credits`. */
const paid = (credits: number) => {
  const none = { credits: 0, alloy: 0, plate: [], medkit: [] };
  return { bank: { ...none, credits }, field: none };
};

function pad(room: Room | null = null, credits = 6960) {
  const company = { gathered: !!room };
  const said: (BriefingSaid | null)[] = [],
    gone: [Place, MissionGround, MissionFile][] = [],
    down: { to: { at: string }; made: Play; ground: MissionGround }[] = [],
    page = {
      pad: null as Pad | null,
      menus: (each: MenuSaid) => void (each.kind === 'briefing' && said.push(each.said)),
    };
  const { shell } = shellAt('orbit', {
    profile: fileOf({ cleared: true, save: 'orbit', haul: paid(credits) }),
    p: runAt('orbit').p,
  });
  const briefing = new Briefing(
    page,
    KIT.guns,
    room,
    () => company.gathered,
    (to, begin) =>
      begin(
        {
          begin: (place, file, ground) => void gone.push([place, ground!, file as MissionFile]) as never,
          play: (made, ground) => void down.push({ to, made: made(null!, null!), ground }) as never,
        },
        fileOf({ alias: 'Rook' }),
      ),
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
  return { said, gone, down, page, shell, briefing, ask, map, company };
}

const supplies = { pouch: true, patch: 2 } as const;

test('the briefing opens at once, its map follows, and the squad goes down on that ground where it picked', async () => {
  const { said, gone, shell, briefing, ask, map } = pad();
  briefing.open(shell, site);
  const [first] = said;
  assert.ok(first && 'open' in first);
  assert.deepEqual([first.open.kind, first.open.level], ['open', 1]);
  ask({ action: 'go', squad: [], supplies });
  assert.equal(gone.length, 0, 'nobody goes down before there is a map');
  const { map: shown, drop } = await map();
  assert.equal(shown.jobs.length, 3);
  assert.ok(shown.camps.length > 6, 'every camp and post is on it');
  assert.equal(shown.camps.filter(({ size }) => size === 'job').length, 3, 'and who holds the jobs');
  assert.ok(Math.hypot(drop.x - shown.middle.x, drop.z - shown.middle.z) < shown.reach);

  const asked = { x: shown.middle.x + 60, z: shown.middle.z - 90 };
  ask({ action: 'aim', x: 0, z: 0 }, { action: 'aim', ...asked });
  const aim = said.at(-1)!;
  assert.ok('aim' in aim && aim.aim.asked.x === asked.x, 'only the last point looked at is answered');
  ask({ action: 'drop', ...asked });
  const set = said.at(-1)!;
  assert.ok('drop' in set && !('map' in set));
  assert.equal(ask({ action: 'go', squad: [], supplies }), false);
  assert.equal(said.at(-1), null);
  assert.equal(briefing.active, false);
  const [place, ground, file] = gone[0]!,
    { shape } = landing(site.at)!;
  assert.deepEqual([place.kind, place.level, place.shape], ['open', 1, shape]);
  assert.deepEqual([file.alias, file.supplies], ['Rook', supplies], 'with what their crew was bought');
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
  ask({ action: 'go', squad: [], supplies });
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

test('whoever leads a Company chooses its mission, and is shown it once the room has it', async () => {
  const room = new Room(),
    { said, gone, shell, briefing, ask, map } = pad(room);
  briefing.open(shell, site);
  assert.ok(said[0] && 'open' in said[0] && said[0].open.shared);
  assert.deepEqual(room.told.at(-1)!.flight, { at: site.at, kind: 'open', level: 1, drop: null });
  assert.deepEqual(room.told.at(-1)!.squad, [], 'nobody stands there until the page says');
  ask();
  assert.deepEqual(said.slice(1), [{ company: null }], 'nothing is shown before the room is heard');
  room.rally = rallyOf(1, [mate(1)], { planned: null });
  ask({ action: 'mission', mission: 'open', level: 2 });
  assert.equal(room.told.at(-1)!.flight!.level, 2);
  assert.equal(said.filter((each) => each && 'map' in each).length, 0);
  room.rally = rallyOf(1, [mate(1)]);
  ask();
  const { map: shown } = await map();
  assert.equal(shown.level, 2);
  ask({ action: 'drop', x: shown.middle.x + 60, z: shown.middle.z });
  assert.deepEqual(room.told.at(-1)!.flight!.drop, { x: shown.middle.x + 60, z: shown.middle.z });
  ask({ action: 'go', squad: [], supplies });
  assert.equal(gone.length, 0, 'nobody goes down but with the Company');
});

test('the rest of a Company see the mission as it is chosen, and are ready only for the one they have seen', async () => {
  const room = new Room(),
    { said, shell, briefing, ask, map } = pad(room);
  briefing.open(shell);
  room.rally = rallyOf(2, [mate(1), mate(2)]);
  ask({ action: 'stand', squad: [], ready: true });
  const last = (await map()).drop;
  assert.deepEqual([room.told.at(-1)!.ready, room.told.at(-1)!.flight], [true, null]);
  // Another landing on the same ground is shown, and undoes nothing.
  const spot = { x: last.x + 40, z: last.z };
  room.rally = rallyOf(2, [mate(1), mate(2, { ready: true })], { planned: { ...planned, drop: spot } });
  ask({ action: 'drop', x: 0, z: 0 });
  const moved = said.at(-1)!;
  assert.ok('drop' in moved && moved.drop.asked.x === spot.x, 'where they land is not theirs to pick');
  assert.equal(room.told.at(-1)!.ready, true);
  room.rally = rallyOf(2, [mate(1), mate(2, { ready: true })], { planned: { ...planned, level: 4 } });
  ask();
  const told = said.findLast((each) => each && 'company' in each)!;
  assert.ok('company' in told && told.company!.changed && !told.company!.ready);
  assert.equal(room.told.at(-1)!.ready, false);
  assert.equal((await map()).map.level, 4);
});

test('one who does not choose the landing marks where they would, for as long as the mission is the same', async () => {
  const room = new Room(),
    { said, shell, briefing, ask, map } = pad(room);
  briefing.open(shell);
  room.rally = rallyOf(2, [mate(1), mate(2)]);
  ask({ action: 'stand', squad: [], ready: true });
  const { map: shown, drop } = await map();
  const far = shown.middle.x + 4 * shown.reach;
  ask({ action: 'mark', x: far, z: shown.middle.z });
  const { mark, ready, flight } = room.told.at(-1)!;
  assert.ok(mark && mark.x < shown.middle.x + shown.reach, 'it stands where a squad can land');
  assert.deepEqual([ready, flight], [true, null], 'they are as ready as they were, and choose nothing');
  const last = said.at(-1)!;
  assert.ok('drop' in last && last.drop.x === drop.x, 'the squad lands where it did');
  ask({ action: 'unmark' });
  assert.equal(room.told.at(-1)!.mark, null);
  ask({ action: 'mark', x: 0, z: 0 });
  room.rally = rallyOf(2, [mate(1), mate(2, { ready: true })], { planned: { ...planned, level: 4 } });
  ask();
  assert.equal(room.told.at(-1)!.mark, null, 'another mission has other ground');
  room.rally = rallyOf(1, [mate(1), mate(2)]);
  ask();
  ask({ action: 'mark', x: 0, z: 0 });
  assert.equal(room.told.at(-1)!.mark, null, 'whoever leads lands them there');
});

test('a commander picks no harder than their level opens, nor goes on with a harder one they come to lead', async () => {
  const alone = pad(null, 1259);
  alone.briefing.open(alone.shell, site);
  const [first] = alone.said;
  assert.ok(first && 'open' in first);
  assert.equal(first.open.commanderLevel, 9);
  alone.ask({ action: 'mission', mission: 'open', level: 4 });
  assert.equal((await alone.map()).map.level, 1);

  const room = new Room(),
    { shell, briefing, ask, map } = pad(room, 1260);
  briefing.open(shell, site);
  const hard = { ...planned, level: 4 };
  room.rally = rallyOf(2, [mate(1), mate(2)], { planned: hard });
  ask();
  assert.equal((await map()).map.level, 4, 'they go along on any their leader opens');
  room.rally = rallyOf(2, [mate(2), mate(1)], { planned: hard });
  ask();
  assert.equal(room.told.at(-1)!.flight!.level, 2);
});

test('a guest whose Company ends is not left with the landing its leader set', () => {
  for (const [player, stays] of [
    [2, false],
    [1, true],
  ] as const) {
    const room = new Room();
    const { shell, briefing, ask, company } = pad(room);
    briefing.open(shell, stays ? site : undefined);
    room.rally = rallyOf(player, [mate(1), mate(2)]);
    ask();
    company.gathered = false;
    ask();
    ask();
    assert.equal(briefing.active, stays, `commander ${player}`);
  }
});

test('a Company goes down as its room begins the mission, on the ground of it, and one who left may go back', () => {
  const room = new Room(),
    { said, down, shell, briefing, ask } = pad(room),
    start: Start = {
      ...{ number: 3, planned, seed: 9, manifest: '{}', ground: '', names: ['Pilot 1', 'Pilot 2'] },
      soldiers: [
        { ...soldier, seat: 0 },
        { ...soldier, seat: 1 },
        { ...soldier, seat: 0 },
      ],
    };
  briefing.open(shell);
  room.rally = rallyOf(2, [mate(1), mate(2)]);
  ask({ action: 'stand', squad: [], ready: true });
  room.rally = rallyOf(2, [mate(1), mate(2)], { start, seat: 1 });
  assert.equal(ask(), false);
  assert.deepEqual([room.bounds, room.left, briefing.active], [[start], 0, false]);
  const back = said.some((each) => each && 'company' in each && each.company?.flown);
  assert.ok(!back, 'nobody is asked to rejoin what they are only now going down to');
  const [{ made, ground, to }] = down as [(typeof down)[0]];
  assert.equal(to.at, site.at);
  assert.ok(ground.land.length > 1000);
  assert.deepEqual(made.company, { seat: 1, names: start.names, owners: [0, 1, 0], level: 2 });
  assert.equal(made.members.length, 3);
  // Back at the pads while the others are still down.
  briefing.open(shell);
  room.rally = rallyOf(2, [mate(2), mate(1, { down: true })], { start, seat: 1 });
  assert.equal(ask({ action: 'stand', squad: [], ready: true }), true, 'they are asked first');
  assert.equal(room.told.at(-1)!.ready, false);
  assert.equal(ask({ action: 'rejoin' }), false);
  assert.equal(room.bounds.length, 2);
  briefing.open(shell);
  ask({ action: 'leave' });
  assert.equal(room.left, 1);
});
