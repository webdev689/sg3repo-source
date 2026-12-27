import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gradeInk } from '../../platform/loot.ts';
import { containers } from '../../../../shared/missionPay.ts';
import type { FoundThing } from '../../rules/operation.ts';
import type { G } from '../render/g.ts';
import { searchPoint } from '../operations/searchPlaces.ts';
import { setFrame, type Frame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';
import { drawStore } from './stores.ts';
import { drawFinds, findInk, foundLine, foundModel, mapFinds, searchPrompt, takes } from './finds.ts';

const gun: FoundThing = {
  x: 0,
  z: 0,
  taken: null,
  kind: 'weapon',
  count: 1,
  item: { id: 'field-gun', kind: 'weapon', count: 1, variant: 8, tier: 3, x: 0, y: 0 },
};

test('the rolled gun, matching art and inspect prompt name the same model and rarity', () => {
  assert.equal(foundModel(gun, 'Dorset'), 'Marshal');
  assert.equal(searchPrompt(gun, 'Dorset'), 'Inspect Legendary Marshal');
  for (const container of containers)
    assert.equal(searchPrompt({ ...gun, container }, 'Dorset'), 'Search ' + container);
});

test('the wrist omits deployed guns and things left behind in open containers', () => {
  const pack = {
    width: 6,
    height: 6,
    items: [
      { ...gun.item!, x: 0, y: 0, id: 'deployed' },
      { kind: 'credits' as const, tier: 0, x: 0, y: 2, id: 'field-coins', count: 24 },
    ],
  };
  const cargo = { pad: 0, revision: 2, opened: 0, pack };
  assert.equal(foundLine({ finds: [{ ...gun, taken: 2 }], cargo }), 'Found: 24 Credits');
  assert.equal(foundLine({ finds: [gun], cargo: { ...cargo, source: pack, pack: { ...pack, items: [] } } }), '');
});

test('a target chosen by the room wins over a nearer pile behind a wall', () => {
  const near = { ...gun, container: 'safe' as const };
  const target = { ...gun, x: 1, container: 'desk' as const, target: true };
  assert.equal(takes(near, [near, target]), 'Search desk');
  assert.equal(takes(near, [near, { ...target, taken: 2 }]), 'Search safe');
});

test('loose piles describe what was left there after a swap or a dismantle', () => {
  const alloy = { ...gun, kind: 'alloy' as const, count: 2 };
  assert.equal(searchPrompt(alloy, 'Dorset'), 'Inspect Legendary Marshal');
  const parts = { id: 'field-p4', kind: 'material', count: 16, tier: 0, x: 0, y: 0 } as const;
  assert.equal(searchPrompt({ ...alloy, item: parts }), 'Inspect 16 Materials');
  const one = { ...parts, count: 1 };
  assert.equal(searchPrompt({ ...alloy, item: one }), 'Inspect 1 Material');
  assert.equal(searchPrompt({ ...alloy, item: { ...one, kind: 'highGrade' } }), 'Inspect 1 High Grade Material');
  const grip = { ...parts, kind: 'grip', count: 1, tier: 2 } as const;
  assert.equal(searchPrompt({ ...alloy, item: grip }), 'Inspect Rare Grip');
  const medkit = { ...parts, kind: 'medkit', id: 'field-0-0', count: 1, tier: 2 } as const;
  assert.equal(searchPrompt({ ...gun, item: medkit }), 'Inspect Rare Medpatch');
  const items = [parts, { ...medkit, x: 1, y: 0 }, { ...medkit, x: 1, y: 1, id: 'deployed' }, { ...grip, y: 1 }];
  const cargo = { pad: 0, revision: 2, opened: 1, pack: { width: 5, height: 4, items } };
  assert.equal(foundLine({ finds: [], cargo }), 'Found: 16 Materials, 1 Cargo, 1 Medpatch');
  const little = { ...cargo, pack: { ...cargo.pack, items: [one] } };
  assert.equal(foundLine({ finds: [], cargo: little }), 'Found: 1 Material');
});

test('a fitting keeps its light on the door over uneven ground and leaves a bag when destroyed', () => {
  const yaw = Math.PI / 2;
  const solid = { x: 0, y: 9, z: 0, w: 1.26, d: 0.8, h: 2.14, storage: 'locker', yaw };
  const spot = { ...gun, ...searchPoint(0, 0, yaw), container: 'locker' as const, yaw };
  let live = true;
  const field = { solids: [solid], height: () => 7, stands: () => live };
  const glows: number[][] = [];
  const g = { cam: { x: 1, z: 0 }, box() {}, glow: (...args: number[]) => glows.push(args) };
  const run = { p: spot, craters: [], t: 0 };
  setFrame({ g, field, run, prefs: { steady: true }, screen: REF_SCREEN } as unknown as Frame);
  drawFinds([spot]);
  assert.ok(Math.abs(glows[0]![0]! - 0.584) < 0.001);
  assert.ok(glows[0]![1]! > 9.8 && glows[0]![1]! < 10.07);
  live = false;
  drawFinds([spot]);
  assert.equal(glows[1]![0], spot.x);
  assert.ok(glows[1]![1]! < 7.4);
  drawFinds([{ ...spot, taken: 0 }]);
  assert.equal(glows.length, 2);
});

test('an inspected locker keeps a distinct latch and prompt until the last item goes', () => {
  const locker = { ...gun, container: 'locker' as const, storey: 2 };
  const colours: string[] = [];
  const draw = (searched: boolean, taken: number | null) => {
    const boxes: number[][] = [];
    const g = {
      cam: { x: 0, z: 2 },
      box: (...args: number[]) => boxes.push(args.slice(0, 6)),
      glow: (...args: [number, number, number, number, string]) => colours.push(args[4]),
    };
    drawStore(g as unknown as G, { ...locker, searched, taken }, 6, true);
    return boxes;
  };
  assert.equal(searchPrompt(locker), 'Search locker · Floor 3');
  assert.equal(searchPrompt({ ...locker, searched: true }), 'Reopen locker · Floor 3');
  const first = draw(false, null),
    checked = draw(true, null),
    empty = draw(true, 0);
  assert.notDeepEqual(checked, first);
  assert.notDeepEqual(checked, empty);
  assert.deepEqual(draw(false, 0), empty);
  assert.equal(colours.length, 2);
  assert.notEqual(colours[0], colours[1]);
});

test('each emptied source loses its light and changes shape without relying on colour', () => {
  for (const container of containers) {
    const draw = (taken: number | null, target = false) => {
      const boxes: number[][] = [];
      let lights = 0;
      const g = {
        cam: { x: 2, z: 0 },
        box: (...args: number[]) => boxes.push(args.slice(0, 6)),
        glow: () => lights++,
      };
      drawStore(g as unknown as G, { ...gun, container, target, taken }, 0, true);
      assert.equal(lights, Number(taken === null));
      assert.ok(boxes.flat().every(Number.isFinite));
      return boxes;
    };
    assert.notDeepEqual(draw(null), draw(0), container);
    assert.equal(draw(null, true).length, draw(null).length + 2, container);
  }
});

test('the wrist distinguishes a cache from Alloy and uses the dropped weapon’s actual rarity', () => {
  assert.equal(findInk(gun), gradeInk[3]);
  const alloy = { x: 0, z: 0, count: 2, kind: 'alloy', taken: null } as const;
  assert.ok(findInk(alloy));
  for (const container of containers) assert.equal(findInk({ ...alloy, container }), undefined);
  assert.equal(findInk({ ...gun, kind: 'alloy' }), gradeInk[3]);
});

test('stacked fittings share one wrist symbol and only the selected floor lights or opens', () => {
  const upper = { ...gun, container: 'locker' as const, storey: 1, solid: 1, y: 4 };
  const lower = { ...upper, storey: 0, solid: 0, y: 1 };
  const solids = [lower, upper].map(({ y }) => ({
    x: 0,
    y: y + 1,
    z: -1.75,
    w: 1.26,
    d: 0.8,
    h: 2,
    storage: 'locker',
    yaw: 0,
  }));
  let live = true;
  const field = { solids, height: () => 1, stands: (id: number) => id === 0 || live };
  const lights: number[] = [];
  const g = { cam: { x: 1, z: 0 }, box() {}, glow: (_: number, y: number) => lights.push(y) };
  const run = { p: { x: 0, z: 0, motion: { height: 4 } }, craters: [], t: 0 };
  setFrame({ g, field, run, prefs: { steady: true }, screen: REF_SCREEN } as unknown as Frame);
  const both = [lower, upper];
  drawFinds(both);
  assert.equal(lights.length, 1);
  assert.ok(lights[0]! > 5.9);
  assert.equal(takes(lower, both), '');
  assert.equal(takes(lower, [lower, { ...upper, target: true }]), 'Search locker · Floor 2');
  assert.deepEqual([...mapFinds(both, 4)], [{ find: upper, rise: 0 }]);
  assert.deepEqual([...mapFinds([upper, lower], 1)], [{ find: lower, rise: 0 }]);
  assert.deepEqual([...mapFinds([upper], 1)], [{ find: upper, rise: 3 }]);
  live = false;
  drawFinds(both);
  assert.equal(lights.length, 1);
  assert.deepEqual([...mapFinds(both, 4, field as unknown as Frame['field'])], [{ find: lower, rise: -3 }]);
});
