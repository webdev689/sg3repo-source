'use strict';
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
    '<div class="reading-actions"><button class="action" id="related">' +
    icon('file') +
    'Related update</button><button class="ghost" id="guide-controls" aria-haspopup="dialog">' +
    icon('controls') +
    'Controls</button></div></div></div>';
  $('#guide-controls').onclick = () => openSettings('controls');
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
$('#latest').onclick = () => readNote(feed.notes[0].id);
function badgeCount() {
  const unread = feed.notes.filter((n) => !seen.has(readKey(n))).length;
  $('#allread').disabled = unread === 0;
  const badge = $('#unread-total');
  badge.hidden = !unread;
  badge.textContent = unread;
  badge.setAttribute('aria-label', unread + ' unread');
  const latest = feed.notes[0];
  $('#latest').innerHTML =
    '<span>' +
    (seen.has(readKey(latest)) ? 'Latest update' : 'New update') +
    ' · ' +
    dateFmt(latest.date) +
    '</span><strong>' +
    esc(latest.title) +
    '</strong>' +
    icon('right');
}
function renderNotes() {
  const n = feed.notes.find((x) => x.id === selectedNote) || feed.notes[0];
  selectedNote = n.id;
  seen.add(readKey(n));
  for (const key of [].concat(get(READ, []))) seen.add(key);
  put(READ, [...seen]);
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
  const guide = feed.stories.find((story) => story.related === n.id);
  const video = filmOf(n);
  const chapter = video?.chapters?.find(([, title]) => title === n.chapter);
  const watch = video?.spoilers ? 'Watch with spoilers' : chapter ? 'Watch chapter' : 'Watch video';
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
    '<div class="reading-actions">' +
    (guide
      ? '<button id="note-guide" class="action" aria-haspopup="dialog">' + icon('book') + esc(guide.tag) + '</button>'
      : '') +
    (video
      ? '<button id="note-video" class="ghost" aria-haspopup="dialog">' + icon('circleplay') + watch + '</button>'
      : '') +
    '<button class="ghost" id="prior">' +
    icon('archive') +
    'Browse archive</button></div></div>';
  if (guide) $('#note-guide').onclick = () => openStory(guide.id);
  if (video) $('#note-video').onclick = () => openFilm(video, chapter?.[0]);
  $('#prior').onclick = () => {
    page('archive');
    ($('#results [data-note="' + selectedNote + '"]') || $('#query')).focus();
  };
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
    if ($('#unread-only').getAttribute('aria-pressed') === 'true' && seen.has(readKey(n))) return false;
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
          art(n, 'loading="lazy"') +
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
$('#unread-only').onclick = (e) => {
  const b = e.currentTarget;
  b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true');
  renderResults();
};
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
    $('#unread-only').setAttribute('aria-pressed', 'false');
    category = 'All';
    renderArchive();
    $('#query').focus();
  }
};
