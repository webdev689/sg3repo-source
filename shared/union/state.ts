// Private tables use public commander handles. Only explicitly projected fields cross the radio.
import type { Culture, Directory, Frigate, Identity, Member, Placement, Prop, UnionEvent } from './types.ts';
import { FACTIONS } from '../war/territory.ts';
import { tasks } from './catalog.ts';
export type Refit = { by: string; before: Placement | null; after: Placement | null; plan?: number[] };
export interface House extends Directory {
  ids: string[];
  applications: string[];
  fund: number;
  ship: Frigate | null;
  stock: Partial<Record<Prop, number>>;
  requests: string[];
  log: UnionEvent[];
  annals: UnionEvent[];
  edits: Refit[];
  home: string;
  goal: string;
  victories: number;
  defeats: number;
  rescues: number;
  missions: number;
  scores: Record<Culture, number>;
  partners: Record<string, number>;
  influence: Record<string, number>;
  born: number;
  next: number;
  founder: string;
  commanders: string[];
  outpost: string;
  aid: string;
  until: number;
}
export interface Registry {
  day: number;
  members: Record<string, Member>;
  unions: Record<string, House>;
  receipts: string[];
  contacts: Record<string, [string, number, number][]>;
  count: Record<string, number>;
}
export function createRegistry(day: number): Registry {
  if (!Number.isSafeInteger(day) || day < 0) throw Error('Invalid Union day.');
  return { day, members: {}, unions: {}, receipts: [], contacts: {}, count: {} };
}
export function has<T>(table: Record<string, T>, key: unknown): T | undefined {
  return typeof key === 'string' && Object.hasOwn(table, key) ? table[key] : undefined;
}
export function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message);
}
export function register(state: Registry, person: Identity): Member {
  const { id, name, foundry, ai, credits } = person;
  check(
    /^[\w.~-]{1,100}$/.test(id) &&
      !(id in Object.prototype) &&
      name.trim() &&
      name.length <= 64 &&
      FACTIONS.includes(foundry) &&
      Number.isSafeInteger(credits) &&
      credits >= 0,
    'Invalid commander.',
  );
  const previous = has(state.members, id);
  if (previous) {
    check(previous.ai === ai, 'This handle is already in use.');
    previous.credits = credits;
    previous.name = name;
    previous.foundry = foundry;
    previous.seen = state.day;
    return previous;
  }
  return (state.members[id] = {
    id,
    name,
    foundry,
    ai,
    credits,
    seen: state.day,
    joined: 0,
    tag: '',
    rank: 'Member',
    aboard: '',
    writs: 0,
    earned: 0,
    spent: 0,
    donated: 0,
    invites: [],
    open: true,
    refused: [],
    owned: {},
    equipped: [],
    tasks: tasks.map(() => 0),
    approved: false,
  });
}
export function tally(state: Registry, kind: string, amount = 1) {
  state.count[kind] = (has(state.count, kind) ?? 0) + amount;
}
export function remember(state: Registry, house: House, text: string, lasting = false) {
  const event = { day: state.day, text };
  house.log.unshift(event);
  if (house.log.length > 40) house.log.length = 40;
  if (lasting) {
    house.annals.unshift(event);
    // Retain the charter and first purchase as well as the most recent changes of command.
    if (house.annals.length > 48) {
      const index = house.annals.findLastIndex(
        (row) => !row.text.includes('founded') && !row.text.includes('commissioned'),
      );
      house.annals.splice(index < 0 ? 46 : index, 1);
    }
  }
}
export function canReach(one: Member, other: Member) {
  return one.id !== other.id && !one.muted?.includes(other.id) && !other.muted?.includes(one.id);
}
export function activeInvite(state: Registry, person: Member, tag: string) {
  const invite = person.invites.find((row) => row.tag === tag);
  if (!invite || invite.day + 7 <= state.day || !person.open) return false;
  const recruiter = has(state.members, invite.from);
  return (
    !!recruiter &&
    !(recruiter.ai && person.muted?.includes('*')) &&
    recruiter.tag === tag &&
    (recruiter.rank === 'Officer' || recruiter.rank === 'Leader') &&
    canReach(person, recruiter)
  );
}
export function scoreLevel(house: House) {
  house.level = Math.min(50, 1 + Math.floor(Math.sqrt(house.xp / 180)));
  const [first] = Object.keys(house.scores).sort(
    (a, b) => house.scores[b as Culture] - house.scores[a as Culture],
  ) as Culture[];
  if (first && house.scores[first] > 0) house.culture = first;
}
export function changeScore(house: House, type: Culture, points: number) {
  house.scores[type] += points;
  scoreLevel(house);
}
