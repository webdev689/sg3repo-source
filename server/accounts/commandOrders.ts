// The frozen manifest carries preferences only. No chat, service IDs or contact scores.
// A commitment changes how this pilot flies, never the crew's equipment or the player's controls.
import type { Connection, Pilot, Tactics } from '../../shared/commanders.ts';

const score = (value: number) => Math.min(100, Math.max(0, Math.round(value)));

export function orders(person: Pilot, bond?: Connection): Tactics | undefined {
  const field = person.mind?.field;
  if (!field) return;
  const trust = (bond?.trust ?? 50) - 50;
  const respect = (bond?.respect ?? 50) - 50;
  const grudge = bond?.resentment ?? 0;
  const plan = !bond?.outcome && bond?.promise?.state === 'agreed' ? bond.promise.condition : undefined;
  let { style } = field;
  const resolve = score(field.resolve + 0.22 * trust + 0.1 * respect - 0.24 * grudge);
  const caution = score(field.caution + 0.35 * grudge - 0.2 * trust + (plan === 'route' ? 14 : 0));
  const rescue = score(field.rescue + 0.34 * trust - 0.13 * grudge + (plan === 'medic' ? 24 : 0));
  const focus = score(field.focus + 0.28 * respect + (plan === 'cover' ? 24 : plan === 'supplies' ? 12 : 0));
  if (plan === 'cover' || plan === 'medic') style = 'Support';
  else if (plan === 'route' || plan === 'group' || caution >= 80) style = 'Guard';
  else if (grudge >= 20) {
    // The same missed extraction can mean protecting a retreat, keeping a volunteer
    // near the team, watching a flank or simply returning to a tighter formation.
    const retreat = caution + grudge * 0.5 + (person.role === 'Medic' ? 10 : 0);
    if (retreat >= 72 || style === 'Guard') style = 'Guard';
    else if (rescue >= 55 || person.role === 'Medic') style = 'Support';
    else if (person.role === 'Scout' && focus >= 40) style = 'Flank';
    else if (resolve < 65 || caution > 45) style = 'Steady';
  } else if (trust >= 22 && rescue >= 65) style = 'Support';
  else if (resolve >= 75 && caution < 45) style = 'Press';
  return {
    style,
    resolve,
    caution,
    rescue,
    focus,
    ...(field.priority && { priority: field.priority }),
    ...(field.drill && { drill: field.drill }),
    ...(!field.drill && field.backup && { backup: field.backup }),
    ...(!field.drill && field.reserve && { reserve: field.reserve }),
    ...(!field.drill && field.plan && { plan: field.plan }),
  };
}

// Recruitment uses the current party, including the last reservation in this same pass.
export function affinity(person: Pilot, crew: readonly Pilot[]) {
  const mind = person.mind;
  let interest = 0;
  for (const other of crew) {
    const relation = (one: Pilot, two: Pilot) => {
      const campaign = one.mind?.campaign;
      if (one.mind?.rival === two.name) return -14;
      if (one.mind?.friend === two.name) return 10;
      if (campaign?.mentor === two.name || campaign?.protege === two.name) return 8;
      if (campaign?.neighbors?.includes(two.name)) return 5;
      return 0;
    };
    interest += relation(person, other) + relation(other, person);
  }
  if (
    !crew.some((member) => member.role === 'Medic') &&
    person.role === 'Medic' &&
    crew.some((member) => member.mind?.field?.style === 'Guard')
  )
    interest += 16;
  if (mind?.field?.style === 'Support' && crew.some((member) => member.mind?.field?.style === 'Press')) interest += 7;
  return Math.min(38, Math.max(-38, interest));
}
