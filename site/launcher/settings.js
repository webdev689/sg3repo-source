'use strict';
const settings = $('#settings');
const pages = {
  game: ['sliders', 'Game'],
  launcher: ['gear', 'Launcher'],
  controls: ['controls', 'Controls'],
  system: ['screen', 'System'],
};
// Keep the order, ranges and labels of the in-game settings in menuPauseText.ts.
const gameGroups = {
  Audio: [
    ['volume', 'Master volume', 'All game audio. Press U in the game to mute.', 0, 100, 1],
    ['music', 'Music', 'Mission score, arrival and Sol Court.', 0, 100, 1],
    ['effects', 'Sound effects', 'Weapons, movement and impacts.', 0, 100, 1],
    ['speech', 'Speech', 'Radio calls and conversations.', 0, 100, 1],
    ['ambience', 'Ambience', 'Background sound in mission areas.', 0, 100, 1],
  ],
  Controls: [
    [
      'keyPreset',
      'Keyboard preset',
      'Each preset keeps its own keys. Edit them in the game under Settings → Key bindings.',
      fieldChoices.keyPreset,
    ],
    [
      'ordnanceMode',
      'Ordnance menu',
      'Tap the Orbitals key to open and close the menu, or hold it while choosing a number.',
      fieldChoices.ordnanceMode,
    ],
    ['sens', 'Look sensitivity', 'Mouse and touch camera speed.', 25, 200, 5],
    ['adsSens', 'Aim sensitivity', 'Camera speed while aiming down sights.', 25, 200, 5],
    ['padSens', 'Controller sensitivity', 'Turn speed on the right stick.', 25, 200, 5],
    ['invertY', 'Invert vertical look', 'Reverse the camera’s up and down movement.'],
  ],
  Gameplay: [
    ['assist', 'Aim assistance', 'Make it easier to hit a target near the reticle.'],
    ['story', 'Reduced damage', 'Take less damage from enemy attacks.'],
    ['hitMarkers', 'Hit markers', 'Show confirmation around the reticle.'],
    ['damageNumbers', 'Damage numbers', 'Show damage dealt to enemies.'],
  ],
  Display: [
    [
      'saver',
      matchMedia('(any-pointer:coarse)').matches ? 'Battery saver' : 'Frame limit',
      'Limit the game to 30 frames per second.',
    ],
    ['blood', 'Blood effects', 'Show combat wounds, lost limbs, spray and blood trails.'],
    ['damageFlash', 'Damage flash', 'Adjust the red flash when hit. Low health warnings stay visible.', 0, 100, 5],
    ['shake', 'Camera shake', 'Firing and impact shake when reduced motion is off.', 0, 100, 5],
  ],
  Accessibility: [
    ['steady', 'Reduced motion', 'Limit camera motion and flashes. Pause the carousel.'],
    ['largeCaptions', 'Large captions', 'Enlarge radio dialogue and mission messages.'],
  ],
};
let gameGroup = 'Audio';
const launcherFields = [
  ['music', 'Soundtrack volume', 'Adjust the music in the launcher.', 0, 100, 1],
  ['fx', 'Menu sounds', 'Play a soft click when you choose a control.'],
  ['subtitles', 'Video captions', 'Show English captions when available.'],
  ['rotate', 'Rotate stories', 'Advance the carousel on its own. Reduced motion takes priority.'],
  ['seconds', 'Story interval', 'Time to read each story.', [8, 15, 25, 40]],
];
function controlRows(prefs) {
  const { keyPreset, ordnanceMode } = prefs;
  const keys = launcherKeys(prefs);
  const inventory = keyPreset === 'classic' ? keys.inventory : 'Tab / ' + keys.inventory;
  const move = [keys.forward, keys.left, keys.back, keys.right];
  const look = [keys.lookUp, keys.lookLeft, keys.lookDown, keys.lookRight];
  const walk = move.join(move.some((key) => key.length > 1) ? ' ' : '');
  const turn = look.join('') === '↑←↓→' ? 'arrows' : look.join(' ');
  const track = keys.lookUp === '↑' && keys.lookDown === '↓' ? 'Up / Down' : keys.lookUp + ' / ' + keys.lookDown;
  return [
    ['Basics'],
    ['Move / Sprint', `${walk} / ${keys.sprint}`, 'Left stick / L3', 'Drag left / farther'],
    ['Look', `Mouse / ${turn}`, 'Right stick', 'Drag right'],
    ['Pause / Resume', 'P / Esc', 'Start', 'Pause / Resume'],
    ['Mute / Unmute', 'U', 'Settings', 'Settings'],
    ['Text chat', 'Y or /', 'View + Start', 'Chat'],
    ['In the field'],
    ['Jump / Climb', keys.jump, 'LB', 'Jump / Climb'],
    ['Crouch / Slide', keys.crouch, 'R3', 'Low / Slide'],
    ['Boost pack', `${keys.jump} in air`, 'LB in air', 'Boost in air'],
    ['Interact', keys.interact, 'A', 'Use'],
    ['Vehicle camera', 'V', 'D-pad right', 'View'],
    ['Use utility', keys.utility, 'D-pad left', 'Utility'],
    ['Codex', keys.codex, 'View', 'Codex'],
    ['Track task', track, 'D-pad up / down', 'Tap pin or task'],
    ['Zoom map', `${keys.interact} / Enter`, 'A', 'Tap map'],
    ['Close Codex', `Esc / ${keys.codex}`, 'B / View', 'Tap ×'],
    ['Ordnance'],
    [
      'Call orbital',
      ordnanceMode === 'hold' ? `Hold ${keys.orbitals} + number` : `Tap ${keys.orbitals}, then a number`,
      'Hold ↑ + face button',
      'Orbitals / item',
    ],
    ['Throw armed beacon', keys.orbitals, 'D-pad up', 'Cast'],
    ['Aim mission call', 'Keep holding the number', 'Keep holding the button', 'Slide'],
    ['Throw / Put away', 'Let go / Right-click', 'Let go / LT', 'Let go / II (pause)'],
    ['Refill ordnance', `Tap ${keys.orders}`, 'Tap D-pad down', 'Fill'],
    ['Grenades hit / bounce', keys.fuse, 'D-pad right', 'Fuse'],
    ['Combat'],
    ['Fire / Aim', `Click / RMB or ${keys.fire} / ${keys.aim}`, 'RT / LT', 'Fire / Aim'],
    ['Throw grenade', keys.grenade, 'RB', 'Throw'],
    ['Melee attack', keys.melee, 'Tap B', 'Quick cut / Strike'],
    ['Draw / Sheathe blade', keys.blade, 'Hold B', 'Draw blade / Sheathe'],
    ['Strike / Chain', `Hold click or ${keys.fire}`, 'Hold RT', 'Hold Strike'],
    ['Reload', keys.reload, 'X', 'R'],
    [
      'Switch weapon',
      `Wheel / ${keys.switch} / ${keyPreset === 'classic' ? 'Tab / ' : ''}${keys.primary} / ${keys.secondary}`,
      'Y',
      'Swap',
    ],
    ['Repair vehicle', `Hold click or ${keys.fire}`, 'Hold RT', 'Hold Repair'],
    ['Squad'],
    ['Order the squad', `Hold ${keys.orders} + number`, 'Hold ↓ + face button', 'Squad / order'],
    ['Move & hold / Focus fire', `${keys.orders} + 5 / 6`, '↓ + RB + A / B', 'Squad / aim at target'],
    ['Support / Carry order', `${keys.orders} + 7 / 8`, '↓ + RB + X / Y', 'Squad / Support or Carry'],
    ['Cancel orders', `Release held ${keys.orders}`, 'Release held ↓', 'Tap Squad again'],
    ['Revive a squadmate', `Hold ${keys.interact}`, 'Hold A', 'Hold USE'],
    ['Carry / Set down', `Right click + ${keys.interact} / ${keys.interact}`, 'LT + A / A', 'Carry / Use'],
    ['Field loot'],
    ['Search / Mine', `Hold ${keys.interact}`, 'Hold A', 'Hold Use'],
    ['To pack', 'Drag or Shift + Enter', 'Select item, then To pack', 'Tap item, then To pack'],
    ['Take what fits', 'Tab to button, then Enter', 'D-pad, then A', 'Tap button'],
    ['Starfarer', inventory, 'Start', 'Pause (II)'],
    ['Intro rescue'],
    ['Carry / Set down', keys.interact, 'A', 'Use'],
    ['Revive', `Hold ${keys.interact}`, 'Hold A', 'Hold USE'],
    ['Panther turret'],
    ['Turn turret', 'Mouse / arrows', 'Right stick', 'Drag'],
    ['Fire', 'Hold left click or J', 'Hold RT', 'Hold Fire'],
    ['Steady gun', 'Hold right click or K', 'Hold LT', 'Hold Aim'],
    ['Vehicle camera', 'V', 'D-pad right', 'View'],
    ['Sol Court'],
    ['Commander camera', 'V', 'R3', 'View'],
    ['Interact', 'E / Enter', 'A', 'Tap'],
    ['Back', 'Q / Backspace', 'B', 'Back'],
    ['City directory', 'Tab', 'View', 'Tap location'],
    ['Board vessel', 'Hold N', 'Hold Y', 'Hold Vessel'],
    ['Vessel'],
    ['Crew / Operations', 'E', 'A', 'Tap the screen'],
    ['Sol Relay in the forward passage', 'E', 'A', 'Tap the terminal'],
    ['Galaxy map at the table', 'E / M', 'A', 'Tap the map'],
    ['Commander camera', 'V', 'R3', 'View'],
    ['Sol Court, at Raum', 'Hold N', 'Hold Y', 'Hold Sol Court'],
    ['Galaxy map'],
    ['Choose a planet', 'Left / Right', 'D-pad left / right', 'Tap planet'],
    ['Open Intel', 'I', 'Point and press A', 'Tap Intel'],
    ['Open system', 'Enter', 'Point and press A', 'Tap System'],
    ['Warp to planet', 'Enter in system', 'Point and press A', 'Tap Warp'],
    ['Back', 'Esc', 'B', 'Back arrow'],
    ['Mission planning'],
    ['Choose a region', 'Left / Right', 'D-pad left / right', 'Tap region'],
    ['Plan mission', 'Enter at site', 'Point and press A', 'Plan mission'],
    ['Choose landing', 'WASD', 'Left stick', 'Tap map'],
    ['Mission / Squad', 'Q / E', 'LB / RB', 'Tap tab'],
    ['Back', 'Esc / Backspace', 'B', 'Back'],
    ['Transmat pad · Ready / Stop', 'E', 'A', 'Ready / Stop'],
  ];
}
let bindingGroup = '';
let draftGame,
  draftLocal,
  settingsPage,
  device = matchMedia('(pointer:coarse)').matches ? 3 : 1;
