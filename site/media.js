'use strict';
// Soundtrack and film share a transport policy. A film temporarily owns audio.
const ost = $('#ost'),
  music = $('#music'),
  viewer = $('#viewer');
const tracks = [
  ['The Fifth Light', 'Opening film', 'fifth-light', '2:53'],
  ['The First Lights', 'Homecoming', 'first-lights', '0:57'],
  ['In the Shadow of Sol', 'Sol Court', 'sol', '1:36'],
  ['Hold the Signal', 'Trailer score', 'hold-the-signal', '1:00'],
];
let track = 0,
  resume = false;
function setTrack(i) {
  track = i;
  ost.src = 'sound/' + tracks[i][2] + '.mp3';
  $('.tune strong').textContent = $('#musicHeading').textContent = tracks[i][0];
  $('#seek').value = 0;
  $('#time').textContent = '0:00';
  playing();
}
function playing() {
  const running = !ost.paused;
  document.body.classList.toggle('playing', running);
  $$('.soundtrack, .soundSwitch').forEach((b) => {
    const toggle = b.classList.contains('soundSwitch');
    b.innerHTML = icon(toggle ? (running ? 'sound' : 'muted') : running ? 'pause' : 'play');
    b.title = (running ? 'Pause ' : 'Play ') + tracks[track][0];
    b.setAttribute('aria-label', b.title);
    if (toggle) b.setAttribute('aria-pressed', String(running));
  });
  $$('.track').forEach((btn, i) => {
    btn.classList.toggle('active', i === track);
    btn.querySelector('use').setAttribute('href', running && i === track ? '#pause' : '#play');
    btn.setAttribute('aria-label', (running && i === track ? 'Pause ' : 'Play ') + tracks[i][0]);
  });
}
async function listen() {
  if (!ost.src) setTrack(track);
  try {
    if (ost.volume === 0) {
      ost.volume = 0.55;
      $('#volume').value = 55;
    }
    await ost.play();
  } catch (e) {
    if (e.name !== 'AbortError') notify('Audio could not start. Press play to try again.');
  }
}
const toggleMusic = () => (ost.paused ? listen() : ost.pause());
$('.wave').innerHTML = [
  8, 18, 10, 24, 34, 13, 24, 9, 15, 19, 29, 38, 15, 24, 14, 18, 9, 31, 12, 28, 39, 19, 24, 12, 9, 21, 10, 5,
]
  .map((h, i) => '<i style="height:' + h + 'px;animation-delay:-' + ((i * 317) % 969) + 'ms"></i>')
  .join('');
$$('.soundtrack,.soundSwitch').forEach((b) => (b.onclick = toggleMusic));
$$('[data-album]').forEach((b) => (b.onclick = () => music.showModal()));
$('#tracklist').innerHTML = tracks
  .map(
    ([name, source, , duration]) =>
      '<button class="track">' +
      icon('play') +
      '<span><strong>' +
      name +
      '</strong><small>' +
      source +
      '</small></span><span class="micro">' +
      duration +
      '</span></button>',
  )
  .join('');
$$('.track').forEach(
  (btn, i) =>
    (btn.onclick = () => {
      if (track === i) toggleMusic();
      else {
        setTrack(i);
        listen();
      }
    }),
);
ost.volume = 0.55;
playing();
$('#volume').oninput = (e) => (ost.volume = e.target.value / 100);
ost.onplay = ost.onpause = playing;
ost.onended = () => {
  setTrack((track + 1) % tracks.length);
  listen();
};
$('#seek').oninput = (e) => {
  if (isFinite(ost.duration)) ost.currentTime = (ost.duration * e.target.value) / 1000;
  else e.target.value = 0;
};
ost.ontimeupdate = () => {
  const t = ost.currentTime;
  $('#seek').value = ost.duration ? (t / ost.duration) * 1000 : 0;
  $('#seek').setAttribute(
    'aria-valuetext',
    Math.floor(t / 60) + ' minutes ' + Math.floor(t % 60) + ' seconds of ' + tracks[track][3],
  );
  $('#time').textContent = Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
};

