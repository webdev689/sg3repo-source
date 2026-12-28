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
  function retire() {
    current?.terminate();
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
    if (!navigator.gpu || typeof Worker === 'undefined' || !render.transferControlToOffscreen)
      return offline('Missing WebGPU or OffscreenCanvas', false);
    let url: string | undefined;
    try {
      url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
      const worker = new Worker(url);
      current = worker;
      worker.onerror = (event) => {
        if (current === worker) stop(event.message || 'Drawing worker stopped');
      };
      worker.onmessageerror = () => {
        if (current === worker) stop('Unreadable worker response');
      };
      worker.onmessage = ({ data }: MessageEvent<Answer>) => {
        if (current !== worker) return;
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
      worker.postMessage({ type: 'start', canvas, arms, ...assets }, [canvas, arms]);
    } catch (error) {
      stop(error);
    } finally {
      if (url) URL.revokeObjectURL(url);
    }
  }
  return {
    start,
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

export function fieldUnavailable(retry: boolean) {
  say(
    'refused',
    retry
      ? '3D stopped. The map still works. Retry resets the vehicle and restores saved damage.'
      : 'The 3D field needs WebGPU and offscreen rendering. The map and routes still work.',
  );
  show('refused', true);
  show('retry', retry);
}
