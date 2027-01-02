import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HandClock } from '../../../shared/rooms/clockForTests.ts';
import { setImmediate as settled } from 'node:timers/promises';
import { ORBIT_PLACES } from '../../../shared/rooms/roomNames.ts';
import { type Neighbour, REACH } from '../mission/keel/hullPictures.ts';
import type { Field } from '../mission/scene/frame.ts';
import type { Screen } from '../mission/scene/screen.ts';
import { updateUnionTags } from '../platform/unionTags.ts';
import { updateUniforms } from '../platform/unionWear.ts';
import type { UnionView } from '../../../shared/union/types.ts';
import { READ_MS } from '../net/socialLink.ts';

// The hull's art makes a canvas as it is read; nothing here is painted on one.
globalThis.OffscreenCanvas = class {
  readonly getContext = () => ({ createImageData: () => ({ data: [] }) });
} as unknown as typeof OffscreenCanvas;
const { Keel } = await import('../mission/keel/keel.ts');
const { OrbitShips, formation, overhead } = await import('./orbitShips.ts');
const { vesselOver } = await import('../mission/ordnance/sky.ts');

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
  const { after, orbit } = deck(told);
  assert.deepEqual(await after(17), []);
  const [near] = await after(17);
  assert.ok(near! >= 55 && near! <= 57, `${near}`);
  told.ships.push(ship(2, 'Cal'));
  await after(READ_MS);
  const [, coming] = await after(17);
  assert.ok(orbit.chartShips.get(2)!.arrived < 1);
  assert.ok(coming! > 400, `${coming}`);
  const [, nearer] = await after(2000);
  assert.ok(nearer! < coming!);
  const [, there] = await after(5000);
  assert.ok(there! >= 60 && there! <= 62, `${there}`);
  told.ships.shift();
  await after(READ_MS);
  assert.equal((await after(17)).length, 2, 'on its way');
  assert.equal(orbit.chartShips.get(1)!.leaving, true);
  assert.equal((await after(5000)).length, 1, 'and gone');
  assert.deepEqual([...orbit.chartShips.keys()], [2]);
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
    { account: 'Ben', name: 'Harrow', level: 45, busy: true },
    { account: null, name: 'Vesper' },
  ];
  const { orbit, after, hidden } = deck({ place: 0, ships: [ship(1, 'Ben', { name: 'Rook', crew }), ship(2, 'Cal')] });
  hidden.add('ship-2');
  await after(17);
  await after(17);
  const eye = [0, 1.6, -11.8] as const;
  const names = orbit.names(eye);
  assert.deepEqual(
    names.map(({ name, vessel, title }) => [name, vessel, title]),
    [['Harrow, Vesper', 'Rook', undefined]],
  );
  updateUnionTags([
    ['Harrow', 'IRON'],
    ['Vesper', 'WIND'],
  ]);
  try {
    assert.equal(orbit.names(eye)[0]?.name, 'Harrow [IRON], Vesper [WIND]');
  } finally {
    updateUnionTags([]);
  }
  const { x, y, z, level, busy } = names[0]!;
  assert.deepEqual([level, busy], [45, true]);
  const away = Math.hypot(x - eye[0], y! - eye[1], z - eye[2]);
  assert.ok(away > 8 && away < 38, 'near enough to be read, and behind those on deck');
  const crews = orbit.crews();
  assert.deepEqual(
    crews.map((person) => !!person.busy),
    [true, false, false],
  );
  assert.deepEqual(
    crews.map(({ id, name, vessel, guest }) => [id, name, vessel, guest]),
    [
      ['@Ben', 'Harrow', 'Rook', undefined],
      ['#ship-1-1', 'Vesper', 'Rook', true],
      ['@Cal', 'CAL', "Cal's", undefined],
    ],
  );
});

/** How a vessel over a mission is seen: how far round, how high and half how wide, radians. */
const seen = ({ at: [x, y, z] }: Pick<Neighbour, 'at'>) =>
  [Math.atan2(x, -z), Math.atan2(y, Math.hypot(x, z)), Math.atan(REACH / Math.hypot(x, y, z))] as const;

