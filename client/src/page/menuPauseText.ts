// Starfarer, the search team's records, the commander and settings share one pause snapshot.
import { plainText as plain } from './starfarerService.ts';
import { inMission } from '../platform/missionAccess.ts';
import type { Starfarer } from '../platform/starfarer.ts';
import { campaignWeapon } from './weaponInspection.ts';
import { socialPanel, socialDialog } from './socialPanel.ts';
import { settingsPanel, settingSlider, settingToggle, type SettingsSection } from './settingsPanel.ts';
import { pauseTabs } from './menuKeys.ts';
import { identityCard, inspectionTitle } from './starfarerCard.ts';
import { briefingZ } from '../platform/briefings.ts';
import { pauseHeader } from './commanderBanner.ts';
import type { GunCarried, Paused, Prefs } from '../platform/messages.ts';
import { commanderDialogs, commanderPanel, type CommandView } from './commanderCard.ts';
import { stampMask } from './menuText.ts';
import { cell, inventory, line, orbitalGuide, symbol } from './pauseInventory.ts';

export { pauseTabs };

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
  const frag = run.touch ? 'Throw' : run.pad ? 'RB' : 'G';
  const { call } = orbitalGuide(run);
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
    throw: ['Deploy the orbital beacon', call],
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
    return ['Throw drill', `Frags are unlimited. ${call} Repeat after pickup.`];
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
  const { name, status } = orbitalGuide(run);
  return (
    '<div class="ord"><span>' +
    name +
    '</span><strong>' +
    status +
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
        return `<section class="record${found ? ' found' : ''}">
          <div><b>0${member.id}</b>${cell(8)}<div><h3>${plain(member.name)}</h3><small>${plain(member.role)}</small></div>
          <span>${found ? 'Recovered' : 'Missing'}</span></div>
          ${found ? `<blockquote>“${plain(member.line)}”</blockquote>` : ''}
        </section>`;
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
  const court = run.social?.place === 'space';
  const deck = run.step === 'orbit' || run.step === 'meeting';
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
        ...(court
          ? [
              ['Interact', 'E / Enter', 'A', 'Tap'],
              ['Back', 'Q / Backspace', 'B', 'Back'],
              ['Board vessel', 'Hold N', 'Hold Y', 'Hold Vessel'],
              ['Social', 'P', 'Start', 'Social'],
            ]
          : deck
            ? [['Return to Sol Court', 'Hold N', 'Hold Y', 'Hold Sol Court']]
            : [
                camera,
                ['Wrist map', 'M', 'View', 'Wrist map'],
                ['Track task', 'Up / Down', 'D-pad up / down', 'Tap pin or task'],
                ['Zoom map', 'E / Enter', 'A', 'Tap map'],
                ['Close map', 'Esc / M', 'B / View', 'Tap ×'],
                ...(inMission(run.step, run.practice, run.drill) ? [['Starfarer', 'I', 'Start', 'Pause']] : []),
                ['Jump / Mantle / Climb', 'Space', 'LB', 'Jump / Mantle / Climb'],
                ['Crouch / Slide', 'C', 'R3', 'Low / Slide'],
                ...(run.drill || run.practice ? [] : [['Boost pack', 'Space in air', 'LB in air', 'Boost in air']]),
                ['Interact', 'E', 'A', 'Use'],
                ...(inMission(run.step, run.practice, run.drill)
                  ? [['Inspect Utility', 'F', 'D-pad left', 'Utility']]
                  : []),
                ['Frag grenade', 'G', 'RB', 'Throw'],
                ['Call orbital', 'Hold Q + number', 'Hold ↑ + face button', 'Orbitals / item'],
                ...(run.ordnance === 'ready' ? [['Throw armed beacon', 'Q', 'D-pad up', 'Cast']] : []),
                ...(run.drill ? [['Change hand', 'H', 'D-pad right', 'Hand']] : []),
                ['Fire / Aim', 'Click / RMB or J / K', 'RT / LT', 'Fire / Aim'],
                ['Quick cut', 'B', 'Tap B', 'Quick cut'],
                ...(run.boost === null
                  ? [
                      ['Draw / Sheathe blade', 'Z', 'Hold B', 'Draw blade / Sheathe'],
                      ['Strike / Chain', 'Hold click or J', 'Hold RT', 'Hold Strike'],
                      ['Heavy', 'RMB or K', 'LT', 'Heavy'],
                      ['Lunge', 'L', 'Sprint + RT', 'Lunge'],
                      ['Plunge', 'N', 'In air + RT', 'Plunge'],
                    ]
                  : []),
                ['Reload', 'R', 'X', 'R'],
                ['Switch weapon', 'X / 1 / 2', 'Y', 'Swap'],
              ]),
        ['Mute / Unmute', 'U', 'Settings', 'Settings'],
        ...(court ? [] : [['Pause / Resume', 'P / Esc', 'Start', 'II / Resume']]),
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
    '</tbody></table>' +
    (court || deck
      ? ''
      : run.rescue
        ? '<div class="controlhint">Hold interact near your squadmate until the bar fills. Letting go or moving away resets progress.</div>'
        : '<div class="controlhint">Aim in third person to look over your shoulder. Crouch while sprinting to slide. Jump toward a ledge and keep moving into it to mantle or climb.' +
          (run.drill || run.practice || run.boost !== null
            ? ''
            : ' Call the boost pack at the west relay or outside. Jump again in midair to boost.') +
          '</div>')
  );
}