// Gallery and full-screen player
const categories = ['Game tour', 'Hold the Signal', 'Cinematics', 'Key art', 'Archive'];
// Keep legacy clips separate from this film and the new development stills.
const oldClips = ['corridor', 'map', 'panther', 'beacon', 'extract'].map((key, i) => {
  const id = key + 'Clip';
  assets[id] = [
    assets[key][0],
    'Early build',
    'film/' + key + '.mp4',
    assets[key][2],
    ['0:04', '0:04', '0:06', '0:03', '0:06'][i],
  ];
  return id;
});
const collections = [
  [...missions.map((node) => node.dataset.img), ...rifles],
  [...scenes.slice(0, -1).map(([, , key]) => key), 'signal'],
  ...['Cinematic', 'Key art'].map((category) => Object.keys(assets).filter((k) => assets[k][1] === category)),
  [...oldClips, ...Object.keys(assets).filter((k) => assets[k][1] === 'Early build' && !assets[k][4])],
];
let selected = 0,
  all = false,
  list = [],
  slide = 0;
const more = $('#more');
function showTiles() {
  const keys = collections[selected],
    holder = $('#gallery');
  holder.innerHTML = keys
    .slice(0, all ? keys.length : 6)
    .map((k) => {
      const [name, type, file, poster, time] = assets[k];
      return (
        '<button class="item"><span class="shot"><img loading="lazy" src="' +
        (poster || file) +
        '" alt="">' +
        (time
          ? '<span class="round">' + icon('play') + '</span>'
          : '<span class="expand">' + icon('expand') + '</span>') +
        '</span><span class="title">' +
        name +
        '</span><span class="micro">' +
        (time ? type + ' · ' + time : type) +
        '</span></button>'
      );
    })
    .join('');
  [...holder.children].forEach((btn, i) => (btn.onclick = () => display(keys, i)));
  more.hidden = keys.length <= 6;
  more.textContent = all ? 'Show less' : 'Show all ' + keys.length + ' items';
}
more.onclick = () => {
  all = !all;
  showTiles();
  if (!all) $('#mediaTabs').scrollIntoView({ block: 'start' });
};
options('#mediaTabs', categories, (i) => {
  selected = i;
  all = false;
  showTiles();
});
function endFilm() {
  const film = $('#screen video');
  viewer.classList.remove('cinema');
  $('#filmBar').hidden = $('#replay').hidden = $('#copyFilm').hidden = $('#filmLink').hidden = true;
  $('#copyFilm').onclick = null;
  $('#sceneTrack').replaceChildren();
  if (film) {
    film.ontimeupdate = film.onseeked = film.onended = film.onerror = null;
    film.pause();
    film.removeAttribute('src');
    film.load();
    $('#replay').onclick = null;
    if (resume) {
      resume = false;
      listen();
    }
  }
  $('#screen').replaceChildren();
}
viewer.addEventListener('close', () => {
  if (viewer.open) return;
  endFilm();
  if (location.hash.startsWith('#watch/')) history.replaceState(null, '', location.pathname + location.search);
});
function display(keys, i, startAt = 0, autoplay = true) {
  endFilm();
  list = keys;
  slide = (i + keys.length) % keys.length;
  const [name, type, file, poster, time] = assets[keys[slide]];
  $('#viewTitle').textContent = name;
  $('#viewType').textContent = type + (time ? ' · ' + time : '');
  $('#saveMedia').href = file;
  $('#saveMedia').download = name.replace(/^Stargrim /, 'Stargrim-').replace(/ /g, '-') + '.' + file.split('.').pop();
  $('.paging').hidden = keys.length < 2;
  $('#count').textContent = slide + 1 + ' / ' + keys.length;
  if (!viewer.open) viewer.showModal();
  viewer.scrollTop = 0;
  const entry = filmTable.get(keys[slide]);
  if (time && !entry && keys[slide] !== 'trailer') {
    const clip = document.createElement('video');
    clip.controls = clip.playsInline = clip.muted = true;
    clip.poster = poster;
    clip.src = file;
    clip.setAttribute('aria-label', name + ' · silent clip from an early build');
    $('#screen').append(clip);
    clip.play().catch((e) => {
      if (clip.isConnected && e.name !== 'AbortError') notify('Press play or save this clip to watch it.');
    });
  } else if (time) {
    viewer.classList.add('cinema');
    $('#filmBar').hidden = false;
    $('#saveMedia').download = 'Stargrim-' + name.replaceAll(' ', '-') + '.mp4';
    $('#copyFilm').hidden = false;
    $('#replay').hidden = false;
    resume = !ost.paused;
    ost.pause();
    const film = document.createElement('video');
    film.controls = true;
    film.playsInline = true;
    film.preload = autoplay ? 'metadata' : 'none';
    film.src = file;
    $('#copyFilm').onclick = async () => {
      const link = new URL('https://stargrim.com/');
      link.hash =
        'watch/' + keys[slide] + '/' + Math.min(Math.floor(film.currentTime), Math.ceil(entry?.seconds || 60) - 1);
      try {
        await navigator.clipboard.writeText(link.href);
        if (film.isConnected) notify('Film link copied.');
      } catch {
        if (!film.isConnected) return;
        const fallback = $('#filmLink');
        fallback.value = link.href;
        fallback.hidden = false;
        fallback.select();
      }
    };
    film.poster = poster;
    film.setAttribute('aria-label', name);
    const captions = document.createElement('track');
    captions.kind = 'captions';
    captions.src = entry?.captions || file.replace(/\.mp4$/, '.vtt');
    captions.label = 'English';
    captions.srclang = 'en';
    film.append(captions);
    $('#screen').append(film);
    const track = $('#sceneTrack');
    const marks = entry?.chapters || scenes;
    const playAt = (t) => {
      if (!film.isConnected) return;
      if (t !== undefined) film.currentTime = t;
      film.play().catch((e) => {
        if (e.name !== 'AbortError' && film.isConnected && !film.error) notify('Press play to start the film.');
      });
    };
    for (const [t, label] of marks) {
      const b = document.createElement('button');
      b.innerHTML = '<small>' + stamp(t) + '</small><span>' + label + '</span>';
      b.setAttribute('aria-label', 'Play from ' + label + ' at ' + Math.floor(t) + ' seconds');
      b.onclick = () => playAt(t);
      track.append(b);
    }
    function progress() {
      const t = film.currentTime;
      [...track.children].forEach((b, i) => {
        const start = marks[i][0],
          end = marks[i + 1]?.[0] ?? (film.duration || entry?.seconds || 60);
        b.style.setProperty('--watched', Math.min(1, Math.max(0, (t - start) / (end - start))));
        if (t >= start && t < end) b.setAttribute('aria-current', 'true');
        else b.removeAttribute('aria-current');
      });
    }
    film.ontimeupdate = film.onseeked = film.onended = progress;
    film.onerror = () => notify('Playback failed. Use Save file to watch the film.');
    $('#replay').onclick = () => playAt(0);
    if (startAt) film.currentTime = startAt;
    progress();
    if (autoplay) playAt();
  } else {
    const pic = new Image();
    pic.onerror = () => {
      if (pic.isConnected) notify('Image unavailable. Try another view.');
    };
    pic.src = file;
    pic.alt = name;
    $('#screen').append(pic);
  }
}
$('#prev').onclick = () => display(list, slide - 1);
$('#next').onclick = () => display(list, slide + 1);
viewer.onkeydown = (e) => {
  if (e.target.tagName === 'VIDEO') return;
  if (viewer.classList.contains('cinema')) {
    const film = $('#screen video');
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      film.currentTime = Math.min(
        film.duration || filmTable.get(list[slide])?.seconds || 60,
        Math.max(0, film.currentTime + (e.key === 'ArrowLeft' ? -3 : 3)),
      );
    }
    return;
  }
  if (list.length < 2) return;
  if (e.key === 'ArrowLeft') display(list, slide - 1);
  if (e.key === 'ArrowRight') display(list, slide + 1);
};
let tapX = 0;
viewer.ontouchstart = (e) => (tapX = e.touches[0].clientX);
viewer.ontouchend = (e) => {
  if (e.target.tagName === 'IMG') {
    if (e.changedTouches.length !== 1 || e.touches.length) return;
    const delta = e.changedTouches[0].clientX - tapX;
    if (Math.abs(delta) > 60) display(list, slide + (delta < 0 ? 1 : -1));
  }
};

