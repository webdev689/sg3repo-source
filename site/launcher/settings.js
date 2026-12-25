'use strict';
const settings = $('#settings');
const pages = {
  game: ['sliders', 'Game'],
  launcher: ['gear', 'Launcher'],
  controls: ['controls', 'Controls'],
  system: ['screen', 'System'],
};
const gameFields = [
  ['volume', 'Master volume', 'Also sets the trailer volume.', 0, 100, 1],
  ['sens', 'Mouse speed', 'Adjust how far you turn when you move the mouse.', 25, 200, 5],
  ['assist', 'Aim assistance', 'Help keep your aim on a target.'],
  ['story', 'Reduced damage', 'Take less damage during the mission.'],
  ['steady', 'Reduced motion', 'Reduce camera motion and stop automatic story changes.'],
  ['saver', 'Battery saver', 'Limit the game to 30 frames per second on touch screens.'],
];
const launcherFields = [
  ['music', 'Soundtrack volume', 'Adjust the music in the launcher.', 0, 100, 1],
  ['fx', 'Menu sounds', 'Play a soft click when you choose a control.'],
  ['subtitles', 'Trailer captions', 'Show English captions when the trailer starts.'],
  ['rotate', 'Rotate stories', 'Advance the carousel on its own. Reduced motion takes priority.'],
  ['seconds', 'Story interval', 'Time to read each story.', [8, 15, 25, 40]],
];
const controls = [
  ['Move / Sprint', 'WASD / Shift', 'Left stick / L3', 'Drag left / farther'],
  ['Look', 'Mouse / arrows', 'Right stick', 'Drag right'],
  ['Jump / Climb', 'Space', 'LB', 'Jump / Climb'],
  ['Crouch / Slide', 'C', 'R3', 'Low / Slide'],
  ['Boost pack', 'Space in air', 'LB in air', 'Boost in air'],
  ['Interact', 'E', 'A', 'Use'],
  ['Use Medpatch', 'F', 'D-pad left', 'Utility'],
  ['Codex', 'M', 'View', 'Codex'],
  ['Frag grenade', 'G', 'RB', 'Throw'],
  ['Call orbital', 'Hold Q + number', 'Hold ↑ + face button', 'Orbitals / item'],
  ['Throw armed beacon', 'Q', 'D-pad up', 'Cast'],
  ['Fire / Aim', 'Click / RMB', 'RT / LT', 'Fire / Aim'],
  ['Melee attack', 'B', 'Tap B', 'Quick cut / Strike'],
  ['Draw / Sheathe blade', 'Z', 'Hold B', 'Draw blade / Sheathe'],
  ['Reload', 'R', 'X', 'R'],
  ['Switch weapon', 'X / 1 / 2', 'Y', 'Swap'],
  ['Repair Tool in hand / Put away', 'F', 'D-pad left', 'Utility'],
  ['Repair a vehicle', 'Hold click or J', 'Hold RT', 'Hold Repair'],
  ['Pause / Resume', 'P / Esc', 'Start', 'II / Resume'],
];
let draftGame,
  draftLocal,
  settingsPage,
  device = matchMedia('(pointer:coarse)').matches ? 3 : 1;
