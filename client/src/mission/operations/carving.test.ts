import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bulk, breakable, lotOf, type Stage } from './breakable.ts';
import { planCity, storey, type Building, type Form } from './cityPlan.ts';
import { cityLot, hanging, sight, townLot } from './drawnForTests.ts';
import { capture } from './meshForTests.ts';
import { size, type Lot, type LotKind } from './townPlan.ts';

const city = planCity(7242, 1.1).blocks.flatMap((block) => block.buildings);
/** The first `many` standing buildings of each form. */
const some = (many: number, ...forms: Form[]) => {
  const seen = new Map<Form, Building[]>();
  for (const b of city)
    if (b.damage < 2 && (!forms.length || forms.includes(b.form)))
      seen.set(b.form, [...(seen.get(b.form) ?? []), b].slice(0, many));
  return [...seen.values()].flat();
};
const lot = (kind: LotKind, seed: number, broken = false): Lot => ({ kind, x: 0, z: 0, spin: 0, seed, broken });
const kinds = Object.keys(size) as LotKind[];

test('nothing of a building hangs in the air, from its door or from over the street, whole or torn open', () => {
  for (const b of some(2))
    for (const stage of [0, 1] as const) {
      if (stage && !breakable(b)) continue;
      for (const level of [0, 1] as const) {
        const loose = hanging(cityLot(b, level, level ? 'outlines' : 'dressed', stage));
        assert.deepEqual(loose, [], `${b.form} ${b.id}, detail ${level}, damage ${stage}`);
      }
    }
});

test('what is left of a building that fell long ago stands on the ground as well', () => {
  for (const b of some(4, 'slab', 'office', 'tower'))
    for (const level of [0, 1, 2] as const) {
      const loose = hanging(cityLot({ ...b, damage: 3 }, level, 'none'));
      assert.deepEqual(loose, [], `${b.form} ${b.id}, detail ${level}`);
    }
});

test('nothing of a town hangs in the air, from near or from afar', () => {
  for (const kind of kinds)
    for (const seed of [17, 34])
      for (const broken of [false, true])
        for (const [far, inside] of [
          [true, 'none'],
          [false, 'plain'],
          [false, 'dressed'],
        ] as const)
          assert.deepEqual(hanging(townLot(lot(kind, seed, broken), far, inside)), [], [kind, seed, inside].join());
});

type Size = readonly [w: number, d: number, tall: number];
/** Spot by spot over a building's two side walls, the colour each of its drawings has there, where the first thing in
 *  all of them lies as deep, but for `off`. */
function spots(meshes: readonly number[][], [w, d, tall]: Size, off: number) {
  const all: string[][] = [];
  for (const side of [-1, 1])
    for (let z = -0.42 * d; z < 0.42 * d; z += d / 6)
      for (let y = 0.8; y < tall; y += tall / 6) {
        const seen = meshes.map((mesh) => sight(mesh, [side * (w / 2 + 9), y, z], [0, y, z]));
        if (seen.every(({ far }) => far < 11 && Math.abs(far - seen[0]!.far) < off))
          all.push(seen.map(({ col }) => col));
      }
  return all;
}
/** `views` are a building from its door, with its rooms dressed, then from the street and from ever farther off. */
function keepsItsWall(name: string, views: readonly number[][], size: Size, off: number) {
  const all = spots(views, size, off);
  assert.deepEqual(
    all.filter(([door, street]) => door !== street),
    [],
    name + ' changes as one comes near',
  );
  // From afar most of it is wall. Near by, a frame or a blind covers some of that.
  const tally = new Map<string, number>();
  for (const seen of all) tally.set(seen.at(-1)!, (tally.get(seen.at(-1)!) ?? 0) + 1);
  const [wall] = [...tally].sort((a, b) => b[1] - a[1])[0] ?? [];
  const own = all.filter((seen) => seen.at(-1) === wall);
  assert.ok(own.length > 4, `${name}: ${own.length}`);
  const same = own.filter((seen) => seen.every((col) => col === wall)).length / own.length;
  assert.ok(same > 0.5, `${name}: ${Math.round(same * 100)} of 100 spots keep ${wall}, not ${own[0]!.join(' ')}`);
}

test('a wall keeps its own colour outside, whoever looks into its rooms and from however far', () => {
  for (const terrain of ['storm', 'frost'] as const)
    for (const b of some(1, 'slab', 'office', 'row', 'shed', 'tower', 'spire')) {
      const views = [
        cityLot(b, 0, 'dressed', 0, terrain),
        cityLot(b, 0, 'plain', 0, terrain),
        cityLot(b, 1, 'outlines', 0, terrain),
      ];
      // The painters of the others lay glass over their walls from afar.
      if (b.form === 'slab') views.push(cityLot(b, 2, 'none', 0, terrain));
      const size: Size = [b.w, b.d, Math.min(20, b.floors * storey)];
      keepsItsWall(`${terrain} ${b.form} ${b.id}`, views.map(capture), size, 0.03);
    }
  for (const kind of ['cottage', 'terrace', 'store', 'workshop', 'hall', 'cabin', 'tower'] as const)
    for (const seed of [17, 34]) {
      const [w, d] = bulk(kind),
        home = lot(kind, seed);
      const views = [
        townLot(home, false, 'dressed', 0, 'frost'),
        townLot(home, false, 'plain', 0, 'frost'),
        townLot(home, true, 'none', 0, 'frost'),
      ];
      // The far one is a plain block, a little narrower.
      keepsItsWall(`${kind} ${seed}`, views.map(capture), [w, d, 3], 0.4);
    }
});

test('a building over the street is closed right up to its roof', () => {
  for (const b of some(2, 'slab', 'office', 'row')) {
    const mesh = capture(cityLot(b, 1, 'outlines')),
      y = b.floors * storey - 0.14;
    for (let x = -b.w * 0.42; x < b.w * 0.42; x += 1.3)
      assert.ok(sight(mesh, [x, y, 60], [x, y, 0]).far < 60, `one looks through ${b.form} ${b.id} at ${x.toFixed(1)}`);
  }
});

test('a torn home is drawn on its own feet too', () => {
  for (const kind of kinds)
    for (const seed of [17, 34]) {
      const home = lot(kind, seed),
        most: Stage = lotOf(home) ? 1 : 0;
      if (most) assert.deepEqual(hanging(townLot(home, false, 'dressed', 1)), [], `${kind} ${seed}`);
    }
});
