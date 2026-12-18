// The pause menu's words, as ChatGPT built them (`src/interface.js`): a read-only view of one look at the run, made
// from the state the game sends. Its tabs never change the mission, spend a charge or duplicate an inventory slot.
import type { GunCarried, Paused, Prefs } from '../platform/messages.ts';
import { badge, button, card, originList, person, recordActions, stampMask } from './menuText.ts';

export const pauseTabs = ['Mission', 'Loadout', 'Team tags', 'Controls', 'Settings'];

/** The objective the pause menu names, and what it says of it. */
export function pauseObjective(run: Paused): readonly [string, string] {
  const { live, mask, recover } = run;
  const what: Readonly<Record<string, readonly [string, string]>> = {
    survey: ['Locate the wreck', 'Search Team 04 has landed on the outskirts of Raum.'],
    descent: ['Search the lower decks', 'The frigate belongs to Deep Reach. Your team was sent to investigate.'],
    wake: ['Regain your footing', 'Check your suit and identify yourself.'],
    eyes: ['Check your gear', 'Your weapon is missing.'],
    radio: ['Answer Commander Venn', 'Your commander is calling from above the wreck.'],
    search: ['Recover your weapon', 'Follow the amber diamond. Approach the weapon and interact to pick it up.'],
    throw: ['Deploy the beacon', 'Call down a Gatling. Check Controls for your beacon command.'],
    inbound: ['Wait for the drop', 'The transmat will deliver a support weapon at the landing point.'],
    heavy: ['Collect the Gatling', 'Move close to the drop and interact. Your primary stays with you.'],
    breach: live
      ? ['Clear the passage', 'Skitterlings move close to the deck. Aim low and track them between shots.']
      : ['Find the search team', 'Follow the passage through the lower decks.'],
    survivors: live
      ? ['Fight through the Lattice', 'Clear the passage. Look for amber lights beside the fallen.']
      : ['Reach the vault', 'Follow the passage. Check the fallen for recordings before you leave.'],
    vault: ['Enter the vault', 'Move past the lower decks toward the outer lock.'],
    awaken: ['The Bulwark', 'The vault has sealed. Watch the two amber growths on its shoulders.'],
    boss:
      mask === 3
        ? ['Destroy the exposed core', 'Aim at the chest. Stand between the three marked lanes before impact.']
        : mask
          ? ['Break the last shoulder', 'Hit the remaining amber growth. Sidestep the marked lane.']
          : [
              'Break both shoulders',
              'Shoot the amber growths on either side of its head. Leave the marked ground before impact.',
            ],
    exit: ['Leave the frigate', 'Take the pressure gate beyond the vault.'],
    emerge: ['Locate the transmat', 'Find the blue ring on the open ground.'],
    pad: ['Power the transmat', 'Move close to the platform and interact to start the charge.'],
    siege: ['Defend the transmat', 'Wave 0' + run.wave + ' is attacking. Keep moving and watch the flanks.'],
    strafe: ['Stay clear of the pass', 'The Fletcher is making a strafing run. Wait for the ring to light.'],
    extract: ['Step into the ring', 'Move to the center of the platform and interact to board Iron Vow.'],
    meeting: ['Report to Venn', 'You made it back to the command vessel.'],
    orbit: ['Aboard Iron Vow', 'Walk the command bay. Your search on Raum is complete.'],
  };
  if (run.drill && ['heavy', 'throw'].includes(run.step))
    return [
      'Throw drill',
      'Practice with unlimited frags or call in a Gatling. You can collect the Gatling to continue the practice run.',
    ];
  if (recover && !(run.tags & (1 << (recover.id - 1))) && !live)
    return [
      'Recover a team tag',
      'Interact beside ' + recover.name + ' to save the recording, or continue to the vault.',
    ];
  return (Object.hasOwn(what, run.step) && what[run.step]) || ['The Hollow Orbit', 'Follow the signal.'];
}

/** A gun's row in the Loadout, as the `number`th slot. */
export function pauseGun(gun: GunCarried | null, number: number): string {
  const slot = number === 1 ? 'Primary' : 'Support';
  if (!gun) return '<div class="gunrow empty"><span>0' + number + ' / ' + slot + '</span><span>Empty</span></div>';
  const { active } = gun;
  const state = active
    ? gun.action === 'reload'
      ? 'Reloading'
      : gun.action === 'equip'
        ? 'Drawing'
        : 'In hand'
    : 'Stowed';
  return (
    '<div class="gunrow' +
    (active ? ' active' : '') +
    '"><span class="weaponArt" aria-hidden="true" style="--gun:' +
    gun.icon +
    '"></span><div><strong>' +
    gun.name +
    '</strong><small>' +
    slot +
    ' · ' +
    state +
    '</small></div><div class="rounds">' +
    gun.ammo +
    '<span> / ' +
    gun.mag +
    '</span><small>' +
    gun.feed +
    '</small></div></div>'
  );
}

