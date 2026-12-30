'use strict';
// The opening logs only. The rolls and final recordings stay in the game.
const logs = $$('.logs figure');
options(
  '#shiftSites',
  logs.map((log) => log.dataset.site),
  (index) => {
    logs.forEach((log, position) => (log.hidden = position !== index));
  },
);
// Mission briefings
const assets = {
  crew: ['Your Starfarer', 'Game tour', 'film/crew-r1.jpg'],
  defense: ['Cold Harbor', 'Game tour', 'film/defense-r1.jpg'],
  frontline: ['Black Lens', 'Game tour', 'film/front-r1.jpg'],
  support: ['Gatling', 'Game tour', 'film/support-r1.jpg'],
  carry: ['Extraction', 'Game tour', 'film/return-r1.jpg'],
  crimsonRifle: ['Claret', 'Crimson Foundry', 'film/crimson-r1.jpg'],
  jovianRifle: ['Horizon', 'Jovian Syndicate', 'film/jovian-r1.jpg'],
  saturnRifle: ['Furrow', 'Saturnian Collective', 'film/saturn-r1.jpg'],
  dorsetRifle: ['Sentry', 'Dorset Consortium', 'film/dorset-r1.jpg'],
  trailer: ['Hold the Signal', 'Official trailer', 'film/hold-the-signal.mp4', 'film/hold-the-signal.jpg', '1:00'],
  orbit: ['Above Raum', 'Cinematic render', 'film/orbit.jpg'],
  recruit: ['Sol Court', 'In-game capture', 'film/recruit.jpg'],
  ember: ['Ember', 'Campaign map', 'film/ember.jpg'],
  contact: ['Flicker beam', 'Development still', 'film/contact.jpg'],
  clash: ['The Bulwark', 'In-game capture', 'film/clash.jpg'],
  ring: ['Run for the ring', 'In-game capture', 'film/ring.jpg'],
  panther: ['Panther test run', 'Early build', 'images/panther.jpg'],
  corridor: ['The Hollow Orbit', 'Early build', 'images/corridor.jpg'],
  map: ['Galaxy map', 'Early build', 'images/map.jpg'],
  beacon: ['Orbital support', 'Early build', 'images/beacon.jpg'],
  extract: ['Extraction on Raum', 'Early build', 'images/extract.jpg'],
  commander: ['The commander', 'Early build', 'images/commander.jpg'],
  kit: ['Soldier equipment', 'Early build', 'images/kit.jpg'],
  bulwark: ['Facing the Bulwark', 'Early build', 'images/bulwark.jpg'],
  oldBridge: ['Command bay', 'Early build', 'images/bridge.jpg'],
  nacre: ['Orbit above Nacre', 'Early build', 'images/nacre.jpg'],
  engines: ['Jump to Nacre', 'Early build', 'images/engines.jpg'],
  court: ['Sol Court', 'Early build', 'images/court.jpg'],
  transfer: ['Arrival by transmat', 'Early build', 'images/transfer.jpg'],
  vanguard: ['Under fire in the vault', 'Early build', 'images/vanguard.jpg'],
  vault: ['Over the rail', 'Early build', 'images/vault.jpg'],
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
  signal: ['Hold the Signal', 'Key art', 'film/hold-the-signal.jpg'],
  crimson: ['Crimson Flight', 'Key art', 'art/Crimson-Flight.png'],
  relay: ['Mars Relay', 'Key art', 'art/Mars-Relay-1920x1080.png'],
  raumOrbit: ['Raum orbit', 'Key art', 'art/Raum-Orbit-1920x1080.png'],
  collapse: ['The collapse', 'Key art', 'art/The-Collapse-1920x1080.png'],
  arrival: ['Crimson arrival', 'Key art', 'art/Crimson-Arrival-1920x1080.png'],
  cosmos: ['Andromeda', 'Key art', 'art/Andromeda-1920x1080.png'],
  spur: ['The Orion Spur', 'Key art', 'art/The-Orion-Spur-1920x1080.png'],
  city: ['Raum from above', 'Key art', 'art/Raum-City-1920x1080.png'],
};
// Hold the Signal keeps its original trailer chapters.
const scenes = [
  [0, 'Raum', 'orbit'],
  [12, 'Sol Court', 'recruit'],
  [19, 'Conquest', 'ember'],
  [26, 'Ambush', 'clash'],
  [40, 'Extraction', 'ring'],
  [52, 'Stargrim'],
];
const filmTable = new Map((window.stargrimFilms || []).map((film) => [film.id, film]));
function stamp(seconds) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
}
for (const { id, title, kind, src, poster, seconds } of filmTable.values()) {
  assets[id] = [title, kind, src, poster, stamp(Math.round(seconds))];
}
// Bound previews to the actual edits in the tour. They never play past the selected scene.
const excerpts = [
  [35.8, 51.8],
  [92.5, 108.9],
  [173.067, 191.267],
  [191.267, 210.267],
  [230.467, 248.167],
];
const tour = filmTable.get('ship');
function tourButton(button, time, label) {
  button.hidden = !tour;
  button.innerHTML = icon('play') + label + ' <span>' + stamp(time) + '</span>';
  button.onclick = () => display(['ship'], 0, time);
}
const missions = $$('#chapters details'),
  shot = $('#gameImage img'),
  preview = $('#gameClip'),
  clipButton = $('#playCapture'),
  clipFrame = $('.stageClip');
