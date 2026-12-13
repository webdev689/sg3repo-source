import assert from 'node:assert/strict';
import { test } from 'node:test';
import { configureCanvas, GPU_ANSWER_MS, GpuRefused, requestDevice, watchDevice } from './start.ts';

test('a browser without WebGPU is refused with the line that says so', async () => {
  await assert.rejects(requestDevice({}), (error) => error instanceof GpuRefused && error.line === 'noWebGpu');
});

test('WebGPU without an adapter is refused with the line about the graphics card', async () => {
  const gpu = { requestAdapter: () => Promise.resolve(null) } as unknown as GPU;
  await assert.rejects(requestDevice({ gpu }), (error) => error instanceof GpuRefused && error.line === 'noAdapter');
});

test('a GPU that never answers is refused with the line about the graphics card once its time is up', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const turn = () => new Promise((resolve) => setImmediate(resolve));
  const never = () => new Promise(() => undefined);
  const noAdapterAnswer = { requestAdapter: never } as unknown as GPU;
  const noDeviceAnswer = {
    requestAdapter: () => Promise.resolve({ features: new Set(), requestDevice: never }),
  } as unknown as GPU;
  for (const gpu of [noAdapterAnswer, noDeviceAnswer]) {
    let outcome: unknown = 'waiting';
    const now = (): unknown => outcome;
    requestDevice({ gpu }).then(
      () => (outcome = 'answered'),
      (error: unknown) => (outcome = error),
    );
    await turn();
    t.mock.timers.tick(GPU_ANSWER_MS - 1);
    await turn();
    assert.equal(now(), 'waiting', 'not before its time');
    t.mock.timers.tick(1);
    await turn();
    const refused = now();
    assert.ok(refused instanceof GpuRefused && refused.line === 'noAdapter', String(refused));
  }
});

test("the GPU's clock is asked for where the adapter has one, and nothing where it has not", async () => {
  const asked: GPUDeviceDescriptor[] = [];
  const adapterWith = (features: string[]) =>
    ({
      requestAdapter: () =>
        Promise.resolve({
          features: new Set(features),
          requestDevice: (descriptor: GPUDeviceDescriptor) => (asked.push(descriptor), Promise.resolve({})),
        }),
    }) as unknown as GPU;
  await requestDevice({ gpu: adapterWith(['timestamp-query', 'float32-filterable']) });
  await requestDevice({ gpu: adapterWith([]) });
  assert.deepEqual(asked, [{ requiredFeatures: ['timestamp-query'] }, { requiredFeatures: [] }]);
});

/** A device whose loss the test settles, and whose uncaught errors it fires. */
function deviceToWatch() {
  let lose: (info: Pick<GPUDeviceLostInfo, 'reason' | 'message'>) => void = () => undefined;
  const lost = new Promise<GPUDeviceLostInfo>((settle) => (lose = (info) => settle(info)));
  const events = new EventTarget();
  const device = { lost, addEventListener: events.addEventListener.bind(events) } as unknown as GPUDevice;
  const fail = (message: string) =>
    events.dispatchEvent(Object.assign(new Event('uncapturederror'), { error: { message } }));
  return { device, lose, fail };
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

test('a device lost says why, whatever reason the browser gives: the game never destroys its own', async () => {
  const told: string[] = [];
  const watch = { lost: (why: string) => told.push(why), fault: () => undefined };
  const lost = deviceToWatch();
  watchDevice(lost.device, watch);
  lost.lose({ reason: 'unknown', message: 'the driver reset' });
  const dropped = deviceToWatch();
  watchDevice(dropped.device, watch);
  dropped.lose({ reason: 'destroyed', message: '' });
  await settled();
  assert.deepEqual(told, ['unknown: the driver reset', 'destroyed: no reason given']);
});

test('each WebGPU error no one caught is told once, up to a limit', () => {
  const faults: string[] = [];
  const { device, fail } = deviceToWatch();
  watchDevice(device, { lost: () => undefined, fault: (error) => faults.push(error.message) });
  fail('a bind group does not match its layout');
  fail('a bind group does not match its layout');
  for (let kind = 0; kind < 40; kind++) fail(`error ${kind}`);
  assert.equal(faults[0], 'WebGPU: a bind group does not match its layout');
  assert.equal(faults.length, 20);
});

/** A WebGPU canvas context as the thread's globals know it, keeping what it was configured with. */
class ContextForTests {
  readonly configured: GPUCanvasConfiguration[] = [];
  configure(configuration: GPUCanvasConfiguration): void {
    this.configured.push(configuration);
  }
}
Object.assign(globalThis, { GPUCanvasContext: ContextForTests });
Object.defineProperty(navigator, 'gpu', {
  value: { getPreferredCanvasFormat: () => 'rgba8unorm' },
  configurable: true,
});

/** A canvas whose WebGPU context is `context`. */
const canvasWith = (context: ContextForTests | null) =>
  ({ getContext: (kind: string) => (kind === 'webgpu' ? context : null) }) as unknown as OffscreenCanvas;

test("the canvas is set to draw with the device in the screen's own format, opaque", () => {
  const context = new ContextForTests();
  const device = {} as GPUDevice;
  assert.equal(configureCanvas(device, canvasWith(context)), context);
  assert.deepEqual(context.configured, [{ device, format: 'rgba8unorm', alphaMode: 'opaque' }]);
});

test('a canvas without a WebGPU context is refused with the line that says the browser cannot draw', () => {
  assert.throws(
    () => configureCanvas({} as GPUDevice, canvasWith(null)),
    (error) => error instanceof GpuRefused && error.line === 'noWebGpu',
  );
});