// A shared link opens the requested film paused. The fragment can only select a known film.
function openLinkedFilm() {
  const match = /^#watch\/([a-z0-9-]+)(?:\/(\d{1,4}))?$/.exec(location.hash);
  if (!match) return;
  const [, id, seconds] = match;
  const length = id === 'trailer' ? 60 : filmTable.get(id)?.seconds;
  if (!length || Number(seconds || 0) >= length) return;
  display([id], 0, Number(seconds || 0), false);
}
function filmButton(id, full) {
  const [title, kind, , poster, duration] = assets[id];
  const b = document.createElement('button');
  b.className = 'poster';
  b.innerHTML =
    '<span class="still"><img alt="" loading="lazy" src="' +
    (id === featured ? featuredArt : poster) +
    '"><span>' +
    icon('play') +
    '</span></span><span class="posterCopy"><span class="micro">' +
    (full ? kind + ' · ' : '') +
    duration +
    '</span><strong>' +
    title +
    '</strong></span>';
  if (full) {
    const blurb = document.createElement('span');
    blurb.className = 'synopsis';
    blurb.textContent =
      id === 'trailer'
        ? 'Follow a crew from Sol Court into a Conquest, through an ambush and on to extraction.'
        : filmTable.get(id).description;
    b.append(blurb);
  }
  b.setAttribute('aria-label', 'Watch ' + title + ', ' + kind + ', ' + duration);
  b.onclick = () => display([id], 0);
  return b;
}
// Use the same film on the hero, strip and billboard. Keep the original trailer available
// even if the shared catalogue did not load.
const billboard = $('.billboard');
const featured = filmTable.has(billboard.dataset.film) ? billboard.dataset.film : 'trailer';
const [filmTitle, filmKind, , filmPoster, runtime] = assets[featured];
const featuredArt = filmTable.get(featured)?.wide || filmPoster;
for (const button of [$('.hero [data-film]'), billboard]) {
  button.dataset.film = featured;
  button.onclick = () => display([featured], 0);
  button.querySelector('.length').textContent = runtime;
  button.setAttribute('aria-label', 'Watch ' + filmTitle + ', ' + filmKind + ', ' + runtime);
}
$('.watchTitle').textContent = featured === 'trailer' ? 'Watch trailer' : 'Watch ' + filmTitle;
billboard.querySelector('.kicker').textContent = filmKind;
billboard.querySelector('strong').textContent = filmTitle;
billboard.querySelector('img').src = featuredArt;
for (const id of [featured, 'harbor', 'search']) if (assets[id]) $('#marquee').append(filmButton(id, false));
for (const id of ['trailer', ...filmTable.keys()]) if (id !== featured) $('#films').append(filmButton(id, true));
window.addEventListener('hashchange', openLinkedFilm);
openLinkedFilm();

