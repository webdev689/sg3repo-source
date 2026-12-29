import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ART, artAt } from '../platform/art.ts';
import { ordnance } from '../platform/ordnance.ts';
import { ordnancePicture } from './operationsPanel.ts';
import { filmKey, OrdnanceFilm } from './ordnanceFilm.ts';

test('every Operations selection has its own named and versioned film', () => {
  const keys = Object.keys(ART).filter((key) => key.startsWith('ordnance/film/'));
  assert.deepEqual(keys.sort(), ordnance.map((piece) => 'ordnance/film/' + piece.id).sort());
  const unique = new Set<string>();
  for (const { id } of ordnance) {
    const key = filmKey(id);
    assert.ok(key, id);
    const [path, hash, bytes] = ART[key];
    const folder = ['mastiffAuto', 'mastiffCannon', 'mastiffLauncher'].includes(id) ? 'mastiff-film' : 'ordnance-film';
    assert.equal(path, folder + '/' + id + '.webm');
    assert.ok(bytes > 0);
    assert.ok(artAt(key).endsWith('/' + hash + '.webm'));
    unique.add(hash);
  }
  assert.equal(unique.size, ordnance.length);
  for (const id of ['', 'strike', '__proto__', 'unlisted']) assert.equal(filmKey(id), undefined);
});

// Exercise browser media events at the desk's boundary, without a renderer or a network.
function display() {
  const page = Object.assign(new EventTarget(), { hidden: false, activeElement: null });
  const video = {
    src: '',
    paused: true,
    muted: false,
    loads: 0,
    duration: 5,
    currentTime: 0,
    onloadeddata: null as null | (() => void),
    onerror: null as null | (() => void),
    onpause: null as null | (() => void),
    onplay: null as null | (() => void),
    play() {
      this.paused = false;
      this.onplay?.();
      return Promise.resolve();
    },
    pause() {
      this.paused = true;
      this.onpause?.();
    },
    removeAttribute(key: string) {
      assert.equal(key, 'src');
      this.src = '';
    },
    load() {
      this.loads++;
    },
  };
  const toggle = { onclick: () => {}, setAttribute: () => {} };
  let full = false;
  const seek = { hidden: true, max: '', value: '', valueAsNumber: 0, oninput: () => {}, setAttribute: () => {} };
  const zoom = { onclick: () => {}, setAttribute: () => {}, focus: () => {} };
  const label = { textContent: '' };
  const status = { textContent: '' };
  const fields: Record<string, unknown> = {
    video,
    '#opPlayback': toggle,
    '#opZoom': zoom,
    '#opSeek': seek,
    '.opFrame': label,
    '.opFail': status,
  };
  const dialog = {
    setAttribute: () => {},
    style: { setProperty: () => {}, removeProperty: () => {} },
    contains: () => false,
    showModal: () => {
      full = true;
    },
    close: () => {
      full = false;
    },
    toggleAttribute: () => {},
    removeAttribute: () => {},
    matches: () => full,
    querySelector: (selector: string) => fields[selector],
  };
  const host = {
    ownerDocument: page,
    dataset: {},
    innerHTML: '',
    querySelector: () => dialog,
    replaceChildren() {
      this.innerHTML = '';
    },
  };
  const film = new OrdnanceFilm();
  const show = (index: number, steady = true) => {
    const piece = ordnance[index]!;
    film.show(host as unknown as HTMLElement, piece, ordnancePicture(piece), steady);
  };
  const hide = (value: boolean) => {
    page.hidden = value;
    page.dispatchEvent(new Event('visibilitychange'));
  };
  return { film, show, hide, video, toggle, host, seek, zoom, label, status };
}

