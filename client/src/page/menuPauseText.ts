// Starfarer, the search team's records, the commander and settings share one pause snapshot.
import { plainText as plain } from './starfarerService.ts';
import { pauseContext } from '../platform/missionAccess.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import { campaignWeapon } from './weaponInspection.ts';
import { socialPanel, socialDialog } from './socialPanel.ts';
import { settingsPanel, settingSlider, settingToggle, type SettingsSection } from './settingsPanel.ts';
import { pauseStart, pauseTabs } from './menuKeys.ts';
import { identityCard, inspectionTitle } from './starfarerCard.ts';
import { pauseHeader } from './commanderBanner.ts';
import type { GunCarried, Paused, Prefs } from '../platform/messages.ts';
import { commanderDialogs, commanderPanel, type CommandView } from './commanderCard.ts';
import { cell, inventory, line, orbitalGuide, symbol } from './pauseInventory.ts';
import { missionRoute, pauseObjective } from './introObjective.ts';
import { DEFAULT_VESSEL } from '../platform/vesselName.ts';
import { stageOf } from '../platform/introStage.ts';
import { pieceOf } from '../platform/ordnance.ts';

export { pauseTabs };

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
    ' &nbsp; / &nbsp; Trauma kits restore up to 40 health.</div>'
  );
}

const brings = ({ brought }: Paused, id: string) => !!brought?.some((slot) => pieceOf(slot)?.id === id);

/** The tags brought back, each with the last words on it. */
const pauseDossier = (run: Paused): string =>
  run.team
    .filter((member) => run.tags & (1 << (member.id - 1)))
    .map(
      (member) => `<section class="record">
          <div><b>0${member.id}</b>${cell(8)}<div><h3>${plain(member.name)}</h3><small>${plain(member.role)}</small></div></div>
          <blockquote>“${plain(member.line)}”</blockquote>
        </section>`,
    )
    .join('');