function pauseSettings(run: Paused, prefs: Prefs, touchScreen: boolean): string {
  const gain = (id: 'volume' | 'speech' | 'effects' | 'music' | 'ambience', label: string, hint: string) =>
    settingSlider(id, label, hint, prefs[id] ?? 1, 0, 1, 0.01, '%');
  const speed = (id: 'sens' | 'padSens' | 'adsSens', label: string, hint: string) =>
    settingSlider(id, label, hint, prefs[id] ?? 1, 0.25, 2, 0.05, '×');
  const sections: SettingsSection[] = [
    {
      id: 'audio',
      title: 'Audio',
      summary: 'Sound levels',
      body:
        gain('volume', 'Master volume', 'All game audio. Press U to mute.') +
        gain('music', 'Music', 'Mission score, arrival and Sol Court.') +
        gain('effects', 'Sound effects', 'Weapons, movement and impacts.') +
        gain('speech', 'Speech', 'Radio calls and conversations.') +
        gain('ambience', 'Ambience', 'Background sound in mission areas.'),
    },
    {
      id: 'controls',
      title: 'Controls',
      summary: 'Look and aim',
      body:
        speed('sens', 'Look sensitivity', 'Mouse and touch camera speed.') +
        speed('adsSens', 'Aim sensitivity', 'Camera speed while aiming down sights.') +
        speed('padSens', 'Controller sensitivity', 'Turn speed on the right stick.') +
        settingToggle('invertY', 'Invert vertical look', 'Reverse the camera’s up and down movement.', !!prefs.invertY),
    },
    {
      id: 'gameplay',
      title: 'Gameplay',
      summary: 'Combat assistance',
      body:
        settingToggle('assist', 'Aim assistance', 'Make it easier to hit a target near the reticle.', prefs.assist) +
        settingToggle('story', 'Reduced damage', 'Take less damage from enemy attacks.', prefs.story) +
        settingToggle('hitMarkers', 'Hit markers', 'Show confirmation around the reticle.', prefs.hitMarkers !== false),
    },
    {
      id: 'display',
      title: 'Display',
      summary: 'Performance and effects',
      body:
        settingToggle(
          'saver',
          touchScreen ? 'Battery saver' : 'Frame limit',
          'Limit rendering to 30 frames per second.',
          prefs.saver,
        ) +
        settingToggle('blood', 'Blood effects', 'Show combat wounds, spray and blood trails.', prefs.blood !== false) +
        settingSlider(
          'damageFlash',
          'Damage flash',
          'Adjust the red flash when hit. Low health warnings stay visible.',
          prefs.damageFlash ?? 1,
          0,
          1,
          0.05,
          '%',
        ) +
        settingSlider(
          'shake',
          'Camera shake',
          'Impact shake when reduced motion is off.',
          prefs.shake ?? 1,
          0,
          1,
          0.05,
          '%',
        ) +
        '<div class="app" id="app"></div>',
    },
    {
      id: 'access',
      title: 'Accessibility',
      summary: 'Motion and captions',
      body:
        settingToggle(
          'steady',
          'Reduced motion',
          'Limit camera movement, flashes and animated effects.',
          prefs.steady,
        ) +
        settingToggle(
          'largeCaptions',
          'Large captions',
          'Enlarge radio dialogue and mission messages.',
          !!prefs.largeCaptions,
        ),
    },
    { id: 'bindings', title: 'Key bindings', summary: 'Control reference', body: pauseControls(run) },
  ];
  const footer =
    (run.practice ? '' : '<button type="button" id="clear">Reset settings</button>') +
    `<button type="button" id="return">${run.practice ? 'Back to title' : 'Save & title'}</button>`;
  const note = run.practice ? 'Practice keeps your campaign save intact.' : 'Changes take effect immediately.';
  return settingsPanel(sections, footer, note);
}

