import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { courtCut, defaults, options, style } from './look.ts';
import { facing, frameOf, turn, validateRig, wardrobe, type Rig } from './native.ts';
import { recovery } from './recovery.ts';
import { character } from './uniform.ts';

test('the six Commander axes are native and portrait shape never changes the actor', () => {
  const uniform = { tone: 3, hair: 4, beard: 2, color: 1, hat: 1, outfit: 0 };
  const look = style({ skin: 3, hair: 4, beard: 2, color: 1, headset: 1, outfit: 0 });
  for (const face of options.face.keys()) assert.deepEqual(wardrobe({ ...look, face }), uniform);
  assert.deepEqual(options.outfit.slice(0, 3), ['Fleet officer', 'Flight jacket', 'Envoy']);
  assert.equal(options.outfit[defaults.outfit], 'Militia fatigues');
  assert.equal(defaults.headset, 0);
  assert.deepEqual(options.headset, ['No hat', 'Service cap', 'Watch cap', 'Beret']);
  // The old fourth outfit remains a separate alias for Envoy.
  assert.deepEqual(style({ ...defaults, outfit: 3 }), style({ ...defaults, outfit: 2 }));
});

test('turnaround visits all eight views, wraps both ways and resets to face the player', () => {
  turn(0);
  for (let i = 1; i <= 8; i++) {
    turn(1);
    assert.equal(facing, i % 8);
  }
  turn(-1);
  assert.equal(facing, 7);
  turn(0);
  assert.equal(facing, 0);
});

