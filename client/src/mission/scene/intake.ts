// The player only sees the jammed hatch until the room confirms a real blast.
// Mirror the current simulation on each read, including a missed throw or a retreat.
import { sightLabels, weaponClass } from '../../platform/armory.ts';
import { briefingZ } from '../../platform/briefings.ts';
import { fieldKeys, type FieldControls } from '../../platform/keyBindings.ts';
import type { Run } from '../run.ts';
import { fragClock } from '../../platform/itemFacts.ts';
import {
  grenadeReady,
  type LessonThrow,
  liveThrow,
  throwOrder,
  throwLine,
  westGuide,
  westSeal,
} from '../demolition.ts';
import type { MissionState, RackState } from '../../rules/mission.ts';

const dustClears = 1.2;

type Intake = LessonThrow &
  Pick<MissionState, 'step' | 'rack'> & {
    readonly p: { x: number; z: number };
  };

export function mountLabel(slot: RackState['slots'][number]) {
  const sight = sightLabels(slot.weapon, slot.variant)[slot.sight];
  return slot.weapon + ' · ' + weaponClass(slot.variant).toUpperCase() + (sight ? ' · ' + sight : '');
}

// The room owns range, facing, and whether the soldier's hands are free.
// A vacant mount never advertises the next gun along the wall.
export function offeredMount(rack: RackState | undefined) {
  if (rack && rack.near !== rack.taken && rack.broken >= 0) return rack.slots[rack.near];
  return undefined;
}

function mountAction(
  slot: RackState['slots'][number],
  swap: boolean,
  touch: boolean,
  pad: boolean,
  prefs?: FieldControls,
) {
  const use = touch ? 'Use' : pad ? 'A' : fieldKeys(prefs).interact;
  return use + (swap ? '   Swap for ' : '   Take ') + mountLabel(slot);
}

export function swapAction(rack: RackState | undefined, touch: boolean, pad: boolean, prefs?: FieldControls) {
  const offer = rack && rack.taken >= 0 && offeredMount(rack);
  return offer ? mountAction(offer, true, touch, pad, prefs) : undefined;
}

// Weapon prompts only take over after the blast. The case and weld use the same orders as the wrist.
export function intakeHint(run: Intake, touch: boolean, pad: boolean, prefs?: FieldControls) {
  const { rack } = run;
  if (!rack || rack.broken < 0 || (rack.broken < dustClears && !offeredMount(rack))) return;
  return intakeGuide(run, touch, pad, prefs)?.action;
}

export function intakeGuide(run: Intake, touch: boolean, pad: boolean, prefs?: FieldControls) {
  const { step, rack, p, frags } = run;
  if (step !== 'search' || !rack) return undefined;
  if (rack.broken < 0) {
    const throwing = liveThrow(run);
    if (!frags && !throwing)
      return {
        ...rack.supply,
        order: 'Clear the passage',
        label: 'Emergency case',
        detail: 'Frag grenade',
        action: 'Walk up to the case for a frag grenade.',
        hint: 'It loads automatically.',
      };
    const toss = grenadeReady(run)
      ? throwOrder(touch, pad, 'cracked weld', false, prefs)
      : 'Use a grenade on the cracked weld.';
    return {
      x: 0,
      z: 300,
      order: 'Breach the hatch',
      label: 'Cracked weld',
      detail: 'Impact point',
      action: throwing ? 'Stay back from the blast.' : toss,
      hint: throwing ? '' : 'The case has spare grenades.',
    };
  }
  // The room decides when an interaction is live. A rounded age from the
  // display must never hide a selectable weapon or surface an unready one.
  const selected = offeredMount(rack);
  if (!selected && (rack.broken < dustClears || !rack.slots.length))
    return {
      x: 0,
      z: 300,
      order: 'Clear the passage',
      label: 'Intake',
      detail: 'Seal breached',
      action: 'Wait for the dust to clear.',
      hint: '',
    };
  const distance = (slot: { x: number; z: number }) => Math.hypot(slot.x - p.x, slot.z - p.z);
  const closest = selected ?? rack.slots.reduce((a, b) => (distance(a) <= distance(b) ? a : b));
  return {
    x: closest.x,
    z: closest.z,
    order: 'Choose a weapon',
    label: selected ? selected.weapon : 'Armory',
    detail: selected ? selected.foundry + ' · ' + weaponClass(selected.variant).toUpperCase() : 'Both walls',
    action: selected ? mountAction(selected, false, touch, pad, prefs) : 'Move close and face a weapon.',
    hint: selected ? 'You can swap weapons at the wall.' : 'Check both walls before choosing.',
  };
}

// Teach the throw on the existing prompt plate. Stay off the scenery, the armory, unrelated doors and ordinary combat.
export function grenadeLesson(run: Run, touch: boolean, pad: boolean, prefs?: FieldControls) {
  if (run.dead || run.paused || run.squad?.fall || run.p.hp <= 0) return;
  const { p, rack } = run;
  if (run.step === 'search' && rack && rack.broken < 0 && p.z <= briefingZ.intake) {
    if (liveThrow(run) || (run.frags && Math.cos(p.yaw) <= 0)) return;
    const guide = intakeGuide(run, touch, pad, prefs)!;
    const retry = run.frag && run.frag.age >= fragClock.fuse;
    const light = grenadeReady(run);
    const field = retry && light ? throwOrder(touch, pad, 'weld', true, prefs) : guide.action;
    return { field, light };
  }
  if (run.step !== 'breach') return;
  const seal = westSeal(run);
  if (!seal || run.contactClosed || p.x <= seal.x) return;
  // After release, turning away from a live grenade doesn't clear the warning.
  const live = liveThrow(run);
  const yaw = live && run.frag ? run.frag.yaw : p.yaw;
  const bearing = Math.atan2(seal.x - p.x, p.z - seal.z);
  if (Math.cos(yaw - bearing) < 0.3) return;
  const guide = westGuide(run, seal, touch, pad, prefs);
  // Only a confirmed hit can bring the lesson beyond the ramp or in from a side aisle.
  if (!guide.shot && (p.x > throwLine(seal) + 2.5 || Math.abs(p.z - seal.z) > seal.d / 2 + 0.6)) return;
  if (live && !guide.field) return;
  if (!live && run.blade && !run.blade.drawn) return;
  return guide;
}
