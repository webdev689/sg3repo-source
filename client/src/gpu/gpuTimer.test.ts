import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GpuTimer, MOST_PASSES, passesTook, RING } from './gpuTimer.ts';

test("a frame's passes count each end less its beginning; a pass never written counts nothing", () => {
  const stamps = new BigUint64Array([1_000_000n, 3_000_000n, 0n, 0n, 4_000_000n, 4_500_000n]);
  assert.equal(passesTook(stamps, 3), 2.5);
  assert.equal(passesTook(stamps, 1), 2, 'only the passes written this frame');
});

/** A device with timestamps whose read-backs wait until `land` lets them through, stamps 1 ms apart. */
function fakeDevice(timestamps = true) {
  const waiting: (() => void)[] = [];
  const resolved: number[] = [];
  const device = {
    features: new Set(timestamps ? ['timestamp-query'] : []),
    createQuerySet: () => ({}),
    createBuffer: ({ size }: { size: number }) => {
      const words = new BigUint64Array(size / 8).map((_unused, index) => BigInt((index + 1) * 1_000_000));
      return {
        mapAsync: () => new Promise<void>((done) => waiting.push(done)),
        getMappedRange: () => words.buffer,
        unmap() {},
      };
    },
    createCommandEncoder: () => ({
      resolveQuerySet: (_set: unknown, _first: number, count: number) => resolved.push(count),
      copyBufferToBuffer() {},
      finish: () => ({}),
    }),
    queue: { submit() {} },
  } as unknown as GPUDevice;
  const land = async () => {
    for (const done of waiting.splice(0)) done();
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  return { device, resolved, land };
}

test('a device without a clock has no timer', () => {
  assert.equal(
    GpuTimer.forDevice(fakeDevice(false).device, () => undefined),
    null,
  );
});

test("a timed frame's passes each write two stamps, and the frame's time comes back without being waited for", async () => {
  const { device, resolved, land } = fakeDevice();
  const heard: number[] = [];
  const timer = GpuTimer.forDevice(device, (milliseconds) => heard.push(milliseconds));
  assert.ok(timer);
  timer.start();
  const writes = [timer.writes(), timer.writes()];
  assert.deepEqual(
    writes.map((each) => [each?.beginningOfPassWriteIndex, each?.endOfPassWriteIndex]),
    [
      [0, 1],
      [2, 3],
    ],
  );
  timer.finish();
  assert.deepEqual(resolved, [4], 'the two passes four stamps resolved');
  assert.deepEqual(heard, [], 'nothing is waited for');
  await land();
  assert.deepEqual(heard, [2], 'each pass took 1 ms');
});

test('a frame finding every slot still out is not timed, and one with no passes hands back nothing', async () => {
  const { device, land } = fakeDevice();
  const heard: number[] = [];
  const timer = GpuTimer.forDevice(device, (milliseconds) => heard.push(milliseconds));
  assert.ok(timer);
  for (let frame = 0; frame < RING; frame++) {
    timer.start();
    timer.writes();
    timer.finish();
  }
  timer.start();
  assert.equal(timer.writes(), undefined, 'every slot is out');
  timer.finish();
  await land();
  assert.equal(heard.length, RING);
  timer.start();
  timer.finish();
  await land();
  assert.equal(heard.length, RING, 'a frame with no passes is not read back');
});

test('a frame times its most passes, and the rest go untimed', () => {
  const { device } = fakeDevice();
  const timer = GpuTimer.forDevice(device, () => undefined);
  assert.ok(timer);
  timer.start();
  for (let pass = 0; pass < MOST_PASSES; pass++) assert.ok(timer.writes());
  assert.equal(timer.writes(), undefined);
});
