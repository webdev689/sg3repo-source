'use strict';
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const icons = {
  radio:
    '<circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M8 7.7a6 6 0 0 0 0 8.6m8-8.6a6 6 0 0 1 0 8.6M5 4.8a10 10 0 0 0 0 14.4m14-14.4a10 10 0 0 1 0 14.4"/>',
  file: '<path d="M5 2.5h9.5L19 7v14.5H5z M14 3v5h5M8.5 12h7m-7 4h5"/>',
  archive: '<path d="M2.5 4h19v4h-19z M4 8v12h16V8m-10 4h4"/>',
  gear: '<path d="M10 2h4l.65 2.54 2.25 1.3 2.55-.65 2 3.45-1.9 1.9v2.92l1.9 1.9-2 3.45-2.55-.65-2.25 1.3L14 22h-4l-.65-2.54-2.25-1.3-2.55.65-2-3.45 1.9-1.9v-2.92l-1.9-1.9 2-3.45 2.55.65 2.25-1.3z"/><circle cx="12" cy="12" r="3.55"/>',
  expand: '<path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"/>',
  shrink: '<path d="M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6"/>',
  checkcircle: '<circle cx="12" cy="12" r="9.4"/><path d="m7.75 12 2.9 2.9 5.9-6"/>',
  refresh: '<path d="M20 10a8.2 8.2 0 0 0-14-4L3 9m0-5v5h5m-4 5a8.2 8.2 0 0 0 14 4l3-3m0 5v-5h-5"/>',
  play: '<path d="M6 3.6 20 12 6 20.4Z" stroke-width="1.2" fill="currentColor"/>',
  circleplay: '<circle cx="12" cy="12" r="9.7"/><path d="M10 8.3 16 12l-6 3.7z" fill="currentColor" stroke="none"/>',
  discord:
    '<path d="M20.32 4.37a19.8 19.8 0 0 0-4.89-1.52c-.21.38-.45.88-.61 1.27a18.3 18.3 0 0 0-5.49 0c-.16-.39-.4-.89-.62-1.27a19.7 19.7 0 0 0-4.88 1.52C.53 9.05-.32 13.58.1 18.06a19.9 19.9 0 0 0 6.05 3.08c.49-.66.92-1.36 1.29-2.1a12.9 12.9 0 0 1-1.95-.94l.48-.37a14.2 14.2 0 0 0 12.06 0l.48.37c-.62.36-1.27.68-1.95.94.38.74.81 1.44 1.29 2.1a19.8 19.8 0 0 0 6.06-3.08c.5-5.18-.84-9.67-3.59-13.69zM8.02 15.33c-1.18 0-2.16-1.09-2.16-2.42s.96-2.42 2.16-2.42 2.18 1.1 2.16 2.42c0 1.33-.96 2.42-2.16 2.42zm7.97 0c-1.18 0-2.16-1.09-2.16-2.42s.96-2.42 2.16-2.42 2.18 1.1 2.16 2.42c0 1.33-.95 2.42-2.16 2.42z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M6 4h4v16H6zm8 0h4v16h-4z" fill="currentColor" stroke="none"/>',
  prev: '<path d="M18 5 8 12l10 7zm-12 0v14" fill="currentColor" stroke-width="2"/>',
  next: '<path d="M6 5l10 7-10 7zm12 0v14" fill="currentColor" stroke-width="2"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  down: '<path d="m5 9 7 7 7-7"/>',
  x: '<path d="M5 5l14 14M19 5 5 19"/>',
  search: '<circle cx="10.4" cy="10.4" r="6.9"/><path d="m16 16 5 5"/>',
  replay: '<path d="M4 8a9 9 0 1 1 0 8M4 3v6h6"/>',
  book: '<path d="M3 4.5h6l3 2 3-2h6v14h-6l-3 2-3-2H3zm9 2v14"/>',
  target: '<circle cx="12" cy="12" r="8"/><path d="M12 1v6m0 10v6M1 12h6m10 0h6M11 12h2"/>',
  music:
    '<path d="M9 17V5l11-2v12M9 9l11-2"/><ellipse cx="6" cy="17.5" rx="3" ry="2.5"/><ellipse cx="17" cy="15.5" rx="3" ry="2.5"/>',
  sliders:
    '<path d="M3 6h4m4 0h10M3 12h10m4 0h4M3 18h5m4 0h9"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>',
  controls: '<path d="M8 6h8q4 0 5 6l1 5q-1 5-6-1H8q-5 6-6 1l1-5q1-6 5-6ZM6 11h4M8 9v4m7-1h.1m2-2h.1"/>',
  screen: '<path d="M2 4h20v13H2zM8 21h8m-4-4v4"/>',
  speaker: '<path d="M3 9h4l6-5v16l-6-5H3zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute: '<path d="M3 9h4l6-5v16l-6-5H3zm13 0 6 6m0-6-6 6"/>',
  alert: '<path d="M2 20 12 3l10 17zM12 10v4m0 3v.1"/>',
};
function icon(key) {
  return (
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
    icons[key] +
    '</svg>'
  );
}
$$('i[data-icon]').forEach((e) => (e.outerHTML = icon(e.dataset.icon)));
