// The return watch is a routing practice, never a combat buff or a claim that
// the learner rescued anyone. A returning crew marks a dangerous port for relief.
// New observers can teach only after seeing a successful return themselves.
import { planetName } from './catalog.ts';
import { remember, tally, type House, type Registry } from './state.ts';
import type { Member, UnionMission } from './types.ts';

export function forget(state: Registry, person: Member) {
  if (person.drill && state.day - person.drill.last >= 14) {
    delete person.drill;
    tally(state, 'drillsLost');
  }
}
export function returnWatch(state: Registry, house: House, crew: Member[], mission: UnionMission) {
  const veteran = crew.find((person) => (person.drill?.strength ?? 0) >= 2);
  const observed = mission.won && !!mission.rescues;
  for (const member of crew) {
    const lesson = member.drill;
    if (!lesson && observed) {
      member.drill = { last: state.day, strength: 1, origin: veteran?.drill?.origin ?? member.id };
      if (veteran) {
        tally(state, 'lessons');
        if (member.drill.origin !== veteran.id) tally(state, 'retransmitted');
        house.scores.Mentors += 2;
        remember(
          state,
          house,
          veteran.name + ' taught ' + member.name + ' to mark a return route over ' + planetName(mission.planet) + '.',
        );
      }
    } else if (lesson && observed) {
      lesson.last = state.day;
      lesson.strength = Math.min(3, lesson.strength + 1);
    } else if (lesson && !mission.won && --lesson.strength === 0) {
      delete member.drill;
      tally(state, 'drillsLost');
    }
  }
  if (veteran && (!mission.won || mission.rescues)) {
    house.influence[mission.planet]! += 2;
    tally(state, 'returnMarks');
  }
}