test('over a mission every vessel of a full orbit has the sky to itself, over the ground and in a level view', () => {
  for (const facing of [0, 1.7, 3.9]) apart(facing);
  const [[round], [turned]] = [seen(overhead(3, 0)), seen(overhead(3, 0.5))];
  assert.ok(Math.abs(Math.sin(turned - round - 0.5)) < 1e-9, 'laid out from the way they landed facing');
});
/** The squad's own vessel, which hangs where its strikes come from however they landed, and everyone's after it. */
function apart(facing: number): void {
  const { at, right } = vesselOver([0, 0, 0]);
  const own = [
    Math.atan2(at[0], -at[2]),
    Math.asin(at[1] / Math.hypot(...at)),
    Math.hypot(...right) / Math.hypot(...at),
  ];
  const others = Array.from({ length: ORBIT_PLACES - 1 }, (_none, before) => seen(overhead(before + 1, facing)));
  const all = [own as unknown as (typeof others)[number], ...others];
  for (const [index, [round, up, half]] of all.entries()) {
    if (index) assert.ok(up > 0.2 && up < 0.8, `${index}`);
    for (const [aside, over, wide] of all.slice(0, index)) {
      const turn = Math.abs(Math.atan2(Math.sin(round - aside), Math.cos(round - aside)));
      // A picture is half as high as it is wide.
      const apart = Math.hypot(turn * Math.cos((up + over) / 2), (up - over) * 2) / (half + wide);
      assert.ok(apart > 1, `${index}: ${apart}`);
    }
  }
  assert.ok(
    others.every(([, , half]) => half < all[0]![2]),
    'the squad’s own is the largest',
  );
}

test('on a mission everyone’s vessel hangs in the sky, and alone there is none but the squad’s own', async () => {
  const hung: string[][] = [];
  const painted: Neighbour[][] = [];
  Keel.overhead = (ships) => {
    painted.push([...ships]);
    return ships.map(({ at }) => ({ at, half: REACH, picture: {} as GPUTexture }));
  };
  const pen = { overhead: (ships: readonly object[]) => void hung.push(ships.map(() => 'ship')) };
  const below = { pen, facing: 1 };
  const clock = new HandClock();
  let asked = 0;
  const told = { place: 7, ships: [ship(9, 'Ben'), ship(3, 'Cal')] };
  const orbit = new OrbitShips({ orbit: () => Promise.resolve((asked++, told)) }, () => 0, clock);
  const frame = async (under: typeof below | null) => {
    orbit.frame('', true, false, under);
    await settled();
  };
  await frame(null);
  await frame(below);
  await frame(below);
  assert.equal(asked, 1, 'going down asks nothing anew');
  assert.deepEqual(
    painted.at(-1)!.map(({ id, vessel, at }) => [id, vessel, at]),
    [
      ['sky-2', "Ben's", overhead(2, 1).at],
      [`sky-${ORBIT_PLACES - 4}`, "Cal's", overhead(ORBIT_PLACES - 4, 1).at],
    ],
  );
  assert.equal(hung.at(-1)!.length, 2);
  clock.advance(READ_MS);
  await frame(below);
  assert.equal(asked, 2, 'the player stays in the others’ windows while they fight');
  const alone = new OrbitShips(null, () => 0, clock);
  alone.frame(null, false, false, below);
  assert.deepEqual(painted.at(-1), []);
});

test('on a mission the vessel looked at is named, one at a time, and not through a hill', async () => {
  Keel.overhead = () => [];
  const clock = new HandClock();
  const ships = [ship(1, 'Ben', { name: 'Rook' }), ship(2, 'Cal')];
  const orbit = new OrbitShips({ orbit: () => Promise.resolve({ place: 0, ships }) }, () => 0, clock);
  const below = { pen: { overhead() {} }, facing: 0 };
  for (let n = 0; n < 2; n += 1) {
    orbit.frame('', true, false, below);
    await settled();
  }
  let hill = 0;
  const field = { height: () => hill, solids: [], stands: () => true } as unknown as Field;
  const looking = ({ at }: Pick<Neighbour, 'at'>, aside = 0, [right, down] = [0, 0]) => {
    const [round, up] = seen({ at });
    const look = [round + aside, up] as const;
    const said: string[] = [];
    const ctx = new Proxy<Record<string, unknown>>(
      {},
      {
        get: (own, key) =>
          key === 'measureText'
            ? (text: string) => ({ width: text.length * 7 })
            : key === 'fillText'
              ? (text: string) => said.push(text)
              : key === 'globalAlpha'
                ? 1
                : (own[String(key)] ?? (() => undefined)),
        set: () => true,
      },
    ) as unknown as OffscreenCanvasRenderingContext2D;
    const camera = { x: 5, y: 2, z: -3, yaw: look[0] + right, pitch: up - down, look };
    orbit.nameOver(ctx, { width: 1280, height: 720, safe: [0, 0, 0, 0] } as unknown as Screen, false, camera, field);
    return said.join(' ');
  };
  assert.match(looking(overhead(1, 0)), /ROOK.*BEN/);
  assert.equal(looking(overhead(1, 0), 0.3), '', 'looking elsewhere names none');
  assert.match(looking(overhead(1, 0), 0, [0.15, 0.07]), /ROOK.*BEN/, 'a cut that throws the view keeps the name');
  hill = 400;
  assert.equal(looking(overhead(1, 0)), '');
});

