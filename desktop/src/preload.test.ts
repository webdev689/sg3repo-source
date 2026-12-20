import assert from 'node:assert/strict';
import Module, { createRequire } from 'node:module';
import { test } from 'node:test';
import { BRIDGE_NAME, type DesktopBridge, type DesktopInfo } from '../../client/src/platform/desktop.ts';
import { gpuReportOf } from '../../client/src/gpu/start.ts';
import { CHANNELS, ORIGIN_ARGUMENT } from './bridge.ts';

const require = createRequire(import.meta.url);
const told = { version: 'dev' } as DesktopInfo;

/** Lets the launcher's check run to its end: its awaits, the page's load and two frames. */
async function settled() {
  for (let turn = 0; turn < 10; turn++) await new Promise((next) => setImmediate(next));
}

/** Runs the preload as a page at `origin` would, with a stand-in for Electron's renderer side: what it put on the
 *  page, what it asked the shell synchronously, and what it sent. */
async function preloadAt(origin: string, pathname = '/play/', scope: Record<string, unknown> = {}) {
  const exposed = new Map<string, unknown>();
  const sent: [string, unknown][] = [];
  const asked: string[] = [];
  const listeners = new Map<string, (event: unknown, value: unknown) => void>();
  const electron = {
    contextBridge: { exposeInMainWorld: (name: string, value: unknown) => exposed.set(name, value) },
    ipcRenderer: {
      sendSync: (channel: string) => (asked.push(channel), told),
      send: (channel: string, value: unknown) => sent.push([channel, value]),
      on: (channel: string, listener: (event: unknown, value: unknown) => void) => listeners.set(channel, listener),
    },
  };
  const electronPath = require.resolve('electron');
  const preloadPath = require.resolve('./preload.cts');
  const stand = new Module(electronPath);
  stand.exports = electron;
  stand.loaded = true;
  const kept = require.cache[electronPath];
  require.cache[electronPath] = stand;
  delete require.cache[preloadPath];
  const argument = `${ORIGIN_ARGUMENT}https://stargrim.com`;
  process.argv.push(argument);
  const page = { location: { origin, pathname }, ...scope };
  const keptPage = Object.keys(page).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const);
  Object.defineProperties(
    globalThis,
    Object.fromEntries(
      Object.entries(page).map(([key, value]) => [key, { value, configurable: true, writable: true }]),
    ),
  );
  try {
    require(preloadPath);
    await settled();
  } finally {
    process.argv.splice(process.argv.indexOf(argument), 1);
    for (const [key, was] of keptPage)
      if (was) Object.defineProperty(globalThis, key, was);
      else Reflect.deleteProperty(globalThis, key);
    if (kept) require.cache[electronPath] = kept;
    else delete require.cache[electronPath];
  }
  return { exposed, sent, asked, listeners };
}

test("on the game's own pages the bridge is put on the page, on the shell's own channels", async () => {
  const { exposed, sent, asked, listeners } = await preloadAt('https://stargrim.com');
  const bridge = exposed.get(BRIDGE_NAME) as DesktopBridge;
  assert.ok(bridge);
  assert.deepEqual(asked, [CHANNELS.info]);
  assert.equal(bridge.info(), told);
  bridge.ask({ ask: 'restart' });
  assert.deepEqual(sent, [[CHANNELS.ask, { ask: 'restart' }]]);
  const heard: string[] = [];
  bridge.onInfo((info) => heard.push(info.version));
  listeners.get(CHANNELS.changed)?.(null, { version: '2026.1201.930' });
  assert.deepEqual(heard, ['2026.1201.930']);
  assert.equal(bridge.info().version, '2026.1201.930');
});

test('a page of another site gets nothing, and nothing is asked of the shell', async () => {
  const { exposed, sent, asked } = await preloadAt('https://example.com');
  assert.equal(exposed.size, 0);
  assert.deepEqual([sent, asked], [[], []]);
});

/** A page's WebGPU with one adapter, and the device it gives: what the launcher's check is given and released. */
function gpuOf(info: Record<string, unknown>, deviceError: Error | null = null) {
  const destroyed: string[] = [];
  const adapter = {
    info,
    features: new Set<string>(),
    requestDevice: () =>
      deviceError ? Promise.reject(deviceError) : Promise.resolve({ destroy: () => destroyed.push('device') }),
  };
  return { gpu: { requestAdapter: () => Promise.resolve(adapter) }, adapter, destroyed };
}

const launcherScope = (gpu: unknown) => ({
  navigator: { gpu },
  document: { readyState: 'complete' },
  requestAnimationFrame: (frame: () => void) => setImmediate(frame),
});

test('on the launcher no bridge is put on the page: it proves the graphics, releases its device and says drawn', async () => {
  const info = {
    backend: 'vulkan',
    type: 'discrete GPU',
    vendor: 'nvidia',
    description: 'RTX',
    isFallbackAdapter: false,
  };
  const { gpu, adapter, destroyed } = gpuOf(info);
  const { exposed, sent, asked } = await preloadAt('https://stargrim.com', '/launcher/', launcherScope(gpu));
  assert.equal(exposed.size, 0);
  assert.deepEqual(asked, []);
  assert.deepEqual(destroyed, ['device']);
  assert.deepEqual(sent, [
    [CHANNELS.ask, { ask: 'gpuAsked' }],
    [CHANNELS.ask, { ask: 'gpu', report: gpuReportOf(adapter as unknown as GPUAdapter, '') }],
    [CHANNELS.ask, { ask: 'drawn' }],
  ]);
});

test("the launcher's report of a device refused is the game's own, and nothing drawn is claimed", async () => {
  const { gpu, adapter } = gpuOf({ vendor: 'intel' }, new Error('driver refused'));
  const { sent } = await preloadAt('https://stargrim.com', '/launcher/', launcherScope(gpu));
  assert.deepEqual(sent, [
    [CHANNELS.ask, { ask: 'gpuAsked' }],
    [CHANNELS.ask, { ask: 'gpu', report: gpuReportOf(adapter as unknown as GPUAdapter, 'Error: driver refused') }],
  ]);
});

test('a launcher with no WebGPU says so, as the game would', async () => {
  const { sent } = await preloadAt('https://stargrim.com', '/launcher/', launcherScope(undefined));
  assert.deepEqual(sent, [[CHANNELS.ask, { ask: 'gpu', report: gpuReportOf(null, 'this window has no WebGPU') }]]);
});
