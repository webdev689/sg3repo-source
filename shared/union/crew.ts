// A charter belongs to the Union. An officer inherits the chair, never a founder's wallet.
import { capacity, planetName, validSigil } from './catalog.ts';
import { activeInvite, canReach, check, has, remember, tally, type Registry, type House } from './state.ts';
import type { Member, Sigil } from './types.ts';

export function badge(sigil: Sigil) {
  check(validSigil(sigil), 'Pick an approved sigil.');
  return { ...sigil };
}
export function houseOf(state: Registry, member: Member) {
  const house = has(state.unions, member.tag);
  check(house, 'Join a Union first.');
  return house;
}
export function officer(member: Member) {
  check(member.rank === 'Officer' || member.rank === 'Leader', 'Only the leader and officers may do that.');
}
export function recall(state: Registry, sender: Member) {
  for (const other of Object.values(state.members))
    other.invites = other.invites.filter((invite) => invite.from !== sender.id);
}
function resetOffers(state: Registry, member: Member) {
  member.invites = [];
  for (const house of Object.values(state.unions))
    house.applications = house.applications.filter((id) => id !== member.id);
}
export function join(state: Registry, house: House, member: Member) {
  check(!member.tag && house.size < capacity, 'Check membership and available places.');
  resetOffers(state, member);
  member.tag = house.tag;
  member.joined = state.day;
  house.ids.push(member.id);
  house.size++;
  remember(state, house, member.name + ' joined the watch.');
  tally(state, 'joined');
}
export function found(state: Registry, member: Member, name: string, tag: string, sigil: Sigil) {
  check(!member.tag && member.approved, 'Apply for a charter first.');
  check(typeof tag === 'string' && /^[A-Za-z]{4}$/.test(tag), 'Use a four-letter Union tag.');
  tag = tag.toUpperCase();
  check(!has(state.unions, tag), 'Another Union has that tag.');
  check(typeof name === 'string', 'Please supply a name.');
  name = name.trim().replace(/ +/g, ' ');
  check(/^[A-Za-z][A-Za-z0-9 '-]{1,26}[A-Za-z0-9]$/.test(name), 'Choose a Union name of 3 to 28 characters.');
  const key = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
  check(!Object.values(state.unions).some((row) => key(row.name) === key(name)), 'Another Union has that name.');
  const house: House = {
    tag,
    name,
    sigil: badge(sigil),
    foundry: member.foundry,
    xp: 0,
    level: 1,
    culture: 'Explorers',
    size: 0,
    leader: member.id,
    planet: '',
    allies: [],
    rivals: [],
    ids: [],
    applications: [],
    fund: 0,
    ship: null,
    stock: {},
    requests: [],
    log: [],
    annals: [],
    edits: [],
    home: 'raum',
    goal: '',
    victories: 0,
    defeats: 0,
    rescues: 0,
    missions: 0,
    scores: { Rescue: 0, Vanguard: 0, Mentors: 0, Salvage: 0, Explorers: 0 },
    partners: {},
    influence: {},
    born: state.day,
    next: 1,
    founder: member.id,
    commanders: [member.id],
    outpost: '',
    aid: '',
    until: 0,
  };
  state.unions[tag] = house;
  member.approved = false;
  member.rank = 'Leader';
  join(state, house, member);
  remember(state, house, member.name + ' founded ' + name + '.', true);
  tally(state, 'founded');
}
const duties: Record<House['culture'], string> = {
  Rescue: 'rescue',
  Vanguard: 'vanguard',
  Mentors: 'training',
  Salvage: 'salvage',
  Explorers: 'exploration',
};
export function invitation(state: Registry, house: House, sender: Member, target: Member) {
  officer(sender);
  check(
    !(sender.ai && target.muted?.includes('*')) &&
      target.tag !== house.tag &&
      target.rank === 'Member' &&
      target.open &&
      canReach(sender, target) &&
      !target.refused.includes(house.tag),
    'Recruitment unavailable.',
  );
  check(house.size < capacity, 'The Union is full.');
  const offers = target.invites.filter((invite) => activeInvite(state, target, invite.tag));
  check(offers.length < 4 && !offers.some((row) => row.tag === house.tag), 'Invitation already sent or inbox full.');
  const witness = state.contacts[sender.id]?.find(([id]) => id === target.id);
  const reason =
    witness && witness[2] > 0
      ? 'We saw people brought home on ' + witness[2] + ' of our runs together. Want to keep flying with us?'
      : witness
        ? 'We flew together ' + witness[1] + ' time' + (witness[1] === 1 ? '' : 's') + '. There’s room on our watch.'
        : 'We’re recruiting for ' + duties[house.culture] + ' duty out of ' + planetName(house.home) + '. Interested?';
  target.invites = [...offers, { tag: house.tag, from: sender.id, day: state.day, reason }];
  tally(state, 'invites');
  if (sender.ai) tally(state, target.ai ? 'aiToAi' : 'aiToPlayer');
}
export function transfer(state: Registry, house: House, successor: Member, why: string) {
  check(successor.tag === house.tag && successor.id !== house.leader, 'Select another Union member.');
  const leader = state.members[house.leader]!;
  leader.rank = 'Officer';
  successor.rank = 'Leader';
  house.leader = successor.id;
  house.commanders = [...house.commanders.slice(-23), successor.id];
  remember(state, house, successor.name + ' took command from ' + leader.name + ' ' + why + '.', true);
  tally(state, 'transfers');
}
export function heir(state: Registry, house: House) {
  return house.ids
    .map((id) => state.members[id]!)
    .filter((member) => member.rank !== 'Leader')
    .sort(
      (a, b) =>
        Number(state.day - a.seen > 7) - Number(state.day - b.seen > 7) ||
        Number(b.rank === 'Officer') - Number(a.rank === 'Officer') ||
        b.seen - a.seen ||
        a.joined - b.joined ||
        b.donated - a.donated,
    )[0];
}
function dissolve(state: Registry, house: House) {
  const tag = house.tag;
  delete state.unions[tag];
  for (const other of Object.values(state.unions)) {
    for (const list of ['requests', 'allies', 'rivals'] as const)
      other[list] = other[list].filter((key) => key !== tag);
    delete other.partners[tag];
  }
  for (const member of Object.values(state.members)) {
    member.invites = member.invites.filter((row) => row.tag !== tag);
    member.refused = member.refused.filter((value) => value !== tag);
    if (member.aboard === tag) member.aboard = '';
  }
  tally(state, 'dissolved');
}
export function leave(state: Registry, house: House, member: Member) {
  check(member.tag === house.tag, 'Select a Union member.');
  if (house.size > 1 && member.rank === 'Leader') transfer(state, house, heir(state, house)!, 'on departure');
  if (member.rank !== 'Member') recall(state, member);
  member.rank = 'Member';
  member.tag = '';
  member.aboard = '';
  member.joined = 0;
  house.ids = house.ids.filter((id) => id !== member.id);
  house.size--;
  remember(state, house, member.name + ' left the watch.');
  if (!member.refused.includes(house.tag)) member.refused.push(house.tag);
  if (!house.size) dissolve(state, house);
  tally(state, 'left');
}
/** The lines of a log that name a Union, a culture or a planet, and no commander. */
const unmanned =
  /^(?:Signed an|Declared a|Returned to|Diverted to) |^\w+ now leads? the watch | (?:proposed an alliance|requested assistance on .+|answered the call over .+)\.$/;
/** A line of a log without the callsign `name`, taken out only where `remember` is given a commander's: callsigns are
 *  short and free to choose, so one is often a word of the line, or a part of another commander's or of a Union's. */
function withoutPilot(line: string, name: string) {
  if (unmanned.test(line)) return line;
  const placed = new RegExp(
    `(?:^|(?<= taught | took command from ))${name}(?= |,)` +
      `|(?<= appointed )${name}(?= as )|(?<= returned )${name}(?= to )|(?<=, )${name}(?=,| won on | fell back from )`,
    'g',
  );
  return line.replace(placed, 'Retired pilot');
}

export function erase(state: Registry, id: string) {
  const member = has(state.members, id);
  if (!member) return;
  if (member.tag) leave(state, houseOf(state, member), member);
  resetOffers(state, member);
  for (const other of Object.values(state.members)) {
    if (other.drill?.origin === id) other.drill.origin = 'retired';
    other.invites = other.invites.filter((invite) => invite.from !== id);
    if (other.muted) other.muted = other.muted.filter((value) => value !== id);
  }
  delete state.contacts[id];
  delete state.members[id];
  for (const key of Object.keys(state.contacts))
    state.contacts[key] = state.contacts[key]!.filter((row) => row[0] !== id);
  const redact = (value: string) => (value === id ? 'retired' : value);
  for (const house of Object.values(state.unions)) {
    house.founder = redact(house.founder);
    house.commanders = house.commanders.map(redact);
    for (const prop of house.ship?.props ?? []) prop.by = redact(prop.by);
    for (const edit of house.edits) {
      edit.by = redact(edit.by);
      if (edit.before) edit.before.by = redact(edit.before.by);
      if (edit.after) edit.after.by = redact(edit.after.by);
    }
    for (const row of [...house.log, ...house.annals]) row.text = withoutPilot(row.text, member.name);
  }
}
