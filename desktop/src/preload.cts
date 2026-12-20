// The bridge the game's page finds as `stargrimDesktop`, put there before any of the page's own script runs. The
// window is sandboxed, so this file loads nothing of its own and names the shell's channels, the launcher's path and
// the GPU's report itself (`bridge.ts`, `fences.ts`, `gpuReportOf`, held equal by test). It is put on the game's own
// site alone: a page of any other gets nothing. Every ask goes to the shell, which checks it again (`bridge.ts`
// askOf). On the launcher, which draws nothing with WebGPU, it proves the launch's graphics itself before Play.
import type * as Electron from 'electron';
import type { DesktopAsk, DesktopBridge, DesktopInfo, GpuReport } from '../../client/src/platform/desktop.ts';

const { contextBridge, ipcRenderer } = require('electron') as typeof Electron;

const CHANNELS = { info: 'stargrim:info', changed: 'stargrim:info-changed', ask: 'stargrim:ask' };
const ORIGIN_ARGUMENT = '--stargrim-game-origin=';
const LAUNCHER_PATH = '/launcher/';

const gameOrigin = process.argv.find((arg) => arg.startsWith(ORIGIN_ARGUMENT))?.slice(ORIGIN_ARGUMENT.length);

/** What the adapter WebGPU gave says of itself, as the game reports it (`gpuReportOf`). */
function reportOf(adapter: GPUAdapter | null, error: string): GpuReport {
  const info = (adapter?.info ?? {}) as unknown as Record<string, unknown>;
  const said = (field: string) => {
    const value = info[field];
    return typeof value === 'string' ? value : '';
  };
  const older = adapter as unknown as { readonly isFallbackAdapter?: boolean } | null;
  return {
    adapter: adapter !== null,
    device: adapter !== null && error === '',
    backend: said('backend'),
    type: said('type'),
    vendor: said('vendor'),
    architecture: said('architecture'),
    description: said('description'),
    driver: said('driver'),
    fallback: info['isFallbackAdapter'] === true || older?.isFallbackAdapter === true,
    error,
  };
}

/**
 * The launch's graphics, proved on the launcher as the game would prove them, so a way that cannot draw is caught,
 * and the player asked whether they see the window, before Play: the shell hears that WebGPU is asked, what it gave,
 * and, once the launcher has drawn, that it has.
 */
async function proveGraphics(send: (ask: DesktopAsk) => void): Promise<void> {
  const gpu = (globalThis.navigator as { readonly gpu?: GPU }).gpu;
  if (!gpu) return send({ ask: 'gpu', report: reportOf(null, 'this window has no WebGPU') });
  send({ ask: 'gpuAsked' });
  let adapter: GPUAdapter | null;
  try {
    adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' });
  } catch (error) {
    return send({ ask: 'gpu', report: reportOf(null, String(error)) });
  }
  if (!adapter) return send({ ask: 'gpu', report: reportOf(null, '') });
  let device: GPUDevice;
  try {
    const requiredFeatures: GPUFeatureName[] = adapter.features.has('timestamp-query') ? ['timestamp-query'] : [];
    device = await adapter.requestDevice({ requiredFeatures });
  } catch (error) {
    return send({ ask: 'gpu', report: reportOf(adapter, String(error) || 'no reason given') });
  }
  // Released before the game asks for its own, as the launcher's own check does.
  device.destroy();
  send({ ask: 'gpu', report: reportOf(adapter, '') });
  if (globalThis.document.readyState !== 'complete')
    await new Promise((loaded) => globalThis.addEventListener('load', loaded, { once: true }));
  // Two frames after the load, the launcher is on the screen.
  await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)));
  send({ ask: 'drawn' });
}

const onOwnSite = gameOrigin !== undefined && globalThis.location.origin === gameOrigin;
if (onOwnSite && globalThis.location.pathname.startsWith(LAUNCHER_PATH))
  void proveGraphics((ask) => ipcRenderer.send(CHANNELS.ask, ask));
else if (onOwnSite) {
  let told = ipcRenderer.sendSync(CHANNELS.info) as DesktopInfo;
  const listeners: ((info: DesktopInfo) => void)[] = [];
  ipcRenderer.on(CHANNELS.changed, (_event, info: DesktopInfo) => {
    told = info;
    for (const listener of listeners) listener(info);
  });
  const bridge: DesktopBridge = {
    info: () => told,
    onInfo: (listener) => void listeners.push(listener),
    ask: (ask: DesktopAsk) => ipcRenderer.send(CHANNELS.ask, ask),
  };
  contextBridge.exposeInMainWorld('stargrimDesktop', bridge);
}
