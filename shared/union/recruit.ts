// Match on witnessed operations first, then the shared foundry and the strength
// of the watch. The individual still decides whether to accept the best offer.
import { roll } from '../crew/recruitIdentity.ts';
import { accents, bases, capacity, charterCost, frames, marks, metals, patterns, tints } from './catalog.ts';
import { activeInvite, canReach, type House, type Registry } from './state.ts';
import { act } from './registry.ts';
import type { Member } from './types.ts';

const first =
  'Amber Alder Alpine Ash Blue Bright Copper Dawn Ember Frost Hollow Iron Jade Last Lunar Quiet Rust Sable Salt Silver Solar Stellar Stone Storm Tidal Winter'.split(
    ' ',
  );
const last =
  'Anchorage Banner Beacon Court Dawn Echo Fleet Guard Haven Isles Journey Knights Lantern Mariners North Orbit Patrol Quarter Rangers Signal Tide Union Vanguard Watch Yards Zephyr'.split(
    ' ',
  );

function establish(state: Registry, member: Member) {
  for (let turn = 0; turn < 64; turn++) {
    const prefix = first[Math.floor(roll(member.id, 'head', turn) * first.length)]!;
    const suffix = last[Math.floor(roll(member.id, 'tail', turn) * last.length)]!;
    if (prefix === suffix) continue;
    const tag = (prefix.slice(0, 2) + suffix.slice(0, 2)).toUpperCase(),
      name = prefix + ' ' + suffix;
    const key = name.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (
      state.unions[tag] ||
      Object.values(state.unions).some((row) => key === row.name.toLowerCase().replace(/[^a-z0-9]/g, ''))
    )
      continue;
    const index = (n: number, key: string) => Math.floor(roll(member.id, key) * n);
    if (!member.approved) act(state, member.id, { type: 'apply' });
    act(state, member.id, {
      type: 'found',
      tag,
      name,
      sigil: {
        base: index(bases.length, 'base'),
        mark: index(marks.length, 'mark'),
        tint: index(tints.length, 'tint'),
        pattern: index(patterns.length, 'pattern'),
        accent: index(accents.length, 'accent'),
        metal: index(metals.length, 'metal'),
        frame: index(frames.length, 'frame'),
      },
    });
    return;
  }
}
function trust(state: Registry, person: Member, other: string) {
  const witness = state.contacts[person.id]?.find(([id]) => id === other);
  return witness ? Math.min(6, witness[1] + witness[2] * 2) : 0;
}
function ready(state: Registry, house: House, person: Member) {
  return (
    !person.tag &&
    person.open &&
    !person.muted?.includes('*') &&
    !person.refused.includes(house.tag) &&
    state.day - person.seen <= 7 &&
    person.invites.length < (person.ai ? 3 : 1) &&
    !person.invites.some((offer) => offer.tag === house.tag)
  );
}
function approach(state: Registry, house: House, people: Member[]) {
  const recruiters = house.ids
    .map((id) => state.members[id]!)
    .filter((member) => member.ai && member.rank !== 'Member');
  if (!recruiters.length) return;
  // One pending request per human, visible for a week. Member-declined Unions never retry.
  const candidates: { target: Member; score: number; sender: Member }[] = [];
  for (const target of people) {
    if (!ready(state, house, target)) continue;
    let best = -1,
      sender: Member | undefined;
    for (const officer of recruiters) {
      if (!canReach(target, officer)) continue;
      const score =
        trust(state, officer, target.id) * 2 +
        Number(officer.foundry === target.foundry) * 3 +
        roll(officer.id, target.id, state.day);
      if (score > best) {
        best = score;
        sender = officer;
      }
    }
    if (!sender) continue;
    candidates.push({ target, score: best + (target.ai ? 0 : 6), sender });
  }
  candidates.sort((a, b) => b.score - a.score);
  let offers = 0;
  const spare = capacity - house.size;
  for (const { target, sender } of candidates) {
    if (target.ai && spare - offers <= 2) continue;
    act(state, sender.id, { type: 'invite', id: target.id });
    if (++offers >= Math.min(spare, 4)) break;
  }
}
// A pilot visiting the register for the first time may arrive just after the
// daily recruiting round. Give one compatible AI crew the same chance to
// approach them. An invitation never chooses a Union on the pilot's behalf.
export function welcome(state: Registry, person: Member) {
  if (person.ai || person.tag || person.invites.length || !person.open || person.muted?.includes('*')) return;
  const candidates = Object.values(state.unions)
    .filter((house) => house.size < capacity && state.members[house.leader]!.ai)
    .map((house) => ({
      house,
      score: Number(house.foundry === person.foundry) + roll(person.id, house.tag, 'welcome'),
    }))
    .sort((a, b) => b.score - a.score);
  for (const { house } of candidates) {
    approach(state, house, [person]);
    if (person.invites.length) return;
  }
}

function answer(state: Registry, person: Member) {
  if (!person.ai || person.rank !== 'Member' || !person.invites.length) return;
  let best = -1,
    tag = '';
  for (const offer of [...person.invites]) {
    const house = state.unions[offer.tag]!;
    if (!activeInvite(state, person, offer.tag) || house.size >= capacity) continue;
    const score =
      trust(state, person, offer.from) +
      Number(house.foundry === person.foundry) * 2 +
      Number(!!house.ship) +
      Number(house.culture === 'Rescue') +
      roll(person.id, offer.tag) * 4;
    const loyalty = person.tag
      ? 4.6 + Number(!!state.unions[person.tag]!.ship) + Math.min(1, (state.day - person.joined) / 90)
      : 0.7;
    if (score < loyalty) {
      act(state, person.id, { type: 'decline', tag: offer.tag });
      continue;
    }
    if (score > best) {
      tag = offer.tag;
      best = score;
    }
  }
  if (tag) act(state, person.id, { type: 'accept', tag });
}
export function recruiting(state: Registry, people: Member[]) {
  const free = people.filter((member) => !member.tag);
  const readyToLead = free.filter(
    (member) => member.ai && (member.approved || member.credits >= charterCost) && !member.invites.length,
  );
  readyToLead.sort((a, b) => roll(a.id, 'lead') - roll(b.id, 'lead'));
  // Roughly one AI founder per 18 active pilots. Humans can always charter independently.
  const target = Math.ceil(people.filter((member) => member.ai).length / 18);
  const existing = Object.values(state.unions).filter((house) => state.members[house.leader]!.ai).length;
  for (const candidate of readyToLead.slice(0, Math.max(0, target - existing))) establish(state, candidate);
  for (const house of Object.values(state.unions)) {
    if (state.members[house.leader]!.ai) {
      for (const id of [...house.applications]) {
        if (house.size >= capacity) break;
        const type = canReach(state.members[house.leader]!, state.members[id]!) ? 'admit' : 'reject';
        act(state, house.leader, { type, id });
      }
    }
    // Allow player officers to lead their own recruiting. A commissioned AI
    // officer has the same authority even under a player captain.
    if (house.size < capacity && free.length) approach(state, house, free);
  }
  for (const person of people) answer(state, person);
}
