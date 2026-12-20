// The original Pause v2 shell, with the local player, real equipment, recovered
// team records and settings supplied by The Hollow Orbit instead of range fixtures.
import { briefingZ } from '../platform/briefings.ts';
import { artAt } from '../platform/art.ts';
import type { GunCarried, Paused, Prefs } from '../platform/messages.ts';
import { memoryOf, originList, recordActions, stampMask } from './menuText.ts';
import { boostHint, character, inventory, line, plain, symbol } from './pauseInventory.ts';

export const pauseTabs = ['Inventory', 'Squad', 'Commander', 'Settings'];

/** The objective the pause menu names, and what it says of it. */
export function pauseObjective(run: Paused): readonly [string, string] {
  const { live, mask, recover, linked } = run;
  if (run.rescue) {
    const { order, action, hint } = run.rescue;
    return [plain(order), plain(hint ? action + ' ' + hint : action)];
  }
  if (run.transmat) {
    const { order, action, hint } = run.transmat;
    const wave = run.step === 'siege' ? 'Dorset wave 0' + run.wave + '. ' : '';
    return [plain(order), plain(wave + action + (hint ? ' ' + hint : ''))];
  }
  const frag = run.touch ? 'Frag' : run.pad ? 'RB' : 'G';
  const cast = run.touch ? 'Cast' : run.pad ? 'D-pad up' : 'Q';
  const climb = run.touch ? 'Climb' : run.pad ? 'LB' : 'Space';
  const map = run.touch ? 'the wrist map' : run.pad ? 'View' : 'M';
  if (linked === 2 && (run.step === 'pad' || run.step === 'breach' || run.step === 'survivors')) {
    if (run.step === 'pad')
      return live
        ? ['Clear the relay yard', 'Drive off the remaining Dorset riflemen. Check the wrist map for contacts.']
        : ['Power the transmat', 'Return to the blue platform and interact to start charging.'];
    if (live) return ['Clear the area', 'Eliminate the remaining Lattice before moving on.'];
    if (run.step === 'breach')
      return ['Enter the archive', 'Follow the amber diamond back to the central passage and through the open lock.'];
    if (run.step === 'survivors')
      return [
        'Reach the drop zone',
        'Follow the diamond back to the central passage. Recover any team tags you want before calling in support.',
      ];
  }
  // The pause objective, wrist and radio reveal each destination on approach.
  if (!linked && run.furthestZ !== undefined && (!recover || run.tags & (1 << (recover.id - 1)))) {
    if (run.step === 'search' && run.furthestZ > briefingZ.search)
      return ['Reach the intake', 'Follow the lower passage. Check ' + map + ' at the turns.'];
    if (run.step === 'breach' && run.furthestZ > briefingZ.breach)
      return run.age < 13.28
        ? ['Survive first contact', 'Watch the vents and keep a clear line of retreat.']
        : ['Reach the power deck', 'Follow the passage beyond the broken door.'];
    if (run.step === 'survivors' && run.furthestZ > briefingZ.survivors)
      return ['Reach the archive', 'Follow the passage beyond the power lock. Look for the team’s tags.'];
  }
  const what: Readonly<Record<string, readonly [string, string]>> = {
    survey: ['Locate the wreck', 'Search Team 04 has landed on the outskirts of Raum.'],
    descent: ['Search the lower decks', 'The frigate belongs to Deep Reach. Your team was sent to investigate.'],
    wake: ['Regain your footing', 'Check your suit and identify yourself.'],
    eyes: ['Check your gear', 'Your weapon is missing.'],
    radio: ['Answer Commander Venn', 'Your commander is calling from above the wreck.'],
    search: [
      'Recover your weapon',
      'Interact beside the weapon at the amber diamond. Use ' + map + ' to check the route and tasks.',
    ],
    breach: [
      linked ? 'Reset the last breaker' : 'Reset both breakers',
      'From the yellow line, use ' +
        frag +
        ' to blast the west seal. Mantle the east ledge. Interact inside each ring.',
    ],
    survivors: [
      linked ? 'Copy the last recording' : 'Copy both recordings',
      'Press ' +
        climb +
        ' to climb the yellow ledge to the west recorder, and hold position while it copies. Follow the east recorder’s carrier. Then clear the archive.',
    ],
    throw: [
      'Deploy the orbital beacon',
      run.ordnance === 'ready'
        ? 'Aim and press ' + cast + ' to throw the Gatling beacon.'
        : 'Press ' + cast + ' to open Orbitals. Select Gatling, arm the beacon and press ' + cast + ' again to throw.',
    ],
    inbound: ['Wait for the drop', 'Watch the beacon for the incoming Gatling.'],
    heavy: ['Collect the Gatling', 'Interact at the drop to equip the Gatling. Your primary stays in the first slot.'],
    vault: ['Enter the vault', 'Take the Gatling through the pressure ring.'],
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
    pad: [
      linked ? 'Link the last relay' : 'Link the ground relays',
      'Expect Dorset riflemen at both relays. Move between bursts. Link the relays inside the amber rings, then clear the yard.',
    ],
    siege: ['Defend the transmat', 'Dorset wave 0' + run.wave + '. Hold until Fletcher arrives. Watch the flanks.'],
    strafe: [
      'Return to the ring',
      'Fletcher has the riflemen. Move back to the platform and wait for the ring to light.',
    ],
    extract: ['Step into the ring', 'Move to the center of the platform and interact to board Iron Vow.'],
    meeting: ['Report to Venn', 'You made it back to the command vessel.'],
    orbit: ['Aboard Iron Vow', 'Walk the command bay. Your search on Raum is complete.'],
  };
  if (run.drill && ['heavy', 'throw'].includes(run.step))
    return [
      'Throw drill',
      'Frags are unlimited. Open Orbitals, arm the Gatling and press ' +
        cast +
        ' to throw. Practice again after pickup.',
    ];
  if (recover && !(run.tags & (1 << (recover.id - 1))) && !live)
    return [
      'Recover a team tag',
      'Interact beside ' +
        plain(recover.name) +
        ' to save the tag. Step away and interact again to play the recording.',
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
  const name = ['Orbital support', 'Ordnance / Gatling', 'Field supplies', 'Kinetic strike'][run.orbital ?? 1];
  const call =
    run.step === 'heavy' && run.ordnance !== 'ready'
      ? 'Awaiting pickup'
      : run.ordnance === 'inbound'
        ? 'Inbound · ' + Math.max(0, 2.39 - (run.flightAge ?? run.age)).toFixed(1) + ' s'
        : run.ordnance === 'spent'
          ? run.step === 'siege' || run.step === 'pad'
            ? 'Select on wrist'
            : 'Delivered'
          : run.ordnance === 'ready'
            ? 'Beacon armed'
            : ['throw', 'pad', 'siege'].includes(run.step)
              ? 'Select on wrist'
              : 'Offline';
  return (
    '<div class="ord"><span>' +
    name +
    '</span><strong>' +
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

/** The Mission tab: the objective, the caption last heard, and the route with where the recruit stands on it. */
export function pauseVessel(run: Paused): string {
  const [task, detail] = pauseObjective(run);
  const { step } = run;
  const aboard = ['orbit', 'meeting'].includes(step);
  const current =
    step === 'survey'
      ? 0
      : ['descent', 'wake', 'create', 'eyes', 'history', 'radio', 'search'].includes(step)
        ? 1
        : ['breach', 'survivors'].includes(step)
          ? 2
          : ['throw', 'inbound', 'heavy', 'vault', 'awaken', 'boss', 'exit'].includes(step)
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
  const boost = boostHint(run);
  const camera = ['Switch view', 'V', 'D-pad down', 'Camera'];
  const controls = run.rescue
    ? [
        ['Move', 'WASD', 'Left stick', 'Drag left'],
        ['Look', 'Mouse / arrows', 'Right stick', 'Drag right'],
        camera,
        ['Carry / Set down', 'E', 'A', 'Use'],
        ['Revive', 'Hold E', 'Hold A', 'Hold USE'],
        ['Wrist map', 'M', 'View', 'Wrist'],
        ['Pause / Resume', 'P / Esc', 'Start', 'II / Resume'],
      ]
    : [
        ['Move / Sprint', 'WASD / Shift', 'Left stick / L3', 'Drag left / farther'],
        ['Look', 'Mouse / arrows', 'Right stick', 'Drag right'],
        camera,
        ...(['orbit', 'meeting'].includes(run.step) ? [] : [['Wrist map', 'M', 'View', 'Wrist']]),
        ['Inventory', 'I', 'Start', 'Pause'],
        ['Jump / Mantle / Climb', 'Space', 'LB', 'Jump / Mantle / Climb'],
        ['Crouch / Slide', 'C', 'R3', 'Low / Slide'],
        ...(boost ? [['Boost pack', 'Space in air', 'LB in air', 'Boost in air']] : []),
        ['Interact', 'E', 'A', 'Use'],
        ['Frag grenade', 'G', 'RB', 'Frag'],
        ['Select orbital', 'O / Enter', 'D-pad up / A', 'Payload / Arm'],
        ['Focus map / orbitals', 'Left / Right', 'D-pad left / right', 'Tap control'],
        ['Choose route / payload', 'Up / Down', 'D-pad up / down', 'Tap item'],
        ['Confirm', 'E / Enter', 'A', 'Tap action'],
        ['Throw armed beacon', 'Q', 'D-pad up', 'Cast'],
        ...(run.drill ? [['Change hand', 'H', 'D-pad right', 'Hand']] : []),
        ['Fire / Aim', 'Click / RMB or J / K', 'RT / LT', 'Fire / Aim'],
        ['Reload', 'R', 'X', 'R'],
        ['Switch weapon', 'X / 1 / 2', 'Y', 'Swap'],
        ['Mute / Unmute', 'U', 'Settings', 'Settings'],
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
    '</tbody></table><div class="controlhint">' +
    (run.rescue
      ? 'Hold interact near your squadmate until the bar fills. Letting go or moving away resets progress.'
      : 'Aim in third person to look over your shoulder. Crouch while sprinting to slide. Jump toward a yellow ledge to climb.' +
        (boost ? ' ' + boost : '')) +
    '</div>'
  );
}

/** The Settings tab, as `prefs` stand, with the battery saver on a `touchScreen`. */
function pauseSettings(run: Paused, prefs: Prefs, touchScreen: boolean): string {
  const sliders = (
    [
      ['volume', 'Master volume'],
      ['speech', 'Speech'],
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
        (key !== 'sens' ? 'min="0" max="1" step=".01"' : 'min=".25" max="2" step=".05"') +
        ' value="' +
        (prefs[key] ?? 1) +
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
    // The desktop app's own part, filled by the menus where the page runs in the app.
    '</div></div><div class="app" id="app"></div><div class="local"><span>' +
    (run.storable ? 'This pilot is saved on this device.' : 'This pilot lasts one session.') +
    '</span><button class="subtle" id="clear">Clear local record</button></div>'
  );
}

export const faceless = (step: string): boolean => ['survey', 'descent', 'wake'].includes(step);

function squad(run: Paused): string {
  return `<article class="pPane pScroll" tabindex="0">
 ${line('Search team 04')}
 <div class="pName"><h4>Unaffiliated</h4><h2 data-alias></h2></div>
 ${pauseVessel(run)}</article>
 <article class="pPane pScroll" tabindex="0">${line('Team tags', stampMask(run.tags) + ' / 3')}
 ${pauseDossier(run)}</article>`;
}

function command(run: Paused): string {
  const known = !faceless(run.step);
  const aboard = ['meeting', 'orbit'].includes(run.step);
  return `<article class="pPane pCard">
 <div class="pHead">${symbol(2)}<div><h4>Commander</h4><h2 data-alias></h2></div></div>
 ${character(true, !known)}
 <div class="pDetails"><div><span>Origin</span>${known ? originList[run.origin] : 'Unknown'}</div><p>${known ? memoryOf(run, []).memory : 'Recover your field record.'}</p></div>
 </article>
 <article class="pPane pScroll" tabindex="0">${line('Field record', run.practice ? 'Practice' : recordActions[run.save] || 'Raum')}
 ${aboard ? '<p>Field kit stowed aboard Iron Vow.</p>' : pauseGun(run.primary, 1) + pauseGun(run.support, 2) + pauseBeacon(run)}
 </article>`;
}

export function pausedCard(run: Paused, prefs: Prefs, touchScreen = false): string {
  const tabs = pauseTabs
    .map(
      (name, j) =>
        `<button class="pTab" id="pauseTab${j}" role="tab" aria-controls="pauseView${j}">${symbol(j)} ${name}</button>`,
    )
    .join('');
  const settings = `<article class="pPane pScroll" tabindex="0">
 ${line('Settings')}${pauseSettings(run, prefs, touchScreen)}
 <button class="pSmall" id="return">${run.practice ? 'Back to title' : 'Save & title'}</button></article>
 <article class="pPane pScroll" tabindex="0">${line('Controls')}${pauseControls(run)}</article>`;
  const content = [inventory(run, faceless(run.step)), squad(run), command(run), settings]
    .map(
      (html, j) =>
        `<section role="tabpanel" id="pauseView${j}" aria-labelledby="pauseTab${j}" tabindex="0" hidden>${html}</section>`,
    )
    .join('');
  const location = run.drill
    ? 'Throw drill'
    : run.practice
      ? 'Vault practice'
      : ['meeting', 'orbit'].includes(run.step)
        ? 'Iron Vow'
        : 'The Hollow Orbit';
  return `<div id="pause" role="dialog" aria-modal="true" aria-label="Stargrim pause menu">
 <header><img src="${artAt('pause/logo')}" alt="Stargrim"><span><i></i> Raum <b>/</b> ${location}</span>
 <button id="continue">Resume${run.touch ? '' : '<kbd>' + (run.pad ? 'Start' : 'Esc') + '</kbd>'}</button></header>
 <nav role="tablist" aria-label="Pause menu">${tabs}</nav>${content}</div>`;
}