test('each Mastiff changes the film with the weapon and keeps its own emblem on standby', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { film, show, video, host } = display();
  for (const id of ['mastiff', 'mastiffAuto', 'mastiffCannon', 'mastiffLauncher', 'mastiff']) {
    const index = ordnance.findIndex((piece) => piece.id === id);
    const key = filmKey(id);
    assert.ok(key, id);
    show(index, false);
    assert.equal(video.src, '');
    assert.ok(video.paused);
    assert.ok(host.innerHTML.includes(`data-icon="${id}"`));
    assert.match(host.innerHTML, /muted playsinline loop/);
    t.mock.timers.tick(150);
    assert.equal(video.src, artAt(key));
    assert.ok(!video.paused);
    const loads = video.loads;
    show(index);
    assert.equal(video.loads, loads);
  }
  film.clear();
  assert.equal(video.src, '');
  assert.equal(host.innerHTML, '');
});

test('steady mode waits for a press, keeps one decoder across refits and tears it down on exit', () => {
  const { film, show, hide, video, toggle, host } = display();
  show(0);
  assert.match(host.innerHTML, /muted playsinline loop preload="none"/);
  assert.equal(video.src, '');
  toggle.onclick();
  assert.equal(video.src, artAt(filmKey(ordnance[0]!.id)!));
  assert.ok(video.muted && !video.paused);
  hide(true);
  assert.ok(video.paused);
  hide(false);
  assert.ok(!video.paused);
  toggle.onclick();
  show(0);
  hide(true);
  hide(false);
  assert.ok(video.paused);
  assert.equal(video.loads, 0);
  film.clear();
  film.clear();
  assert.equal(video.loads, 1);
  assert.equal(video.src, '');
  assert.equal(video.onplay, null);
  assert.equal(film.close(), false);
});

test('rapid selection cancels a pending request and a backgrounded desk waits for visibility', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { film, show, hide, video, toggle } = display();
  show(0, false);
  t.mock.timers.tick(80);
  show(1, false);
  t.mock.timers.tick(90);
  assert.equal(video.src, '');
  hide(true);
  t.mock.timers.tick(350);
  assert.equal(video.src, '');
  hide(false);
  assert.equal(video.src, artAt(filmKey(ordnance[1]!.id)!));
  assert.ok(!video.paused);
  toggle.onclick();
  show(2, false);
  t.mock.timers.tick(500);
  assert.equal(video.src, '');
  assert.ok(video.paused);
  toggle.onclick();
  assert.equal(video.src, artAt(filmKey(ordnance[2]!.id)!));
  show(3, false);
  film.clear();
  t.mock.timers.tick(500);
  assert.equal(video.src, '');
});

test('frame inspection begins only once the expanded clip is ready and seeks inside all 75 frames', () => {
  const { film, show, seek, zoom, label, video, toggle } = display();
  show(0);
  zoom.onclick();
  assert.ok(seek.hidden);
  toggle.onclick();
  video.onloadeddata?.();
  assert.ok(!seek.hidden);
  assert.equal(seek.max, '74');
  for (let frame = 0; frame < 75; frame++) {
    seek.valueAsNumber = frame;
    seek.oninput();
    assert.ok(video.paused);
    assert.equal(Math.floor(video.currentTime * 15), frame);
    assert.equal(label.textContent, String(frame + 1).padStart(2, '0') + ' / 75');
  }
  assert.ok(video.currentTime < video.duration);
  const position = video.currentTime;
  assert.ok(film.close());
  assert.ok(seek.hidden);
  toggle.onclick();
  assert.equal(video.currentTime, position);
  assert.ok(!video.paused);
  film.clear();
});
test('an unavailable preview closes enlargement, clears progress, retries and cancels its stale loading message', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { film, show, video, host, zoom, toggle, status } = display();
  show(1, false);
  t.mock.timers.tick(140);
  t.mock.timers.tick(450);
  assert.equal(status.textContent, 'Loading…');
  zoom.onclick();
  video.onerror?.();
  assert.equal(status.textContent, 'Preview unavailable');
  assert.ok('unavailable' in host.dataset);
  assert.equal(film.close(), false);
  toggle.onclick();
  assert.ok(!('unavailable' in host.dataset));
  video.onloadeddata?.();
  t.mock.timers.tick(800);
  assert.equal(status.textContent, '');
  assert.ok(!video.paused);
  film.clear();
});