// Keep the page useful with an older or missing feed. Only read the guide linked by each chapter.
function showGuidePreviews(guides) {
  for (const panel of $$('#handbook [data-guide-preview]')) {
    const link = panel.querySelector('a');
    const guide = guides.get(link.hash.slice('#guide/'.length));
    if (!guide || typeof guide.lead !== 'string' || !guide.lead.trim()) continue;
    const first = guide.sections?.[0]?.[1];
    panel.querySelector('p').textContent =
      typeof first === 'string' && first.trim() ? guide.lead + ' ' + first : guide.lead;
  }
}
// Render the same deployed notes as the launcher. Treat the feed as text, even for merged PR titles.
async function loadUpdates() {
  try {
    const response = await fetch('launcher/dispatch.json', { cache: 'no-store' });
    if (!response.ok) return;
    const { notes, stories } = await response.json();
    const guides = new Map();
    if (Array.isArray(stories)) {
      for (const story of stories) {
        if (typeof story?.id === 'string' && /^[a-z0-9-]+$/.test(story.id) && typeof story.title === 'string')
          guides.set(story.id, story);
      }
      showGuidePreviews(guides);
    }
    if (!Array.isArray(notes)) return;
    const rows = document.createDocumentFragment();
    for (const note of notes) {
      if (rows.childElementCount === 3) break;
      if (![note?.title, note?.lead, note?.date, note?.category].every((v) => typeof v === 'string' && v.trim()))
        continue;
      const row = document.createElement('details');
      const summary = document.createElement('summary');
      const heading = document.createElement('strong');
      const time = document.createElement('span');
      time.className = 'micro';
      time.textContent = note.date + ' · ' + note.category;
      heading.textContent = note.title;
      const lead = document.createElement('span');
      lead.textContent = note.lead;
      summary.append(time, heading, lead);
      row.append(summary);
      if (Array.isArray(note.sections))
        for (const section of note.sections) {
          if (!Array.isArray(section) || !Array.isArray(section[1])) continue;
          const points = document.createElement('ul');
          for (const line of section[1]) {
            if (typeof line !== 'string') continue;
            const li = document.createElement('li');
            li.textContent = line;
            points.append(li);
          }
          if (!points.childElementCount) continue;
          const subhead = document.createElement('h4');
          if (typeof section[0] === 'string') subhead.textContent = section[0];
          row.append(subhead, points);
        }
      const video = filmTable.get(note.film);
      if (video) {
        const start = video.chapters.find(([, name]) => name === note.chapter)?.[0] || 0;
        const watch = document.createElement('button');
        watch.className = 'timeLink';
        watch.textContent = video.spoilers ? 'Watch with spoilers' : 'Watch ' + (note.chapter || video.title);
        watch.onclick = () => display([video.id], 0, start);
        row.append(watch);
      }
      if (typeof note.id === 'string' && /^[a-z0-9-]+$/.test(note.id)) {
        const link = document.createElement('a');
        link.className = 'timeLink';
        link.href = '/launcher/#note/' + note.id;
        link.textContent = 'Open in launcher →';
        row.append(link);
      }
      const guide = guides.get(note.guideId);
      if (guide?.title.trim()) {
        const link = document.createElement('a');
        link.className = 'timeLink';
        link.href = '/launcher/#guide/' + guide.id;
        link.textContent = 'Field guide · ' + guide.title + ' →';
        row.append(link);
      }
      if (row.childElementCount === 1) {
        const article = document.createElement('article');
        article.append(time, heading, lead);
        rows.append(article);
      } else rows.append(row);
    }
    if (rows.childElementCount) $('#updates').replaceChildren(rows);
  } catch {
    // Keep the link to the launcher when the update feed cannot be read.
  }
}
loadUpdates();

