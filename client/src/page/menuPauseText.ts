// Starfarer, the commander and settings share one pause snapshot.
import { utilities } from '../../../shared/crew/supplies.ts';
import { plainText as plain } from './starfarerService.ts';
import { pauseContext } from '../platform/missionAccess.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import { campaignWeapon } from './weaponInspection.ts';
import { socialPanel, socialDialog } from './socialPanel.ts';
import { fieldKeys, movementKeys } from '../platform/keyBindings.ts';
import { keyEditor, settingsPanel, settingSlider, settingToggle, type SettingsSection } from './settingsPanel.ts';
import { pauseStart, pauseTabs } from './menuKeys.ts';
import { identityCard } from './starfarerCard.ts';
import { pauseHeader } from './commanderBanner.ts';
import type { Paused, Prefs } from '../platform/messages.ts';
import { commanderDialogs, commanderPanel, type CommandView } from './commanderCard.ts';
import { inventory, symbol } from './pauseInventory.ts';
import { DEFAULT_VESSEL } from '../platform/vesselName.ts';
import { stageOf } from '../platform/introStage.ts';
import { pieceOf } from '../platform/ordnance.ts';

const brings = ({ brought }: Paused, id: string) => !!brought?.some((slot) => pieceOf(slot)?.id === id);

type Binding = [action: string, keys: string, pad: string, touch: string];