const readout = (key, value) => (key === 'sens' ? (value / 100).toFixed(2) + '×' : value + '%');
function settingRow([k, name, desc, min, max, step]) {
  const v = (settingsPage === 'game' ? draftGame : draftLocal)[k];
  let widget;
  if (Array.isArray(min)) {
    widget =
      '<span class="selectbox"><select id="opt-' +
      k +
      '">' +
      min
        .map((n) => '<option value="' + n + '" ' + (v === n ? 'selected' : '') + '>' + n + ' seconds</option>')
        .join('') +
      '</select>' +
      icon('down') +
      '</span>';
  } else if (step) {
    const value = Math.round(v * 100);
    widget =
      '<span class="slider"><input type="range" id="opt-' +
      k +
      '" min="' +
      min +
      '" max="' +
      max +
      '" step="' +
      step +
      '" value="' +
      value +
      '"><output aria-hidden="true">' +
      readout(k, value) +
      '</output></span>';
  } else {
    widget =
      '<input type="checkbox" id="opt-' +
      k +
      '" role="switch" ' +
      (v ? 'checked' : '') +
      (k === 'rotate' && draftGame.steady ? ' disabled' : '') +
      '>';
  }
  return (
    '<div class="setting"><div><label for="opt-' +
    k +
    '">' +
    name +
    '</label><small id="help-' +
    k +
    '">' +
    desc +
    '</small></div>' +
    widget +
    '</div>'
  );
}
function setValues() {
  $$('.setting input,.setting select', settings).forEach((input) => {
    const k = input.id.slice(4);
    input.setAttribute('aria-describedby', 'help-' + k);
    if (input.type === 'range') fillRange(input);
    input.oninput = () => {
      let obj = settingsPage === 'game' ? draftGame : draftLocal;
      obj[k] = input.type === 'checkbox' ? input.checked : input.type === 'range' ? input.value / 100 : +input.value;
      if (input.type === 'range') {
        fillRange(input);
        input.nextElementSibling.textContent = readout(k, +input.value);
        if (k === 'music') audio.volume = obj[k];
      }
      if (k === 'rotate') $('#opt-seconds').disabled = !obj.rotate || draftGame.steady;
      if (k === 'fx' && obj.fx) clickFx();
    };
  });
  if ($('#opt-seconds')) $('#opt-seconds').disabled = !draftLocal.rotate || draftGame.steady;
}
function controlsView() {
  const labels = ['Action', 'Keyboard', 'Controller', 'Touch'];
  $('#setbody').innerHTML =
    '<div class="devices">' +
    labels
      .slice(1)
      .map(
        (name, i) =>
          '<button aria-pressed="' + (i + 1 === device) + '" data-device="' + (i + 1) + '">' + name + '</button>',
      )
      .join('') +
    '</div><table><thead><tr><th>Action</th><th>' +
    labels[device] +
    '</th></tr></thead><tbody>' +
    controls.map((row) => '<tr><td>' + row[0] + '</td><td>' + row[device] + '</td></tr>').join('') +
    '</tbody></table><p class="hint">Choose Title on the commander screen, then press B for the throw drill or V for the vault encounter.</p>';
  $$('[data-device]').forEach(
    (b) =>
      (b.onclick = () => {
        device = +b.dataset.device;
        controlsView();
        $('[data-device="' + device + '"]').focus({ preventScroll: true });
      }),
  );
}
function systemView() {
  const rows = [
    ['Connection', navigator.onLine ? 'Online' : 'Offline'],
    ['WebGPU', gpuReport[gpuState]],
    ['Screen', window.screen.width + ' × ' + window.screen.height],
    ['Orientation', matchMedia('(orientation: landscape)').matches ? 'Landscape' : 'Portrait'],
    ['News revision', feed.revision],
    ['Last check', failedCheck ? 'Saved copy' : verifiedAt ? new Date(verifiedAt).toLocaleTimeString() : 'Not checked'],
  ];
  $('#setbody').innerHTML =
    '<h3>System check</h3><dl>' +
    rows
      .map(
        ([k, v]) =>
          '<div><dt>' + k + '</dt><dd' + (k === 'WebGPU' ? ' id="gpu-report"' : '') + '>' + esc(v) + '</dd></div>',
      )
      .join('') +
    '</dl><p class="hint">Stargrim needs an internet connection and WebGPU. On a phone or tablet, turn the screen sideways to play.</p><div class="system-actions"><button id="recheck" class="action">Check graphics</button><button id="check-now" class="minor">' +
    icon('refresh') +
    'Check for updates</button></div>';
  $('#recheck').disabled = gpuState === 'checking';
  $('#recheck').onclick = () => {
    $('#recheck').disabled = true;
    checkGraphics();
  };
  $('#check-now').onclick = async () => {
    if (syncing) return;
    $('#check-now').disabled = true;
    await refresh(true);
    if (settings.open && settingsPage === 'system') systemView();
  };
}
function changeSettings(page) {
  settingsPage = page;
  $$('[data-panel]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.panel === page));
  const content = $('#setbody');
  content.scrollTop = 0;
  const gameTab = page === 'game';
  $('#reset').hidden = !['game', 'launcher'].includes(page);
  if (page === 'controls') return controlsView();
  if (page === 'system') return systemView();
  content.innerHTML =
    '<h3>' +
    (gameTab ? 'Pregame options' : 'Launcher preferences') +
    '</h3>' +
    (gameTab
      ? '<p class="hint">' +
        (sameHost
          ? 'Stargrim uses these settings the next time you start the game here.'
          : 'This preview saves options here. The live game has separate browser storage. Use Pause, then Settings there to match these values.') +
        '</p>'
      : '') +
    (gameTab ? gameFields : launcherFields).map(settingRow).join('');
  setValues();
}
function openSettings(page = 'game') {
  game = readGame();
  draftGame = { ...game };
  draftLocal = { ...local };
  settings.innerHTML =
    modalHead('settings-title', 'Settings') +
    '<div class="settings-wrap"><div class="settings-nav">' +
    Object.entries(pages)
      .map(([k, [symbol, label]]) => '<button data-panel="' + k + '">' + icon(symbol) + label + '</button>')
      .join('') +
    '</div><div id="setbody" class="scroll"></div></div><div class="set-actions"><button id="reset" class="minor">' +
    icon('replay') +
    'Defaults</button><button data-close class="minor">Cancel</button><button class="solid" id="save">Save settings</button></div>';
  $$('[data-panel]').forEach((b) => (b.onclick = () => changeSettings(b.dataset.panel)));
  $('#save').onclick = saveSettings;
  $('#reset').onclick = () => {
    if (settingsPage === 'game') draftGame = defaults();
    else {
      draftLocal = localDefaults();
      audio.volume = draftLocal.music;
    }
    changeSettings(settingsPage);
    toast('Defaults restored. Save to apply them.');
  };
  changeSettings(page);
  openPanel(settings);
}
function saveSettings() {
  const resetRotation = local.rotate !== draftLocal.rotate || game.steady !== draftGame.steady;
  const storedGame = put(PREFS, { ...get(PREFS, {}), ...draftGame }),
    storedLocal = put(LOCAL, draftLocal);
  game = { ...draftGame };
  local = { ...draftLocal };
  audio.volume = local.music;
  if (resetRotation) playing = local.rotate && !game.steady;
  applyMotion();
  syncRotation();
  settings.close();
  toast(
    storedGame && storedLocal
      ? 'Settings saved on this device.'
      : 'Storage is unavailable. Changes last for this session.',
  );
}
settings.addEventListener('close', () => (audio.volume = local.music));
$('#gear').onclick = () => openSettings();
$('#system').onclick = () => openSettings('system');
window.addEventListener('storage', (e) => {
  if (settings.open) return;
  if (e.key === PREFS) {
    game = readGame();
    applyMotion();
    if (game.steady) {
      playing = false;
      syncRotation();
    }
  }
  if (e.key === LOCAL) {
    local = readLocal();
    audio.volume = local.music;
  }
});
let engine;
function clickFx() {
  try {
    engine ??= new AudioContext();
    if (engine.state === 'suspended') engine.resume().catch(() => {});
    const start = engine.currentTime,
      len = 0.048,
      buffer = engine.createBuffer(1, Math.ceil(engine.sampleRate * len), engine.sampleRate),
      samples = buffer.getChannelData(0);
    let filter = 0;
    for (let i = 0; i < samples.length; i++) {
      const t = i / engine.sampleRate;
      filter += 0.17 * (Math.random() * 2 - 1 - filter);
      samples[i] =
        Math.min(1, t * 1800) *
        (0.046 * Math.sin(2 * Math.PI * (195 - 1550 * t) * t) * Math.exp(-t * 120) +
          0.19 * filter * Math.exp(-t * 175));
    }
    const node = engine.createBufferSource();
    node.buffer = buffer;
    node.connect(engine.destination);
    node.start(start);
  } catch {}
}
document.addEventListener(
  'click',
  (e) => {
    if (local.fx && e.target.closest('button') && !theater.open) clickFx();
  },
  true,
);
