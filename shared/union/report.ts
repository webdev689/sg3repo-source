import { returnWatch } from './drill.ts';
// Internal settlement only. Store permanent idempotence keys in the same server
// transaction as the mission payout. This ring handles immediate retries in memory.
import { destinations, planetName, tasks } from './catalog.ts';
import { canReach, check, has, remember, scoreLevel, tally, type House, type Registry } from './state.ts';
import type { Member, UnionMission } from './types.ts';

function witness(state: Registry, person: Member, partner: Member, rescue: boolean) {
  if (!canReach(person, partner)) return;
  const contacts = (state.contacts[person.id] ??= []);
  const index = contacts.findIndex((row) => row[0] === partner.id);
  const entry = contacts[index] ?? [partner.id, 0, 0];
  if (index >= 0) contacts.splice(index, 1);
  entry[1]++;
  entry[2] += Number(rescue);
  contacts.unshift(entry);
  if (contacts.length > 12) contacts.pop();
}

function complete(state: Registry, house: House, person: Member, mission: UnionMission, joint: boolean) {
  const flags = [true, joint && mission.won, true, mission.hard && mission.won];
  for (const [index, task] of tasks.entries()) {
    if (!flags[index] || person.tasks[index]! >= task.need) continue;
    person.tasks[index]!++;
    if (person.tasks[index] !== task.need) continue;
    person.writs += task.writs;
    person.earned += task.writs;
    tally(state, 'tasks');
    tally(state, 'earned', task.writs);
    tally(state, 'taskXp', task.xp);
    house.xp += task.xp;
  }
}
function commend(state: Registry, house: House, crew: Member[], mission: UnionMission) {
  const saved = mission.rescues ?? 0;
  const { planet, won, hard } = mission;
  for (const person of crew) complete(state, house, person, mission, crew.length > 1);
  if (crew.length === 1) {
    scoreLevel(house);
    return;
  }
  house.missions++;
  const first = won ? ++house.victories === 1 : ++house.defeats === 1;
  const firstRescue = saved > 0 && !house.rescues;
  house.rescues += saved;
  if (won) {
    const reward = 10 * crew.length + (hard ? 15 : 0);
    house.xp += reward;
    tally(state, 'missionXp', reward);
    house.scores.Vanguard += hard ? 3 : 0;
    house.scores.Salvage += hard ? 0 : 1;
  }
  house.scores.Explorers += house.outpost !== planet ? 1 : 0;
  house.outpost = planet;
  house.scores.Rescue += Math.min(5, saved * 3);
  house.influence[planet] = (house.influence[planet] ?? 0) + 1 + (saved ? 2 : 0) + (won ? 0 : 2);
  returnWatch(state, house, crew, mission);
  if (crew.some((member) => state.day - member.joined < 5) && crew.some((member) => state.day - member.joined >= 5))
    house.scores.Mentors += 5;
  const old = house.culture;
  scoreLevel(house);
  if (old !== house.culture)
    remember(
      state,
      house,
      house.culture +
        (house.culture.endsWith('s') ? ' now lead' : ' now leads') +
        ' the watch after operations at ' +
        planetName(planet) +
        '.',
    );
  const summary =
    crew.map((member) => member.name).join(', ') +
    (won ? ' won on ' : ' fell back from ') +
    planetName(planet) +
    (saved ? ' with ' + saved + ' rescued.' : '.');
  remember(state, house, summary, first || firstRescue || house.missions % 500 === 0);
  tally(state, 'jointMissions');
}
export function report(state: Registry, mission: UnionMission): boolean {
  check(typeof mission.key === 'string' && mission.key.length && mission.key.length <= 256, 'Invalid receipt.');
  if (state.receipts.includes(mission.key)) return false;
  const { members, planet, won, hard, rescues = 0 } = mission;
  check(
    destinations.includes(planet) &&
      typeof won === 'boolean' &&
      (hard === undefined || typeof hard === 'boolean') &&
      Number.isSafeInteger(rescues) &&
      rescues >= 0 &&
      rescues <= 1024 &&
      Array.isArray(members) &&
      members.length > 0 &&
      members.length <= 4 &&
      members.length === new Set(members).size,
    'Invalid mission.',
  );
  const crew = members.map((id) => {
    const member = has(state.members, id);
    check(member, 'Unknown mission participant.');
    return member;
  });
  state.receipts.push(mission.key);
  if (state.receipts.length > 256) state.receipts.shift();
  const groups = new Map<string, Member[]>();
  for (const person of crew) {
    person.seen = state.day;
    for (const other of crew) witness(state, person, other, rescues > 0);
    if (!person.tag) continue;
    if (!groups.has(person.tag)) groups.set(person.tag, []);
    groups.get(person.tag)!.push(person);
  }
  for (const [tag, group] of groups) {
    const house = state.unions[tag]!;
    commend(state, house, group, mission);
    for (const partner of groups.keys())
      if (partner !== tag) {
        const score = (house.partners[partner] ?? 0) + (won ? 1 : -1) + (rescues ? 1 : 0);
        house.partners[partner] = Math.max(-40, Math.min(60, score));
        if (house.allies.includes(partner) && house.goal === planet) {
          remember(state, house, partner + ' answered the call over ' + planetName(planet) + '.', !house.aid);
          house.aid = partner;
          tally(state, 'aid');
        }
      }
  }
  tally(state, 'missions');
  return true;
}