/** The reference follows the same context as the tabs and the ordnance actually sent down. */
export function pauseControls(run: Paused, prefs: Prefs): string {
  const hold = prefs.ordnanceMode === 'hold';
  const context = pauseContext(run);
  const field = context === 'deployment';
  const onFoot = context !== 'city' && context !== 'vessel';
  const keys = fieldKeys(onFoot ? prefs : undefined);
  const movement = onFoot ? movementKeys(prefs) : 'WASD';
  const arrows = [keys.lookUp, keys.lookLeft, keys.lookDown, keys.lookRight].join(' ');
  const look = arrows === '↑ ← ↓ →' ? 'arrows' : arrows;
  const track = keys.lookUp === '↑' && keys.lookDown === '↓' ? 'Up / Down' : keys.lookUp + ' / ' + keys.lookDown;
  const practice = run.drill || run.practice;
  const boost = !practice && (!field || run.boost !== null || brings(run, 'boost'));
  const groups: string[] = [];
  function group(title: string, rows: Binding[]) {
    const actions = rows.map(
      ([action, keys, pad, touch]) =>
        `<tr><th scope="row">${action}</th><td>${plain(run.touch ? touch : keys)}</td><td>${pad}</td></tr>`,
    );
    groups.push(`<tbody><tr><th scope="rowgroup" colspan="3">${title}</th></tr>${actions.join('')}</tbody>`);
  }
  const move: Binding[] = [
    run.rescue
      ? ['Move', movement, 'Left stick', 'Drag left']
      : ['Move / Sprint', movement + ' / ' + keys.sprint, 'Left stick / L3', 'Drag left / farther'],
    ['Look', 'Mouse / ' + look, 'Right stick', 'Drag right'],
  ];
  const codex: Binding = ['Codex', keys.codex, 'View', 'Codex'];
  const carry: Binding = ['Carry / Set down', keys.interact, 'A', 'Use'];
  const camera: Binding = ['Vehicle camera', 'V', 'D-pad right', 'View'];
  const system: Binding[] = [];
  let hint = '';
  if (run.rescue) {
    group('Rescue', [...move, carry, ['Revive', 'Hold ' + keys.interact, 'Hold A', 'Hold USE'], codex]);
    hint = 'Hold interact near your squadmate until the bar fills. Letting go or moving away resets progress.';
  } else if (context === 'intro' && stageOf(run.step).mounted) {
    group('Panther turret', [
      ['Turn turret', 'Mouse / arrows', 'Right stick', 'Drag'],
      ['Fire', 'Hold left click or J', 'Hold RT', 'Hold Fire'],
      ['Steady gun', 'Hold right click or K', 'Hold LT', 'Hold Aim'],
      camera,
    ]);
  } else if (run.frigate) {
    group('Union frigate', [
      ...move,
      ['Commander camera', 'V', 'R3', 'View'],
      ['Interact', 'E / Enter', 'A', 'Tap'],
      ['Galaxy map at the table', 'E / M', 'A', 'Tap the map'],
      ['Union hall', 'Tab', 'View', 'Tap Union'],
      ['Sol Court, by the airlock', 'E', 'A', 'Tap'],
    ]);
  } else if (context === 'city') {
    group('Sol Court', [
      ...move,
      ['Commander camera', 'V', 'R3', 'View'],
      ['Interact', 'E / Enter', 'A', 'Tap'],
      ['Back', 'Q / Backspace', 'B', 'Back'],
      ['City directory', 'Tab', 'View', 'Tap location'],
      ['Board vessel', 'Hold N', 'Hold Y', 'Hold Vessel'],
    ]);
  } else if (context === 'vessel') {
    group('Vessel', [
      ...move,
      ['Crew / Operations', 'E', 'A', 'Tap the screen'],
      ['Sol Relay in the forward passage', 'E', 'A', 'Tap the terminal'],
      ['Galaxy map at the table', 'E / M', 'A', 'Tap the map'],
      ['Commander camera', 'V', 'R3', 'View'],
      ['Sol Court, at Raum', 'Hold N', 'Hold Y', 'Hold Sol Court'],
    ]);
    group('Galaxy map', [
      ['Choose a planet', 'Left / Right', 'D-pad left / right', 'Tap planet'],
      ['Open Intel', 'I', 'Point and press A', 'Tap Intel'],
      ['Open system', 'Enter', 'Point and press A', 'Tap System'],
      ['Warp to planet', 'Enter in system', 'Point and press A', 'Tap Warp'],
      ['Back', 'Esc', 'B', 'Back arrow'],
    ]);
    group('Mission planning', [
      ['Choose a region', 'Left / Right', 'D-pad left / right', 'Tap region'],
      ['Plan mission', 'Enter at site', 'Point and press A', 'Plan mission'],
      ['Choose landing', 'WASD', 'Left stick', 'Tap map'],
      ['Mission / Squad', 'Q / E', 'LB / RB', 'Tap tab'],
      ['Back', 'Esc / Backspace', 'B', 'Back'],
      ['Transmat pad · Ready / Stop', 'E', 'A', 'Ready / Stop'],
    ]);
    hint =
      'Intel lets you scout without traveling. Plan missions in orbit above your target. Lock in a mission to open the transmat pads.';
  } else {
    move.push(['Jump / Climb', keys.jump, 'LB', 'Jump / Climb'], ['Crouch / Slide', keys.crouch, 'R3', 'Low / Slide']);
    if (boost) move.push(['Boost pack', keys.jump + ' in air', 'LB in air', 'Boost in air']);
    move.push(['Interact', keys.interact, 'A', 'Use'], camera);
    group('Movement', move);
    group('Navigation', [
      codex,
      ['Track task', track, 'D-pad up / down', 'Tap pin or task'],
      ['Zoom map', keys.interact + ' / Enter', 'A', 'Tap map'],
      ['Close Codex', 'Esc / ' + keys.codex, 'B / View', 'Tap ×'],
    ]);
    const weapons: Binding[] = [
      ['Fire / Aim', `Click / RMB or ${keys.fire} / ${keys.aim}`, 'RT / LT', 'Fire / Aim'],
      ['Reload', keys.reload, 'X', 'R'],
      [
        'Switch weapon',
        `Wheel / ${keys.switch} / ${!field || prefs.keyPreset === 'classic' ? 'Tab / ' : ''}${keys.primary} / ${keys.secondary}`,
        'Y',
        'Swap',
      ],
      ['Throw grenade', keys.grenade, 'RB', 'Throw'],
      ['Melee attack', keys.melee, 'Tap B', 'Quick cut / Strike'],
      ['Draw / Sheathe blade', keys.blade, 'Hold B', 'Draw blade / Sheathe'],
      ['Strike / Chain', 'Hold click or ' + keys.fire, 'Hold RT', 'Hold Strike'],
    ];
    if (run.drill) weapons.push(['Change hand', 'H', 'D-pad right', 'Hand']);
    if (run.tool)
      weapons.push(
        ['Repair Tool in hand / Put away', keys.utility, 'D-pad left', 'Utility'],
        ['Repair a vehicle', 'Hold click or ' + keys.fire, 'Hold RT', 'Hold Repair'],
      );
    else if (run.device)
      weapons.push([
        (run.device.kind === 'ammoCrate' ? 'Use ' : 'Launch ') + utilities[run.device.kind],
        keys.utility,
        'D-pad left',
        'Utility',
      ]);
    else if (!practice && !run.utilityEmpty)
      weapons.push([field ? 'Use Medpatch / Inspect Utility' : 'Use Medpatch', keys.utility, 'D-pad left', 'Utility']);
    group('Combat', weapons);
    const calls: Binding[] = [
      [
        'Call orbital',
        hold ? `Hold ${keys.orbitals} + number` : `Tap ${keys.orbitals}, then a number`,
        'Hold ↑ + face button',
        'Orbitals / item',
      ],
    ];
    if (run.brought)
      calls.push(
        ['Aim the call', 'Keep holding the number', 'Keep holding the button', 'Slide'],
        ['Throw / Put away', 'Let go / Right-click', 'Let go / LT', 'Let go / II (pause)'],
      );
    else if (run.ordnance === 'ready') calls.push(['Throw armed beacon', keys.orbitals, 'D-pad up', 'Cast']);
    if (brings(run, 'pack')) calls.push(['Refill ordnance', 'Tap ' + keys.orders, 'Tap D-pad down', 'Fill']);
    if (brings(run, 'lobber')) calls.push(['Grenades hit / bounce', keys.fuse, 'D-pad right', 'Fuse']);
    group('Ordnance', calls);
    if (run.squad) {
      const squad: Binding[] = [];
      if (run.canOrder)
        squad.push(
          ['Order the squad', `Hold ${keys.orders} + number`, 'Hold ↓ + face button', 'Squad / order'],
          ['Move & hold / Focus fire', keys.orders + ' + 5 / 6', '↓ + RB + A / B', 'Squad / aim at target'],
          ['Support / Carry order', keys.orders + ' + 7 / 8', '↓ + RB + X / Y', 'Squad / Support or Carry'],
          ['Cancel orders', 'Release held ' + keys.orders, 'Release held ↓', 'Tap Squad again'],
        );
      squad.push(
        ['Revive a squadmate', 'Hold ' + keys.interact, 'Hold A', 'Hold USE'],
        ['Carry / Set down', 'Right click + ' + keys.interact + ' / ' + keys.interact, 'LT + A / A', 'Carry / Use'],
      );
      group('Squad', squad);
    }
    if (field) {
      group('Field loot', [
        ['Search / Mine', 'Hold ' + keys.interact, 'Hold A', 'Hold Use'],
        ['To pack', 'Drag or Shift + Enter', 'Select item, then To pack', 'Tap item, then To pack'],
        ['Take what fits', 'Tab to button, then Enter', 'D-pad, then A', 'Tap button'],
      ]);
      system.push(['Starfarer', keys.inventory, 'Start', 'Pause (II)']);
    }
    hint = 'Crouch while sprinting to slide. Jump toward a ledge and keep moving into it to climb.';
    if (boost && run.boost === null) {
      hint += field
        ? ' Call the boost pack from Orbitals and pick it up at the beacon.'
        : ' Call the boost pack at the west relay or outside.';
      hint += ' Jump again in midair to boost.';
    }
  }
  if (run.online && !practice && context !== 'intro' && !run.rescue)
    system.push(['Text chat', 'Y or /', 'View + Start', 'Chat']);
  if (!run.rescue) system.push(['Mute / Unmute', 'U', 'Settings', 'Settings']);
  system.push([
    'Pause / Resume',
    'P / Esc',
    'Start',
    context === 'city' || context === 'vessel' ? 'Pause / Resume' : 'II / Resume',
  ]);
  group('Menu', system);
  return (
    `<table id="controls" class="controls"><thead><tr><th scope="col">Action</th><th scope="col">${run.touch ? 'Touch' : 'Keyboard'}</th><th scope="col">Controller</th></tr></thead>${groups.join('')}</table>` +
    (hint ? `<div class="controlhint">${hint}</div>` : '')
  );
}

