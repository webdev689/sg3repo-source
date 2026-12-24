import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HandClock } from '../../../shared/rooms/clockForTests.ts';
import { settled } from '../../../shared/rooms/hostForTests.ts';
import { ORBIT_PLACES } from '../../../shared/rooms/roomNames.ts';
import type { Neighbour } from '../mission/keel/neighbours.ts';
import { READ_MS } from '../net/socialLink.ts';

// The hull's art makes a canvas as it is read; nothing here is painted on one.
globalThis.OffscreenCanvas = class {
  readonly getContext = () => ({ createImageData: () => ({ data: [] }) });
} as unknown as typeof OffscreenCanvas;
const { Keel } = await import('../mission/keel/keel.ts');
const { OrbitShips, formation } = await import('./orbitShips.ts');

const far = ({ at }: Pick<Neighbour, 'at'>) => Math.hypot(...at);
const ship = (place: number, name: string, more: object = {}) => ({
  ...{
    place,
    name: `${name}'s`,
    livery: 1,
    modules: 0,
    pledge: null,
    crew: [{ account: name, name: name.toUpperCase(), level: 12 }],
  },
  ...more,
});

/** A deck's sky over accounts that answer `told`, the frames drawn and what the windows were last given. */
function deck(told: { place: number; ships: object[] }) {
  const clock = new HandClock();
  const [sky, hidden] = [{ ships: [] as readonly Neighbour[] }, new Set<string>()];
  Keel.around = (ships) => {
    sky.ships = ships;
    return new Set(ships.map(({ id }) => id).filter((id) => !hidden.has(id)));
  };
  const accounts = { orbit: () => Promise.resolve(told as Record<string, unknown>) };
  const orbit = new OrbitShips(accounts, () => 0, clock);
  /** Draws a frame after `wait`, and says how far off each vessel in the windows is. */
  const after = async (wait: number, steady = false, aboard: string | null = '') => {
    clock.advance(wait);
    orbit.frame(aboard, steady);
    await settled();
    return sky.ships.map((each) => Math.round(far(each)));
  };
  return { orbit, sky, hidden, after };
}

test('every place is ahead of the bridge and over the planet, and none is another’s', () => {
  const all = Array.from({ length: ORBIT_PLACES - 1 }, (_none, index) => formation(index + 1));
  const looks = all.map(({ at: [x, y, z] }) => [Math.atan2(x, -z), Math.atan2(y, Math.hypot(x, z))] as const);
  for (const [index, [round, up]] of looks.entries()) {
    assert.ok(Math.abs(round) < 1.5 && up > 0 && up < 0.3, `${index + 1}`);
    for (const [other, [aside, over]] of looks.entries())
      if (other < index) assert.ok(Math.hypot(round - aside, up - over) > 0.01, `${index + 1} and ${other + 1}`);
  }
});

test('of two players each sees the other as far off and on the other side, turned the other way', () => {
  for (let ahead = 1; ahead < ORBIT_PLACES; ahead += 1) {
    const [one, other] = [formation(ahead), formation(ORBIT_PLACES - ahead)];
    assert.ok(Math.abs(one.at[0] + other.at[0]) < 1e-9);
    assert.deepEqual(one.at.slice(1), other.at.slice(1));
    assert.ok(Math.abs(one.heading + other.heading) < 1e-9);
  }
});

test('those there as the player comes on deck are in place, one who comes flies in, and one gone flies off', async () => {
  const told = { place: 0, ships: [ship(1, 'Ben')] };
  const { after } = deck(told);
  assert.deepEqual(await after(17), []);
  const [near] = await after(17);
  assert.ok(near! >= 55 && near! <= 57, `${near}`);
  told.ships.push(ship(2, 'Cal'));
  await after(READ_MS);
  const [, coming] = await after(17);
  assert.ok(coming! > 400, `${coming}`);
  const [, nearer] = await after(2000);
  assert.ok(nearer! < coming!);
  const [, there] = await after(5000);
  assert.ok(there! >= 60 && there! <= 62, `${there}`);
  told.ships.shift();
  await after(READ_MS);
  assert.equal((await after(17)).length, 2, 'on its way');
  assert.equal((await after(5000)).length, 1, 'and gone');
  assert.equal((await after(17, false, null)).length, 1, 'kept off the deck, for the way back from the city');
});