const readout = (key, value) => (sensitivity(key) ? (value / 100).toFixed(2) + '×' : value + '%');
function settingRow([k, name, desc, min, max, step]) {
  const v = (settingsPage === 'game' ? draftGame : draftLocal)[k];
  let widget;
  if (Array.isArray(min) || Object.hasOwn(fieldChoices, k)) {
    const choices = Array.isArray(min) ? min.map((n) => [n, n + ' seconds']) : Object.entries(min);
    widget =
      '<span class="selectbox"><select id="opt-' +
      k +
      '">' +
      choices
        .map(
          ([value, label]) =>
            '<option value="' + value + '" ' + (v === value ? 'selected' : '') + '>' + label + '</option>',
        )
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
    const updateRange = () => {
      const display = readout(k, +input.value);
      fillRange(input);
      input.nextElementSibling.textContent = display;
      input.setAttribute('aria-valuetext', display);
    };
    if (input.type === 'range') updateRange();
    input.oninput = () => {
      let obj = settingsPage === 'game' ? draftGame : draftLocal;
      obj[k] = Object.hasOwn(fieldChoices, k)
        ? input.value
        : input.type === 'checkbox'
          ? input.checked
          : input.type === 'range'
            ? input.value / 100
            : +input.value;
      if (input.type === 'range') {
        updateRange();
        if (k === 'music' && settingsPage === 'launcher') audio.volume = obj[k];
      }
      if (k === 'rotate') $('#opt-seconds').disabled = !obj.rotate || draftGame.steady;
      if (k === 'fx' && obj.fx) clickFx();
    };
  });
  if ($('#opt-seconds')) $('#opt-seconds').disabled = !draftLocal.rotate || draftGame.steady;
}
function controlsView() {
  const controls = controlRows(draftGame);
  const labels = ['Action', 'Keyboard', 'Controller', 'Touch'];
  const areas = controls.filter((row) => row.length === 1).map(([title]) => title);
  let visible = true;
  $('#setbody').innerHTML =
    '<div class="binding-filters"><div class="devices" role="group" aria-label="Input device">' +
    labels
      .slice(1)
      .map(
        (name, i) =>
          '<button aria-pressed="' + (i + 1 === device) + '" data-device="' + (i + 1) + '">' + name + '</button>',
      )
      .join('') +
    '</div><span class="selectbox"><select id="binding-group" aria-label="Control group"><option value="">All controls</option>' +
    areas.map((area) => '<option' + (bindingGroup === area ? ' selected' : '') + '>' + area + '</option>').join('') +
    '</select>' +
    icon('down') +
    '</span></div><table><thead><tr><th scope="col">Action</th><th scope="col">' +
    labels[device] +
    (device === 1 ? ' · ' + fieldChoices.keyPreset[draftGame.keyPreset] : '') +
    '</th></tr></thead><tbody>' +
    controls
      .filter((row) => {
        if (row.length === 1) visible = !bindingGroup || bindingGroup === row[0];
        return visible;
      })
      .map((row) =>
        row.length === 1
          ? '<tr><th colspan="2">' + row[0] + '</th></tr>'
          : '<tr><td>' + row[0] + '</td><td>' + esc(row[device]) + '</td></tr>',
      )
      .join('') +
    '</tbody></table><p class="hint">Available controls depend on your location and equipment. ' +
    (device === 1
      ? 'Edit on-foot controls in the game under Settings → Key bindings.'
      : 'Open Settings → Key bindings in the game for the current list.') +
    '</p>';
  $('#binding-group').onchange = (event) => {
    bindingGroup = event.target.value;
    controlsView();
    $('#setbody').scrollTop = 0;
    $('#binding-group').focus({ preventScroll: true });
  };
  $$('[data-device]').forEach(
    (b) =>
      (b.onclick = () => {
        device = +b.dataset.device;
        controlsView();
        $('[data-device="' + device + '"]').focus({ preventScroll: true });
      }),
  );
}
function systemRows() {
  return [
    ['Connection', navigator.onLine ? 'Online' : 'Offline'],
    ['WebGPU', gpuReport[gpuState]],
    ['Screen', window.screen.width + ' × ' + window.screen.height],
    ['Orientation', matchMedia('(orientation: landscape)').matches ? 'Landscape' : 'Portrait'],
    ['News revision', feed.revision],
    ['Last check', failedCheck ? 'Saved copy' : verifiedAt ? new Date(verifiedAt).toLocaleTimeString() : 'Not checked'],
  ];
}
function updateSystem() {
  if (!settings.open || settingsPage !== 'system') return;
  const rows = systemRows();
  $$('#setbody dd').forEach((item, i) => (item.textContent = rows[i][1]));
  $('#recheck').disabled = gpuState === 'checking';
  $('#check-now').disabled = syncing;
}
window.addEventListener('resize', updateSystem);
document.addEventListener('launcher-status', updateSystem);
function systemView() {
  $('#setbody').innerHTML =
    '<h3>System check</h3><dl>' +
    systemRows()
      .map(([k, v]) => '<div><dt>' + k + '</dt><dd>' + esc(v) + '</dd></div>')
      .join('') +
    '</dl><p class="hint">Stargrim needs an internet connection and WebGPU. On a phone or tablet, turn the screen sideways to play.</p><div class="system-actions"><button id="recheck" class="action">Check graphics</button><button id="check-now" class="minor">' +
    icon('refresh') +
    'Check for updates</button></div>';
  $('#recheck').disabled = gpuState === 'checking';
  $('#recheck').onclick = checkGraphics;
  $('#check-now').disabled = syncing;
  $('#check-now').onclick = () => refresh(true);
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
  if (gameTab) {
    content.innerHTML =
      '<div class="devices" role="group" aria-label="Game settings">' +
      Object.keys(gameGroups)
        .map(
          (label) =>
            '<button data-group="' + label + '" aria-pressed="' + (gameGroup === label) + '">' + label + '</button>',
        )
        .join('') +
      '</div><div id="game-options"></div><p class="hint">' +
      (sameHost
        ? 'The game uses these settings the next time you start it here.'
        : 'This preview saves settings locally. The live game uses separate storage.') +
      '</p>';
    const displayGroup = (label) => {
      gameGroup = label;
      content.scrollTop = 0;
      $$('[data-group]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.group === label));
      $('#game-options').innerHTML =
        gameGroups[gameGroup].map(settingRow).join('') +
        (label === 'Gameplay'
          ? '<p class="hint">In Sol Court or aboard your vessel, open Settings → Gameplay to pause, resume or replay First Watch.</p>'
          : '');
      setValues();
    };
    $$('[data-group]').forEach((b) => (b.onclick = () => displayGroup(b.dataset.group)));
    displayGroup(gameGroup);
    $('[data-group][aria-pressed=true]').scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return;
  }
  content.innerHTML = '<h3>Launcher preferences</h3>' + launcherFields.map(settingRow).join('');
  setValues();
}
function openSettings(page = 'game') {
  syncPreferences();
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
    if (settingsPage === 'game') draftGame = { ...defaults(), customKeys: game.customKeys };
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
// A game tab may have changed other controls while this dialog was open.
function mergedPreferences(saved, original, draft) {
  for (const key of Object.keys(draft)) if (draft[key] !== original[key]) saved[key] = draft[key];
  return saved;
}
let temporary = false;
function saveSettings() {
  const current = temporary ? game : readGame();
  const next = mergedPreferences({ ...current }, game, draftGame);
  const nextLocal = mergedPreferences(temporary ? { ...local } : readLocal(), local, draftLocal);
  const saved = { ...get(PREFS, {}), ...next };
  if (!next.volume && current.volume) saved.restoreVolume = current.volume;
  const resetRotation = local.rotate !== nextLocal.rotate || game.steady !== next.steady;
  const storedGame = put(PREFS, saved),
    storedLocal = put(LOCAL, nextLocal);
  temporary = !storedGame || !storedLocal;
  game = next;
  local = nextLocal;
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
// Collect changes made in another tab even when a draft is canceled. A volume
// change elsewhere must not restart a carousel the reader paused by hand.
function syncPreferences() {
  if (!temporary) {
    const nextGame = readGame();
    const nextLocal = readLocal();
    if (game.steady !== nextGame.steady || local.rotate !== nextLocal.rotate)
      playing = !nextGame.steady && nextLocal.rotate;
    game = nextGame;
    local = nextLocal;
    applyMotion();
    syncRotation();
  }
  audio.volume = local.music;
}
settings.addEventListener('close', syncPreferences);
$('#gear').onclick = () => openSettings();
$('#system').onclick = () => openSettings('system');
window.addEventListener('storage', (e) => {
  if (!settings.open && (!e.key || e.key === PREFS || e.key === LOCAL)) syncPreferences();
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