/** The Mission tab: the objective, the caption last heard, and the route with where the recruit stands on it. */
export function pauseVessel(run: Paused): string {
  const [task, detail] = pauseObjective(run);
  const { screen } = stageOf(run.step);
  const aboard = screen === 'hub' || screen === 'debrief';
  const { stops, current } = missionRoute(run.step, run.vesselName);
  const path =
    '<ol class="routeLine" aria-label="Search route">' +
    stops
      .map(
        (stop, i) =>
          '<li' +
          (i === current ? ' aria-current="step"' : i < current ? ' class="done"' : '') +
          '>' +
          plain(stop) +
          '</li>',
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
  const context = pauseContext(run);
  const court = context === 'city';
  const deck = context === 'vessel';
  const controls = run.rescue
    ? [
        ['Move', 'WASD', 'Left stick', 'Drag left'],
        ['Look', 'Mouse / arrows', 'Right stick', 'Drag right'],
        ['Carry / Set down', 'E', 'A', 'Use'],
        ['Revive', 'Hold E', 'Hold A', 'Hold USE'],
        ['Codex', 'M', 'View', 'Codex'],
        ['Pause / Resume', 'P / Esc', 'Start', 'II / Resume'],
      ]
    : [
        ['Move / Sprint', 'WASD / Shift', 'Left stick / L3', 'Drag left / farther'],
        ['Look', 'Mouse / arrows', 'Right stick', 'Drag right'],
        ...(court
          ? [
              ['Interact', 'E / Enter', 'A', 'Tap'],
              ['Back', 'Q / Backspace', 'B', 'Back'],
              ['City directory', 'Tab', 'View', 'Tap location'],
              ['Board vessel', 'Hold N', 'Hold Y', 'Hold Vessel'],
            ]
          : deck
            ? [
                ['Galaxy map at the table', 'E / M', 'A', 'Tap the map'],
                ['Sol Court, at Raum', 'Hold N', 'Hold Y', 'Hold Sol Court'],
              ]
            : [
                ['Codex', 'M', 'View', 'Codex'],
                ['Track task', 'Up / Down', 'D-pad up / down', 'Tap pin or task'],
                ['Zoom map', 'E / Enter', 'A', 'Tap map'],
                ['Close codex', 'Esc / M', 'B / View', 'Tap ×'],
                ...(context === 'deployment' ? [['Starfarer', 'I', 'Start', 'Pause']] : []),
                ['Jump / Climb', 'Space', 'LB', 'Jump / Climb'],
                ['Crouch / Slide', 'C', 'R3', 'Low / Slide'],
                ...(run.drill || run.practice ? [] : [['Boost pack', 'Space in air', 'LB in air', 'Boost in air']]),
                ['Interact', 'E', 'A', 'Use'],
                ...(run.drill || run.practice
                  ? []
                  : [
                      [
                        context === 'deployment' ? 'Use Medpatch / Inspect Utility' : 'Use Medpatch',
                        'F',
                        'D-pad left',
                        'Utility',
                      ],
                    ]),
                ['Frag grenade', 'G', 'RB', 'Throw'],
                ['Call orbital', 'Hold Q + number', 'Hold ↑ + face button', 'Orbitals / item'],
                ...(run.squad
                  ? [
                      ['Order the squad', 'Hold T + number', 'Hold ↓ + face button', 'Squad / order'],
                      ['Revive a squadmate', 'Hold E', 'Hold A', 'Hold USE'],
                      ['Carry / Set down', 'E', 'A', 'Use'],
                    ]
                  : []),
                ...(run.brought
                  ? [
                      ['Aim the call', 'Keep holding the number', 'Keep holding the button', 'Slide'],
                      ['Throw / Put away', 'Let go / Right-click', 'Let go / LT', 'Let go / Menu'],
                    ]
                  : run.ordnance === 'ready'
                    ? [['Throw armed beacon', 'Q', 'D-pad up', 'Cast']]
                    : []),
                ...(run.drill ? [['Change hand', 'H', 'D-pad right', 'Hand']] : []),
                ...(brings(run, 'pack') ? [['Refill ordnance', 'T', 'D-pad down', 'Fill']] : []),
                ...(brings(run, 'lobber') ? [['Grenades hit / bounce', 'V', 'D-pad right', 'Fuse']] : []),
                ['Fire / Aim', 'Click / RMB or J / K', 'RT / LT', 'Fire / Aim'],
                ['Melee attack', 'B', 'Tap B', 'Quick cut / Strike'],
                ...(run.boost === null
                  ? [
                      ['Draw / Sheathe blade', 'Z', 'Hold B', 'Draw blade / Sheathe'],
                      ['Strike / Chain', 'Hold click or J', 'Hold RT', 'Hold Strike'],
                    ]
                  : []),
                ['Reload', 'R', 'X', 'R'],
                ['Switch weapon', 'X / 1 / 2', 'Y', 'Swap'],
                ...(run.tool
                  ? [
                      ['Repair Tool in hand / Put away', '3', 'Hold Y', 'Tool / Stow'],
                      ['Repair a vehicle', 'Hold click or J', 'Hold RT', 'Hold Repair'],
                    ]
                  : []),
              ]),
        ['Mute / Unmute', 'U', 'Settings', 'Settings'],
        ['Pause / Resume', 'P / Esc', 'Start', court || deck ? 'Pause / Resume' : 'II / Resume'],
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
        : '<div class="controlhint">Crouch while sprinting to slide. Jump toward a ledge and keep moving into it to climb.' +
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
        settingToggle(
          'hitMarkers',
          'Hit markers',
          'Show confirmation around the reticle.',
          prefs.hitMarkers !== false,
        ) +
        settingToggle(
          'damageNumbers',
          'Damage numbers',
          'Show damage dealt to enemies.',
          prefs.damageNumbers !== false,
        ),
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
        settingToggle(
          'blood',
          'Blood effects',
          'Show combat wounds, lost limbs, spray and blood trails.',
          prefs.blood !== false,
        ) +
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
          'Firing and impact shake when reduced motion is off.',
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
    ...(run.online
      ? [{ id: 'account', title: 'Account', summary: 'Sign-in and Discord', body: '<div id="account"></div>' } as const]
      : []),
  ];
  const footer =
    (run.practice
      ? ''
      : '<button type="button" id="clear">Reset settings</button><button type="button" id="switch">Switch commander</button>') +
    `<button type="button" id="return">${run.practice ? 'Back to title' : run.place ? 'Leave mission' : 'Save & title'}</button>`;
  const note = run.practice
    ? 'Practice keeps your campaign save intact.'
    : run.shared && !run.alone
      ? 'Your squad fights on while this menu is open.'
      : 'Changes take effect immediately.';
  return settingsPanel(sections, footer, note);
}

// Team tags are inspected from the pack, just like its other recovered items.
function tagDialog(run: Paused) {
  return `<dialog id="pTagsCard" aria-labelledby="pTagsTitle">
   ${inspectionTitle('pTags', 'Team tags', symbol(1))}
   <div class="pTagRecords">${line('Search Team 04')}${pauseDossier(run)}</div>
 </dialog>`;
}

export function pausedCard(
  run: Paused,
  prefs: Prefs,
  touchScreen = false,
  person: Starfarer | null = run.soldier ?? null,
  record: CommandView['record'] = null,
  banner: NonNullable<CommandView['banner']> = {},
  titles?: CommandView['titles'],
  crewSaid = true,
): string {
  const context = pauseContext(run);
  const first = pauseStart(run);
  const field = context === 'deployment';
  const intro = context === 'intro';
  const known = !intro && !run.anonymous && !stageOf(run.step).faceless;
  const command: CommandView = {
    banner,
    ...(known && titles && { titles }),
    ...(known && run.commanderProgress && { progress: run.commanderProgress }),
    canDress: !!run.canDress,
    crewSaid,
    record: known && (!run.pledge || !record?.faction || run.pledge === record.faction) ? record : null,
    profile: known
      ? {
          origin: run.origin,
          path: run.path,
          ...(run.pledge && { pledge: run.pledge }),
          ...(run.commanderLook && { look: run.commanderLook }),
          ...(run.wardrobe && { wardrobe: run.wardrobe }),
        }
      : null,
  };
  const tabArt = { Starfarer: 0, Commander: 2, Social: 1, Settings: 3 };
  const tabs = pauseTabs
    .map((name, j) =>
      j < first
        ? ''
        : `<button class="pTab" id="pauseTab${j}" role="tab" aria-controls="pauseView${j}">${symbol(tabArt[name])} ${name}</button>`,
    )
    .join('');
  const content = [
    field ? inventory(run, person) : '',
    intro ? '' : commanderPanel(command, run),
    intro ? '' : socialPanel(),
    pauseSettings(run, prefs, touchScreen),
  ]
    .map((html, j) =>
      !html
        ? ''
        : `<section role="tabpanel" id="pauseView${j}" aria-labelledby="pauseTab${j}" tabindex="0" hidden>${html}</section>`,
    )
    .join('');
  const location =
    context === 'city'
      ? 'Sol Court'
      : run.drill
        ? 'Throw drill'
        : run.practice
          ? 'Vault practice'
          : context === 'vessel'
            ? plain(run.vesselName ?? DEFAULT_VESSEL)
            : 'The Hollow Orbit';
  const seconds = Math.floor(Math.max(0, run.time));
  const time = [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':');
  const previous = run.pad ? 'LB' : 'Q';
  const next = run.pad ? 'RB' : 'E';
  const hint = (key: string) => (run.touch || intro ? '' : `<kbd aria-hidden="true">${key}</kbd>`);
  return `<div id="pause" role="dialog" aria-modal="true" aria-label="Stargrim pause menu"${prefs.steady ? ' data-reduced-motion' : ''}>
 ${pauseHeader(run.place ?? 'Raum <b>/</b> ' + location, time, run.touch ? '' : run.pad ? 'Start' : 'Esc', intro ? undefined : command.banner, run.shared && !run.alone)}
 <nav role="tablist" aria-label="Pause menu">${hint(previous)}${tabs}${hint(next)}</nav>${content}${field && run.tags ? tagDialog(run) : ''}${intro ? '' : commanderDialogs(command) + socialDialog()}${field && person ? identityCard(person, run) : ''}${field && run.primary && !run.rescue ? campaignWeapon(run.primary) : ''}</div>`;
}
