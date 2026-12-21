import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import type { BladeState } from '../../platform/armory.ts';
import { ART } from '../../platform/art.ts';
import { bladeTravel, bladeView, hipBob } from './blade.ts';
import { bladeAtlas, held } from './bladeAtlas.ts';

const move = (action: BladeState['action'], p: number): BladeState => ({
  action,
  p,
  drawn: action !== 'quick',
  linkIn: false,
  linkOut: false,
  connected: true,
  ready: false,
});

test('the gun clears the hilt at both ends of Quick, Draw and Sheathe', () => {
  assert.equal(bladeTravel(move('quick', 0)), 0);
  assert.equal(bladeTravel(move('quick', 0.08)), 0.5);
  assert.ok(bladeTravel(move('quick', 0.5)) >= 1);
  assert.equal(bladeTravel(move('quick', 1)), 0);
  assert.equal(bladeTravel(move('draw', 0.25)), 1);
  assert.equal(bladeTravel(move('sheathe', 0.75)), 1);
  assert.equal(bladeTravel(move('idle', 0)), 1);
});

test('the belt hilt bobs with the soldier on the walk and the sprint, and holds still while planted', () => {
  const at = (step: number, clip: string, index: number) => hipBob({ dir: 2, step, clip, index });
  assert.deepEqual(at(-1, 'Ready', 0), [0, 0]);
  assert.deepEqual(at(1, 'Ready', 0), [0, 1]);
  assert.deepEqual(at(9, 'Fire', 3), [-1, 0]);
  assert.deepEqual(at(-1, 'Sprint', 1), [0, 2]);
  assert.deepEqual(at(-1, 'Sprint', 13), [0, -1]);
});

test('blade edges stay outside every screen and a cut lines up with the eye', () => {
  for (const [w, h] of [
    [768, 432],
    [1024, 432],
    [935, 432],
    [768, 576],
  ] as const) {
    const edge = { w, h };
    const rest = bladeView(edge, move('idle', 0));
    assert.equal(rest.x + rest.width, w);
    assert.equal(rest.y + rest.height, h);
    for (let i = 0; i <= 100; i++) {
      const { x, y, width, height } = bladeView(edge, move('light2', i / 100));
      assert.ok(x <= 0 && x + width >= w && y <= 0 && y + height >= h);
      assert.ok(Math.abs(width * 9 - height * 16) <= 8);
      if (i >= 46 && i < 78) {
        assert.ok(Math.abs(x + width / 2 - w / 2) <= 0.5);
        assert.ok(Math.abs(y + height / 2 - h / 2) <= 0.5);
      }
    }
    const end = bladeView(edge, { ...move('light1', 1), linkOut: true });
    assert.deepEqual(end, bladeView(edge, { ...move('light2', 0), linkIn: true }));
    assert.deepEqual(end, bladeView(edge, { ...move('idle', 0), settle: 'light1', settleMs: 0 }));
  }
});