/** The beacon's call and the supplies, in the Loadout. */
export function pauseBeacon(run: Paused): string {
  const call =
    run.step === 'heavy'
      ? 'Awaiting pickup'
      : run.ordnance === 'inbound'
        ? 'Inbound · ' + Math.max(0, 2.39 - run.age).toFixed(1) + ' s'
        : run.ordnance === 'spent'
          ? 'Delivered'
          : run.ordnance === 'ready'
            ? 'Ready · 1 call'
            : 'Offline';
  return (
    '<div class="ord"><span>Ordnance / Gatling</span><strong>' +
    call +
    '</strong></div><div class="supplyBrief">Frags · ' +
    (run.drill ? 'Unlimited' : (run.frags || 0) + ' remaining') +
    ' &nbsp; / &nbsp; Medical caches restore up to 40 health.</div>'
  );
}

/** The team's tags, each recovered or missing, with the last words of those recovered. */
export function pauseDossier(run: Paused): string {
  return (
    run.team
      .map((member) => {
        const found = run.tags & (1 << (member.id - 1));
        return (
          '<section class="record' +
          (found ? ' found' : '') +
          '"><div><b>0' +
          member.id +
          '</b> ' +
          member.name +
          ' · ' +
          member.role +
          '<span>' +
          (found ? 'Recovered' : 'Missing') +
          '</span></div>' +
          (found ? '<blockquote>“' + member.line + '”</blockquote>' : '') +
          '</section>'
        );
      })
      .join('') +
    (run.tags ? '' : '<p class="taghint">Recover tags beside the fallen to read their final transmissions here.</p>')
  );
}

const plain = (text: unknown): string =>
  String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** The Mission tab: the objective, the caption last heard, and the route with where the recruit stands on it. */
export function pauseVessel(run: Paused): string {
  const [task, detail] = pauseObjective(run);
  const { step } = run;
  const aboard = ['orbit', 'meeting'].includes(step);
  const current =
    step === 'survey'
      ? 0
      : ['descent', 'wake', 'create', 'eyes', 'history', 'radio', 'search', 'throw', 'inbound', 'heavy'].includes(step)
        ? 1
        : ['breach', 'survivors'].includes(step)
          ? 2
          : ['vault', 'awaken', 'boss', 'exit'].includes(step)
            ? 3
            : aboard
              ? 5
              : 4;
  const stops = ['Raum', 'Wreck', 'Passage', 'Vault', 'Transmat', 'Iron Vow'];
  const path =
    '<ol class="routeLine" aria-label="Search route">' +
    stops
      .map(
        (stop, i) =>
          '<li' + (i === current ? ' aria-current="step"' : i < current ? ' class="done"' : '') + '>' + stop + '</li>',
      )
      .join('') +
    '</ol>';
  const feed = run.note;
  const log = feed ? '<div class="liveNote"><span>' + plain(feed.who) + '</span> “' + plain(feed.text) + '”</div>' : '';
  return (
    '<div class="objective"><small>' +
    (aboard ? 'Debrief' : 'Current objective') +
    '</small><h2>' +
    task +
    '</h2><p>' +
    detail +
    '</p>' +
    log +
    '</div>' +
    path
  );
}

/** The Controls tab: each action's keys, or touch, and the pad's. */
function pauseControls(run: Paused): string {
  const controls = [
    ['Move / Sprint', 'WASD / Shift', 'Left stick / L3', 'Drag left / farther'],
    ['Look', 'Mouse / arrows', 'Right stick', 'Drag right'],
    ['Evade', 'F + direction', 'B + left stick', 'Evade + move'],
    ['Interact', 'E', 'A', 'Use'],
    ['Frag grenade', 'G', 'RB', 'Frag'],
    ['Throw beacon', 'Q', 'Hold LB + Y', 'Cast'],
    ...(run.drill ? [['Change hand', 'H', 'D-pad right', 'Hand']] : []),
    ['Fire / Aim', 'Click / RMB', 'RT / LT', 'Fire / Aim'],
    ['Reload', 'R', 'X', 'R'],
    ['Switch weapon', 'X / 1 / 2', 'Y', 'Swap'],
    ['Pause / Resume', 'P / Esc', 'Start', 'II / Resume'],
  ];
  return (
    '<table id="controls" class="controls"><thead><tr><th>Action</th><th>' +
    (run.touch ? 'Touch' : 'Keyboard') +
    '</th><th>Controller</th></tr></thead><tbody>' +
    controls
      .map(
        ([action, keys, pad, touch]) =>
          '<tr><th scope="row">' + action + '</th><td>' + (run.touch ? touch : keys) + '</td><td>' + pad + '</td></tr>',
      )
      .join('') +
    '</tbody></table><div class="controlhint">Evading costs 24 stamina and takes 1.05 s to recharge. Without directional input, you step back.</div>'
  );
}

