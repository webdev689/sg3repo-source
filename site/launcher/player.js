'use strict';
const tracks = [
  ['The Fifth Light', 'Opening film', 'fifth-light', '2:53'],
  ['The First Lights', 'Homecoming', 'first-lights', '0:57'],
  ['In the Shadow of Sol', 'Sol Court', 'sol', '1:36'],
  ['Hold the Signal', 'Trailer score', 'hold-the-signal', '1:00'],
];
const audio = $('#score'),
  film = $('#film'),
  player = $('#player'),
  theater = $('#theater');
let track = clamp(parseInt(get(LOCAL + '.song', 0)) || 0, 0, tracks.length - 1),
  resume = false;
audio.volume = local.music;
function syncAudio() {
  const on = !audio.paused;
  document.body.classList.toggle('playing', on);
  $('#trackname').textContent = tracks[track][0];
  $('#open-player').title = tracks[track][0] + ' · Open soundtrack';
  $$('.toggle-audio').forEach((b) => {
    b.innerHTML = icon(on ? 'pause' : 'play');
    b.title = (on ? 'Pause ' : 'Play ') + tracks[track][0];
    b.setAttribute('aria-label', b.title);
  });
  $$('.song').forEach((b, i) => {
    b.setAttribute('aria-pressed', track === i);
    $('svg', b).outerHTML = icon(on && track === i ? 'pause' : 'play');
  });
  syncTime();
}
function syncTime() {
  if (!player.open) return;
  $('#elapsed').textContent = clock(audio.currentTime);
  $('#length').textContent = audio.duration ? clock(Math.round(audio.duration)) : tracks[track][3];
  const bar = $('#seek');
  bar.value = audio.duration ? (audio.currentTime / audio.duration) * 1000 : 0;
  bar.disabled = !audio.duration;
  fillRange(bar);
  bar.setAttribute('aria-valuetext', clock(audio.currentTime));
}
function setTrack(index) {
  audio.pause();
  track = (index + tracks.length) % tracks.length;
  put(LOCAL + '.song', track);
  const name = tracks[track][2];
  audio.src = (name === 'hold-the-signal' ? '/sound/' : 'sound/') + name + '.mp3';
  syncAudio();
}
async function startAudio() {
  if (!audio.getAttribute('src')) setTrack(track);
  try {
    await audio.play();
  } catch (e) {
    if (e.name !== 'AbortError') toast('Music could not start. Try the play control again.');
  }
}
function playTrack(i) {
  if (track !== i || !audio.getAttribute('src')) setTrack(i);
  startAudio();
}
function toggleMusic() {
  if (audio.paused) startAudio();
  else audio.pause();
}
function stopAudio() {
  resume = false;
  audio.pause();
  film.pause();
}
function fillRange(input) {
  input.style.setProperty('--fill', ((input.value - input.min) / (input.max - input.min)) * 100 + '%');
}
function musicGain(v) {
  if (local.music !== v) {
    local.music = v;
    put(LOCAL, local);
  }
  audio.volume = v;
  if (player.open) {
    $('#gain').value = Math.round(v * 100);
    fillRange($('#gain'));
    $('#mute').innerHTML = icon(v ? 'speaker' : 'mute');
    $('#mute').setAttribute('aria-label', v ? 'Mute music' : 'Unmute music');
    $('#gain-value').textContent = Math.round(v * 100) + '%';
  }
}
let unmute = local.music || 0.4;
function openMusic() {
  player.innerHTML =
    modalHead('music-title', 'Soundtrack') +
    '<div class="songs">' +
    tracks
      .map(
        ([name, source, , time], i) =>
          '<button class="song" data-song="' +
          i +
          '">' +
          icon('play') +
          '<span><strong>' +
          name +
          '</strong><small>' +
          source +
          '</small></span><time>' +
          time +
          '</time></button>',
      )
      .join('') +
    '</div><div id="timebar"><span id="elapsed"></span><input id="seek" aria-label="Seek in track" type="range" min="0" max="1000" value="0"><span id="length"></span></div><div class="music-controls">' +
    $('.track-buttons').outerHTML +
    '<div class="gain"><button id="mute" class="icon"></button><input type="range" id="gain" aria-label="Soundtrack volume" min="0" max="100"><output id="gain-value"></output></div></div>';
  $$('.song').forEach((b, i) => (b.onclick = () => (i === track ? toggleMusic() : playTrack(i))));
  $('#seek').oninput = (e) => {
    if (audio.duration) audio.currentTime = (audio.duration * e.target.value) / 1000;
    syncTime();
  };
  $('#gain').oninput = (e) => musicGain(+e.target.value / 100);
  $('#mute').onclick = () => {
    if (local.music) {
      unmute = local.music;
      musicGain(0);
    } else musicGain(unmute);
  };
  openPanel(player);
  syncAudio();
  musicGain(local.music);
}
$('#open-player').onclick = $('#mobile-player').onclick = openMusic;
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.classList.contains('toggle-audio')) toggleMusic();
  if (b.classList.contains('song-step')) {
    setTrack(track + Number(b.dataset.dir));
    startAudio();
  }
});
for (const event of ['play', 'pause', 'loadedmetadata', 'durationchange']) audio.addEventListener(event, syncAudio);
audio.ontimeupdate = syncTime;
audio.onended = () => playTrack(track + 1);