export const faceless = (step: string): boolean => ['survey', 'descent', 'wake'].includes(step);

// Service tags are inspected from the pack, just like its other recovered items.
function tagDialog(run: Paused) {
  return `<dialog id="pTagsCard" aria-labelledby="pTagsTitle">
   ${inspectionTitle('pTags', 'Service tags', symbol(1))}
   <div class="pTagRecords">${line('Search team 04', stampMask(run.tags) + ' / 3')}${pauseDossier(run)}</div>
 </dialog>`;
}

export function pausedCard(
  run: Paused,
  prefs: Prefs,
  touchScreen = false,
  person: Starfarer | null = null,
  record: CommandView['record'] = null,
  banner: NonNullable<CommandView['banner']> = {},
  titles?: CommandView['titles'],
): string {
  const known = !faceless(run.step);
  const command: CommandView = {
    banner,
    ...(known && titles && { titles }),
    ...(known && run.commanderProgress && { progress: run.commanderProgress }),
    canDress: !!run.canDress,
    record: known ? record : null,
    profile: known
      ? { origin: run.origin, path: run.path, ...(run.commanderLook && { look: run.commanderLook }) }
      : null,
  };
  const field = inMission(run.step, run.practice, run.drill);
  const tabArt = { Starfarer: 0, Commander: 2, Social: 1, Settings: 3 };
  const tabs = pauseTabs
    .map((name, j) =>
      !field && j === 0
        ? ''
        : `<button class="pTab" id="pauseTab${j}" role="tab" aria-controls="pauseView${j}">${symbol(tabArt[name])} ${name}</button>`,
    )
    .join('');
  const content = [
    field ? inventory(run, person) : '',
    commanderPanel(command, run),
    socialPanel(),
    pauseSettings(run, prefs, touchScreen),
  ]
    .map((html, j) =>
      !html
        ? ''
        : `<section role="tabpanel" id="pauseView${j}" aria-labelledby="pauseTab${j}" tabindex="0" hidden>${html}</section>`,
    )
    .join('');
  const location =
    run.social?.place === 'space'
      ? 'Sol Court'
      : run.drill
        ? 'Throw drill'
        : run.practice
          ? 'Vault practice'
          : ['meeting', 'orbit'].includes(run.step)
            ? 'Iron Vow'
            : 'The Hollow Orbit';
  const seconds = Math.floor(Math.max(0, run.time));
  const time = [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':');
  const previous = run.pad ? 'LB' : 'Q';
  const next = run.pad ? 'RB' : 'E';
  const hint = (key: string) => (run.touch ? '' : `<kbd aria-hidden="true">${key}</kbd>`);
  return `<div id="pause" role="dialog" aria-modal="true" aria-label="Stargrim pause menu"${prefs.steady ? ' data-reduced-motion' : ''}>
 ${pauseHeader(location, time, run.touch ? '' : run.pad ? 'Start' : 'Esc', command.banner)}
 <nav role="tablist" aria-label="Pause menu">${hint(previous)}${tabs}${hint(next)}</nav>${content}${field && run.tags ? tagDialog(run) : ''}${commanderDialogs(command)}${socialDialog()}${field && person ? identityCard(person, run) : ''}${field && run.primary && !run.rescue ? campaignWeapon(run.primary) : ''}</div>`;
}
