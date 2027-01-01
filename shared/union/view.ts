// The public manifest intentionally excludes personal balances, wardrobe, applications,
// crew history, activity times, and recruitment preferences. Guests get the cabin only.
import { activeInvite, canReach, check, has, type House, type Registry } from './state.ts';
import type { Directory, Member, Person, Union, UnionView } from './types.ts';

function publicHouse(row: House): Directory {
  const { tag, name, sigil, foundry, xp, level, culture, size, leader, planet, allies, rivals } = row;
  return { tag, name, sigil, foundry, xp, level, culture, size, leader, planet, allies, rivals };
}
function publicMember(member: Member): Person {
  const { id, name, foundry, ai, tag, rank, aboard, equipped } = member;
  return { id, name, foundry, ai, tag, rank, aboard, equipped };
}
export function view(state: Registry, id: string): UnionView {
  const viewer = has(state.members, id);
  check(viewer, 'Unknown commander.');
  const rows = Object.values(state.unions);
  const people = Object.values(state.members).map(publicMember);
  const aboard = new Map<string, Person[]>();
  for (const person of people)
    if (person.aboard) {
      if (!aboard.has(person.aboard)) aboard.set(person.aboard, []);
      aboard.get(person.aboard)!.push(person);
    }
  function details(tag: string, guest = false): Union | null {
    const house = has(state.unions, tag);
    if (!house) return null;
    const { ship, annals, founder, commanders, born, home, goal, victories, defeats, rescues, missions } = house;
    const office = !guest && viewer!.rank !== 'Member';
    return {
      ...publicHouse(house),
      fund: guest ? 0 : house.fund,
      ship,
      stock: guest ? {} : house.stock,
      roster: house.ids.map((key) => publicMember(state.members[key]!)),
      log: guest ? [] : house.log,
      requests: office ? house.requests : [],
      applications: office ? house.applications.filter((key) => canReach(viewer!, state.members[key]!)) : [],
      annals: guest ? [] : annals,
      founder,
      commanders,
      born,
      home,
      goal,
      victories,
      defeats,
      rescues,
      missions,
    };
  }
  const own = { ...viewer };
  delete own.muted;
  return structuredClone({
    day: state.day,
    me: { ...own, invites: viewer.invites.filter((row) => activeInvite(state, viewer, row.tag)) },
    union: details(viewer.tag),
    directory: rows.map(publicHouse),
    people,
    formations: rows.flatMap((house) =>
      house.ship
        ? [
            {
              tag: house.tag,
              name: house.name,
              sigil: house.sigil,
              foundry: house.foundry,
              planet: house.ship.planet,
              paint: house.ship.paint,
              level: house.ship.level,
              aboard: aboard.get(house.tag) ?? [],
            },
          ]
        : [],
    ),
    visiting: viewer.aboard !== viewer.tag ? details(viewer.aboard, true) : null,
  });
}
