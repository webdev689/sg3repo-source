// The intro's objectives as the pause menu shows them: what each of its steps asks of the recruit, and where the
// recruit stands on its route, from Raum's outskirts to Iron Vow.
import { plainText as plain } from './starfarerService.ts';
import { briefingZ } from '../platform/briefings.ts';
import type { Paused } from '../platform/messages.ts';
import { orbitalGuide } from './pauseInventory.ts';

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
    if (run.step === 'search' && run.furthestZ > (run.intake ? briefingZ.intake : briefingZ.search))
      return ['Reach the intake', 'Follow the lower passage. Check ' + map + ' at the turns.'];
    if (run.step === 'breach' && run.furthestZ > briefingZ.breach)
      return run.age < 13.28
        ? ['Survive first contact', 'Watch the vents and keep a clear line of retreat.']
        : ['Reach the power deck', 'Follow the passage beyond the broken door.'];
    if (run.step === 'survivors' && run.furthestZ > briefingZ.survivors)
      return ['Reach the archive', 'Follow the passage beyond the power lock. Look for the team’s tags.'];
  }
  if (run.intake) {
    const { order, action, hint } = run.intake;
    return [plain(order), plain(action + ' ' + hint)];
  }
  const vessel = run.vesselName ? plain(run.vesselName) : 'Iron Vow';
  const what: Readonly<Record<string, readonly [string, string]>> = {
    survey: ['Locate the wreck', 'Search Team 04 has landed on the outskirts of Raum.'],
    descent: ['Search the lower decks', 'The frigate belongs to Deep Reach. Your team was sent to investigate.'],
    wake: ['Regain your footing', 'Check your suit and identify yourself.'],
    eyes: ['Check your gear', 'Your weapon is missing.'],
    radio: [
      run.vesselName ? 'Answer your commander' : 'Answer Commander Venn',
      'Your commander is calling from above the wreck.',
    ],
    search: [
      'Recover your weapon',
      'Interact beside the weapon at the amber diamond. Use ' + map + ' to check the route and tasks.',
    ],
    breach: [
      linked ? 'Reset the last breaker' : 'Reset both breakers',
      'From the yellow line, use ' + frag + ' to blast the west seal. Climb the east rail. Interact inside each ring.',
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
    chase: [
      'Hold off the Panthers',
      'Dorset is chasing you to the second ring. Shoot low, and stop the ones that take aim first.',
    ],
    tank: [
      'Destroy the Meerkat',
      'Its armor is closed until it fires. Shoot the open breech while the crew loads the next shell.',
    ],
    axis: ['Reach the second ring', 'Your commander has the ring charging.'],
    boarding: ['Report to the bridge', 'Your commander is waiting aboard ' + vessel + '.'],
    meeting: [
      run.vesselName ? 'Debrief Search Four' : 'Report to Venn',
      'Review the recovered tags aboard ' + vessel + '.',
    ],
    orbit: ['Aboard ' + vessel, 'Walk the command bay. Your search on Raum is complete.'],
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

/** The intro's route, and the stop the recruit is at on it. */
export function missionRoute(
  step: string,
  vessel?: string,
): { readonly stops: readonly string[]; readonly current: number } {
  const current =
    vessel && ['commission', 'boarding', 'create', 'history'].includes(step)
      ? 5
      : step === 'survey'
        ? 0
        : ['descent', 'wake', 'create', 'eyes', 'history', 'radio', 'search'].includes(step)
          ? 1
          : ['breach', 'survivors'].includes(step)
            ? 2
            : ['throw', 'inbound', 'heavy', 'vault', 'awaken', 'boss', 'exit'].includes(step)
              ? 3
              : ['orbit', 'meeting'].includes(step)
                ? 5
                : 4;
  return { stops: ['Raum', 'Wreck', 'Passage', 'Vault', 'Transmat', vessel ?? 'Iron Vow'], current };
}
