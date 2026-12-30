import assert from 'node:assert/strict';
import { test } from 'node:test';
import { movingSkins } from '../../../../shared/armory.ts';
import { finishStep, movingMetal } from '../../platform/weaponMotion.ts';
import { finishMetal, metalColour } from '../../platform/weaponEnamel.ts';
import { coatSight, finishFilm, paintFilm } from './finishFilm.ts';
import { prepareReady } from './readyPlate.ts';
import { metalTones } from './reloadLight.ts';
import { shoulder } from './receiverLight.ts';
import { tracks } from './reflectionTracks.ts';
import { firing } from './firearmMotion.ts';
import type { Firearm, GunAtlas } from './firearmAtlas.ts';

test('the room clock advances the finish through idle, ADS and reload, and steady holds the first exposure', () => {
  const clip = { ms: [200], total: 200 };
  const view = { ...clip, kick: [[[[0, 0]], [[0, 0]]]], reload: [clip, clip] } as unknown as Firearm;
  for (const [action, aim] of [
    ['idle', 0],
    ['idle', 1],
    ['reload', 0],
  ] as const) {
    const step = (time: number, steady = false) =>
      firing({ gun: 'Dorset', time, steady, action, aim, age: 0 }, view).step;
    assert.deepEqual([step(0), step(0.099), step(0.1), step(6.39), step(6.4), step(35.5, true)], [0, 0, 1, 63, 0, 0]);
  }
});

test('the three designs have separate moving fields with a seamless return and protected enamel edges', () => {
  const signatures = new Set<string>();
  for (const finish of movingSkins) {
    const raw = 0xff645043;
    const base = metalColour(raw);
    const field = (t: number) =>
      Uint32Array.from({ length: 4096 }, (_, i) => movingMetal(base, finish, i % 64, i >> 6, t));
    const first = field(0);
    const next = field(12);
    assert.deepEqual(first, field(64));
    assert.notDeepEqual(first, next);
    signatures.add(first.slice(0, 64).join('/'));
    for (const pixel of [0, 0xff060606, 0xffefefef, 0x8888aabb])
      assert.equal(movingMetal(pixel, finish, 8, 5, 4), pixel);
    for (const pixel of [0, 0xff72c409, 0xffb412ea, 0x7f645043])
      assert.equal(metalColour(pixel, finish, 2, 2, 3), pixel);
    for (const i of [1, 66, 355, 4011]) {
      assert.equal(metalColour(raw, finish, i % 64, i >> 6, 12), next[i]);
      assert.equal(finishMetal(base, finish, (i % 64) - 64, (i >> 6) + 64, 12), next[i]);
    }
  }
  assert.equal(signatures.size, 3);
});

test('a fixed design stays registered to the rail through every authored reload pose', () => {
  for (const [weapon, path] of Object.entries(tracks)) {
    // Crop to the end of the shoulder so this sample is at the same physical
    // point on the receiver as it pivots and changes length on screen.
    const sample = (pose: number) => {
      const mark = shoulder(weapon, 0, 0, pose >= 0, pose)!;
      const x = -mark.dx;
      const y = -mark.dy;
      const film = finishFilm('faultline', Uint32Array.of(0xff645043), Uint8Array.of(1), 1, 0, 0, { ...mark, x, y });
      return film.place[0]! >>> 20;
    };
    const first = sample(-1);
    assert.ok(first, weapon);
    for (let pose = 0; pose < path.load.length / 4; pose++) assert.equal(sample(pose), first, weapon);
  }
});

// A plate with a painted body, a protected charge pixel, a trim pixel and an unpainted steel hand.
// Keep track of every readback, and of every update to the visible coating.
class Canvas {
  static reads = 0;
  static paints = 0;
  canvas = this;
  width: number;
  height: number;
  pixels = new Uint32Array(0);
  constructor(w: number, h: number) {
    this.width = w;
    this.height = h;
  }
  getContext() {
    return this;
  }
  copies = 0;
  drawImage() {
    this.copies++;
  }
  clearRect() {}
  createImageData(w: number, h: number) {
    return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  }
  getImageData(_x: number, _y: number, w: number, h: number) {
    Canvas.reads++;
    const frame = this.createImageData(w, h);
    const colours = new Uint32Array(frame.data.buffer);
    colours.fill(metalTones().get(0xff645043)!.flat);
    colours[5] = 0xff72c409;
    return frame;
  }
  putImageData(image: ImageData) {
    Canvas.paints++;
    this.pixels = new Uint32Array(image.data.buffer).slice();
  }
}

test('the equipped body reuses its exposure without reading back the atlas or touching the hand, trim or charge', async (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'OffscreenCanvas');
  Object.defineProperty(globalThis, 'OffscreenCanvas', { value: Canvas, configurable: true });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'OffscreenCanvas', original);
    else Reflect.deleteProperty(globalThis, 'OffscreenCanvas');
  });
  const view = {
    held: [0, 101, 60],
    shot: [[], []],
    poses: [],
    hands: [null, null, null, null, null, null, { held: [1, 98, 61] }],
    fluid: [[[60 * 192 + 101, 50, 0]], []],
  };
  const gun = {
    at: [
      [0, 0, 40, 32],
      [40, 0, 12, 10],
    ],
    ready: { 0: [80, 0] },
    views: [view],
  } as unknown as GunAtlas[string];
  for (const finish of movingSkins) {
    const plate = await prepareReady({} as ImageBitmap, gun, finish);
    assert.deepEqual([...plate!.films!.keys()], [0]);
    const film = plate!.films!.get(0)!;
    assert.equal(film.light.byteLength, film.place.length);
    const paint = paintFilm();
    const reads = Canvas.reads,
      paints = Canvas.paints;
    const first = (paint(film, 0) as unknown as Canvas).pixels;
    for (const i of [0, 1, 5, 80, 81]) assert.equal(first[i], 0);
    assert.ok(first.some(Boolean));
    paint(film, finishStep(8.18, true));
    assert.equal(Canvas.paints, paints + 1);
    const later = (paint(film, 17) as unknown as Canvas).pixels;
    assert.notDeepEqual(later, first);
    assert.equal(Canvas.paints, paints + 2);
    assert.equal(Canvas.reads, reads);
    const plateImage = new Canvas(film.width, film.height);
    const aim = () => coatSight(plateImage as unknown as OffscreenCanvas, film, 17);
    aim();
    aim();
    assert.equal(plateImage.copies, 1);
    film.finish = finish === 'nebula' ? 'undertow' : 'nebula';
    assert.notDeepEqual((paint(film, 17) as unknown as Canvas).pixels, later);
    aim();
    assert.equal(plateImage.copies, 2, 'changing the finish repaints even at a fixed phase');
    const empty = finishFilm(finish, first, new Uint8Array(first.length), film.width, 0, 0);
    assert.ok(
      (paint(empty, 17) as unknown as Canvas).pixels.every((v) => !v),
      'a new pose leaves no stale paint',
    );
  }
});
