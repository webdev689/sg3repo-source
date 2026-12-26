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
const categories = ['Featured', 'Cinematics', 'Key art', 'Archive'];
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
  $('#filmBar').hidden = $('#replay').hidden = true;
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
viewer.addEventListener('close', endFilm);
function display(keys, i) {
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
  if (time && keys[slide] !== 'trailer') {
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
    $('#saveMedia').download = 'Stargrim-Hold-the-Signal.mp4';
    $('#replay').hidden = false;
    resume = !ost.paused;
    ost.pause();
    const film = document.createElement('video');
    film.controls = true;
    film.playsInline = true;
    film.src = file;
    film.poster = poster;
    film.setAttribute('aria-label', name);
    const captions = document.createElement('track');
    captions.kind = 'captions';
    captions.src = file.replace(/\.mp4$/, '.vtt');
    captions.label = 'English';
    captions.srclang = 'en';
    film.append(captions);
    $('#screen').append(film);
    const track = $('#sceneTrack');
    const marks = scenes;
    const playAt = (t) => {
      if (!film.isConnected) return;
      if (t !== undefined) film.currentTime = t;
      film.play().catch((e) => {
        if (e.name !== 'AbortError' && film.isConnected && !film.error) notify('Press play to start the trailer.');
      });
    };
    for (const [t, label] of marks) {
      const b = document.createElement('button');
      b.innerHTML = '<small>0:' + String(t).padStart(2, '0') + '</small><span>' + label + '</span>';
      b.setAttribute('aria-label', 'Play from ' + label + ' at ' + Math.floor(t) + ' seconds');
      b.onclick = () => playAt(t);
      track.append(b);
    }
    function progress() {
      const t = film.currentTime;
      [...track.children].forEach((b, i) => {
        const start = marks[i][0],
          end = marks[i + 1]?.[0] ?? (film.duration || 60);
        b.style.setProperty('--watched', Math.min(1, Math.max(0, (t - start) / (end - start))));
        if (t >= start && t < end) b.setAttribute('aria-current', 'true');
        else b.removeAttribute('aria-current');
      });
    }
    film.ontimeupdate = film.onseeked = film.onended = progress;
    film.onerror = () => notify('Playback failed. Use Save file to open the trailer in your video player.');
    $('#replay').onclick = () => playAt(0);
    progress();
    playAt();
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
        film.duration || 60,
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
$$('[data-trailer]').forEach((btn) => (btn.onclick = () => display(['trailer'], 0)));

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