function watchControl(run: Paused): string {
  const context = pauseContext(run);
  if (!run.firstWatch || (context !== 'city' && context !== 'vessel')) return '';
  const [action, hint] = {
    start: ['Start First Watch', 'Follow the guide from Sol Court to your vessel.'],
    stop: ['Pause First Watch', 'Hide the guide and keep your place.'],
    resume: ['Resume First Watch', 'Pick up the guide where you left off.'],
    replay: ['Replay First Watch', 'Follow the guide again from Sol Memorial.'],
  }[run.firstWatch];
  return `<div class="stRow stAct"><span class="stLabel"><strong>Tutorial</strong><small id="watchHint">${hint}</small></span>
    <button type="button" id="firstWatch" aria-describedby="watchHint">${action}</button></div>`;
}

function pauseSettings(run: Paused, prefs: Prefs, touchScreen: boolean): string {
  const watch = watchControl(run);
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
      summary: watch ? 'First Watch and combat assistance' : 'Combat assistance',
      body:
        watch +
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
    {
      id: 'bindings',
      title: 'Key bindings',
      summary: 'On-foot keyboard controls',
      body:
        keyEditor(prefs) +
        `<div id="controlReference" tabindex="0" role="region" aria-label="Control reference">${pauseControls(run, prefs)}</div>`,
    },
    ...(run.online
      ? [{ id: 'account', title: 'Account', summary: 'Sign-in and Discord', body: '<div id="account"></div>' } as const]
      : []),
  ];
  const footer =
    (run.practice
      ? ''
      : '<button type="button" id="clear">Reset settings</button><button type="button" id="switch">Switch commander</button>') +
    `<button type="button" id="return"${run.place && !run.practice ? ' data-leave' : ''}>${run.practice ? 'Back to title' : run.place ? 'Leave mission' : 'Back to title'}</button>`;
  const note = run.practice
    ? 'Practice does not change your campaign save.'
    : run.shared && !run.alone
      ? 'Your squad fights on while this menu is open.'
      : 'Changes take effect immediately.';
  return settingsPanel(sections, footer, note);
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
  archive?: CommandView['archive'],
): string {
  const context = pauseContext(run);
  const first = pauseStart(run);
  const field = context === 'deployment';
  const intro = context === 'intro';
  const known = !intro && !run.anonymous && !stageOf(run.step).faceless;
  const command: CommandView = {
    ...(known && context === 'vessel' && archive && { archive }),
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
      ? plain(run.frigate?.name ?? 'Sol Court')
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
 ${pauseHeader(run.place ? plain(run.place) : field ? 'Mission' : (run.frigate?.planet ?? 'Raum') + ' <b>/</b> ' + location, time, run.touch ? '' : run.pad ? 'Start' : 'Esc', intro ? undefined : command.banner, run.shared && !run.alone, run.returnIn)}
 <nav role="tablist" aria-label="Pause menu">${hint(previous)}${tabs}${hint(next)}</nav>${content}${intro ? '' : commanderDialogs(command, run, prefs) + socialDialog()}${field && person ? identityCard(person, run) : ''}${field && run.primary && !run.rescue ? campaignWeapon(run.primary, run.secondary) : ''}</div>`;
}
