import { arrive } from './pageMotion.ts';
// A refit or wallet update can redraw the desk. Keep the selected decoder, play
// position and explicit pause until the player changes the selection.
import { restoreInspection } from './inspect.ts';
import { ART, artAt, type ArtName } from '../platform/art.ts';
import { ordnance, type Ordnance } from '../platform/ordnance.ts';

export function filmKey(id: string): ArtName | undefined {
  const key = ('ordnance/film/' + id) as ArtName;
  return Object.hasOwn(ART, key) ? key : undefined;
}

const glyph = (path: string) =>
  `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="${path}"/></svg>`;
const play = glyph('M6 3v18l14-9z');
const pause = glyph('M5 4h5v16H5zM14 4h5v16h-5z');
const expand = glyph('M3 3h7v2H5v5H3zm11 0h7v7h-2V5h-5zM3 14h2v5h5v2H3zm16 0h2v7h-7v-2h5z');
const exit = glyph('M5 3l7 7 7-7 2 2-7 7 7 7-2 2-7-7-7 7-2-2 7-7-7-7z');
const retry = glyph('M18 6.1A8.5 8.5 0 1 0 20.4 14h-2.6A6 6 0 1 1 16.2 8H12v2.5h8.5V2H18Z');

// The training clips are captured at 15 frames per second. WebM timestamps
// round to milliseconds. Seek into the chosen frame, never beyond the last.
const FPS = 15;
function clock(video: HTMLVideoElement, seek: HTMLInputElement, readout: HTMLElement, dialog: HTMLDialogElement) {
  const { duration, currentTime: time } = video;
  if (!Number.isFinite(duration) || duration <= 0) return;
  const last = Math.max(0, Math.round(duration * FPS) - 1);
  const frame = Math.min(last, Math.max(0, Math.floor(time * FPS + 0.01)));
  dialog.style.setProperty('--played', String(frame / Math.max(1, last)));
  if (!dialog.matches(':modal')) return;
  seek.max = String(last);
  seek.value = String(frame);
  seek.setAttribute('aria-valuetext', `Frame ${frame + 1} of ${last + 1}`);
  readout.textContent = `${String(frame + 1).padStart(2, '0')} / ${last + 1}`;
}

export class OrdnanceFilm {
  private id = '';
  private stop = () => {};
  private dismiss = () => false;
  private paused = false;

  close(): boolean {
    return this.dismiss();
  }
  clear(): void {
    this.stop();
    this.id = '';
    this.stop = () => {};
    this.dismiss = () => false;
  }

