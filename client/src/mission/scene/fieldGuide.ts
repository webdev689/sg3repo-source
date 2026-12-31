// Short lessons for the existing field plate. Interactions and warnings keep first use of it.
import { fieldKeys, orbitalHint, type FieldControls } from '../../platform/keyBindings.ts';
import { fullHealth, patchable } from '../../platform/fieldSoldier.ts';
import { stageOf } from '../../platform/introStage.ts';
import { pieceOf } from '../../platform/ordnance.ts';
import type { Finds } from '../../rules/operation.ts';
import { isHeavy } from '../../rules/ordnance.ts';
import { nextWeapon } from '../arms/weaponSlots.ts';
import { liveThrow } from '../demolition.ts';
import { missionOf } from '../activeMission.ts';
import { oreState } from '../findSource.ts';
import { tier } from '../operations/shiftStrata.ts';
import { takesRows } from '../dialogue.ts';
import { PIECE } from '../ordnance/clock.ts';
import type { Profile, Run } from '../run.ts';
import { handsFull } from '../squad.ts';
import { restrainedBy } from './assaultState.ts';
import { boostState } from './boostGauge.ts';
import { scan } from './fieldPlan.ts';
import { field } from './frame.ts';
import { bladeAvailable } from './gear.ts';
import { binding, dropReturn, openingLesson } from './guidance.ts';
import { heavyHint, type Hands } from './heavyHint.ts';
import { orbitalKey, orbitalReady, orbitalSlots, rearms } from './quickOrbitals.ts';
import { aidOrder, commands, obeys } from './squadHud.ts';

function quiet(run: Run, file: Profile) {
  return (
    !file.drill &&
    !file.practice &&
    stageOf(run.step).play &&
    !run.dead &&
    !run.paused &&
    run.p.hp > 0 &&
    !run.squad?.out &&
    !run.ride &&
    !run.returnToArea &&
    !takesRows(run.note) &&
    !run.utility?.held &&
    !liveThrow(run) &&
    run.blade?.ready !== false &&
    run.p.motion?.kind !== 'climb' &&
    run.p.motion?.kind !== 'mantle' &&
    !handsFull(run) &&
    !restrainedBy(run.host, run.squad?.me ?? 0)
  );
}

/** The opening casts on selection. A deployment holds the beacon on the same button until release. */
export function callGuide(run: Run, file: Profile, mode: Hands, open: boolean, prefs?: FieldControls) {
  const { step, support, brought } = run;
  if (!support || support.flight || !quiet(run, file) || run.expedition) return;
  if (brought) {
    if (run.blade?.drawn) return;
    if (open) {
      const ready = brought.findIndex((piece) => piece.ready);
      if (ready < 0) {
        const row = brought.findIndex(rearms);
        if (row < 0) return;
        const key = mode === 'pad' && row >= 4 ? 'RB + ' : '';
        return mode === 'touch'
          ? 'Tap Rearm to send the Fletcher back'
          : key + orbitalKey(row, mode === 'pad') + '   Rearm the Fletcher';
      }
      if (mode === 'pad' && ready >= 4) {
        const button = orbitalKey(ready, true);
        return 'Hold RB + ' + button + '   Aim · Release ' + button + ' to throw';
      }
      return binding(
        mode,
        'Hold a number to aim. Release to throw.',
        'Hold a face button to aim. Release to throw.',
        'Hold a row. Drag to aim. Lift to throw.',
      );
    }
    if (
      run.action !== 'throw' ||
      run.ordnance !== 'ready' ||
      !support.target ||
      !brought.some((piece) => piece.slot === support.selected && piece.ready)
    )
      return;
    if (support.target.covered) return 'Aim for open sky above the target';
    return binding(
      mode,
      'Release to throw     Right click   Cancel',
      'Release to throw     LT   Cancel',
      'Drag to aim. Lift to throw.',
    );
  }
  if (dropReturn(step, run.p.z, false)) return;
  const stage = stageOf(step);
  if (stage.heavy && run.blade?.drawn && bladeAvailable(run))
    return binding(mode, fieldKeys(prefs).blade, 'Hold B', 'Sheathe') + '   Sheathe to call the Gatling';
  if (run.blade?.drawn || (!open && !stage.heavy && !stage.relay)) return;
  const slots = orbitalSlots({ step, profile: file, support });
  const row = slots.findIndex((slot) => orbitalReady(run, slot));
  if (row < 0) return;
  const slot = slots[row]!;
  if (slot !== 1 && slot !== PIECE.boost) return 'Choose a ready Orbital to throw its beacon';
  const name = pieceOf(slot)!.name;
  if (!open && support.selected === slot && run.ordnance === 'ready')
    return binding(mode, fieldKeys(prefs).orbitals, 'D-pad ↑', 'Cast') + '   Cast ' + name;
  const button = orbitalKey(row, mode === 'pad');
  if (open) return mode === 'touch' ? 'Tap ' + name : button + '   Call ' + name;
  if (mode === 'touch') return 'Orbitals   Tap ' + name;
  return binding(mode, orbitalHint(prefs), 'Hold D-pad ↑', '') + '   Press ' + button + ' to call ' + name;
}