/** The Settings tab, as `prefs` stand, with the battery saver on a `touchScreen`. */
function pauseSettings(run: Paused, prefs: Prefs, touchScreen: boolean): string {
  const sliders = (
    [
      ['volume', 'Volume'],
      ['sens', 'Mouse speed'],
    ] as const
  )
    .map(
      ([key, label]) =>
        '<label class="gauge" for="' +
        key +
        '">' +
        label +
        '<output id="val' +
        key +
        '" for="' +
        key +
        '"></output></label><input type="range" id="' +
        key +
        '" ' +
        (key === 'volume' ? 'min="0" max="1" step=".01"' : 'min=".25" max="2" step=".05"') +
        ' value="' +
        prefs[key] +
        '">',
    )
    .join('');
  const checks = (
    [
      ['assist', 'Aim assistance'],
      ['story', 'Reduced damage'],
      ['steady', 'Reduced motion'],
      ...(touchScreen ? ([['saver', 'Battery saver']] as const) : []),
    ] as const
  )
    .map(
      ([key, label]) =>
        '<label class="check"><input type="checkbox" id="' +
        key +
        '" ' +
        (prefs[key] ? 'checked' : '') +
        '>' +
        label +
        '</label>',
    )
    .join('');
  return (
    '<div class="preferences"><div>' +
    sliders +
    '</div><div>' +
    checks +
    '</div></div><div class="local"><span>' +
    (run.storable ? 'This pilot is saved on this device.' : 'This pilot lasts one session.') +
    '</span><button class="subtle" id="clear">Clear local record</button></div>'
  );
}

/** The pause menu whole: its tabs, the recruit's identity, each tab's page, and its footer; the battery saver among
 *  the settings on a `touchScreen`. */
export function pausedCard(run: Paused, prefs: Prefs, touchScreen = false): string {
  const onboard = ['orbit', 'meeting'].includes(run.step);
  const slots = onboard
    ? '<div class="objective"><small>Iron Vow</small><h2>Field kit stowed</h2><p>Your weapons and ordnance are stored aboard the vessel.</p></div>'
    : pauseGun(run.primary, 1) + pauseGun(run.support, 2) + pauseBeacon(run);
  const tabs =
    '<nav class="tabs" role="tablist" aria-label="Pause menu">' +
    pauseTabs
      .map(
        (name, j) =>
          '<button type="button" id="pauseTab' +
          j +
          '" role="tab" aria-controls="pauseView' +
          j +
          '">' +
          name +
          (j === 2 ? '<span> ' + stampMask(run.tags) + '/3</span>' : '') +
          '</button>',
      )
      .join('') +
    '</nav>';
  const views = [pauseVessel(run), slots, pauseDossier(run), pauseControls(run), pauseSettings(run, prefs, touchScreen)]
    .map(
      (html, j) =>
        '<section role="tabpanel" id="pauseView' +
        j +
        '" aria-labelledby="pauseTab' +
        j +
        '" tabindex="0" hidden>' +
        html +
        '</section>',
    )
    .join('');
  const status = (
    [
      ['Health', run.hp],
      ['Stamina', run.stamina],
    ] as const
  )
    .map(
      ([name, value]) =>
        '<div class="stat"><span>' +
        name +
        '</span><b>' +
        Math.ceil(value) +
        '</b><i style="--value:' +
        value +
        '%"></i></div>',
    )
    .join('');
  const cooldown = Math.max(0, 1.05 - (run.time - run.evadeAt));
  const mobility = run.combat
    ? '<div class="evasion"><span>Evade</span><b>' +
      (cooldown ? cooldown.toFixed(2) + ' s' : run.stamina < 24 || run.tired ? 'Recovering' : 'Ready') +
      '</b></div>'
    : '';
  const identity =
    '<div class="identity">' +
    person('Recruit') +
    '<div class="identityFacts">' +
    (run.starter ? originList[run.origin] + ' · ' + run.outfit : 'Search team 04') +
    '</div>' +
    status +
    mobility +
    '</div>';
  return card(
    badge('Search team 04 · Paused', onboard ? 'Iron Vow / Orbit' : 'Raum / The Hollow Orbit') +
      tabs +
      '<div class="fieldbook">' +
      identity +
      '<div class="pages">' +
      views +
      '</div></div>' +
      '<div class="footrow"><div class="keyhelp"><span>' +
      (run.storable ? 'Checkpoint' : 'Session') +
      ' / ' +
      (recordActions[run.save] || 'Raum') +
      '</span><small>' +
      (run.touch ? 'Tap a tab to inspect' : run.pad ? 'LB / RB   Change tab' : 'Q / E   Change tab') +
      '</small></div>' +
      button('return', run.practice ? 'Back to title' : 'Save & title') +
      button('continue', 'Resume', true) +
      '</div>',
    '',
    true,
  );
}

/** Whether the pause menu shows the crest in the portrait's place: before the recruit has identified themself. */
export const faceless = (step: string): boolean => ['survey', 'descent', 'wake'].includes(step);