let scene = 0,
  complete = false,
  frameRequest;
function updateClip() {
  const play = preview.paused;
  const text = play ? (complete ? 'Replay scene' : preview.hidden ? 'Play scene' : 'Resume scene') : 'Pause scene';
  clipButton.innerHTML = icon(play ? 'play' : 'pause') + text;
  clipButton.setAttribute('aria-label', text + ' · ' + assets[missions[scene].dataset.img][0]);
}
function restoreStill() {
  preview.pause();
  preview.hidden = true;
  clipFrame.style.setProperty('--progress', 0);
  clipFrame.classList.remove('showClip');
  updateClip();
}
function showProgress() {
  const [start, stop] = excerpts[scene];
  if (preview.hidden) return;
  if (preview.currentTime >= stop) {
    complete = true;
    restoreStill();
    return;
  }
  clipFrame.style.setProperty('--progress', Math.max(0, (preview.currentTime - start) / (stop - start)));
}
function frameProgress() {
  showProgress();
  if (!preview.paused) frameRequest = preview.requestVideoFrameCallback(frameProgress);
}
if (!preview.requestVideoFrameCallback) preview.addEventListener('timeupdate', showProgress);
function stopTracking() {
  if (frameRequest === undefined) return;
  preview.cancelVideoFrameCallback(frameRequest);
  frameRequest = undefined;
}
preview.addEventListener('playing', () => {
  if (preview.paused || document.hidden || $('dialog[open]')) {
    preview.pause();
    return;
  }
  stopTracking();
  preview.hidden = false;
  clipFrame.classList.add('showClip');
  if (preview.requestVideoFrameCallback) frameProgress();
  updateClip();
});
preview.addEventListener('pause', () => {
  stopTracking();
  updateClip();
});
clipButton.onclick = async () => {
  if (!preview.paused) {
    preview.pause();
    return;
  }
  const selectedScene = scene;
  if (!preview.getAttribute('src')) preview.src = tour.src;
  preview.setAttribute('aria-label', assets[missions[scene].dataset.img][0] + ' · silent gameplay scene');
  preview.muted = true;
  if (preview.hidden) preview.currentTime = excerpts[scene][0];
  complete = false;
  try {
    await preview.play();
  } catch (e) {
    if (e.name !== 'AbortError' && scene === selectedScene) {
      restoreStill();
      preview.removeAttribute('src');
      preview.load();
      notify('Scene unavailable. You can still expand the image.');
    }
  }
};
clipButton.hidden = !tour;
tourButton($('#watchFrom'), excerpts[scene][0], 'Watch with sound');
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
  (chapter, i) =>
    (chapter.querySelector('summary').onclick = (e) => {
      e.preventDefault();
      if (chapter.open) return;
      missions.forEach((el) => (el.open = el === chapter));
      scene = i;
      tourButton($('#watchFrom'), excerpts[scene][0], 'Watch with sound');
      complete = false;
      restoreStill();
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
    scene,
  );

// The pack projects the campaign board with conquestProjection.ts. The guide
// describes the ground only. Ownership and mission availability stay in-game.
function mountAtlas(planets) {
  const chart = $('#starChart'),
    select = $('#planetList');
  const glyph = (parent, tag, attributes) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    parent.append(node);
    return node;
  };
  const copy = (parent, tag, text) => {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
  };
  const map = new Map();
  const almanac = $('#planetData');
  const sectors = new Map();
  const plate = glyph(chart, 'g', { class: 'plate' });
  for (const r of [60, 403, 419]) glyph(plate, 'circle', { cx: 512, cy: 515, r });
  for (const p of planets) {
    const [x, y] = p.center;
    const group = glyph(chart, 'g', { class: 'territory', 'data-terrain': p.kind });
    glyph(group, 'title', {}).textContent = p.name + ' · ' + p.system;
    if (p.points) glyph(group, 'polygon', { points: p.points });
    else glyph(group, 'circle', { cx: x, cy: y, r: 56 });
    glyph(group, 'circle', { cx: x, cy: y, r: p.kind === 'Home' ? 15 : 10, class: 'orb' });
    glyph(group, 'circle', { cx: x, cy: y, r: 25, class: 'target' });
    group.onclick = () => choose(p);
    map.set(p.name, group);
    if (!sectors.has(p.sector)) {
      const opt = document.createElement('optgroup');
      opt.label = p.sector;
      select.append(opt);
      sectors.set(p.sector, opt);
    }
    const choice = new Option(p.name, p.name);
    sectors.get(p.sector).append(choice);
  }
  const readout = glyph(chart, 'g', { class: 'targetName' });
  const label = glyph(readout, 'text', { x: 0, y: 0, 'text-anchor': 'middle' });
  function choose(p) {
    select.value = p.name;
    for (const [name, node] of map) node.classList.toggle('chosen', name === p.name);
    const [x, y] = p.center;
    // Give the name room on the less crowded side of the orbit.
    const neighbors = (dy) =>
      planets.filter(({ center: [a, b] }) => Math.abs(a - x) < 12 * p.name.length + 14 && Math.abs(b - y - dy) < 33)
        .length;
    const baseline = neighbors(-50) > neighbors(50) ? y + 62 : y - 38;
    readout.setAttribute('transform', 'translate(' + x + ' ' + baseline + ')');
    label.textContent = p.name;
    almanac.replaceChildren();
    copy(almanac, 'div', p.sector + ' / ' + p.system + ' system').className = 'micro';
    if (!p.regions) {
      copy(almanac, 'h3', p.kind === 'Home' ? 'Sol Court' : p.kind);
      copy(
        almanac,
        'p',
        p.kind === 'Home'
          ? 'Recruit Starfarers at your Foundry’s desk, find a Company in Group Finder or visit the memorial.'
          : 'There is no ground to land on here. Choose a planet with a surface to see its regions.',
      );
      return;
    }
    copy(almanac, 'h3', [p.kind, p.climate].filter(Boolean).join(' · '));
    copy(
      almanac,
      'p',
      'Hold more than half the regions to control this planet. Your squad gains the benefit once per terrain type.',
    );
    copy(almanac, 'strong', p.bonus);
    const rows = copy(almanac, 'dl', '');
    for (const [name, land] of p.regions) {
      copy(rows, 'dt', name);
      copy(rows, 'dd', land);
    }
  }
  select.onchange = () => choose(planets.find((p) => p.name === select.value));
  function step(offset) {
    select.selectedIndex = (select.selectedIndex + offset + select.length) % select.length;
    select.onchange();
  }
  $('#previousPlanet').onclick = () => step(-1);
  $('#nextPlanet').onclick = () => step(1);
  choose(planets.find((p) => p.name === 'Nacre') ?? planets[0]);
  $('#atlas').hidden = false;
}
fetch('film/planets.json')
  .then((response) => response.json())
  .then(mountAtlas)
  .catch(() => {
    // The landing page must still work before new media reach a deployment.
    $('#atlas').hidden = true;
  });