  show(host: HTMLElement, piece: Ordnance, art: string, steady: boolean): void {
    if (this.id === piece.id) return;
    this.clear();
    this.id = piece.id;
    const key = filmKey(piece.id);
    const name = piece.name;
    const index = String(ordnance.findIndex((entry) => entry.id === piece.id) + 1).padStart(2, '0');
    const specimen = `<div class="opSpecimen"><small>ORD&nbsp; / &nbsp;${index}</small>${art}</div>`;
    if (!key) {
      host.innerHTML = specimen;
      this.stop = () => host.replaceChildren();
      return;
    }
    host.innerHTML = `<dialog class="opFilm" open aria-label="${name} in action">
      ${specimen}
      <video muted playsinline loop preload="none" crossorigin="anonymous" aria-label="${name}. ${piece.about}"></video>
      <span class="opSlate">${name}</span>
      <span class="opFail" role="status"></span>
      <button id="opPlayback" type="button" aria-label="Play ${name} preview">${play}</button>
      <input type="range" id="opSeek" aria-label="Inspect ${name} frame" min="0" step="1" value="0" hidden>
      <span class="opFrame" aria-hidden="true"></span>
      <button id="opZoom" type="button" aria-label="Enlarge ${name} preview">${expand}</button>
      <i class="opTime" aria-hidden="true"></i>
    </dialog>`;
    const dialog = host.querySelector('dialog');
    if (!dialog) return;
    const video = dialog.querySelector('video')!;
    const toggle = dialog.querySelector<HTMLButtonElement>('#opPlayback')!;
    const zoom = dialog.querySelector<HTMLButtonElement>('#opZoom')!;
    const seek = dialog.querySelector<HTMLInputElement>('#opSeek')!;
    const readout = dialog.querySelector<HTMLElement>('.opFrame')!;
    const status = dialog.querySelector<HTMLElement>('.opFail')!;
    const page = host.ownerDocument;
    const motion = page.defaultView?.matchMedia('(prefers-reduced-motion: reduce)');
    video.muted = true;
    let disposed = false,
      asked = false,
      unavailable = false,
      ready = false;
    let resume = !steady && !motion?.matches && !this.paused;
    let waiting: ReturnType<typeof setTimeout> | undefined;
    let request = 0;
    const clearStatus = () => {
      clearTimeout(waiting);
      status.textContent = '';
      dialog.removeAttribute('aria-busy');
    };
    const loading = () => {
      if (disposed || unavailable || video.paused) return;
      clearTimeout(waiting);
      waiting = setTimeout(() => {
        dialog.setAttribute('aria-busy', 'true');
        status.textContent = 'Loading…';
      }, 450);
    };
    const sync = () => {
      if (unavailable || disposed) return;
      const stopped = video.paused;
      if (stopped) clearStatus();
      toggle.innerHTML = stopped ? play : pause;
      toggle.setAttribute('aria-label', (stopped ? 'Play ' : 'Pause ') + name + ' preview');
      dialog.toggleAttribute('data-paused', stopped);
    };
    const update = () => clock(video, seek, readout, dialog);
    // Keep the enlarged frame number on the decoded picture. Inline previews
    // only need the browser's cheaper timeupdate progress events.
    let callback: number | undefined;
    const follow = () => {
      if (callback !== undefined) video.cancelVideoFrameCallback(callback);
      callback = undefined;
      if (!disposed && !video.paused && !seek.hidden && typeof video.requestVideoFrameCallback === 'function') {
        callback = video.requestVideoFrameCallback(() => {
          callback = undefined;
          update();
          follow();
        });
      }
    };
    const failed = () => {
      if (disposed || unavailable) return;
      unavailable = true;
      resume = false;
      ready = false;
      const inside = dialog.contains(page.activeElement);
      this.close();
      video.pause();
      clearStatus();
      dialog.removeAttribute('data-started');
      dialog.style.removeProperty('--played');
      if (inside) restoreInspection(toggle);
      host.dataset['unavailable'] = '';
      status.textContent = 'Preview unavailable';
      toggle.setAttribute('aria-label', 'Retry ' + name + ' preview');
      toggle.innerHTML = retry;
    };
    const start = () => {
      if (disposed || page.hidden) return;
      resume = false;
      const current = ++request;
      delete host.dataset['unavailable'];
      clearStatus();
      if (!asked || unavailable || video.error) {
        video.src = artAt(key);
        asked = true;
      }
      unavailable = false;
      video.play().catch((error: unknown) => {
        if (disposed || request !== current || unavailable) return;
        if (video.error || (error instanceof Error && error.name === 'NotSupportedError')) failed();
        else sync();
      });
      if (!ready) loading();
    };
    const control = () => {
      this.paused = !unavailable && !video.paused;
      if (this.paused) video.pause();
      else start();
    };
    const visibility = () => {
      if (page.hidden) {
        resume = resume || !video.paused;
        video.pause();
      } else if (resume && !this.paused) start();
    };
    const reduce = () => {
      if (motion?.matches) {
        resume = false;
        video.pause();
      }
    };
    const size = (full: boolean) => {
      if (!steady) arrive(dialog, !full);
      zoom.setAttribute('aria-label', (full ? 'Close ' : 'Enlarge ') + name + ' preview');
      zoom.innerHTML = full ? exit : expand;
      seek.hidden = !full || !ready;
      if (full) update();
      follow();
    };
    this.dismiss = () => {
      if (!dialog.matches(':modal')) return false;
      dialog.close();
      dialog.open = true;
      size(false);
      restoreInspection(zoom);
      return true;
    };
    zoom.onclick = () => {
      if (this.close() || unavailable) return;
      dialog.open = false;
      dialog.showModal();
      size(true);
      zoom.focus();
    };
    dialog.oncancel = (event) => {
      event.preventDefault();
      this.close();
    };
    video.onloadeddata = () => {
      if (disposed || unavailable) return;
      ready = true;
      clearStatus();
      dialog.setAttribute('data-started', '');
      seek.hidden = !dialog.matches(':modal');
      update();
      follow();
    };
    video.onplay = sync;
    video.onpause = sync;
    video.onwaiting = loading;
    video.onplaying = () => {
      clearStatus();
      follow();
    };
    video.onerror = failed;
    video.ontimeupdate = video.onseeked = update;
    seek.oninput = () => {
      if (seek.hidden || !ready) return;
      this.paused = true;
      resume = false;
      video.pause();
      video.currentTime = Math.min(video.duration - 0.001, (seek.valueAsNumber + 0.125) / FPS);
      update();
    };
    seek.onkeydown = (event) => {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      event.preventDefault();
      if (!event.repeat) control();
    };
    toggle.onclick = control;
    video.onclick = control;
    page.addEventListener('visibilitychange', visibility);
    motion?.addEventListener('change', reduce);
    // Let rapid navigation settle before requesting a single clip.
    const timer = resume
      ? setTimeout(() => {
          if (resume && !asked) start();
        }, 140)
      : undefined;
    this.stop = () => {
      disposed = true;
      follow();
      clearTimeout(timer);
      clearTimeout(waiting);
      page.removeEventListener('visibilitychange', visibility);
      motion?.removeEventListener('change', reduce);
      if (dialog.matches(':modal')) dialog.close();
      video.onloadeddata = video.onerror = video.onplay = video.onpause = video.ontimeupdate = null;
      video.onseeked = video.onwaiting = video.onplaying = video.onclick = null;
      seek.oninput = seek.onkeydown = toggle.onclick = zoom.onclick = dialog.oncancel = null;
      video.pause();
      video.removeAttribute('src');
      if (asked) video.load();
      delete host.dataset['unavailable'];
      host.replaceChildren();
    };
    sync();
  }
}
