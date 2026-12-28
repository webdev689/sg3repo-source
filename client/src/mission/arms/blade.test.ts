import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import type { BladeState } from '../../platform/armory.ts';
import { ART } from '../../platform/art.ts';
import { bladePoint, bladeTravel, bladeView, hipBob, lowGuardOffset } from './blade.ts';
import { bladeAtlas, held, steelRamp } from './bladeAtlas.ts';
import type { WeaponState } from './guns.ts';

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

test('all seven attacks are centred, without exposing a cropped edge or lifting the resting grip', () => {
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
    assert.deepEqual(bladeView(edge, move('draw', 0.5)), rest);
    assert.deepEqual(bladeView(edge, move('sheathe', 0.5)), rest);
    for (const action of ['quick', 'light1', 'light2', 'light3', 'heavy', 'sprint', 'aerial'] as const) {
      for (let i = 0; i <= 100; i++) {
        const { x, y, width, height } = bladeView(edge, move(action, i / 100));
        assert.ok(x + width >= w && y + height >= h, 'the wrist never floats above the right or bottom edge');
        if (action === 'quick' || (i >= 12 && i <= 85)) assert.ok(x <= 0 && y <= 0, 'the swing covers every edge');
        assert.ok(Math.abs(width * 9 - height * 16) <= 13);
        if (i >= 46 && i < 78) {
          assert.ok(Math.abs(x + width / 2 - w / 2) <= 0.5);
          assert.ok(Math.abs(y + height / 2 - h / 2) <= 0.5);
        }
      }
    }
    const end = bladeView(edge, { ...move('light1', 1), linkOut: true });
    assert.deepEqual(end, bladeView(edge, { ...move('light2', 0), linkIn: true }));
    assert.deepEqual(end, bladeView(edge, { ...move('idle', 0), settle: 'light1', settleMs: 0 }));
    assert.deepEqual(rest, bladeView(edge, { ...move('idle', 0), settle: 'light1', settleMs: 125 }));
    const tail = { ...move('idle', 0), settle: 'light2' as const, settleMs: 66 };
    assert.deepEqual(bladeView(edge, tail, 0), rest, 'the upright guard is already home during the settle');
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

test('the ready grip uses seven raster pixels per texel from draw to low guard and back, at every aspect', () => {
  for (const [w, h] of [
    [768, 432],
    [768, 576],
    [768, 768],
    [935, 432],
    [960, 432],
    [1024, 432],
  ] as const) {
    const grip = { x: w - 672, y: h - 378, width: 672, height: 378 };
    for (const lower of [0, 3, 7, 12]) {
      for (const action of ['idle', 'draw', 'sheathe', 'sprint'] as const) {
        assert.deepEqual(bladeView({ w, h }, { ...move(action, 0), lower }), grip);
      }
    }
    for (const [action, length] of [
      ['light1', 420],
      ['light3', 550],
      ['heavy', 950],
      ['sprint', 650],
      ['aerial', 790],
    ] as const) {
      assert.deepEqual(bladeView({ w, h }, held(move(action, 0.999), length)), grip);
    }
  }
});

test('low guard follows the stride, jump and landing without pushing the hand off the sprite', () => {
  const ground = {
    kind: 'ground',
    tick: 0,
    height: 0,
    low: false,
    crouch: 0,
    ledge: 0,
    impact: 0,
    armed: true,
    charge: 0,
  } as const;
  const idle: WeaponState = { gun: 'Crimson', aim: 0, action: 'idle', motion: ground };
  const sprint = { ...idle, walk: 1, sprint: true };
  assert.deepEqual(lowGuardOffset({ ...sprint, steady: true }, 12), [0, 6]);
  assert.ok(lowGuardOffset({ ...idle, motion: { ...ground, kind: 'jump', tick: 12 } }, 12)[1] > 6);
  assert.ok(lowGuardOffset({ ...idle, motion: { ...ground, kind: 'fall' } }, 12)[1] > 6);
  assert.ok(lowGuardOffset({ ...sprint, motion: { ...ground, impact: 0.66 } }, 12)[1] > 6);
  for (const kind of ['ground', 'jump', 'fall', 'boost', 'slide'] as const) {
    const positions = new Set<string>();
    for (let tick = 0; tick < 75; tick++) {
      const sample = {
        ...idle,
        sprint: kind === 'ground',
        walk: kind === 'ground' ? 1 : 0,
        stepPhase: tick / 32,
        motion: { ...ground, kind, tick },
      };
      const [x, y] = lowGuardOffset(sample, 12);
      assert.ok(Number.isInteger(x) && Math.abs(x) <= 4 && Number.isInteger(y) && y > 0 && y <= 13);
      positions.add(x + ',' + y);
    }
    assert.ok(positions.size > 1, kind);
  }
});

test('a hand of steel holds the blade in its own drawing, and every skin in the bare one', () => {
  // One drawing of each, a single texel a row in an ink of its own, and a soldier of no poses.
  const drawing = (ink: number) => Buffer.concat(Array<Buffer>(108).fill(Buffer.from([0, 0, 1, 0, ink])));
  const [bare, steel] = [drawing(1), drawing(2)];
  const table = {
    ...{ first: { lean: [[0, 0, 0, 0]] }, third: { hipPaint: {} }, cells: 0 },
    ...{ starts: [0, bare.length], soldierStart: 2 * bare.length },
  };
  const [size, head] = [Buffer.alloc(4), Buffer.from(JSON.stringify(table))];
  size.writeUInt32LE(head.length);
  const file = new Uint8Array(Buffer.concat([size, head, bare, steel, Buffer.alloc(2 + 4 * 128 * 56)]));
  const atlas = bladeAtlas(file.buffer);
  const inks = Array.from({ length: 7 }, (_, hand) => {
    const pixels = new Uint32Array(192 * 108);
    atlas.front(pixels, 0, hand, new Uint32Array([0, 11, 22]));
    return pixels[0];
  });
  assert.deepEqual(inks, [11, 11, 11, 11, 11, 11, 22]);
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage) {
  const bytes = inflateSync(readFileSync(join(stage, ART['mission/arms/blade'][0])));
  const atlas = bladeAtlas(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));

  test('releasing a linked return cut keeps the same grip from the first ready drawing through idle', () => {
    const edge = { w: 768, h: 576 };
    const frame = (state: BladeState) => {
      const shown = atlas.stepped(state);
      const { key } = atlas.sample(shown, false, 0);
      return { key, view: bladeView(edge, shown, key) };
    };
    const idle = { ...move('idle', 0), connected: false, ready: true };
    const ready = frame(idle);
    const tail = (settleMs: number) => frame({ ...idle, settle: 'light2', settleMs });
    assert.notEqual(tail(65).key, ready.key);
    assert.deepEqual(tail(65).view, frame({ ...move('light2', 0.97), linkIn: true, linkOut: true }).view);
    for (const ms of [66, 100, 116.67, 124]) assert.deepEqual(tail(ms), ready);
    assert.notDeepEqual(frame({ ...idle, settle: 'light1', settleMs: 66 }).view, ready.view);
  });

  test('the new framing finishes every exposed blade point in its own inks and leaves complete tips alone', () => {
    const pixels = new Uint32Array(192 * 108);
    const tip = new Uint32Array(192 * 11);
    const frames = new Set<number>();
    const collect = (state: BladeState) => {
      const pose = atlas.stepped(state);
      const { key } = atlas.sample(pose, false, 0);
      if (bladeView({ w: 768, h: 432 }, pose, key).y > 0) frames.add(key);
    };
    for (const lower of [0, 3, 7, 12]) collect({ ...move('idle', 0), lower });
    for (const action of ['draw', 'sheathe', 'light1', 'light2', 'light3', 'heavy', 'sprint', 'aerial'] as const) {
      for (let i = 0; i < 100; i++) collect(move(action, i / 100));
    }
    for (const settle of ['light1', 'light2'] as const) collect({ ...move('idle', 0), settle, settleMs: 66 });
    for (const foundry of ['Crimson', 'Dorset', 'Jovian', 'Saturnian'] as const) {
      for (const hand of [2, 6])
        for (const steady of [false, true]) {
          const ramp = atlas.handRamp(hand, foundry, steady);
          for (const key of frames) {
            atlas.front(pixels, key, hand, ramp);
            bladePoint(pixels, ramp, tip);
            if (!pixels.subarray(0, 192).some(Boolean)) {
              assert.ok(!tip.some(Boolean), 'a drawn point keeps its silhouette');
              continue;
            }
            let last = -1;
            for (let y = 0; y <= 10; y++) {
              const row = tip.subarray(y * 192, (y + 1) * 192);
              const x = row.indexOf(ramp[23]!);
              assert.ok(x > 0 && x < 191 && (last < 0 || Math.abs(last - x) <= 2), 'a continuous edge on cel ' + key);
              if (!y) assert.equal(row.filter((ink) => ink >>> 24 === 255).length, 1, 'ends in a single texel');
              last = x;
            }
          }
        }
    }
  });

  test('idle and walk translate one drawing, keeping the original foot and hand motion', () => {
    const idle = move('idle', 0);
    for (const walking of [false, true]) {
      const count = walking ? 16 : 20;
      const period = walking ? 0.96 : 1.8;
      const offsets = new Set<string>(),
        rows = new Set<number>();
      for (let i = 0; i < count; i++) {
        const sample = atlas.sample(idle, walking, ((i + 0.5) * period) / count);
        assert.equal(sample.key, 0);
        assert.ok(sample.carry);
        assert.ok(sample.carry.every((n) => Number.isInteger(n) && Math.abs(n) <= 12));
        offsets.add(sample.carry.join());
        rows.add(sample.row);
      }
      assert.ok(offsets.size > 10);
      assert.equal(rows.size, count);
    }
    assert.equal(atlas.sample(move('draw', 1), true, 0.32).carry, undefined);
    assert.equal(atlas.sample(move('light1', 0), true, 0.32).carry, undefined);
  });

  test('only the first-person guard changes during travel and a lunge starts from the lowered grip', () => {
    const ready = move('idle', 0);
    const sample = (lower: number, t: number) => atlas.sample({ ...ready, lower }, true, t);
    const steps = [0, 3, 7, 12].map((lower) => sample(lower, 0).key);
    assert.equal(new Set(steps).size, 4);
    for (let i = 0; i < 16; i++) {
      const t = (i + 0.5) * 0.06;
      assert.equal(sample(12, t).key, steps[3]);
      assert.equal(sample(12, t).row, sample(0, t).row);
    }
    const lunge = move('sprint', 0);
    assert.equal(atlas.sample({ ...lunge, lower: 12 }, false, 0).key, steps[3]);
    for (const action of ['sprint', 'aerial', 'quick', 'light1', 'light2', 'light3', 'heavy'] as const) {
      const cut = move(action, 0.46);
      assert.deepEqual(atlas.sample({ ...cut, lower: 12 }, true, 0), atlas.sample(cut, false, 0));
    }
  });

  test('the spark waits for the held contact pose and a confirmed hit', () => {
    const returnCut = move('light2', 183 / 390);
    assert.equal(atlas.impactAge(returnCut), undefined);
    assert.ok(atlas.impactAge({ ...returnCut, impactMs: 0 })! < 0);
    assert.equal(atlas.impactAge({ ...returnCut, p: 198 / 390, impactMs: 15 }), 0);
    assert.equal(atlas.impactAge({ ...returnCut, p: 222 / 390, impactMs: 39 }), 24);
    assert.equal(atlas.impactAge({ ...returnCut, p: 222 / 390, impactMs: 5 }), 5);
  });

  test('all 204 R5 exposures of the soldier keep their eight facings, and the spark its five impacts', () => {
    const body = new Uint32Array(96 * 80),
      spark = new Uint32Array(120 * 120);
    const soldiers = createHash('sha256'),
      rear = createHash('sha256'),
      sparks = createHash('sha256');
    const armour = atlas.bodyRamp(6, 2, 'Crimson', false);
    // R5's original bladeThirdCell, with the archive's default holstered rifle and no combo joins.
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
        const { index, row } = atlas.sample(move(walking ? 'idle' : clip, age / duration), walking, age / 1000);
        if (index === emitted - 1) continue;
        assert.equal(index, emitted++);
        for (let dir = 0; dir < 8; dir++) {
          atlas.soldier(body, row, dir, armour);
          (dir >= 3 && dir <= 5 ? rear : soldiers).update(new Uint8Array(body.buffer));
        }
      }
      assert.equal(emitted, count, clip);
    }
    for (let i = 0; i < 5; i++) {
      atlas.impact(spark, i, 'Crimson');
      sparks.update(new Uint8Array(spark.buffer));
    }
    assert.equal(soldiers.digest('hex'), 'f1d20e7a87cc3c5656e04ae716da6d335673ac5dab90486fe392476b50ca7533');
    assert.equal(rear.digest('hex'), '05a3f6452c132c4875142c2510349167dfc3f671fca2c3c14f00c66635262531');
    assert.equal(sparks.digest('hex'), '2ebf6947f7c9522f04850bd72d1a276a2c750e6d856e9ea41fb360e38ff56c6f');
  });

  test('each foundry colours the blade and leaves the grip in the hand it is given', () => {
    const drawn = (hand: number, foundry: 'Crimson' | 'Jovian' | 'Saturnian' | 'Dorset', steady = false) => {
      const pixels = new Uint32Array(192 * 108);
      // The blow of the first cut, with its trail.
      const { key } = atlas.sample(move('light1', 198 / 420), false, 0);
      atlas.front(pixels, key, hand, atlas.handRamp(hand, foundry, steady));
      return pixels;
    };
    const seen = (pixels: Uint32Array) => new Set(pixels);
    const palms = new Set<string>();
    for (const foundry of ['Crimson', 'Jovian', 'Saturnian', 'Dorset'] as const) {
      assert.ok(steelRamp.slice(5, 12).every((shade) => seen(drawn(6, foundry)).has(shade)));
      const metals = Array.from({ length: 6 }, (_, hand) => {
        const ramp = atlas.handRamp(hand, foundry, false);
        palms.add(ramp.slice(1, 17).join());
        return ramp.slice(17).join();
      });
      assert.equal(new Set(metals).size, 1);
    }
    assert.equal(palms.size, 6);
    const all = (['Crimson', 'Jovian', 'Saturnian', 'Dorset'] as const).map((foundry) => drawn(2, foundry).join());
    assert.equal(new Set(all).size, 4);
    const clear = (pixels: Uint32Array) => pixels.filter((shade) => shade > 0 && shade >>> 24 < 255).length;
    assert.ok(clear(drawn(2, 'Dorset')) > 500);
    assert.equal(clear(drawn(2, 'Dorset', true)), 0, 'reduced motion leaves no trail in the air');
  });

  test('every swing reaches its blow on the held pose, with the view thrown after it, and comes home level', () => {
    const blows = { quick: 264, light1: 198, light2: 198, light3: 264, heavy: 462, sprint: 330, aerial: 396 } as const;
    const lengths = { quick: 510, light1: 420, light2: 390, light3: 550, heavy: 950, sprint: 650, aerial: 790 };
    const ready = atlas.sample(move('idle', 0), false, 0);
    assert.deepEqual(ready.lean, [0, 0, 0, 0]);
    for (const [action, blow] of Object.entries(blows) as [keyof typeof blows, number][]) {
      const at = (ms: number, links = {}) =>
        atlas.sample({ ...move(action, ms / lengths[action]), ...links }, false, 0);
      assert.equal(atlas.impactAge({ ...move(action, blow / lengths[action]), impactMs: 0 }), 0, action);
      assert.notDeepEqual(at(blow).lean, ready.lean, action);
      assert.notEqual(at(blow).key, at(blow - 66).key, action);
      if (action !== 'quick') assert.equal(at(0).key, ready.key, action + ' sets out from rest');
    }
    // A cut that runs on into the next stays out where it ended, and the next sets out from there.
    const out = { linkOut: true },
      into = { linkIn: true };
    const cut = (action: 'light1' | 'light2' | 'light3', p: number, links = {}) =>
      atlas.sample({ ...move(action, p), ...links }, false, 0);
    assert.notEqual(cut('light1', 0.96, out).key, cut('light1', 0.96).key);
    assert.deepEqual(cut('light1', 0.96, out).lean, cut('light2', 0, into).lean);
    assert.notEqual(cut('light2', 0, into).key, cut('light2', 0).key);
    assert.notEqual(cut('light2', 0.9, out).key, cut('light2', 0.9).key);
    assert.notEqual(cut('light3', 0, into).key, cut('light3', 0).key);
    // One that is not followed comes back as an unfollowed cut does.
    const tail = (settleMs: number) => atlas.sample({ ...move('idle', 0), settle: 'light1', settleMs }, false, 0).key;
    assert.deepEqual([tail(0), tail(66)], [cut('light1', 330 / 420).key, cut('light1', 396 / 420).key]);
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
} else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