// Direct downloads stay available without extracting an archive.
const pressDialog = $('#press'),
  filter = $('#filter');
let pressData;
const size = (n) => (n > 999999 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1000)) + ' KB');
function showFiles() {
  const query = filter.value.toLowerCase().trim().split(/\s+/);
  const html = Object.entries(pressData.groups)
    .map(([group, items]) => {
      const rows = items
        .filter(([name, path]) => query.every((q) => (group + ' ' + name + ' ' + path).toLowerCase().includes(q)))
        .map(
          ([name, path, bytes, thumb]) =>
            '<a download href="' +
            path +
            '"><img loading="lazy" src="' +
            thumb +
            '" alt=""><strong>' +
            name +
            '</strong><small>' +
            path.split('.').pop() +
            ' · ' +
            size(bytes) +
            '</small>' +
            icon('save') +
            '</a>',
        )
        .join('');
      return rows ? '<section class="filelist"><h3>' + group + '</h3>' + rows + '</section>' : '';
    })
    .join('');
  $('#pressFiles').innerHTML = html || '<p class="filelist">No files match. Try “Raum”, “SVG” or “trailer”.</p>';
}
filter.oninput = () => {
  if (pressData) showFiles();
};
$$('[data-press]').forEach(
  (btn) =>
    (btn.onclick = async () => {
      pressDialog.showModal();
      pressDialog.scrollTop = 0;
      filter.value = '';
      try {
        if (!pressData) pressData = await fetch('files.json').then((r) => r.json());
        $('#packSize').textContent =
          'ZIP · ' + size(pressData.size) + ' · ' + pressData.count + ' images · Videos separate';
        showFiles();
      } catch {
        $('#pressFiles').textContent = 'The file list is unavailable. Use the ZIP above for the full image set.';
      }
    }),
);
