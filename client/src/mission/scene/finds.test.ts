import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FINISH } from '../render/geometry.ts';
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

test('the cased gun and inspect prompt name the same model and rarity', () => {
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

test('a locked crew vault identifies the remaining seal without exposing its roll', () => {
  const vault: FoundThing = {
    kind: 'alloy',
    count: 1,
    x: 0,
    z: 0,
    target: true,
    container: 'safe',
    cache: 'vault',
    taken: null,
  };
  for (const [seals, clue] of ['desk and locker', 'locker', 'desk'].entries()) {
    const item = { ...vault, seals };
    assert.equal(takes(item, [item]), 'Vault locked · Search the ' + clue);
  }
  assert.equal(searchPrompt({ ...vault, seals: 3 }), 'Search crew vault');
  assert.equal(searchPrompt({ ...vault, seals: 3, searched: true }), 'Reopen crew vault');
  assert.equal(searchPrompt({ ...vault, cache: 'hold', container: 'crate' }), 'Search hidden tray');
});

test('crate lid and satchel flap pitch about the rear seam throughout a search', () => {
  for (const container of ['crate', 'satchel'] as const) {
    const pose = (held: number, searched = false, inspecting = false) => {
      const results: number[][] = [];
      const frame = { cam: { x: 0, z: 1 }, glow() {}, box: (...args: number[]) => results.push(args) };
      drawStore(frame as unknown as G, { ...gun, container, target: true, searched }, 0, true, held, inspecting);
      const lamp = results.find((b) => b[3] === 0.194)!;
      assert.deepEqual(lamp.slice(1, 3), container === 'crate' ? [0.225, 0.395] : [0.132, 0.255]);
      const lid = results.find(
        (b) => b[3] === (container === 'crate' ? 1.06 : 0.54) && b[4] === (container === 'crate' ? 0.031 : 0.09),
      )!;
      return [lid[1]!, lid[2]!, lid[8]!];
    };
    const [y, z, pitch] = pose(0);
    assert.equal(Math.abs(pitch!), 0);
    const middle = pose(0.5);
    const full = pose(1);
    assert.ok(middle[0]! > y! && middle[1]! < z! && middle[2]! < 0 && middle[2]! > full[2]!);
    assert.deepEqual(pose(0, true, true), full);
    assert.notDeepEqual(pose(0, true), pose(0, false));
  }
});

test('expedition lamps stay bolted to the stationary header or desk panel at every bearing', () => {
  for (const container of ['desk', 'locker', 'cabinet', 'safe'] as const)
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const lamp = (seals: number) => {
        const boxes: number[][] = [];
        let glow: number[] = [];
        const g = {
          cam: { x: 0, z: 0 },
          box: (...b: number[]) => boxes.push(b),
          glow: (...a: number[]) => {
            glow = a;
          },
        };
        drawStore(
          g as unknown as G,
          {
            ...gun,
            ...searchPoint(3, 7, yaw),
            container,
            yaw,
            cache: container === 'safe' ? 'vault' : 'survey',
            seals,
          },
          3,
          true,
          0.65,
        );
        const [x, y, z] = boxes[0]!;
        const c = Math.cos(yaw),
          s = Math.sin(yaw);
        const u = (x! - 3) * c - (z! - 7) * s;
        const front = (x! - 3) * s + (z! - 7) * c;
        assert.ok(Math.abs(u - (container === 'desk' ? -0.46 : 0)) < 0.001);
        assert.ok(front > 0.39 && front < 0.44);
        assert.ok(Math.abs((glow[0]! - x!) * c - (glow[2]! - z!) * s) < 0.001);
        if (container !== 'desk') {
          const height = container === 'safe' ? 1.14 : container === 'locker' ? 2.14 : 1.52;
          assert.ok(y! - 3 + 0.075 <= height && y! - 3 - 0.075 >= height - 0.18);
        }
        return boxes;
      };
      if (container === 'safe') {
        const first = lamp(1),
          second = lamp(2);
        assert.notDeepEqual(first, second);
        assert.deepEqual(first[0], second[0]);
        assert.deepEqual(first[0], lamp(3)[0]);
      } else lamp(0);
    }
});

test('salvaging a loose gun leaves a disturbed bag that follows only its own inspection', () => {
  const parts = { id: 'field-p0-0-material', kind: 'material', count: 6, tier: 0, x: 0, y: 0 } as const;
  const sample = (held: number, index: number, target = true) => {
    const bag = { ...gun, item: parts, target };
    const field = { solids: [], height: () => 0 };
    const expedition = { use: { does: 'take', held, seconds: 1 }, cargo: { index } };
    const run = { p: { x: 0, z: 1 }, craters: [], expedition, t: 0 };
    let pitch = 0;
    const g = {
      cam: run.p,
      glow() {},
      box(...box: number[]) {
        if (box[3] === 0.54 && box[4] === 0.09) pitch = box[8]!;
      },
    };
    setFrame({ g, field, run, prefs: { steady: false }, screen: REF_SCREEN } as unknown as Frame);
    drawFinds([bag]);
    return Math.abs(pitch);
  };
  const rest = sample(0, 1);
  assert.ok(rest > 0);
  assert.equal(sample(0.5, 1, false), rest);
  assert.ok(sample(0.5, 1) > rest);
  assert.equal(sample(1, 1), sample(0, 0));
});

const ore: FoundThing = { x: 0, z: -1, kind: 'alloy', count: 2, ore: 'intact', target: true, taken: null };

function recoveryMesh(
  find: FoundThing,
  mode = 'sortie',
  held = 0,
  steady = false,
  height: (x: number, z: number) => number = () => 0,
) {
  const boxes: number[][] = [],
    vertices: number[][] = [],
    lights: string[] = [];
  const face = (...args: unknown[]) => vertices.push(...(args.slice(0, -1) as number[][]));
  const g = {
    cam: { x: 0, y: 1.6, z: 0, yaw: 0, pitch: 0 },
    box: (...args: number[]) => boxes.push(args),
    tri: face,
    quad: face,
    glow: (_x: number, _y: number, _z: number, _r: number, color: string) => lights.push(color),
    sprite() {
      assert.fail('A find must have physical geometry');
    },
  };
  const field = { solids: [], height };
  const run = { p: g.cam, craters: [], t: 0, [mode]: { use: { does: 'take', held, seconds: 0.4 } } };
  setFrame({ g, field, run, prefs: { steady }, screen: REF_SCREEN } as unknown as Frame);
  drawFinds([find]);
  assert.ok(vertices.flat().every(Number.isFinite));
  return { boxes, vertices, lights };
}

test('ore follows the active hold, survives interruption and leaves a dark, broken outcrop even at tick zero', () => {
  assert.equal(searchPrompt(ore), 'Mine Alloy ore');
  const full = recoveryMesh(ore);
  assert.ok(full.lights.length && !full.boxes.length);
  const high = (mesh: typeof full) => Math.max(...mesh.vertices.map(([, y]) => y!));
  assert.ok(high(full) > 0.75);
  for (const mode of ['hold', 'sortie', 'conquest', 'expedition']) {
    assert.notDeepEqual(recoveryMesh(ore, mode, 0.29), full);
    assert.deepEqual(recoveryMesh(ore, mode, 0.29, true), full);
    assert.deepEqual(recoveryMesh({ ...ore, target: false }, mode, 0.29), full);
    assert.deepEqual(recoveryMesh(ore, mode), full);
  }
  const empty = { ...ore, ore: 'broken' as const, taken: 0 };
  const rubble = recoveryMesh(empty);
  assert.ok(high(rubble) < 0.35 && high(rubble) > 0.15);
  assert.deepEqual(rubble.lights, []);
  assert.deepEqual(rubble.boxes, []);
  assert.equal(takes(empty, [empty]), '');
  assert.equal([...mapFinds([empty], 0)].length, 0);
  const old: FoundThing = { kind: 'alloy', x: ore.x, z: ore.z, count: 2, taken: 0 };
  assert.deepEqual(recoveryMesh(old), rubble);
});

test('leftovers rest on the same broken bed and never turn an ordinary satchel into ore', () => {
  const broken = { ...ore, ore: 'broken' as const };
  const rest = { ...broken, container: 'satchel' as const, searched: true };
  assert.equal(searchPrompt(rest), 'Reopen satchel');
  const bag = recoveryMesh(rest);
  assert.deepEqual(bag.vertices, recoveryMesh({ ...broken, taken: 1 }).vertices);
  assert.ok(bag.boxes.length && bag.lights.length);
  const item = { id: 'field-0', x: 0, y: 0, tier: 0, count: 1, kind: 'alloy' as const };
  assert.equal(searchPrompt({ ...broken, item }), 'Recover 1 Alloy');
  assert.deepEqual(recoveryMesh({ ...broken, item }).vertices, bag.vertices);
  const satchel = { ...gun, kind: 'alloy' as const, container: 'satchel' as const };
  assert.equal(recoveryMesh(satchel).vertices.length, 0);
});

test('each weapon grade uses its inventory colour on a hard case and Shards use a woven satchel', () => {
  for (let tier = 0; tier < 5; tier++) {
    const result = recoveryMesh({ ...gun, item: { ...gun.item!, tier } });
    assert.ok(result.boxes.some((b) => b[3]! > 1));
    assert.deepEqual(result.lights, [gradeInk[tier]]);
  }
  const bag = recoveryMesh({ kind: 'shards', count: 10, x: 0, z: 0, taken: null });
  assert.ok(bag.boxes.some((b) => b[6]! >>> 24 === FINISH.cloth));
  assert.equal(recoveryMesh({ ...gun, taken: 0 }).boxes.length, 0);
});

test('a deposit beyond the camera is culled and its distant bed keeps a physical silhouette', () => {
  assert.equal(recoveryMesh({ ...ore, z: 12 }).vertices.length, 0);
  const far = recoveryMesh({ ...ore, z: -60 });
  assert.ok(far.vertices.length && far.vertices.length < recoveryMesh(ore).vertices.length);
  assert.equal(recoveryMesh({ ...ore, z: -180 }).vertices.length, 0);
});

test('an opened case or Shard bag stays visibly searched without changing the colour of its contents', () => {
  const bag = { x: 0, z: -1, kind: 'shards', count: 10, taken: null } as const;
  for (const subject of [gun, bag]) {
    const closed = recoveryMesh(subject);
    const checked = recoveryMesh({ ...subject, searched: true });
    assert.deepEqual(checked.lights, closed.lights);
    assert.notDeepEqual(checked.boxes, closed.boxes);
    assert.ok(checked.boxes.some((box) => box[8]! < -0.5));
    const far = recoveryMesh({ ...subject, searched: true, z: -42 });
    assert.ok(far.boxes.length > 0 && far.boxes.length < checked.boxes.length);
    assert.deepEqual(far.lights, checked.lights);
  }
});

test('a leftover ground parcel stays at the same bearing and range when its main item moves', () => {
  const position = { x: 0.84, z: -2.4 };
  for (const kind of ['shards', 'weapon'] as const) {
    const source = { ...position, kind, count: kind === 'shards' ? 10 : 1, taken: null };
    const rest = { ...source, container: 'satchel' as const, searched: true };
    const bearing = recoveryMesh(source).boxes[0]![7]!;
    assert.notEqual(bearing, 0);
    assert.equal(recoveryMesh(rest).boxes[0]![7], bearing);
    assert.ok(recoveryMesh({ ...rest, z: -72 }).boxes.length > 0);
    assert.equal(recoveryMesh({ ...rest, yaw: 1.45 }).boxes[0]![7], 1.45);
    assert.equal(recoveryMesh({ ...rest, yaw: 1.45, z: -72 }).boxes.length, 0);
  }
});

test('a cliff beside an ore bed cannot drag its mesh or chips down to the next floor', () => {
  for (const state of ['intact', 'broken'] as const) {
    const cliff = (x: number) => (x > 0.28 ? -16 : 4);
    const rock = recoveryMesh({ ...ore, ore: state, taken: state === 'broken' ? 0 : null }, 'hold', 0, false, cliff);
    assert.ok(rock.vertices.length > 0);
    assert.ok(rock.vertices.every(([, y]) => y! >= 3.54 && y! < 5.5));
    if (state === 'broken') assert.deepEqual(rock.lights, []);
  }
});