test('an attack and its settle hold each pose for 66 ms; idle, draw and sheathe stay as the room sends them', () => {
  const shown = (ms: number) => held(move('light1', ms / 420), 420).p * 420;
  assert.deepEqual(
    [0, 65, 66, 131, 132, 419].map((ms) => Math.round(shown(ms))),
    [0, 0, 66, 66, 132, 396],
  );
  const tail = { ...move('idle', 0), settle: 'light1' as const };
  assert.deepEqual(
    [0, 65, 66, 124].map((settleMs) => held({ ...tail, settleMs }, undefined).settleMs),
    [0, 0, 66, 66],
  );
  const draw = move('draw', 0.37);
  assert.equal(held(draw, undefined), draw);
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage) {
  const bytes = inflateSync(readFileSync(join(stage, ART['mission/arms/blade'][0])));
  const atlas = bladeAtlas(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));

  test('all 204 R5 exposures retain the first person, five unaffected facings and five impacts', () => {
    const front = new Uint32Array(576 * 324),
      body = new Uint32Array(96 * 80),
      spark = new Uint32Array(120 * 120);
    const fronts = createHash('sha256'),
      soldiers = createHash('sha256'),
      rear = createHash('sha256'),
      sparks = createHash('sha256');
    const hands = atlas.handRamp(6, 'Crimson', false),
      armour = atlas.bodyRamp(6, 2, 'Crimson', false);
    // R5's original bladeFirstHDCell and bladeThirdCell, in this order, with
    // the archive's default holstered rifle, fixed tone and no combo joins.
    const clips = [
      ['idle', 1800, 20],
      ['walk', 960, 16],
      ['draw', 480, 16],
      ['sheathe', 440, 16],
      ['quick', 510, 16],
      ['light1', 420, 16],
      ['light2', 390, 16],
      ['light3', 550, 20],
      ['heavy', 950, 24],
      ['sprint', 650, 20],
      ['aerial', 790, 24],
    ] as const;
    for (const [clip, duration, count] of clips) {
      let emitted = 0;
      for (let age = 0; age < duration; age += 5) {
        const walking = clip === 'walk';
        const state = move(walking ? 'idle' : clip, age / duration);
        const { index, key, row } = atlas.sample(state, walking, age / 1000);
        if (index === emitted - 1) continue;
        assert.equal(index, emitted++);
        atlas.front(front, key, 6, hands);
        fronts.update(new Uint8Array(front.buffer));
        for (let dir = 0; dir < 8; dir++) {
          atlas.soldier(body, row, dir, armour);
          (dir >= 3 && dir <= 5 ? rear : soldiers).update(new Uint8Array(body.buffer));
        }
      }
      assert.equal(emitted, count, clip);
    }
    for (let i = 0; i < 5; i++) {
      atlas.impact(spark, i, hands);
      sparks.update(new Uint8Array(spark.buffer));
    }
    assert.equal(fronts.digest('hex'), '5304f93d8e87f7d2b00da2c2b883d990042ccce501746e5c521f0583d97a1362');
    assert.equal(soldiers.digest('hex'), 'f1d20e7a87cc3c5656e04ae716da6d335673ac5dab90486fe392476b50ca7533');
    assert.equal(rear.digest('hex'), '05a3f6452c132c4875142c2510349167dfc3f671fca2c3c14f00c66635262531');
    assert.equal(sparks.digest('hex'), '2ebf6947f7c9522f04850bd72d1a276a2c750e6d856e9ea41fb360e38ff56c6f');
  });

  test('the back occludes the grip, edge and trail on all three rear views, including linked cuts', () => {
    const body = new Uint32Array(96 * 80);
    const tags = new Uint8Array(body.length);
    // Remove the rifle so it cannot conceal a blade crossing the back.
    const armour = atlas.bodyRamp(2, 2, 'Jovian', false, null);
    assert.equal(atlas.mount.offsets.length, 8 * (204 + 24));
    for (const [id, [head, shoulder, hip]] of atlas.mount.offsets.entries()) {
      const dir = id % 8;
      if (dir < 3 || dir > 5) continue;
      const row = Math.floor(id / 8);
      atlas.soldier(body, row, dir, armour, tags);
      assert.ok(!tags.includes(2));
      for (let x = 45; x <= 51; x++) {
        for (let y = 14; y <= 20; y++) assert.notEqual(tags[head + y * 96 + x], 1);
        for (let y = 25; y <= 44; y++) {
          const lean = Math.max(0, Math.min(1, (y - 30) / 10));
          const offset = Math.round(shoulder + lean * (hip - shoulder));
          const at = offset + y * 96 + x;
          assert.ok(body[at] && [3, 5, 7].includes(tags[at]!), `rear cel ${row}/${dir} at ${x},${y}`);
        }
      }
    }
  });

  test('the off hand stays curled above a crossing cut and both fists grip the raised heavy blade', () => {
    const body = new Uint32Array(96 * 80);
    const tags = new Uint8Array(body.length);
    for (const hand of [0, 6]) {
      const ramp = atlas.bodyRamp(hand, 1, 'Saturnian', true, null);
      atlas.soldier(body, atlas.mount.rows.light1[0] + 9, 4, ramp, tags);
      assert.equal(tags[40 * 96 + 27], 4);
      assert.equal(tags[44 * 96 + 28], 1);
      atlas.soldier(body, atlas.mount.rows.heavy[0] + 8, 4, ramp, tags);
      assert.equal(tags[11 * 96 + 43], 4);
      assert.equal(tags[11 * 96 + 49], 4);
    }
  });

  test('a miss releases the contact drawing sooner and both cameras follow linked cuts and the settling tail', () => {
    const attack = move('heavy', 460 / 950);
    const sample = (state: BladeState) => atlas.sample(state, false, 0);
    assert.equal(sample(attack).index, 11);
    assert.equal(sample({ ...attack, connected: false }).index, 12);
    for (const [action, p, join] of [
      ['light1', 0.94, 'linkOut'],
      ['light2', 0.05, 'linkIn'],
      ['light2', 0.95, 'linkOut'],
      ['light3', 0.1, 'linkIn'],
    ] as const) {
      const state = move(action, p);
      const plain = sample(state),
        linked = sample({ ...state, [join]: true });
      assert.notEqual(linked.key, plain.key);
      assert.notEqual(linked.row, plain.row);
    }
    // Every swing changes pose only on the 66 ms clock, so it shows fewer of its cels than the art has.
    for (const [clip, length, cels] of [
      ['quick', 510, 16],
      ['light1', 420, 16],
      ['light2', 390, 16],
      ['light3', 550, 20],
      ['heavy', 950, 24],
      ['sprint', 650, 20],
      ['aerial', 790, 24],
    ] as const) {
      const poses = new Set<number>();
      let last = -1;
      for (let ms = 0; ms < length; ms++) {
        const { index } = sample(atlas.stepped(move(clip, ms / length)));
        if (index !== last) assert.equal(ms % 66, 0, clip + ' changes pose at ' + ms + ' ms');
        last = index;
        poses.add(index);
      }
      assert.ok(poses.size < cels, clip);
    }
    const tail = { ...move('idle', 0), settle: 'light1' as const, settleMs: 75 };
    assert.equal(sample(tail).index, 14);
    assert.equal(sample({ ...tail, settleMs: 125 }).clip, 'idle');
  });

  test('a Boost Pack replaces the rifle with the underlying uniform, including rear views', () => {
    const empty = new Uint32Array(128 * 56);
    const palette = (icon: Uint32Array | null) => atlas.bodyRamp(1, 1, 'Dorset', false, icon);
    assert.deepEqual(palette(null), palette(empty));
    assert.notDeepEqual(palette(null), palette(empty.fill(0xffaabbcc)));
  });
}
