// Keep the input surface when a device is lost. Transferred canvases cannot be transferred a second time.
import { button, say, show } from './controls.ts';
import { rifleCanvas } from './rifleCanvas.ts';
import type { Assets, Answer, Draw, Frame } from './messages.ts';

export function fieldWorker(
  render: HTMLCanvasElement,
  assets: Assets,
  source: string,
  online: (fallback: boolean) => void,
  frame: (packet: Frame) => void,
  offline: (reason: string, retry: boolean) => void,
) {
  let current: Worker | undefined;
  let url: string | undefined;
  const disposeSource = () => {
    if (url) URL.revokeObjectURL(url);
    url = undefined;
  };
  function retire() {
    current?.terminate();
    disposeSource();
    current = undefined;
    document.getElementById('surface')?.remove();
    document.getElementById('arms')?.remove();
  }
  function stop(error: unknown) {
    retire();
    offline(error instanceof Error ? error.message : String(error), true);
  }
  function start() {
    retire();
    if (
      !navigator.gpu ||
      typeof Worker === 'undefined' ||
      !render.transferControlToOffscreen ||
      typeof WebAssembly === 'undefined'
    )
      return offline('Missing WebGPU, WebAssembly or OffscreenCanvas', false);
    try {
      url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
      const worker = new Worker(url);
      current = worker;
      worker.onerror = (event) => {
        if (current === worker) {
          event.preventDefault();
          stop(event.message || 'Drawing worker stopped');
        }
      };
      worker.onmessageerror = () => {
        if (current === worker) stop('Unreadable worker response');
      };
      worker.onmessage = ({ data }: MessageEvent<Answer>) => {
        if (current !== worker) return;
        // The worker has loaded its script. A failed constructor, message or device also releases this URL.
        disposeSource();
        if (data.type === 'error') stop(data.why);
        else if (data.type === 'ready') online(data.fallback);
        else frame(data);
      };
      const surface = document.createElement('canvas');
      surface.id = 'surface';
      surface.setAttribute('aria-hidden', 'true');
      render.after(surface);
      const arms = rifleCanvas(surface);
      const canvas = surface.transferControlToOffscreen();
      // Review photographs are page-only. Avoid structured-cloning the gallery on every renderer restart.
      const payload = { ...assets };
      delete payload.pictures;
      worker.postMessage({ type: 'start', canvas, arms, ...payload }, [canvas, arms]);
    } catch (error) {
      stop(error);
    }
  }
  return {
    start() {
      if (!current) start();
    },
    retry: start,
    draw(packet: Draw) {
      try {
        current?.postMessage(packet);
      } catch (error) {
        stop(error);
      }
    },
  };
}

export function fieldAccess(ready: boolean, enabled: boolean) {
  for (const id of ['toField', 'focus', 'visit', 'trace', 'ride', 'pickStart']) button(id).disabled = !enabled;
  for (const made of document.querySelectorAll<HTMLButtonElement>('#places button, #surfaces button'))
    made.disabled = !ready;
}

export function fieldFailure(why: string, retry: boolean) {
  console.warn(why);
  fieldAccess(false, false);
  say(
    'refused',
    retry
      ? '3D stopped. The map still works. Retry resets the vehicle and restores saved damage.'
      : 'The 3D field needs WebGPU, WebAssembly and offscreen rendering. The map and routes still work.',
  );
  show('refused', true);
  show('retry', retry);
}
