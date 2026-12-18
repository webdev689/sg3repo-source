'use strict';
// Mission briefings
const assets = {
  trailer: ['Bring Them Home', 'Gameplay trailer', 'film/stargrim.mp4', 'images/front.jpg', '0:20'],
  panther: ['Panther test run', 'Gameplay', 'images/panther.jpg'],
  corridor: ['The Hollow Orbit', 'Gameplay', 'images/corridor.jpg'],
  map: ['Galactic conquest', 'Gameplay', 'images/map.jpg'],
  beacon: ['Orbital support', 'Gameplay', 'images/beacon.jpg'],
  extract: ['Extraction on Raum', 'Gameplay', 'images/extract.jpg'],
  commander: ['The commander', 'Gameplay', 'images/commander.jpg'],
  kit: ['Soldier equipment', 'Gameplay', 'images/kit.jpg'],
  bulwark: ['Facing the Bulwark', 'Gameplay', 'images/bulwark.jpg'],
  bridge: ['Command bay', 'Gameplay', 'images/bridge.jpg'],
  nacre: ['Orbit above Nacre', 'Gameplay', 'images/nacre.jpg'],
  engines: ['Jump to Nacre', 'Gameplay', 'images/engines.jpg'],
  court: ['Sol Court', 'Gameplay', 'images/court.jpg'],
  transfer: ['Arrival by transmat', 'Gameplay', 'images/transfer.jpg'],
  vanguard: ['Under fire in the vault', 'Gameplay', 'images/vanguard.jpg'],
  vault: ['Over the rail', 'Gameplay', 'images/vault.jpg'],
  ruin: ['Deep Reach wreck', 'Cinematic', 'images/ruin.jpg'],
  spires: ['The Axis on Raum', 'Cinematic', 'images/spires.jpg'],
  hold: ['Lower decks', 'Cinematic', 'images/hold.jpg'],
  warpath: ['Battle on the outskirts', 'Cinematic', 'images/warpath.jpg'],
  front: ['First light on Raum', 'Cinematic', 'images/front.jpg'],
  firstlight: ['Escape from Sol', 'Cinematic', 'images/firstlight.jpg'],
  descent: ['Above the bay', 'Cinematic', 'images/descent.jpg'],
  raum: ['Iron Vow above Raum', 'Cinematic', 'images/raum.jpg'],
  entry: ['Atmospheric entry', 'Cinematic', 'images/entry.jpg'],
  port: ['Kestrel 07 on approach', 'Cinematic', 'images/port.jpg'],
  crimson: ['Crimson Flight', 'Key art', 'art/Crimson-Flight.png'],
  relay: ['Mars Relay', 'Key art', 'art/Mars-Relay-1920x1080.png'],
  orbit: ['Raum orbit', 'Key art', 'art/Raum-Orbit-1920x1080.png'],
  collapse: ['The collapse', 'Key art', 'art/The-Collapse-1920x1080.png'],
  arrival: ['Crimson arrival', 'Key art', 'art/Crimson-Arrival-1920x1080.png'],
  cosmos: ['Andromeda', 'Key art', 'art/Andromeda-1920x1080.png'],
  spur: ['The Orion Spur', 'Key art', 'art/The-Orion-Spur-1920x1080.png'],
  city: ['Raum from above', 'Key art', 'art/Raum-City-1920x1080.png'],
};
const missions = $$('#chapters details'),
  shot = $('#gameImage img');
const preview = $('#gameClip'),
  clipButton = $('#playCapture'),
  clipFrame = $('.stageClip');
function currentMission() {
  return missions.find((el) => el.open).dataset.img;
}
function updateClip() {
  const play = preview.paused;
  const text = play
    ? preview.ended
      ? 'Replay clip'
      : preview.currentTime > 0
        ? 'Resume clip'
        : 'Play clip'
    : 'Pause clip';
  clipButton.innerHTML = icon(play ? 'play' : 'pause') + text;
  clipButton.setAttribute('aria-label', text + ' · ' + assets[currentMission()][0]);
}
function clearClip() {
  preview.pause();
  preview.hidden = true;
  preview.removeAttribute('src');
  preview.load();
  clipFrame.style.setProperty('--progress', 0);
  clipFrame.classList.remove('showClip');
  updateClip();
}
preview.addEventListener('timeupdate', () => {
  clipFrame.style.setProperty('--progress', preview.duration ? preview.currentTime / preview.duration : 0);
});
preview.addEventListener('playing', () => {
  preview.hidden = false;
  clipFrame.classList.add('showClip');
  updateClip();
});
preview.addEventListener('pause', updateClip);
preview.addEventListener('ended', () => {
  preview.hidden = true;
  clipFrame.classList.remove('showClip');
  updateClip();
});
clipButton.onclick = async () => {
  if (!preview.paused) {
    preview.pause();
    return;
  }
  const key = currentMission();
  if (!preview.getAttribute('src')) preview.src = 'film/' + key + '.mp4';
  preview.setAttribute('aria-label', assets[key][0] + ' · silent gameplay clip');
  preview.muted = true;
  try {
    await preview.play();
  } catch (e) {
    if (e.name !== 'AbortError' && key === currentMission()) {
      clearClip();
      notify('Clip unavailable. You can still expand the image.');
    }
  }
};
updateClip();
onView(clipFrame, (visible) => {
  if (!visible) preview.pause();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) preview.pause();
});
$$('dialog').forEach((d) =>
  new MutationObserver(() => {
    if (d.open) preview.pause();
  }).observe(d, { attributes: true, attributeFilter: ['open'] }),
);

missions.forEach(
  (chapter) =>
    (chapter.querySelector('summary').onclick = (e) => {
      e.preventDefault();
      if (chapter.open) return;
      missions.forEach((el) => (el.open = el === chapter));
      clearClip();
      const asset = assets[chapter.dataset.img];
      shot.src = asset[2];
      shot.alt = asset[0];
      $('#frame-title').textContent = asset[0];
      shot.classList.remove('pop');
      void shot.offsetWidth;
      shot.classList.add('pop');
      if (matchMedia('(max-width:750px)').matches && clipFrame.getBoundingClientRect().top < $('#bar').offsetHeight)
        clipFrame.scrollIntoView({ block: 'start' });
    }),
);
$('#gameImage').onclick = () =>
  display(
    missions.map((el) => el.dataset.img),
    missions.findIndex((el) => el.open),
  );