test('a place taken by another player: the first one’s vessel flies off before theirs comes in', async () => {
  const told = { place: 0, ships: [ship(1, 'Ben')] };
  const { after, sky } = deck(told);
  await after(17);
  await after(17);
  told.ships = [ship(1, 'Ben', { livery: 9 })];
  await after(READ_MS);
  const [near] = await after(17);
  assert.ok(near! <= 57 && sky.ships[0]!.livery === 9, 'one repainted stays where it is');
  told.ships = [ship(1, 'Cal')];
  await after(READ_MS);
  await after(2000);
  const names = () => sky.ships.map(({ vessel }) => vessel);
  assert.deepEqual(names(), ["Ben's"]);
  assert.deepEqual(await after(5000), []);
  const [coming] = await after(17);
  assert.ok(coming! > 400, `${coming}`);
  assert.deepEqual(names(), ["Cal's"]);
});

test('where the view is steadied nothing drifts, and a vessel is there or gone at once', async () => {
  const told = { place: 0, ships: [ship(1, 'Ben')] };
  const { after, sky } = deck(told);
  await after(17, true);
  await after(17, true);
  const { at } = sky.ships[0]!;
  await after(3000, true);
  assert.deepEqual(sky.ships[0]!.at, at);
  assert.deepEqual(at, formation(1).at);
  told.ships = [ship(2, 'Cal')];
  await after(READ_MS, true);
  await after(17, true);
  assert.deepEqual(
    sky.ships.map(({ vessel, at: seen }) => [vessel, seen]),
    [["Cal's", formation(2).at]],
  );
});

test('a player given another place has the whole sky laid out from it at once', async () => {
  const told = { place: 0, ships: [ship(1, 'Ben'), ship(2, 'Cal')] };
  const { after, sky } = deck(told);
  await after(17, true);
  await after(17, true);
  const before = sky.ships.map(({ id }) => id);
  told.place = 3;
  await after(READ_MS, true);
  await after(17, true);
  assert.deepEqual(
    sky.ships.map((each) => each.at),
    [formation(ORBIT_PLACES - 2).at, formation(ORBIT_PLACES - 1).at],
  );
  assert.ok(!sky.ships.some(({ id }) => before.includes(id)), 'and drawn anew, as each now shows its other side');
});

test('names hang over the vessels the windows show, and the menu lists everyone aboard them', async () => {
  const crew = [
    { account: 'Ben', name: 'Harrow' },
    { account: null, name: 'Vesper' },
  ];
  const { orbit, after, hidden } = deck({ place: 0, ships: [ship(1, 'Ben', { name: 'Rook', crew }), ship(2, 'Cal')] });
  hidden.add('ship-2');
  await after(17);
  await after(17);
  const eye = [0, 1.6, -11.8] as const;
  const names = orbit.names(eye);
  assert.deepEqual(
    names.map(({ name, title }) => [name, title]),
    [['Harrow, Vesper', 'Rook']],
  );
  const { x, y, z } = names[0]!;
  const away = Math.hypot(x - eye[0], y! - eye[1], z - eye[2]);
  assert.ok(away > 8 && away < 38, 'near enough to be read, and behind those on deck');
  const crews = orbit.crews();
  assert.deepEqual(
    crews.map(({ id, name, title, guest }) => [id, name, title, guest]),
    [
      ['@Ben', 'Harrow', 'Rook', undefined],
      ['#ship-1-1', 'Vesper', 'Rook', true],
      ['@Cal', 'CAL', "Cal's", undefined],
    ],
  );
});
