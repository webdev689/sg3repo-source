import { forget } from './drill.ts';
// One decision round per UTC day. Income and service receipts only enter through
// enrollment and report(). Delegates use the same command boundary as players.
import { roll } from '../crew/recruitIdentity.ts';
import { destinations, planetName, tints } from './catalog.ts';
import { heir, transfer } from './crew.ts';
import { decorate, outfit } from './decor.ts';
import { recruiting } from './recruit.ts';
import { act } from './registry.ts';
import { activeInvite, check, remember, scoreLevel, tally, type House, type Registry } from './state.ts';
import type { Member } from './types.ts';
import { remaining } from './yard.ts';

function command(state: Registry, house: House) {
  const leader = state.members[house.leader]!;
  const next = heir(state, house);
  if (!next) return;
  if (state.day - leader.seen >= 30 && state.day - next.seen <= 7) {
    transfer(state, house, next, 'after thirty days without contact');
    tally(state, 'succession');
    return;
  }
  if (!leader.ai) return;
  // Leadership relief on long tours, offered to an active officer. Never
  // automatically transfer a present player's command or volunteer them to lead.
  if (
    next.ai &&
    next.rank === 'Officer' &&
    state.day - house.born >= 45 &&
    roll(state.day, house.tag, 'relief') < 0.012
  ) {
    act(state, leader.id, { type: 'transfer', id: next.id });
    return;
  }
  const members = house.ids.map((id) => state.members[id]!);
  const officers = members.filter((member) => member.rank === 'Officer');
  const candidates = members.filter((member) => member.rank === 'Member' && state.day - member.seen < 7);
  candidates.sort((a, b) => b.donated - a.donated || b.earned - a.earned || a.joined - b.joined);
  if (candidates[0] && officers.length < Math.floor(house.size / 7))
    act(state, leader.id, { type: 'promote', id: candidates[0].id });
}
function treaties(state: Registry, house: House) {
  const id = house.leader;
  // An accepted pact is mutual. A positive service record can end a rivalry.
  for (const [tag, score] of Object.entries(house.partners)) {
    if (house.rivals.includes(tag)) {
      if (score >= 2) act(state, id, { type: 'truce', tag });
    } else if (score <= -3 && house.rivals.length < 3) act(state, id, { type: 'rival', tag });
    else if (
      score >= 5 &&
      house.allies.length < 3 &&
      !house.allies.includes(tag) &&
      !state.unions[tag]!.requests.includes(house.tag)
    )
      act(state, id, { type: 'ally', tag });
  }
}
function course(state: Registry, house: House) {
  const id = house.leader;
  const front = Object.keys(house.influence).sort((a, b) => house.influence[b]! - house.influence[a]!)[0];
  if (front && house.home === 'raum' && front !== 'raum') act(state, id, { type: 'home', planet: front });
  if (front && !house.goal && house.missions && roll(state.day, id, 'rally') < 0.2)
    act(state, id, { type: 'rally', planet: front });
  if (!house.ship) return;
  const help = house.allies.map((tag) => state.unions[tag]!).find((other) => other.goal && state.day < other.until);
  const port = destinations[Math.floor(roll(id, state.day, 'travel') * destinations.length)]!;
  const planet = help?.goal || house.goal || (house.culture === 'Explorers' || !front ? port : front);
  if (house.planet !== planet && (help || house.goal || roll(state.day, id, 'jump') < 0.25)) {
    act(state, id, { type: 'jump', planet });
    if (help) remember(state, house, 'Diverted to assist ' + help.name + ' at ' + planetName(planet) + '.');
  }
}
function deploy(state: Registry, house: House) {
  const pilots = house.ids.map((id) => state.members[id]!).filter((person) => person.ai);
  for (const pilot of pilots) {
    // Leave a refit reserve in each commander's own account.
    const amount = Math.min(remaining(house), pilot.credits - 200, 80 + Math.floor(roll(pilot.id, 'gift') * 140));
    if (amount > 0) act(state, pilot.id, { type: 'pledge', credits: amount });
  }
  const id = house.leader,
    leader = state.members[id]!;
  const launching = !house.ship && remaining(house) === 0 && house.fund > 0;
  if (leader.ai && remaining(house) === 0 && house.fund > 0) {
    act(state, id, { type: house.ship ? 'upgrade' : 'frigate' });
  }
  const aboard: Member[] = [];
  for (const person of pilots) {
    const home = person.id === id || roll(person.id, state.day, 'aboard') < 0.32;
    if (house.ship && home) {
      if (person.aboard !== house.tag) act(state, person.id, { type: 'board' });
      aboard.push(person);
    } else {
      const host = house.allies.find((tag) => state.unions[tag]!.ship);
      if (host && roll(person.id, state.day, 'guest') < 0.045) {
        if (person.aboard !== host) act(state, person.id, { type: 'visit', tag: host });
      } else if (person.aboard) act(state, person.id, { type: 'exit' });
    }
  }
  if (leader.ai) {
    treaties(state, house);
    if (house.ship && launching) {
      const color = (house.sigil.tint + 1 + Math.floor(roll(id, 'paint') * (tints.length - 1))) % tints.length;
      act(state, id, { type: 'style', paint: color, light: roll(id, 'light') < 0.5 ? 2 : 6 });
    }
    course(state, house);
    decorate(state, house, aboard);
  }
  for (const pilot of pilots) outfit(state, pilot);
}
function decay(state: Registry, house: House) {
  for (const planet of Object.keys(house.influence)) {
    house.influence[planet]! *= 0.85;
    if (house.influence[planet]! < 0.25) delete house.influence[planet];
  }
  for (const culture of Object.keys(house.scores) as (keyof House['scores'])[]) house.scores[culture] *= 0.9;
  scoreLevel(house);
  if (state.day >= house.until) house.goal = '';
}
export function advance(state: Registry, day: number, opening = false) {
  check(Number.isSafeInteger(day) && day >= state.day, 'Invalid decision day.');
  if (day === state.day && !opening) return;
  // Do not multiply unattended spending or invent activities during downtime.
  state.day = day;
  const people = Object.values(state.members);
  for (const member of people) {
    forget(state, member);
    member.tasks.fill(0);
    member.invites = member.invites.filter((row) => activeInvite(state, member, row.tag));
  }
  for (const house of Object.values(state.unions)) {
    decay(state, house);
    command(state, house);
  }
  recruiting(state, people);
  for (const house of Object.values(state.unions)) deploy(state, house);
}

// Use enlistment serials from the authoritative watch. Never issue uniforms to
// stale or hypothetical soldiers or charge another commander for a fitting.
export function fitCrew(state: Registry, member: Member, serials: readonly number[]) {
  if (!member.ai || !member.owned.starfarer || !member.tag) return;
  const active = serials.filter((serial) => Number.isSafeInteger(serial) && serial >= 0).slice(0, 128);
  if (member.dress)
    for (const key of Object.keys(member.dress)) if (!active.includes(Number(key))) delete member.dress[key];
  for (const serial of active)
    if (!member.dress?.[serial]) {
      const headgear = Math.floor(roll(member.id, serial, 'headgear') * 4);
      act(state, member.id, { type: 'dress', serial, outfit: true, headgear });
    }
}