test('a solo bridge without a Company sees the local Union frigate, escorts and equipped sigils', async (context) => {
  const { unionLink } = await import('../net/unionLink.ts');
  const sigil = { base: 0, mark: 1, tint: 3 };
  context.mock.method(unionLink, 'current', () => ({
    me: { tag: 'ALLY' },
    directory: [{ tag: 'HOME', sigil }],
    formations: [
      {
        tag: 'HOME',
        name: 'Fireflies',
        sigil,
        foundry: 'Jovian',
        level: 3,
        paint: 6,
        planet: 'raum',
        aboard: [
          {
            id: 'captain',
            ai: true,
            name: 'Ada',
            tag: 'HOME',
            foundry: 'Jovian',
            equipped: ['insignia'],
            vessel: 'Beetle',
            livery: 7,
            modules: 5,
          },
        ],
      },
    ],
  }));
  let seen: readonly Neighbour[] = [];
  context.mock.method(Keel, 'around', (ships: readonly Neighbour[]) => {
    seen = ships;
    return new Set(seen.map((ship) => ship.id));
  });
  const orbit = new OrbitShips(null, () => 0, new HandClock());
  for (const berth of [null, '', 'crew']) {
    orbit.frame(berth, true, false, null, { planet: 'raum' });
    assert.equal(seen.length, 2);
    assert.equal(seen[0]?.capital, 'Jovian');
    assert.deepEqual(seen[0]?.unionSigil, sigil);
    assert.equal(seen[1]?.vessel, 'Beetle');
    assert.deepEqual(
      orbit.names([0, 1.6, 0]).map((peer) => !!peer.ai),
      [false, true],
    );
    assert.deepEqual(seen[1]?.unionSigil, sigil);
    assert.deepEqual(
      orbit.names([0, 1.6, 0]).map(({ name, tag, vessel }) => [name, tag, vessel]),
      [
        ['Fireflies', 'HOME', 'Jovian frigate'],
        ['Ada', 'HOME', 'Beetle'],
      ],
    );
    orbit.frame(berth, true, false, null, { planet: 'tern' });
    assert.equal(seen.length, 0);
  }
});

test('orbit tags follow each crew slot when names collide and stay out of Social account keys', async () => {
  const crew = [
    { account: 'Rey', name: 'Harrow', tag: 'DUSK' },
    { account: 'Tao', name: 'Harrow', tag: 'DAWN' },
  ];
  const { orbit, after } = deck({
    place: 0,
    ships: [
      ship(1, 'Ben', { name: 'Rook', crew }),
      ship(2, 'Sol', { crew: [{ account: 'Sol', name: 'Wren', tag: 'MINT' }] }),
      ship(3, 'Kim', { crew: [{ account: 'Kim', name: 'Ash', tag: 'malformed' }] }),
    ],
  });
  await after(17);
  await after(17);
  const names = orbit.names([0, 1.6, -11.8]);
  assert.ok(names.some(({ name }) => name === 'Harrow [DUSK], Harrow [DAWN]'));
  assert.equal(names.find(({ name }) => name === 'Wren')?.tag, 'MINT');
  assert.deepEqual(
    orbit.crews().map(({ id, name, tag }) => [id, name, tag]),
    [
      ['@Rey', 'Harrow', 'DUSK'],
      ['@Tao', 'Harrow', 'DAWN'],
      ['@Sol', 'Wren', 'MINT'],
      ['@Kim', 'Ash', undefined],
    ],
  );
});

test('a hull wears the mark of its commander’s own Union, not of another with the same callsign', async () => {
  const sigil = { base: 2, mark: 1, tint: 2 };
  updateUniforms({
    me: { id: 'me' },
    directory: [{ tag: 'LAKE', sigil }],
    people: [{ id: 'h', name: 'Harrow', tag: 'LAKE', equipped: ['insignia'] }],
  } as unknown as UnionView);
  const { sky, after } = deck({
    place: 0,
    ships: [
      ship(1, 'Ben', { crew: [{ account: 'Ben', name: 'Harrow', level: 1 }] }),
      ship(2, 'Sol', { crew: [{ account: 'Sol', name: 'Harrow', tag: 'LAKE', level: 1 }] }),
    ],
  });
  await after(17);
  await after(17);
  assert.deepEqual(
    sky.ships.map(({ vessel, unionSigil }) => [vessel, unionSigil]),
    [
      ["Ben's", undefined],
      ["Sol's", sigil],
    ],
  );
  updateUniforms();
});
