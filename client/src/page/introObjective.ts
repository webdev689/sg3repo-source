// The intro's objectives as the pause menu shows them: what each of its steps asks of the recruit, and where the
// recruit stands on its route, from Raum's outskirts to Iron Vow.
import { plainText as plain } from './starfarerService.ts';
import { briefingZ } from '../platform/briefings.ts';
import type { Paused } from '../platform/messages.ts';
import { orbitalGuide } from './pauseInventory.ts';

/** The objective the pause menu names, and what it says of it. */
export function pauseObjective(run: Paused): readonly [string, string] {
  const { live, mask, linked } = run;
  if (run.rescue) {
    const { order, action, hint } = run.rescue;
    return [plain(order), plain(hint ? action + ' ' + hint : action)];
  }
  if (run.transmat) {
    const { order, action, hint } = run.transmat;
    const wave = run.step === 'siege' ? 'Dorset wave 0' + run.wave + '. ' : '';
    return [plain(order), plain(wave + action + (hint ? ' ' + hint : ''))];
  }
  const frag = run.touch ? 'tap Throw' : run.pad ? 'press RB' : 'press G';
  const { call } = orbitalGuide(run);
  const climb = run.touch ? 'Tap Climb' : run.pad ? 'Press LB' : 'Press Space';
  const use = run.touch ? 'Tap Use' : run.pad ? 'Press A' : 'Press E';
  const map = run.touch ? 'your codex' : run.pad ? 'View' : 'M';
  if (linked === 2 && (run.step === 'pad' || run.step === 'breach' || run.step === 'survivors')) {
    if (run.step === 'pad')
      return live
        ? ['Clear the relay yard', 'Drive off the remaining Dorset riflemen. Check your codex for contacts.']
        : ['Power the transmat', 'Step into the blue ring. ' + use + ' to start charging.'];
    if (live) return ['Clear the area', 'Eliminate the remaining Lattice before moving on.'];
    if (run.step === 'breach')
      return ['Reach quarantine', 'Head back to the central passage and go through the open lock.'];
    if (run.step === 'survivors') return ['Reach the drop zone', 'Follow the diamond back to the central passage.'];
  }
  // The pause objective, wrist and radio reveal each destination on approach.
  if (!linked && run.furthestZ !== undefined) {
    if (run.step === 'search' && run.furthestZ > (run.intake ? briefingZ.intake : briefingZ.search))
      return ['Reach the intake', 'Follow the lower passage. Check ' + map + ' at the turns.'];
    if (run.step === 'breach' && run.furthestZ > briefingZ.breach)
      return run.age < 13.28
        ? ['Survive first contact', 'Watch the vents and keep a clear line of retreat.']
        : ['Reach the power deck', 'Follow the passage beyond the broken door.'];
    if (run.step === 'survivors' && run.furthestZ > briefingZ.survivors)
      return ['Reach the archive', 'Follow the passage beyond the power lock.'];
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
    search: ['Recover your weapon', 'Stand beside the weapon at the amber diamond. ' + use + ' to pick it up.'],
    breach: [
      linked ? 'Reset the last breaker' : 'Reset both breakers',
      'From the yellow line, ' +
        frag +
        ' to throw a frag at the orange X on the west door. Climb the east rail. Use both breakers.',
    ],
    survivors: [
      linked ? 'Copy the last recording' : 'Copy both recordings',
      climb +
        ' at the yellow ledge on the west side. Follow the moving ring on the east side. Stay inside a ring for 5 seconds to copy the recording.',
    ],
    throw: ['Deploy the orbital beacon', call],
    inbound: ['Wait for the drop', 'Watch the beacon for the incoming Gatling.'],
    heavy: ['Collect the Gatling', 'Stand beside the drop. ' + use + ' to equip the Gatling.'],
    vault: ['Enter the vault', 'Take the Gatling through the pressure ring.'],
    awaken: ['The Bulwark', 'The vault has sealed. Watch the two amber growths on its shoulders.'],
    boss:
      mask === 3
        ? [
            'Destroy the exposed core',
            'Shoot the exposed core in its chest. Move off the marked ground before it strikes.',
          ]
        : mask
          ? ['Break the last shoulder', 'Shoot the last amber shoulder. Move off the marked ground before it strikes.']
          : [
              'Break both shoulders',
              'Shoot the amber growths on both shoulders. Move off the marked ground before it strikes.',
            ],
    exit: ['Leave the frigate', 'Take the pressure gate beyond the vault.'],
    emerge: ['Locate the transmat', 'Find the blue ring on the open ground.'],
    pad: [
      linked ? 'Link the last relay' : 'Link the ground relays',
      use + ' inside each amber ring to link the relay. Clear the Dorset riflemen from the yard.',
    ],
    siege: ['Defend the transmat', 'Dorset wave 0' + run.wave + '. Hold until Fletcher arrives. Watch the flanks.'],
    strafe: ['Return to the ring', 'Hold at the ring until Fletcher clears the yard.'],
    repair: ['Leave the yard', 'Repair the Panther and board with the crew.'],
    depart: ['Hold on', 'Kovac has the wheel. The turret is yours.'],
    chase: [
      'Hold off the Panthers',
      'Dorset is chasing you to the second ring. Shoot low, and stop the ones that take aim first.',
    ],
    tank: [
      'Destroy the Meerkat',
      'Its armor is closed until it fires. Shoot the open breech while the crew loads the next shell.',
    ],
    axis: ['Reach the second ring', 'Your commander has the ring charging.'],
    boarding: ['Report to the bridge', 'Your commander is waiting.'],
    foundries: ['Hear the commander out', 'The Foundry you pledge to is yours for good.'],
    meeting: [
      run.vesselName ? 'Debrief Search Four' : 'Report to Venn',
      'Your commander is waiting aboard ' + vessel + '.',
    ],
    orbit: ['Aboard ' + vessel, 'Walk the command bay. Your search on Raum is complete.'],
  };
  if (run.drill && ['heavy', 'throw'].includes(run.step))
    return ['Throw drill', `Frags are unlimited. ${call} Repeat after pickup.`];
  return (Object.hasOwn(what, run.step) && what[run.step]) || ['The Hollow Orbit', 'Follow the signal.'];
}

/** The intro's route, and the stop the recruit is at on it. */
export function missionRoute(
  step: string,
  vessel?: string,
): { readonly stops: readonly string[]; readonly current: number } {
  const current =
    vessel && ['create', 'history'].includes(step)
      ? 5
      : step === 'survey'
        ? 0
        : ['descent', 'wake', 'create', 'eyes', 'history', 'radio', 'search'].includes(step)
          ? 1
          : ['breach', 'survivors'].includes(step)
            ? 2
            : ['throw', 'inbound', 'heavy', 'vault', 'awaken', 'boss', 'exit'].includes(step)
              ? 3
              : ['boarding', 'commission', 'foundries', 'pledge', 'meeting', 'orbit'].includes(step)
                ? 5
                : 4;
  return { stops: ['Raum', 'Wreck', 'Passage', 'Vault', 'Transmat', vessel ?? 'Iron Vow'], current };
}
