import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DesktopAsk } from '../platform/desktop.ts';
import { GPU_ANSWER_MS } from '../platform/gpuAnswer.ts';
import { configureCanvas, GpuRefused, gpuReportOf, requestDevice, watchDevice } from './start.ts';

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
          requestDevice: (descriptor: GPUDeviceDescriptor) => (
            asked.push(descriptor),
            Promise.resolve({ lost: new Promise(() => undefined) })
          ),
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

test("the desktop app is told the adapter's own words, the backend and type where Chromium says them", () => {
  const adapter = {
    info: {
      vendor: 'nvidia',
      architecture: 'ada-lovelace',
      description: 'NVIDIA GeForce RTX 4070',
      backend: 'vulkan',
      type: 'discrete GPU',
      driver: 'NVIDIA 566.36',
      isFallbackAdapter: false,
    },
  } as unknown as GPUAdapter;
  assert.deepEqual(gpuReportOf(adapter, ''), {
    adapter: true,
    device: true,
    backend: 'vulkan',
    type: 'discrete GPU',
    vendor: 'nvidia',
    architecture: 'ada-lovelace',
    description: 'NVIDIA GeForce RTX 4070',
    driver: 'NVIDIA 566.36',
    fallback: false,
    error: '',
  });
});

test('an adapter that draws on the CPU says so, in the field the browser has', () => {
  const now = { info: { vendor: 'google', architecture: 'swiftshader', isFallbackAdapter: true } };
  const older = { info: { vendor: 'google' }, isFallbackAdapter: true };
  assert.equal(gpuReportOf(now as unknown as GPUAdapter, '').fallback, true);
  assert.equal(gpuReportOf(older as unknown as GPUAdapter, '').fallback, true);
});

test('no adapter, or a device that would not start, is told with why', () => {
  const none = gpuReportOf(null, '');
  assert.deepEqual([none.adapter, none.device, none.backend], [false, false, '']);
  const failed = gpuReportOf({ info: { vendor: 'amd' } } as unknown as GPUAdapter, 'OperationError: lost');
  assert.deepEqual([failed.adapter, failed.device, failed.error], [true, false, 'OperationError: lost']);
});

test('in the app the shell hears the game ask WebGPU, then what it got, however the ask ends, and a loss', async () => {
  const heard: string[] = [];
  const tell = (ask: DesktopAsk) =>
    heard.push(ask.ask === 'gpu' ? `gpu ${ask.report.adapter} ${ask.report.device} ${ask.report.error}` : ask.ask);
  await assert.rejects(requestDevice({}, tell));
  assert.deepEqual(heard.splice(0), ['gpu false false this browser has no WebGPU'], 'no WebGPU is said at once');
  for (const requestAdapter of [() => Promise.resolve(null), () => Promise.reject(new Error('the driver hung up'))]) {
    await assert.rejects(requestDevice({ gpu: { requestAdapter } as unknown as GPU }, tell));
  }
  assert.deepEqual(heard.splice(0), [
    'gpuAsked',
    'gpu false false ',
    'gpuAsked',
    'gpu false false Error: the driver hung up',
  ]);
  const refusing = {
    requestAdapter: () =>
      Promise.resolve({ info: {}, features: new Set(), requestDevice: () => Promise.reject(new Error('no')) }),
  } as unknown as GPU;
  await assert.rejects(requestDevice({ gpu: refusing }, tell));
  assert.deepEqual(heard.splice(0), ['gpuAsked', 'gpu true false Error: no']);
  let lose: (info: Pick<GPUDeviceLostInfo, 'reason' | 'message'>) => void = () => undefined;
  const lost = new Promise((settle) => (lose = settle));
  const drawing = {
    requestAdapter: () =>
      Promise.resolve({ info: {}, features: new Set(), requestDevice: () => Promise.resolve({ lost }) }),
  } as unknown as GPU;
  await requestDevice({ gpu: drawing }, tell);
  lose({ reason: 'unknown', message: 'the driver was reset' });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(heard.splice(0), ['gpuAsked', 'gpu true true ', 'gpuLost']);
});
