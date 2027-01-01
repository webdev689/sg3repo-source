'use strict';
function openStory(id) {
  const a = feed.stories.find((t) => t.id === id),
    d = $('#story');
  if (!a) return;
  d.dataset.article = id;
  d.innerHTML =
    modalHead('story-title', a.title) +
    '<div class="scroll"><div class="still"></div><div class="article-body"><div id="guide-text"></div>' +
    '<div class="reading-actions"><button class="action" id="related">' +
    icon('file') +
    'Related update</button><button class="ghost" id="guide-controls" aria-haspopup="dialog">' +
    icon('controls') +
    'Controls</button></div></div></div>';
  $('#guide-controls').onclick = () => openSettings('controls');
  renderStory(a);
  openPanel(d);
  setRoute('guide/' + id);
  d.onclose = () => {
    if (!d.open && location.hash === '#guide/' + id)
      setRoute(view === 'notes' ? 'note/' + selectedNote : view === 'news' ? '' : view);
  };
}
// Feed updates replace the article in place, keeping the dialog, its controls and the reader's scroll position.
function renderStory(article) {
  const scroll = $('#story .scroll');
  const offset = scroll.scrollTop;
  $('#story-title').textContent = article.title;
  $('#story .still').innerHTML = art(article);
  $('#guide-text').innerHTML =
    '<div class="kicker">' +
    esc(article.tag) +
    '</div><p class="lead">' +
    esc(article.lead) +
    '</p>' +
    article.sections
      .map(
        ([h, p, img]) =>
          '<h3>' +
          esc(h) +
          '</h3><p>' +
          esc(p) +
          '</p>' +
          (img ? '<img loading="lazy" alt="" src="art/' + img + '">' : ''),
      )
      .join('');
  scroll.scrollTop = offset;
  $('#related').onclick = () => {
    $('#story').close();
    readNote(feed.notes.find((note) => note.guideId === article.id)?.id || article.related);
  };
}

function refreshReading() {
  const expired = view === 'notes' && !feed.notes.some((note) => note.id === selectedNote);
  if (expired) page('archive');
  if (view !== 'notes') selectedNote = feed.notes[0].id;
  if (view === 'notes') {
    const offset = $('#note').scrollTop;
    renderNotes();
    $('#note').scrollTop = offset;
  } else if (view === 'archive' && !expired) renderArchive();
  else if (view === 'guides') renderGuides();
  const dialog = $('#story');
  if (dialog.open) {
    const article = feed.stories.find((story) => story.id === dialog.dataset.article);
    if (!article) {
      dialog.close();
      page('guides');
      return toast('This guide is no longer available.');
    }
    renderStory(article);
    setRoute('guide/' + article.id);
  }
  toast(expired ? 'This update is no longer in the archive.' : 'Field guides and updates refreshed.');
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
  const guides = feed.stories.filter((story) => story.related === n.id || story.id === n.guideId);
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
    guides
      .map(
        (guide) =>
          '<button data-guide="' +
          guide.id +
          '" class="action" aria-haspopup="dialog">' +
          icon('book') +
          esc(guide.tag) +
          '</button>',
      )
      .join('') +
    (video
      ? '<button id="note-video" class="ghost" aria-haspopup="dialog">' + icon('circleplay') + watch + '</button>'
      : '') +
    '<button class="ghost" id="prior">' +
    icon('archive') +
    'Browse archive</button></div></div>';
  for (const button of $$('#note [data-guide]')) button.onclick = () => openStory(button.dataset.guide);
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

// All guides come from the same last-good feed used by the carousel and update notes.
const guideSearch = $('#guide-query');
function renderGuides() {
  const terms = guideSearch.value.trim().toLowerCase().split(/\s+/);
  const stories = feed.stories.filter((story) => {
    const text = [story.title, story.tag, story.lead, ...story.sections.flatMap(([heading, body]) => [heading, body])]
      .join(' ')
      .toLowerCase();
    return terms.every((word) => text.includes(word));
  });
  $('#guide-count').textContent = stories.length === 1 ? '1 guide' : stories.length + ' guides';
  const list = $('#guide-list');
  const focused = document.activeElement.dataset.guide;
  list.innerHTML =
    stories
      .map(
        (story) =>
          '<button class="guide-card" aria-haspopup="dialog" data-guide="' +
          story.id +
          '">' +
          art(story, 'loading="lazy"') +
          '<span class="guide-caption"><span class="meta">' +
          esc(story.tag) +
          '</span><strong>' +
          esc(story.title) +
          '</strong></span>' +
          icon('right') +
          '</button>',
      )
      .join('') ||
    '<div class="empty">No matching guides.<button id="clear-guides" class="action">Clear search</button></div>';
  if (focused && validId(focused))
    (list.querySelector('[data-guide="' + focused + '"]') || guideSearch).focus({ preventScroll: true });
}
guideSearch.oninput = renderGuides;
$('#guide-list').onclick = (event) => {
  const card = event.target.closest('[data-guide]');
  if (card) openStory(card.dataset.guide);
  if (event.target.id === 'clear-guides') {
    guideSearch.value = '';
    renderGuides();
    guideSearch.focus();
  }
};

// Keep the address shareable without filling browser history with each carousel or archive click.
function setRoute(path) {
  const hash = path ? '#' + path : '';
  if (location.hash !== hash) history.replaceState(null, '', location.pathname + location.search + hash);
}
function openRoute(waitForFeed = false) {
  const hash = location.hash;
  const match = /^#(guide|note)\/([a-z0-9-]+)$/.exec(hash);
  // A link from the site may already point at a newer deployment than the startup copy.
  if (match && waitForFeed) {
    const entries = match[1] === 'guide' ? feed.stories : feed.notes;
    if (!entries.some((entry) => entry.id === match[2])) return false;
  }
  if ($('#story').open) $('#story').close();
  if (hash === '#archive' || hash === '#guides') page(hash.slice(1));
  else if (match?.[1] === 'guide') {
    const id = match[2];
    guideSearch.value = '';
    page('guides');
    const card = $('#guide-list [data-guide="' + id + '"]');
    if (!card) return toast('This guide is no longer available.');
    card.focus();
    openStory(id);
  } else if (match?.[1] === 'note') {
    const id = match[2];
    if (feed.notes.some((note) => note.id === id)) readNote(id);
    else {
      page('archive');
      toast('This update is no longer in the archive.');
    }
  } else if (view !== 'news') page('news');
}
window.addEventListener('hashchange', () => openRoute());
