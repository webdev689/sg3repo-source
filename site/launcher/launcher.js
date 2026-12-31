'use strict';
const esc = (v) =>
  String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const get = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
function put(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
const PREFS = 'stargrim.hollow-orbit.3.mix',
  LOCAL = 'stargrim.launcher.v1',
  READ = LOCAL + '.read',
  CACHE = LOCAL + '.feed';
const osReduce = matchMedia('(prefers-reduced-motion: reduce)');
// Keep the game's optional preferences at their effective values, including on older saves.
const fieldLayouts = {
  standard: { melee: 'V', blade: '3', utility: 'F', fuse: 'B' },
  close: { melee: 'F', blade: '3', utility: '4', fuse: 'V' },
  classic: { melee: 'B', blade: 'Z', utility: 'F', fuse: 'V' },
};
const fieldChoices = {
  keyPreset: { standard: 'Standard', close: 'Close quarters', classic: 'Classic' },
  ordnanceMode: { toggle: 'Toggle', hold: 'Hold' },
};
// This static reference follows platform/keyBindings.ts. Only the game edits individual keys.
const fieldDefaults = {
  forward: 'W',
  left: 'A',
  back: 'S',
  right: 'D',
  sprint: 'Shift',
  jump: 'Space',
  crouch: 'C',
  lookUp: '↑',
  lookLeft: '←',
  lookDown: '↓',
  lookRight: '→',
  interact: 'E',
  fire: 'J',
  aim: 'K',
  reload: 'R',
  switch: 'X',
  primary: '1',
  secondary: '2',
  grenade: 'G',
  orbitals: 'Q',
  orders: 'T',
  codex: 'M',
  inventory: 'I',
};
const fieldLabels = new Set(['Space', 'Shift', ..."ABCDEFGIJKLMNOQRSTVWXZ0123456789-=[];',.`\\↑←↓→"]);
function launcherKeys({ keyPreset, customKeys }) {
  const base = { ...fieldDefaults, ...fieldLayouts[keyPreset] };
  const saved = customKeys?.[keyPreset];
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return base;
  const keys = { ...base };
  for (const id of Object.keys(base)) {
    if (!Object.hasOwn(saved, id)) continue;
    const key = saved[id];
    if (!fieldLabels.has(key) || ((id === 'orbitals' || id === 'orders') && /[0-9]/.test(key))) return base;
    keys[id] = key;
  }
  return new Set(Object.values(keys)).size === Object.keys(keys).length ? keys : base;
}
const defaults = () => ({
  keyPreset: 'standard',
  ordnanceMode: 'toggle',
  volume: 0.78,
  music: 1,
  speech: 1,
  effects: 1,
  ambience: 1,
  sens: 1,
  adsSens: 1,
  padSens: 1,
  invertY: false,
  assist: true,
  story: false,
  hitMarkers: true,
  damageNumbers: true,
  saver: false,
  blood: true,
  damageFlash: 1,
  shake: 1,
  steady: osReduce.matches,
  largeCaptions: false,
});
const localDefaults = () => ({ rotate: !osReduce.matches, seconds: 15, music: 0.4, fx: false, subtitles: true });
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
const sensitivity = (key) => ['sens', 'adsSens', 'padSens'].includes(key);
function readGame() {
  const saved = get(PREFS, null);
  const prefs = defaults();
  if (typeof saved?.volume !== 'number') return prefs;
  for (const key of Object.keys(prefs)) {
    const value = saved[key];
    if (Object.hasOwn(fieldChoices, key)) {
      if (typeof value === 'string' && Object.hasOwn(fieldChoices[key], value)) prefs[key] = value;
    } else if (typeof prefs[key] === 'boolean') {
      if (typeof value === 'boolean') prefs[key] = value;
    } else if (key === 'sens') prefs[key] = clamp(Number(value) || 1, 0.25, 2);
    else if (typeof value === 'number') prefs[key] = sensitivity(key) ? clamp(value, 0.25, 2) : clamp(value, 0, 1);
  }
  // Read the map without taking ownership of it. A fresh save in another game tab must win.
  if (saved.customKeys) prefs.customKeys = saved.customKeys;
  if (typeof saved.steady !== 'boolean') prefs.steady = false;
  return prefs;
}
function readLocal() {
  const p = { ...localDefaults(), ...get(LOCAL, {}) };
  if (![8, 15, 25, 40].includes(p.seconds)) p.seconds = 15;
  p.music = Number.isFinite(p.music) ? clamp(p.music, 0, 1) : 0.4;
  return p;
}
let game = readGame(),
  local = readLocal();
const sameHost = location.origin === new URL($('#launch').href).origin;
const modalHead = (id, title) =>
  '<div class="modal-head"><h2 id="' +
  id +
  '">' +
  esc(title) +
  '</h2><button class="icon close" data-close aria-label="Close">' +
  icon('x') +
  '</button></div>';
let noticeTimer;
function toast(msg) {
  const el = $('.toast');
  ($('dialog[open]') || document.body).append(el);
  el.hidden = false;
  delete el.dataset.offline;
  el.textContent = msg;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (el.hidden = true), 3500);
}
function openPanel(node) {
  node.showModal();
  runClock();
  node.scrollTop = 0;
  node.querySelector('.close')?.focus({ preventScroll: true });
}
$$('dialog').forEach((d) => {
  d.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-close]')) d.close();
  });
  let outside = false;
  const out = (e) => {
    const b = d.getBoundingClientRect();
    return e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom;
  };
  d.addEventListener('pointerdown', (e) => (outside = e.target === d && out(e)));
  d.addEventListener('pointerup', (e) => {
    if (outside && out(e)) d.close();
    outside = false;
  });
  d.addEventListener('close', () => {
    runClock();
    const msg = $('.toast', d);
    if (msg) {
      msg.hidden = true;
      document.body.append(msg);
    }
  });
});
const validId = (v) => typeof v === 'string' && /^[a-z0-9-]+$/.test(v);
const validArt = (v) => typeof v === 'string' && /^[a-z0-9-]+\.(jpg|png|webp)$/i.test(v);
function validFeed(f) {
  if (!Array.isArray(f?.features) || f.features.length !== 4) return false;
  const features = f.leadFeature === undefined ? f.features : [f.leadFeature, ...f.features];
  const isText = (s) => typeof s === 'string' && s.trim().length > 0;
  const group = (a) =>
    Array.isArray(a) &&
    a.length &&
    a.every((t) => t && validId(t.id) && validArt(t.image)) &&
    new Set(a.map((t) => t.id)).size === a.length;
  return (
    /^\d{4}-\d\d-\d\d\.\d+$/.test(f.revision) &&
    group(f.notes) &&
    group(features) &&
    (f.leadFeature === undefined || f.leadFeature.media === 'film') &&
    group(f.stories) &&
    features.every(
      (t) =>
        f.stories.some((s) => s.id === t.article) &&
        Array.isArray(t.title) &&
        t.title.length === 2 &&
        [...t.title, t.short, t.tag, t.text, t.action].every(isText) &&
        (t.guideFirst === undefined || (typeof t.guideFirst === 'boolean' && isText(t.guide))) &&
        ['film', 'trailer', 'controls', 'music'].includes(t.media),
    ) &&
    f.notes.every(
      (n) =>
        [n.title, n.category, n.lead].every(isText) &&
        (n.guideId === undefined || f.stories.some((story) => story.id === n.guideId)) &&
        /^\d{4}-\d{2}-\d{2}$/.test(n.date) &&
        Number.isFinite(Date.parse(n.date)) &&
        Array.isArray(n.sections) &&
        n.sections.every((s) => Array.isArray(s) && isText(s[0]) && Array.isArray(s[1]) && s[1].every(isText)),
    ) &&
    f.stories.every(
      (n) =>
        [n.title, n.tag, n.lead].every(isText) &&
        Array.isArray(n.sections) &&
        n.sections.every((s) => Array.isArray(s) && isText(s[0]) && isText(s[1]) && (!s[2] || validArt(s[2]))) &&
        f.notes.some((t) => t.id === n.related),
    )
  );
}
let feed = initialDispatch,
  cached = get(CACHE, null);