// Crimson spends a charge on every shot. Venting restores the heat gauge but cannot replace a charge.
function exhausted(gun: NonNullable<Run['gun']>, armory: Run['armory'], ammo: number, heavy: Run['heavy']) {
  if (isHeavy(gun)) return !!heavy && ammo === 0 && !heavy.spares && !heavy.pack;
  if (armory?.foundry !== gun) return false;
  return !armory.reserve && (gun === 'Crimson' || !armory.rounds);
}

/** Follow Switch's actual slot order, even when both fitted guns have the same foundry. */
function swapToLoaded(run: Run, file: Profile, mode: Hands, prefs?: FieldControls) {
  const { gun, armory, ammo, heavy } = run;
  if (!gun || !exhausted(gun, armory, ammo[gun] ?? 0, heavy)) return;
  const { secondary, secondaryArmory, secondaryAmmo } = nextWeapon(run, file.starter);
  if (!secondary || exhausted(secondary, secondaryArmory, secondaryAmmo, heavy)) return;
  if (!secondaryArmory && !secondaryAmmo && !heavy?.spares) return;
  const name = secondaryArmory?.weapon ?? secondary;
  return binding(mode, fieldKeys(prefs).switch, 'Y', 'Swap') + '   Out of ammo · Switch to ' + name;
}

// Optional help lasts four seconds, with at least four seconds of clear play before the next lesson.
// Use the room's clock. A pause spends no time. A new deployment does not teach the same commander again.
export class FieldGuide {
  private alias?: string;
  private readonly told = new Set<string>();
  private current = '';
  private start = -Infinity;
  private clock = 0;

  private offer(topic: string, words: string) {
    const elapsed = this.clock - this.start;
    if (topic === this.current && elapsed < 4) return words;
    if (elapsed < 8 || this.told.has(topic)) return;
    this.told.add(topic);
    this.current = topic;
    this.start = this.clock;
    return words;
  }

  /** The Codex shows a floor arrow instead of the ore symbol on a different deck.
   * Leave fixed cabinets and their hidden rolls to the room's own search prompt. */
  private prospect(run: Run, finds: Finds['finds'], mode: Hands, prefs?: FieldControls) {
    if (!finds?.length || (run.expedition && !field?.shift)) return;
    const elapsed = this.clock - this.start;
    if (elapsed >= 4 && (elapsed < 8 || (this.told.has('ore') && this.told.has('mine') && this.told.has('case'))))
      return;
    const shift = run.expedition && field?.shift;
    const radius = scan(run) ** 2;
    const close = 16 ** 2;
    let mine = false,
      ore = false,
      caseNearby = false;
    for (const find of finds) {
      if (find.taken !== null || find.searched || find.container || find.y !== undefined) continue;
      const d = (find.x - run.p.x) ** 2 + (find.z - run.p.z) ** 2;
      if (d >= radius || (shift && tier(shift, find.z) !== tier(shift, run.p.z))) continue;
      const state = oreState(find);
      if (state === 'intact') {
        ore = true;
        if (d < close) mine = true;
      } else if (!state && d < close) caseNearby = true;
    }
    if (!ore && !caseNearby) return;
    const keys = fieldKeys(prefs);
    const hold = 'Hold ' + binding(mode, keys.interact, 'A', 'Use') + '   ';
    if (mine) {
      const lesson = this.offer('mine', hold + 'Mine Alloy from silver-veined rocks');
      if (lesson) return lesson;
    }
    if (ore) {
      const codex = binding(mode, keys.codex, 'View', 'Codex');
      const lesson = this.offer('ore', codex + '   Find Alloy on the map · Silver hexagons');
      if (lesson) return lesson;
    }
    return caseNearby ? this.offer('case', hold + 'Search weapon cases and satchels') : undefined;
  }

