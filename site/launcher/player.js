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
function clock(v) {
  return Number.isFinite(v) ? Math.floor(v / 60) + ':' + String(Math.floor(v % 60)).padStart(2, '0') : '0:00';
}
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
$('#open-player').onclick = openMusic;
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
// One trailer is shared with the website. Do not fetch video or captions on a game launch.
const filmError = $('#film-error');
function startChapter(seconds) {
  filmError.hidden = true;
  if (!film.getAttribute('src') || film.error) {
    film.poster = trailer + '.jpg';
    $('track', film).src = trailer + '.vtt';
    film.src = trailer + '.mp4';
  }
  film.currentTime = seconds;
  film.play().catch((e) => {
    if (e.name !== 'AbortError' && !film.error && theater.open) toast('Use the video controls to start the trailer.');
  });
}
function openFilm() {
  resume = !audio.paused;
  audio.pause();
  film.volume = game.volume;
  openPanel(theater);
  $('#reels').scrollLeft = 0;
  startChapter(0);
  syncChapters();
  if (film.textTracks[0]) film.textTracks[0].mode = local.subtitles ? 'showing' : 'disabled';
}
$('#watch').onclick = openFilm;
$('#retry-film').onclick = () => {
  startChapter(0);
  film.focus();
};
film.onerror = () => {
  filmError.hidden = false;
};
theater.onclose = () => {
  film.pause();
  if (resume) startAudio();
  resume = false;
};
$$('[data-at]').forEach((b) => (b.onclick = () => startChapter(Number(b.dataset.at))));
const chapters = $$('#reels button:not(#replay)');
for (const button of chapters) {
  const at = Number(button.dataset.at);
  button.setAttribute('aria-label', 'Play from ' + button.textContent + ' at ' + at + ' seconds');
  const stamp = document.createElement('small');
  stamp.textContent = clock(at);
  button.prepend(stamp);
}
theater.onkeydown = (e) => {
  if (e.target === film || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    film.currentTime = clamp(film.currentTime + (e.key === 'ArrowLeft' ? -3 : 3), 0, film.duration || 60);
  }
};
function syncChapters() {
  chapters.forEach((b, i) => {
    const start = +b.dataset.at;
    const end = chapters[i + 1] ? +chapters[i + 1].dataset.at : film.duration || 60;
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
