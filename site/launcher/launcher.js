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
const defaults = () => ({ steady: osReduce.matches, assist: true, story: false, saver: false, volume: 0.78, sens: 1 });
const localDefaults = () => ({ rotate: !osReduce.matches, seconds: 15, music: 0.4, fx: false, subtitles: true });
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
function readGame() {
  const saved = get(PREFS, null);
  if (typeof saved?.volume !== 'number') return defaults();
  return {
    steady: !!saved.steady,
    assist: saved.assist !== false,
    story: !!saved.story,
    saver: !!saved.saver,
    volume: clamp(saved.volume, 0, 1),
    sens: clamp(+saved.sens || 1, 0.25, 2),
  };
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
  const group = (a) =>
    Array.isArray(a) &&
    a.length &&
    a.every((t) => validId(t.id) && validArt(t.image)) &&
    new Set(a.map((t) => t.id)).size === a.length;
  return (
    f &&
    typeof f.revision === 'string' &&
    group(f.notes) &&
    group(f.features) &&
    group(f.stories) &&
    f.features.every(
      (t) =>
        f.stories.some((s) => s.id === t.article) &&
        Array.isArray(t.title) &&
        t.title.length === 2 &&
        typeof t.short === 'string',
    ) &&
    f.notes.every(
      (n) =>
        typeof n.category === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(n.date) &&
        Number.isFinite(Date.parse(n.date)) &&
        Array.isArray(n.sections) &&
        n.sections.every((s) => Array.isArray(s) && Array.isArray(s[1])),
    ) &&
    f.stories.every(
      (n) =>
        Array.isArray(n.sections) &&
        n.sections.every((s) => Array.isArray(s) && (!s[2] || validArt(s[2]))) &&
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
let newsPending = feed !== initialDispatch || get(LOCAL + '.revision', feed.revision) !== feed.revision,
  seen = new Set([].concat(get(READ, []))),
  selectedNote = feed.notes[0].id,
  category = 'All';
const tabs = $('#tabs'),
  spotlight = $('#spotlight');
const art = (t) => '<img src="art/' + t.image + '" alt="" draggable="false">';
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
  if (view === 'notes') {
    renderNotes();
    $('#note').scrollTop = 0;
    $('.current-note')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  if (view === 'archive') {
    renderArchive();
    $('#archive').scrollTop = 0;
  }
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
  $('#plates').innerHTML = feed.features
    .map(
      (s, i) =>
        '<img class="plate" data-id="' +
        s.id +
        '" src="art/' +
        s.image +
        '" alt="" fetchpriority="' +
        (i ? 'low' : 'high') +
        '">',
    )
    .join('');
  tabs.innerHTML = feed.features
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
        (s.media === 'film' ? icon('circleplay') : '') +
        '<span class="timer"></span></button>',
    )
    .join('');
  showSlide(slide);
  syncRotation();
}
function showSlide(idx, focus = false) {
  const total = feed.features.length;
  slide = ((idx % total) + total) % total;
  elapsed = 0;
  const s = feed.features[slide];
  $$('.plate').forEach((el, i) => el.classList.toggle('show', i === slide));
  $$('.tile').forEach((el, i) => {
    el.tabIndex = i === slide ? 0 : -1;
    el.setAttribute('aria-selected', i === slide);
    if (focus && i === slide) el.focus({ preventScroll: true });
  });
  spotlight.setAttribute('aria-labelledby', 'tab-' + s.id);
  $('#embers').classList.toggle('cool', s.id === 'return');
  const extra = {
    trailer: ['circleplay', 'Watch trailer'],
    music: ['music', 'Play theme'],
    controls: ['controls', 'Controls'],
    film: ['file', 'Behind the film'],
  }[s.media];
  spotlight.innerHTML =
    '<div class="feature"><div class="kicker">' +
    esc(s.tag) +
    '</div><h1>' +
    s.title.map(esc).join('<br>') +
    '</h1><p>' +
    esc(s.text) +
    '</p><div class="actions"><button class="action" id="primary">' +
    icon(s.media === 'film' ? 'circleplay' : s.id === 'brood' ? 'target' : 'file') +
    esc(s.action) +
    '</button>' +
    (extra ? '<button class="ghost" id="extra">' + icon(extra[0]) + extra[1] + '</button>' : '') +
    '</div></div>';
  $('#primary').onclick = () => (s.media === 'film' ? openFilm() : openStory(s.article));
  if (extra)
    $('#extra').onclick = () =>
      ({
        trailer: openFilm,
        music: () => {
          playTrack(1);
          openMusic();
        },
        controls: () => openSettings('controls'),
        film: () => openStory(s.article),
      })[s.media]();
  start = 0;
  runClock();
  $('#count').innerHTML = '<b>' + String(slide + 1).padStart(2, '0') + '</b> / ' + String(total).padStart(2, '0');
}
function syncRotation() {
  const auto = $('#auto');
  auto.title = playing ? 'Pause carousel' : 'Resume carousel';
  auto.setAttribute('aria-label', auto.title);
  auto.innerHTML = icon(playing ? 'pause' : 'play');
  runClock();
}
$('#auto').onclick = () => {
  playing = !playing;
  syncRotation();
};
$('#back').onclick = () => showSlide(slide - 1);
$('#next').onclick = () => showSlide(slide + 1);
tabs.onclick = (e) => {
  const b = e.target.closest('button');
  if (b) showSlide(+b.dataset.slide);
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
      !!e.target.closest('#tabs'),
    );
  }
  if (e.key === 'Escape' && view !== 'news') page('news');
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
function openStory(id) {
  const a = feed.stories.find((t) => t.id === id),
    d = $('#story');
  d.innerHTML =
    modalHead('story-title', a.title) +
    '<div class="scroll"><div class="still">' +
    art(a) +
    '</div><div class="article-body"><div class="kicker">' +
    esc(a.tag) +
    '</div><p class="lead">' +
    esc(a.lead) +
    '</p>' +
    a.sections
      .map(
        ([h, p, img]) =>
          '<h3>' +
          esc(h) +
          '</h3><p>' +
          esc(p) +
          '</p>' +
          (img ? '<img loading="lazy" alt="" src="art/' + img + '">' : ''),
      )
      .join('') +
    '<button class="action" id="related">' +
    icon('file') +
    'Related update</button></div></div>';
  $('#related').onclick = () => {
    d.close();
    readNote(a.related);
  };
  openPanel(d);
}
function readNote(id) {
  selectedNote = id;
  page('notes');
  $('#note').focus({ preventScroll: true });
}
function readKey(n) {
  return n.id + '@' + (n.version || n.date);
}
function badgeCount() {
  const unread = feed.notes.filter((n) => !seen.has(readKey(n))).length;
  $('#allread').disabled = unread === 0;
  $('[data-view="notes"]').classList.toggle('fresh', newsPending && unread > 0);
}
function renderNotes() {
  const n = feed.notes.find((x) => x.id === selectedNote) || feed.notes[0];
  selectedNote = n.id;
  seen.add(readKey(n));
  put(READ, [...seen]);
  put(LOCAL + '.revision', feed.revision);
  badgeCount();
  $('#note-list').innerHTML = feed.notes
    .map(
      (t) =>
        '<button data-note="' +
        t.id +
        '" ' +
        (t.id === n.id ? 'aria-current="true" class="current-note"' : '') +
        '><span class="meta">' +
        esc(t.category) +
        ' <time>' +
        dateFmt(t.date) +
        '</time></span><strong>' +
        esc(t.title) +
        '</strong>' +
        (seen.has(readKey(t)) ? '' : '<span class="unread" aria-label="Unread"></span>') +
        '</button>',
    )
    .join('');
  $('#note').innerHTML =
    '<div class="cover">' +
    art(n) +
    '<div><div class="kicker">' +
    esc(n.category) +
    ' · ' +
    dateFmt(n.date, true) +
    '</div><h2>' +
    esc(n.title) +
    '</h2></div></div><div class="article-body"><p class="lead">' +
    esc(n.lead) +
    '</p>' +
    n.sections
      .map(
        ([h, points]) =>
          '<h3>' + esc(h) + '</h3><ul>' + points.map((p) => '<li>' + esc(p) + '</li>').join('') + '</ul>',
      )
      .join('') +
    '<button class="action" id="prior">' +
    icon('archive') +
    'Browse archive</button></div>';
  $('#prior').onclick = () => page('archive');
}
$('#note-list').onclick = (e) => {
  const b = e.target.closest('[data-note]');
  if (b) readNote(b.dataset.note);
};
$('#allread').onclick = () => {
  feed.notes.forEach((n) => seen.add(readKey(n)));
  renderNotes();
  toast('All updates marked as read');
};
function renderArchive() {
  const cats = ['All', ...new Set(feed.notes.map((n) => n.category))];
  if (!cats.includes(category)) category = 'All';
  $('#categories').innerHTML = cats
    .map(
      (c) => '<button aria-pressed="' + (category === c) + '" data-category="' + esc(c) + '">' + esc(c) + '</button>',
    )
    .join('');
  renderResults();
}
function renderResults() {
  let q = $('#query').value.trim().toLowerCase().split(/\s+/);
  let matches = feed.notes.filter((n) => {
    const s = [n.title, n.category, n.date, dateFmt(n.date, true), n.lead, ...n.sections.flat(2)]
      .join(' ')
      .toLowerCase();
    return (category === 'All' || category === n.category) && q.every((w) => s.includes(w));
  });
  matches.sort((a, b) => b.date.localeCompare(a.date));
  if ($('#sort').value === 'asc') matches.reverse();
  $('#resultcount').textContent = matches.length + (matches.length === 1 ? ' update' : ' updates');
  let month = '';
  $('#results').innerHTML =
    matches
      .map((n) => {
        const key = n.date.slice(0, 7),
          stamp =
            month === key
              ? ''
              : '<h3>' +
                new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
                  new Date(n.date),
                ) +
                '</h3>';
        month = key;
        return (
          stamp +
          '<button class="result" data-note="' +
          n.id +
          '">' +
          art(n) +
          '<span><span class="meta">' +
          esc(n.category) +
          (seen.has(readKey(n)) ? '' : '<span class="unread" aria-label="Unread"></span>') +
          '</span><strong>' +
          esc(n.title) +
          '</strong><span class="excerpt">' +
          esc(n.lead) +
          '</span></span><time>' +
          dateFmt(n.date) +
          '</time>' +
          icon('file') +
          '</button>'
        );
      })
      .join('') ||
    '<div class="empty">No updates match these filters.<button id="clear" class="action">Clear filters</button></div>';
}
$('#query').oninput = renderResults;
$('#sort').onchange = renderResults;
$('#categories').onclick = (e) => {
  if (e.target.dataset.category) {
    category = e.target.dataset.category;
    $$('#categories button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.category === category));
    renderResults();
  }
};
$('#results').onclick = (e) => {
  const b = e.target.closest('[data-note]');
  if (b) readNote(b.dataset.note);
  if (e.target.id === 'clear') {
    $('#query').value = '';
    category = 'All';
    renderArchive();
    $('#query').focus();
  }
};