  hint(
    run: Run,
    file: Profile,
    mode: Hands,
    secondary: boolean,
    tracked: number,
    bracketed: boolean,
    prefs?: FieldControls,
  ) {
    const { p, t, step, gun, armory, blade, squad } = run;
    if (
      !quiet(run, file) ||
      run.hurt > 0 ||
      run.aim > 0.5 ||
      (run.action !== 'idle' && run.action !== 'fire') ||
      p.motion?.ledge ||
      run.support?.flight
    )
      return;
    const mission = missionOf(run);
    if (
      mission &&
      (mission.outcome || mission.use || mission.cargo?.source || !['locked', 'ready'].includes(mission.exit.phase))
    )
      return;
    if (this.alias !== file.alias || t < this.clock) {
      if (this.alias !== file.alias) this.told.clear();
      this.alias = file.alias;
      this.start = -Infinity;
    }
    this.clock = t;
    const stage = stageOf(step);
    if (run.action === 'fire') return run.brought ? heavyHint(run, mode, prefs) : undefined;
    if (stage.heavy) return callGuide(run, file, mode, false, prefs);
    if (stage.relay && run.support?.available[PIECE.boost - 1]) {
      const call = callGuide(run, file, mode, false, prefs);
      if (call) return this.offer('relay', call);
    }
    if (!stage.rescue && (!gun || !bladeAvailable(run) || stage.heavyInbound)) return;
    if (bracketed && stage.transmat === 'power') return this.offer('burst', 'Amber brackets · Sidestep the burst');
    if (stage.heavyLanded && run.thrown) return 'Move to the Gatling';
    // An idle Honorblade leaves Utility available. A swing or climb occupies both hands.
    if (
      run.utility?.item.kind === 'medkit' &&
      run.utility.stock > 0 &&
      stage.frags &&
      patchable(run) &&
      p.hp <= fullHealth(run) * 0.6
    ) {
      const heal = this.offer(
        'heal',
        binding(mode, fieldKeys(prefs).utility, 'D-pad ←', 'Utility') + '   Use a Medpatch',
      );
      if (heal) return heal;
    }
    if (mission?.exit.phase === 'ready') {
      const exit = this.offer('exit', 'Call the transmat at the pad. Stay in the ring.');
      if (exit) return exit;
    }
    if (blade?.drawn) {
      if (blade.ready && !run.sprint)
        return this.offer(
          'chain',
          binding(mode, 'Hold left mouse', 'Hold RT', 'Hold Strike') + '   Chain blade strikes',
        );
      return;
    }
    if (secondary && !armory?.queue) {
      const swap = swapToLoaded(run, file, mode, prefs);
      const lesson = swap && this.offer('empty', swap);
      if (lesson) return lesson;
    }
    if (run.brought) {
      const heavy = heavyHint(run, mode, prefs);
      if (heavy) return heavy;
    }
    // An empty magazine already reloads on the room's next free tick. A partial one
    // can only improve if the room's post-reload count is greater than the current count.
    if (
      armory &&
      armory.foundry === gun &&
      !armory.queue &&
      armory.rounds > 0 &&
      armory.rounds <= armory.mag * 0.3 &&
      armory.reserve > 0 &&
      armory.rounds < armory.loadedRounds
    ) {
      const vent = gun === 'Crimson';
      const reload = this.offer(
        vent ? 'vent' : 'reload',
        binding(mode, fieldKeys(prefs).reload, 'X', 'R') + (vent ? '   Vent the weapon' : '   Reload'),
      );
      if (reload) return reload;
    }
    if (gun && file.boostPack) {
      const boost = boostState(run);
      if (boost === 'ready' || boost === 'armed') {
        const jump = binding(mode, fieldKeys(prefs).jump, 'LB', 'Jump');
        const lesson = this.offer(
          'boost',
          boost === 'ready'
            ? jump + '   Jump, then tap again to boost'
            : (mode === 'touch' ? 'Boost' : jump) + '   Boost in midair',
        );
        if (lesson) return lesson;
      }
    }
    if (!mission) {
      const lesson = openingLesson(run, mode, secondary, tracked, prefs);
      return lesson && this.offer(...lesson);
    }
    if (mission.exit.phase === 'ready') return;
    if (run.hold?.fort?.outage) return this.offer('outage', 'Reset the breaker at the machine');
    if (run.hold?.phase === 'ready' && run.hold.fort?.kits && run.hold.gates.some((gate) => gate.bars === 'open')) {
      const fort = this.offer('fort', 'Shut gates at the center. Reinforce at the ends.');
      if (fort) return fort;
    }
    const order = binding(mode, 'Hold ' + fieldKeys(prefs).orders, 'Hold D-pad ↓', 'Squad');
    const crew = commands(run) && squad?.mates.some((mate) => obeys(run.company, mate) && !mate.fall && !mate.out);
    if (crew && squad?.mates.some(({ fall, out }) => fall?.by === null && !out)) {
      const action = aidOrder(squad.charges);
      return this.offer(action, order + '   Choose ' + action);
    }
    if (bracketed || run.expedition?.warning) return;
    // An ore grid often contains personal materials too. Teach both outcomes on separate turns.
    let personal = false,
      shared = false;
    for (const item of mission.cargo?.pack.items ?? []) {
      if (!item.id.startsWith('field-') && !item.found) continue;
      if (item.kind === 'alloy' || item.kind === 'shards') shared = true;
      else personal = true;
    }
    if (personal || shared) {
      if (!run.company) {
        const training = this.offer('training', 'Training finds stay here');
        if (training) return training;
      } else {
        const cargo =
          (shared && this.offer('share', 'Alloy and Shards are shared if anyone extracts')) ||
          (personal && this.offer('personal', 'Extract to keep your personal finds'));
        if (cargo) return cargo;
      }
    }
    const nearby = this.prospect(run, mission.finds, mode, prefs);
    if (nearby) return nearby;
    if (tracked < 0 && (run.sortie || run.conquest || run.expedition)) {
      const codex = binding(mode, fieldKeys(prefs).codex, 'View', 'Codex');
      const map = run.expedition
        ? this.offer('expedition', codex + '   Check the floor plan and objectives')
        : this.offer('tasks', codex + '   Check mission objectives');
      if (map) return map;
    }
    if (crew) {
      const guidance = this.offer(
        'orders',
        order + (typeof squad?.pointed === 'number' ? '   Give orders to this soldier' : '   Give squad orders'),
      );
      if (guidance) return guidance;
    }
    if (run.otherArmory && secondary && armory && armory.shot >= 0 && armory.reserve > 0) {
      const swap = this.offer(
        'paired',
        binding(mode, fieldKeys(prefs).switch, 'Y', 'Swap') + '   Cycle through equipped weapons',
      );
      if (swap) return swap;
    }
    if (run.expedition || !run.brought?.some((one) => one.ready || rearms(one))) return;
    return this.offer(
      'fieldCalls',
      binding(mode, orbitalHint(prefs), 'Hold D-pad ↑', 'Orbitals') + '   Choose an Orbital',
    );
  }
}