// The real package is staged outside the repository. Run with STARGRIM_REFERENCE pointing at the
// stage after 'python3 tools/stargrim/derive.py <stage> --only commander'.
const stage = process.env.STARGRIM_REFERENCE;
if (stage) {
  const rig = validateRig(JSON.parse(readFileSync(join(stage, 'derived', 'commander', 'rig.json'), 'utf8')) as Rig);
  test('the Union’s own cut follows the native torso through all poses, with no change to the head above it', () => {
    const kit = wardrobe(style({ outfit: courtCut.reach, hair: 2, beard: 2, headset: 1 }));
    const base = character(rig, kit);
    const mark = { base: 1, mark: 2, tint: 3 };
    const coat = character(rig, kit, mark);
    const fresh = character(rig, kit, { ...mark, mark: 6 });
    for (const clip of ['idle', 'walk', 'sprint', 'wave', 'talk', 'salute'] as const) {
      const frame = Math.floor(rig.timing[clip].frames / 2);
      for (let dir = 0; dir < 8; dir++) {
        const regular = base(clip, frame, dir);
        const dressed = coat(clip, frame, dir);
        assert.ok(
          dressed.some((pixel, i) => pixel !== regular[i]),
          'dye ' + clip + '/' + dir,
        );
        const [x, y] = rig.bones[clip][frame]![dir]!.hp;
        // Its cuffs and hem reach a pixel or two past the plain coat's.
        const edge = dressed.filter((pixel, i) => !!pixel !== !!regular[i]).length;
        assert.ok(edge > 0 && edge < 90, `${clip}/${dir} ${edge}`);
        const face = (cell: Uint32Array) =>
          cell.filter((_value, i) => Math.abs((i % 96) - x) < 4 && Math.abs(Math.floor(i / 96) - y) < 4);
        assert.deepEqual(face(dressed), face(regular));
        if (dir === 0 || dir === 4) {
          const changed = fresh(clip, frame, dir);
          assert.ok(
            changed.some((pixel, i) => pixel !== dressed[i]),
            'crest ' + clip + '/' + dir,
          );
        }
      }
    }
  });

  test('Union alloy trim wraps the same native service coat across all directions', () => {
    const kit = wardrobe(style({ outfit: courtCut.reach, hair: 2, beard: 2, headset: 1 }));
    const crest = { base: 5, mark: 11, tint: 1, pattern: 3, accent: 0, metal: 2, frame: 3 };
    const copper = character(rig, kit, crest);
    const silver = character(rig, kit, { ...crest, metal: 1 });
    for (let dir = 0; dir < 8; dir++) {
      const before = copper('idle', 0, dir),
        after = silver('idle', 0, dir);
      assert.ok(before.every((pixel, index) => !!pixel === !!after[index]));
      assert.ok(
        before.some((pixel, index) => pixel !== after[index]),
        'alloy ' + dir,
      );
    }
  });

  test('the Atelier cuts keep the same head on every view, with their own front, back, profile and moving hems', () => {
    const draw = (outfit: number) => character(rig, wardrobe(style({ outfit, hair: 2, beard: 2, headset: 1 })));
    const newCuts = Object.values(courtCut).map(draw);
    const issued = draw(defaults.outfit);
    for (const clip of ['idle', 'walk', 'sprint', 'wave', 'talk', 'salute'] as const) {
      const frame = Math.floor(rig.timing[clip].frames / 2);
      for (let dir = 0; dir < 8; dir++) {
        const base = issued(clip, frame, dir);
        // Only compare the cap and head. The raised arm can share those scanlines.
        const [x, y] = rig.bones[clip][frame]![dir]!.hp;
        const face = (cell: Uint32Array) =>
          cell.filter((_ink, i) => Math.abs((i % 96) - x) < 4 && Math.abs(Math.floor(i / 96) - y) < 4);
        const expected = face(base);
        assert.ok(expected.some(Boolean));
        const worn = [base];
        for (const paint of newCuts) {
          const cell = paint(clip, frame, dir);
          assert.deepEqual(face(cell), expected, clip + '/' + dir);
          for (const other of worn) assert.ok(cell.filter((ink, i) => ink !== other[i]).length > 130, clip + '/' + dir);
          worn.push(cell);
        }
      }
    }
  });
  test('the recruit turns through eight distinct views and pushes off the seat with both boots planted', () => {
    const draw = character(rig, wardrobe(style(defaults)));
    const views = Array.from({ length: 8 }, (_, d) =>
      createHash('sha256')
        .update(draw('idle', 0, d))
        .digest('hex'),
    );
    assert.equal(new Set(views).size, 8);
    const rest = rig.bones.idle[0]![0]!;
    for (let tick = 0; tick <= 120; tick++) {
      const time = tick / 60;
      const frame = draw('idle', 0, 0, recovery(rest, time));
      const ink = (row: number, x1: number, x2: number) => frame.subarray(96 * row + x1, 96 * row + x2).some(Boolean);
      // Each shin has an unbroken silhouette down to its boot, even with knees above the hips.
      for (let y = 54; y < 72; y++) assert.ok(ink(y, 37, 48) && ink(y, 48, 61));
      // The worn lip of the seat is .366 m above the deck, at row 60 on the 1.96 m billboard.
      if (time <= 1.08) assert.ok(ink(60, 29, 35) && !ink(62, 29, 35));
      if (time >= 1.25) assert.ok(!ink(60, 29, 35));
    }
  });
  test('walk and talk loop, salute holds, and the recovery returns to the original native pose', () => {
    assert.equal(frameOf(rig, 'walk', 0.959), 11);
    assert.equal(frameOf(rig, 'walk', 1.92), 0);
    assert.equal(frameOf(rig, 'talk', 2.4), 0);
    assert.equal(frameOf(rig, 'salute', 3), 15);
    const rest = rig.bones.idle[0]![0]!;
    const draw = character(rig, wardrobe(style(defaults)));
    const idle = draw();
    assert.notDeepEqual(draw('idle', 0, 0, recovery(rest, 0.32)), idle);
    assert.deepEqual(draw('idle', 0, 0, recovery(rest, 5)), idle);
    for (let step = 0; step < 80; step++) {
      const frame = draw('idle', 0, 0, recovery(rest, step / 16));
      assert.ok(
        frame.every(
          (pixel, index) => !pixel || (index % 96 >= 24 && index % 96 < 72 && index >= 8 * 96 && index < 72 * 96),
        ),
      );
    }
  });
  test('2,376 native cells match the reference bytes for all outfits, actions and headings', () => {
    // Hash concatenated RGBA8 cells rendered independently by Commander/Source/commander.cjs.
    const sum = createHash('sha256');
    for (let outfit = 0; outfit < 3; outfit++) {
      const draw = character(rig, {
        tone: outfit + 1,
        hair: 5 - outfit,
        beard: 5 - outfit,
        color: 2 + outfit,
        hat: outfit + 1,
        outfit,
      });
      for (const clip of ['idle', 'walk', 'sprint', 'wave', 'talk', 'salute'] as const)
        for (let d = 0; d < 8; d++) for (let f = 0; f < rig.timing[clip].frames; f++) sum.update(draw(clip, f, d));
    }
    assert.equal(sum.digest('hex'), '141bd928dc8311e109df0ee4a02174d2f4fb085ca74bdb1eebdd6e0a65e1613d');
  });
} else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
