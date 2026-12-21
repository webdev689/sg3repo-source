// The player only sees the jammed hatch until the room confirms a real blast.
// Mirror the current simulation on each read, including a missed throw or a retreat.
import { sightLabels, weaponClass } from '../../platform/armory.ts';
import { fragClock } from '../../platform/itemFacts.ts';
import type { MissionState, RackState } from '../../rules/mission.ts';

export const dustClears = 1.2;

type Intake = Pick<MissionState, 'step' | 'rack' | 'frags' | 'action'> & {
  readonly p: { x: number; z: number };
  readonly frag: { age: number } | null;
};

export function mountLabel(slot: RackState['slots'][number]) {
  const sight = sightLabels(slot.weapon, slot.variant)[slot.sight];
  return slot.weapon + ' · ' + weaponClass(slot.variant).toUpperCase() + (sight ? ' · ' + sight : '');
}

export function intakeGuide({ step, rack, p, frags, action, frag }: Intake, touch: boolean, pad: boolean) {
  if (step !== 'search' || !rack) return undefined;
  const use = touch ? 'Use' : pad ? 'A' : 'E';
  const toss = touch ? 'Throw a frag at the weld.' : (pad ? 'RB' : 'G') + '   Throw a frag at the weld.';
  if (rack.broken < 0) {
    const throwing = action === 'frag' || (frag && frag.age < fragClock.fuse);
    if (!frags && !throwing)
      return {
        ...rack.supply,
        order: 'Clear the passage',
        label: 'Emergency case',
        detail: 'Fragmentation grenade',
        action: 'Walk up to the emergency case.',
        hint: 'The hatch is buckled shut.',
      };
    return {
      x: 0,
      z: 300,
      order: 'Breach the hatch',
      label: 'Twisted seal',
      detail: 'Impact point',
      action: throwing ? 'Stay back from the blast.' : toss,
      hint: 'The case holds spare grenades.',
    };
  }
  // The room decides when an interaction is live. A rounded age from the
  // display must never hide a selectable weapon or surface an unready one.
  const selected = rack.slots[rack.near];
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
    action: selected ? use + '   Take ' + mountLabel(selected) : 'Move close and face a weapon.',
    hint: selected ? 'This will be your primary.' : 'Check both walls before choosing.',
  };
}