// Opening the player is the only way to request a video or its captions. The
// soundtrack stays paused throughout a screening, including changes of film.
const filmError = $('#film-error');
const reelList = $('#reels');
const signalChapters = $$('#reels [data-at]').map((button) => [Number(button.dataset.at), button.textContent]);
let currentFilm,
  chapters = [];
function renderChapters() {
  const points = currentFilm === signal ? signalChapters : currentFilm.chapters || [];
  chapters = points.map(([seconds, title]) => {
    const b = document.createElement('button');
    b.dataset.at = seconds;
    b.setAttribute('aria-label', 'Play from ' + title + ' at ' + clock(seconds));
    const stamp = document.createElement('small');
    stamp.textContent = clock(seconds);
    b.append(stamp, title);
    return b;
  });
  reelList.replaceChildren(...chapters);
  reelList.hidden = !chapters.length;
  reelList.scrollLeft = 0;
}
function startChapter(seconds) {
  filmError.hidden = true;
  if (film.getAttribute('src') !== currentFilm.src || film.error) {
    film.pause();
    film.poster = currentFilm.poster;
    const track = document.createElement('track');
    track.kind = 'captions';
    track.srclang = 'en';
    track.label = 'English';
    if (currentFilm.captions) track.src = currentFilm.captions;
    film.replaceChildren(track);
    film.src = currentFilm.src;
    film.load();
    track.track.mode = local.subtitles && currentFilm.captions ? 'showing' : 'disabled';
  }
  film.currentTime = seconds;
  film.play().catch((e) => {
    if (e.name !== 'AbortError' && !film.error && theater.open) toast('Use the video controls to start playback.');
  });
  syncChapters();
}
function chooseFilm(item, seconds = 0) {
  currentFilm = item;
  $('#film-title').textContent = item.spoilers ? item.title + ' · Earlier build' : item.title;
  $('#film-summary').textContent = item.description || '';
  $('#film-summary').hidden = !item.description || !!item.chapters?.length;
  $('#video-select').value = item.id;
  $$('#film-list button').forEach((b) => {
    if (b.dataset.video === item.id) {
      b.setAttribute('aria-current', 'true');
      b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else b.removeAttribute('aria-current');
  });
  renderChapters();
  startChapter(seconds);
}
function openFilm(item = library[0], seconds = 0) {
  resume = !audio.paused;
  audio.pause();
  film.volume = game.volume;
  if (!$('#film-list').childElementCount) {
    for (const clip of library) {
      const b = document.createElement('button');
      b.dataset.video = clip.id;
      b.innerHTML =
        '<img src="' +
        esc(clip.poster) +
        '" alt=""><span><small>' +
        esc(clip.kind) +
        '</small><b>' +
        esc(clip.title) +
        '</b></span><time>' +
        clock(Math.round(clip.seconds)) +
        '</time>';
      b.onclick = () => chooseFilm(clip);
      $('#film-list').append(b);
      const label = clip.title + ' · ' + clip.kind;
      $('#video-select').add(new Option(label, clip.id));
    }
    $('#video-select').onchange = (e) => chooseFilm(library[e.target.selectedIndex]);
  }
  openPanel(theater);
  chooseFilm(item, seconds);
}
$('#watch').onclick = () => openFilm();
$('#replay').onclick = () => startChapter(0);
$('#retry-film').onclick = () => {
  startChapter(0);
  film.focus();
};
film.onerror = () => {
  if (theater.open && film.error) filmError.hidden = false;
};
theater.onclose = () => {
  if (theater.open) return;
  film.pause();
  film.removeAttribute('src');
  film.replaceChildren();
  film.load();
  if (resume) startAudio();
  resume = false;
};
reelList.onclick = (e) => {
  const b = e.target.closest('button[data-at]');
  if (b) startChapter(Number(b.dataset.at));
};
theater.onkeydown = (e) => {
  if (e.target === film || e.target.matches('select') || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    film.currentTime = clamp(
      film.currentTime + (e.key === 'ArrowLeft' ? -3 : 3),
      0,
      film.duration || currentFilm.seconds,
    );
  }
};
function syncChapters() {
  if (!theater.open) return;
  chapters.forEach((b, i) => {
    const start = +b.dataset.at;
    const end = chapters[i + 1] ? +chapters[i + 1].dataset.at : film.duration || currentFilm.seconds;
    const current = film.currentTime >= start && film.currentTime < end;
    b.style.setProperty('--watched', clamp((film.currentTime - start) / (end - start), 0, 1));
    if (current) {
      if (!b.hasAttribute('aria-current') && theater.open && !$('#reels').contains(document.activeElement))
        b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      b.setAttribute('aria-current', 'time');
    } else b.removeAttribute('aria-current');
  });
}
film.ontimeupdate = film.onseeked = film.onended = syncChapters;
window.addEventListener('pagehide', stopAudio);
syncAudio();