if (validFeed(cached) && cached.revision > feed.revision) feed = cached;
let view = 'news',
  slide = 0,
  playing = local.rotate && !game.steady,
  elapsed = 0,
  start = 0,
  alarm = 0,
  hovered = false,
  focusHold = false;
let seen = new Set([].concat(get(READ, []))),
  selectedNote = feed.notes[0].id,
  category = 'All';
const tabs = $('#tabs'),
  spotlight = $('#spotlight');
// Current stills are shared with the website. Fall back to the verified launcher kit if one is missing.
const trailer = '/film/hold-the-signal';
const signal = {
  id: 'signal',
  title: 'Hold the Signal',
  kind: 'Game trailer',
  src: trailer + '.mp4',
  poster: trailer + '.jpg',
  captions: trailer + '.vtt',
  seconds: 60,
};
// dispatch.json may refresh separately. It selects a known film by ID only.
const library = [...(window.stargrimFilms || []).filter((item) => item.src !== signal.src), signal];
function filmOf(story) {
  return library.find((item) => item.id === (story.film || story.id));
}
// The kit and older launchers read four stories. Add the lead film only for display,
// including when a newer cached copy of the notes predates the leadFeature field.
function featuresOf(data) {
  const lead = data.leadFeature ?? initialDispatch.leadFeature;
  const clip = lead && filmOf(lead);
  if (!clip) return data.features;
  const rest = data.features.filter((item) => item.id !== lead.id && filmOf(item) !== clip);
  return [lead, ...rest];
}
function clock(v) {
  return Number.isFinite(v) ? Math.floor(v / 60) + ':' + String(Math.floor(v % 60)).padStart(2, '0') : '0:00';
}
function imageSource(item) {
  if (item.guideId) item = feed.stories.find((story) => story.id === item.guideId) || item;
  if (item.still === 'panther') return '/images/panther.jpg';
  if (['front', 'support', 'crew', 'defense', 'crimson'].includes(item.still)) return '/film/' + item.still + '-r1.jpg';
  const clip = filmOf(item);
  if (clip) return (item.media === 'film' && clip.wide) || clip.poster;
  if (item.still === 'hold-the-signal') return trailer + '.jpg';
  if (['recruit', 'ember', 'contact', 'rescue', 'orbit', 'clash', 'ring'].includes(item.still))
    return '/film/' + item.still + '.jpg';
  return 'art/' + item.image;
}
function art(item, attributes = '') {
  return (
    '<img src="' +
    esc(imageSource(item)) +
    '" data-fallback="art/' +
    item.image +
    '" alt="" draggable="false" ' +
    attributes +
    '>'
  );
}
document.addEventListener(
  'error',
  (event) => {
    const img = event.target;
    if (img instanceof HTMLImageElement && img.dataset.fallback && img.getAttribute('src') !== img.dataset.fallback)
      img.src = img.dataset.fallback;
  },
  true,
);
const dateFmt = (d, full = false) =>
  new Intl.DateTimeFormat('en-US', {
    month: full ? 'long' : 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(d + 'T12:00Z'));
function page(name) {
  view = name;
  $$('.pane').forEach((p) => (p.hidden = p.id !== name));
  $$('[data-view]').forEach((b) => {
    if (b.dataset.view === name) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  if (view === 'guides') {
    renderGuides();
    $('#guides').scrollTop = 0;
  }
  if (view === 'notes') {
    renderNotes();
    $('#note').scrollTop = 0;
    $('.current-note')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  if (view === 'archive') {
    renderArchive();
    $('#archive').scrollTop = 0;
  }
  setRoute(view === 'notes' ? 'note/' + selectedNote : view === 'news' ? '' : view);
  runClock();
}
$$('[data-view]').forEach((b) => (b.onclick = () => page(b.dataset.view)));
$('#brand').onclick = () => {
  page('news');
  showSlide(0);
};
function renderFeatures() {
  hovered = false;
  focusHold = false;
  const features = featuresOf(feed);
  $('#plates').innerHTML = features
    .map((s, i) =>
      art(s, 'class="plate" data-id="' + s.id + '" fetchpriority="' + (i === slide ? 'high' : 'low') + '"'),
    )
    .join('');
  tabs.innerHTML = features
    .map(
      (s, i) =>
        '<button role="tab" aria-controls="spotlight" id="tab-' +
        s.id +
        '" class="tile" aria-label="' +
        esc(s.short) +
        '" data-slide="' +
        i +
        '">' +
        art(s) +
        '<b>' +
        esc(s.short) +
        '</b>' +
        (s.guideFirst ? icon('book') : s.media === 'film' && filmOf(s) ? icon('circleplay') : '') +
        '<span class="timer"></span></button>',
    )
    .join('');
  showSlide(slide);
  syncRotation();
}
function showSlide(idx, focus = false) {
  const features = featuresOf(feed);
  const total = features.length;
  slide = ((idx % total) + total) % total;
  elapsed = 0;
  const s = features[slide];
  $$('.plate').forEach((el, i) => el.classList.toggle('show', i === slide));
  $$('.tile').forEach((el, i) => {
    el.tabIndex = i === slide ? 0 : -1;
    el.setAttribute('aria-selected', i === slide);
    if (focus && i === slide) el.focus({ preventScroll: true });
  });
  spotlight.setAttribute('aria-labelledby', 'tab-' + s.id);
  const filmEntry = s.media === 'film' && filmOf(s);
  const guideFirst = s.guideFirst && s.media === 'film';
  const media = !filmEntry && s.media === 'film' ? 'controls' : s.media;
  spotlight.dataset.media = media;
  $('#news').dataset.story = s.id;
  $('#embers').classList.toggle('cool', ['return', 'ice', 'harbor'].includes(s.id));
  const read = () => openStory(s.article);
  const guide = [icon('book'), s.guide || 'Read guide', read];
  const watch = [icon('circleplay'), filmEntry?.spoilers ? 'Film · Spoilers' : s.action, () => openFilm(filmEntry)];
  const article = [icon(s.id === 'front' ? 'target' : 'file'), media === s.media ? s.action : guide[1], read];
  const primary = !filmEntry ? article : guideFirst ? guide : watch;
  const extra = {
    trailer: [icon('circleplay'), 'Watch trailer', () => openFilm(signal)],
    music: [
      icon('music'),
      'Play theme',
      () => {
        playTrack(1);
        openMusic();
      },
    ],
    controls: [icon('controls'), 'Controls', () => openSettings('controls')],
    film: guideFirst ? watch : guide,
  }[media];
  const button = (id, style, [symbol, label]) =>
    '<button class="' + style + '" id="' + id + '" aria-haspopup="dialog">' + symbol + esc(label) + '</button>';
  spotlight.innerHTML =
    '<div class="feature"><div class="kicker">' +
    esc(guideFirst ? s.tag.split(' · ')[0] : filmEntry ? filmEntry.kind : s.tag) +
    (filmEntry && !guideFirst
      ? '<time datetime="PT' + Math.round(filmEntry.seconds) + 'S">' + clock(Math.round(filmEntry.seconds)) + '</time>'
      : '') +
    '</div><h1>' +
    esc(s.title[0]) +
    '<br><span>' +
    esc(s.title[1]) +
    '</span></h1><p>' +
    esc(s.text) +
    '</p><div class="actions">' +
    button('primary', 'action', primary) +
    button('extra', 'ghost', extra) +
    '</div></div>';
  $('#primary').onclick = primary[2];
  $('#extra').onclick = extra[2];
  start = 0;
  runClock();
  $('#count').innerHTML = '<b>' + String(slide + 1).padStart(2, '0') + '</b> / ' + String(total).padStart(2, '0');
}
function syncRotation() {
  const auto = $('#auto');
  spotlight.setAttribute('aria-live', playing ? 'off' : 'polite');
  auto.title = game.steady ? 'Reduced motion is on' : playing ? 'Pause carousel' : 'Resume carousel';
  auto.disabled = game.steady;
  auto.setAttribute('aria-label', auto.title);
  auto.innerHTML = icon(playing ? 'pause' : 'play');
  runClock();
}
$('#auto').onclick = () => {
  playing = !playing;
  local.rotate = playing;
  put(LOCAL, local);
  syncRotation();
};
$('#back').onclick = () => showSlide(slide - 1);
$('#next').onclick = () => showSlide(slide + 1);
tabs.onclick = (e) => {
  const b = e.target.closest('button');
  if (b && +b.dataset.slide !== slide) showSlide(+b.dataset.slide);
};
for (const area of [spotlight, tabs]) {
  area.onpointerenter = (e) => {
    if (e.pointerType === 'mouse' && (area === tabs || e.target.closest('.actions'))) {
      hovered = true;
      runClock();
    }
  };
  area.onpointerleave = () => {
    hovered = false;
    runClock();
  };
  area.onfocusin = (e) => {
    focusHold = e.target.matches(':focus-visible');
    runClock();
  };
  area.onfocusout = () => {
    focusHold = false;
    runClock();
  };
}
spotlight.onpointerout = (e) => {
  if (!e.relatedTarget?.closest?.('.actions')) {
    hovered = false;
    runClock();
  }
};
spotlight.onpointerover = (e) => {
  if (e.pointerType === 'mouse') {
    hovered = !!e.target.closest('.actions');
    runClock();
  }
};
let gesture = null;
$('#news').addEventListener(
  'touchstart',
  (e) => {
    gesture = e.touches.length === 1 ? e.touches[0] : null;
    runClock();
  },
  { passive: true },
);
$('#news').addEventListener(
  'touchend',
  (e) => {
    if (!gesture) return;
    const t = e.changedTouches[0],
      dx = t.clientX - gesture.clientX,
      dy = t.clientY - gesture.clientY;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.6) showSlide(slide + (dx < 0 ? 1 : -1));
    gesture = null;
    runClock();
  },
  { passive: true },
);
document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || $('dialog[open]') || e.target.matches('input,select'))
    return;
  if (view === 'news' && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
    e.preventDefault();
    showSlide(
      e.key === 'Home' ? 0 : e.key === 'End' ? -1 : slide + (e.key === 'ArrowLeft' ? -1 : 1),
      !!e.target.closest('#tabs, #spotlight'),
    );
  }
  if (e.key === 'Escape' && view !== 'news') {
    page('news');
    $('[data-view="news"]').focus();
  }
});
// One elapsed-time clock powers the timer and slides, even on low frame rates.
// Each interruption banks the active time, never time spent in a background tab.
let meter;
function runClock() {
  clearTimeout(alarm);
  if (start) elapsed += performance.now() - start;
  start = 0;
  const bar = $('.tile[aria-selected=true] .timer');
  if (!bar) return;
  const duration = local.seconds * 1000;
  const hold = !playing || hovered || focusHold || gesture || document.hidden || view !== 'news' || $('dialog[open]');
  if (meter) meter.cancel();
  const fraction = clamp(elapsed / duration, 0, 1);
  bar.style.transform = 'scaleX(' + (playing ? fraction : 1) + ')';
  document.body.classList.toggle('still-scene', !!hold);
  if (hold) return;
  const left = Math.max(1, duration - elapsed);
  start = performance.now();
  if (bar.animate && !game.steady && !osReduce.matches) {
    meter = bar.animate([{ transform: 'scaleX(' + fraction + ')' }, { transform: 'scaleX(1)' }], {
      duration: left,
      easing: 'linear',
      fill: 'forwards',
    });
  }
  alarm = setTimeout(() => showSlide(slide + 1), left);
}
document.addEventListener('visibilitychange', () => {
  hovered = false;
  gesture = null;
  runClock();
});
const motes = $('#embers');
for (let i = 0; i < 30; i++) {
  const spark = document.createElement('i');
  spark.style.left = Math.random() * 98 + '%';
  spark.style.top = 25 + Math.random() * 87 + '%';
  spark.style.animationDuration = 5 + Math.random() * 9 + 's';
  spark.style.animationDelay = -(Math.random() * 15) + 's';
  motes.append(spark);
}
function applyMotion() {
  document.body.classList.toggle('steady', game.steady);
}
