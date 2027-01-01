import { createRegistry, type Registry } from '../../shared/union/state.ts';
import { uniform } from '../../shared/union/uniform.ts';
import { report, erase } from '../../shared/union/registry.ts';
import type { UnionMission } from '../../shared/union/types.ts';
import type { Db, Statement } from './database.ts';

export const DAY = 86400000;
interface Presence {
  actor: string;
  tag: string;
  x: number;
  z: number;
  yaw: number;
  until: number;
}
interface PreviousDay {
  day: number;
  pilots: Record<string, { tag: string; tasks: number[] }>;
}
interface StoredRegistry extends Registry {
  previous?: PreviousDay;
}
type Receipt = (UnionMission & { day?: number }) | { retired: string };
export interface Snapshot {
  incoming?: { seq: number; body: string }[];
  damaged?: Set<string>;
  newcomers: Map<string, string[]>;
  state: StoredRegistry;
  colours: Map<string, { tag: string; sigil?: string }>;
  revision: number;
  frontier: number;
  pending: number;
  dirty: boolean;
  presence: Presence[];
}
interface Row extends Presence {
  body: string;
  revision: number;
  frontier: number;
  seq: number;
  other: string;
}
export async function activate(database: Db) {
  await database.prepare('UPDATE union_clock SET enabled=1 WHERE id=1 AND enabled=0').run();
}

// Read the register and the unpaid frontier together. Missing or undecodable pages
// must throw, never start a new economy over a damaged register.
export async function snapshot(database: Db, now: number, defer = false): Promise<Snapshot> {
  const [head, pages, events, present, blocked] = await database.batch<Row>([
    database.prepare(
      'SELECT revision,coalesce((SELECT max(seq) FROM union_events),0) AS frontier FROM union_clock WHERE id=1',
    ),
    database.prepare('SELECT body FROM union_pages ORDER BY page'),
    database.prepare('SELECT seq,body FROM union_events ORDER BY seq LIMIT 512'),
    database.prepare('SELECT actor,tag,x,z,yaw,until FROM union_positions WHERE until>?1').bind(now),
    database.prepare(`SELECT actor,pilot AS other FROM command_contacts JOIN union_handles USING(account_id)
 WHERE muted=1 OR bond='blocked'
 UNION ALL SELECT h.actor,'*' FROM command_preferences JOIN union_handles h USING(account_id) WHERE invites=0
 UNION ALL SELECT a.actor,b.actor FROM blocks JOIN union_handles a ON a.account_id=blocker_id
 JOIN union_handles b ON b.account_id=blocked_id`),
  ]);
  const { revision, frontier } = head!.results[0]!;
  const state = revision
    ? (JSON.parse(pages!.results.map((row) => row.body).join('')) as Registry)
    : createRegistry(Math.floor(now / DAY));
  const presence = present!.results;
  const online = new Map(presence.map((presenceRow) => [presenceRow.actor, presenceRow.tag]));
  const colours: Snapshot['colours'] = new Map();
  for (const member of Object.values(state.members)) {
    if (!member.ai || member.equipped.length || member.dress)
      colours.set(member.id, {
        tag: member.tag,
        ...(member.tag && { sigil: JSON.stringify(state.unions[member.tag]?.sigil) }),
      });
    delete member.muted;
    if (!member.ai && member.aboard && online.get(member.id) !== member.aboard) member.aboard = '';
  }
  const newcomers = new Map<string, string[]>();
  for (const { actor, other } of blocked!.results) {
    const member = state.members[actor];
    if (member) (member.muted ??= []).push(other);
    else {
      // A newly assigned handle has no registry row yet. Its account's
      // existing block list and invitation preference apply immediately.
      if (!newcomers.has(actor)) newcomers.set(actor, []);
      newcomers.get(actor)!.push(other);
    }
  }
  const world: Snapshot = {
    state,
    colours,
    newcomers,
    revision,
    frontier,
    pending: 0,
    dirty: !revision,
    presence,
    incoming: events!.results,
  };
  if (!defer) settleEvents(world);
  return world;
}

// Keep one UTC board, including which Union earned the credit. A delayed
// extraction must neither finish today's tasks nor grant yesterday's twice.
export function closeBoard(before: Registry, after: StoredRegistry) {
  const pilots: PreviousDay['pilots'] = {};
  for (const person of Object.values(before.members))
    if (person.tag)
      pilots[person.id] = {
        tag: person.tag,
        tasks: before.day === after.day - 1 ? person.tasks : person.tasks.map(() => 0),
      };
  if (Object.keys(pilots).length) after.previous = { day: after.day - 1, pilots };
  else delete after.previous;
}

function lateFlight(state: StoredRegistry, flight: UnionMission & { day?: number }) {
  const board = state.previous;
  // With no matching board, participation can still inform contacts, but
  // there is no reliable daily counter or membership to which we can pay.
  const saved = flight.members.map((id) => {
    const person = state.members[id]!;
    const { tag, tasks } = person;
    const old = board && board.day === flight.day ? board.pilots[id] : undefined;
    const house = old && state.unions[old.tag];
    person.tag = house && house.born < state.day ? house.tag : '';
    if (old) person.tasks = old.tasks;
    return { person, tag, tasks };
  });
  try {
    report(state, flight);
  } finally {
    for (const { person, tag, tasks } of saved) {
      person.tag = tag;
      person.tasks = tasks;
    }
  }
}

// Replay strictly in receipt order. A newer day stops the cursor before
// both that receipt and any later retirement. Deletion shares the clock CAS.
export function settleEvents(world: Snapshot) {
  const { state, incoming } = world;
  if (!incoming) return;
  let consumed = 0;
  for (const { seq, body } of incoming) {
    const flight = JSON.parse(body) as Receipt;
    if ('retired' in flight) {
      if (state.members[flight.retired]) erase(state, flight.retired);
      if (state.previous) delete state.previous.pilots[flight.retired];
    } else {
      const day = flight.day ?? state.day;
      if (day > state.day) break;
      flight.members = flight.members.filter((key) => state.members[key]);
      if (flight.members.length) {
        if (day < state.day) lateFlight(state, flight);
        else report(state, flight);
      }
    }
    world.pending = seq;
    world.dirty = true;
    consumed++;
  }
  incoming.splice(0, consumed);
  if (!incoming.length) delete world.incoming;
}

export const committed = 'EXISTS(SELECT 1 FROM union_clock WHERE id=1 AND stamp=?1)';
// Membership changes also affect pilots who never open the register again.
// Update their public tag and the sigil in any issued kits in this same CAS.
// Only the changed identities are written; a crew's other fields are untouched.
function coloursFor(database: Db, { state, colours, damaged }: Snapshot, stamp: string) {
  const tags: string[][] = [],
    crew: unknown[][] = [],
    pilots: unknown[][] = [];
  for (const member of Object.values(state.members)) {
    const old = colours.get(member.id);
    if (!member.ai && member.tag !== (old?.tag ?? '')) tags.push([member.id, member.tag]);
    if (!old || damaged?.has(member.id) || (!member.equipped.length && !member.dress)) continue;
    const sigil = state.unions[member.tag]?.sigil;
    if (old.sigil !== JSON.stringify(sigil)) (member.ai ? pilots : crew).push([member.id, uniform(member, sigil)]);
  }
  const changes: Statement[] = [];
  if (tags.length)
    changes.push(
      database
        .prepare(
          `UPDATE union_handles SET tag=json_extract(entry.value,'$[1]')
    FROM json_each(?2) AS entry WHERE actor=json_extract(entry.value,'$[0]') AND ${committed}`,
        )
        .bind(stamp, JSON.stringify(tags)),
    );
  if (crew.length)
    changes.push(
      database
        .prepare(
          `UPDATE crews SET body=json_set(body,'$.unionKit',json(json_extract(entry.value,'$[1]')))
    FROM json_each(?2) AS entry JOIN union_handles h ON h.actor=json_extract(entry.value,'$[0]')
    WHERE crews.account_id=h.account_id AND crews.game=h.game AND ${committed} AND json_valid(body)`,
        )
        .bind(stamp, JSON.stringify(crew)),
    );
  if (pilots.length)
    changes.push(
      database
        .prepare(
          `UPDATE command_vessels SET body=json_set(body,'$.crew.unionKit',json(json_extract(entry.value,'$[1]')))
    FROM json_each(?2) AS entry WHERE pilot=json_extract(entry.value,'$[0]') AND ${committed} AND json_valid(body)`,
        )
        .bind(stamp, JSON.stringify(pilots)),
    );
  return changes;
}

export function pagesFor(database: Db, world: Snapshot, stamp: string) {
  const { state, pending } = world;
  // Do not persist block lists into the social graph. They are reloaded at each read.
  const body = JSON.stringify(state, (key, value: unknown) => (key === 'muted' ? undefined : value));
  // The public radio needs memberships but never the register's balances.
  const roll = Object.fromEntries(
    Object.values(state.members)
      .filter((person) => person.tag)
      .map((person) => [person.id, state.unions[person.tag]!.name + ' [' + person.tag + ']']),
  );
  // This reserved key is removed before the Social membership map is read.
  // A passenger cannot also be assigned an ordinary orbit or Court landing.
  const aboard = Object.values(state.members)
    .filter((person) => person.ai && !!person.aboard && !!state.unions[person.aboard]?.ship)
    .map((person) => person.id);
  const statements: Statement[] = [
    ...coloursFor(database, world, stamp),
    database
      .prepare(`UPDATE union_clock SET roll=?2 WHERE id=1 AND stamp=?1`)
      .bind(stamp, JSON.stringify({ ...roll, _aboard: aboard })),
  ];
  // Revoke departed or expelled visitors before another position pulse can be accepted.
  const berths = Object.values(state.members)
    .filter((person) => !person.ai && person.aboard)
    .map((person) => [person.id, person.aboard]);
  statements.push(
    database
      .prepare(
        `DELETE FROM union_positions WHERE ${committed} AND (actor,tag) NOT IN
   (SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]') FROM json_each(?2))`,
      )
      .bind(stamp, JSON.stringify(berths)),
  );
  let page = 0;
  for (let start = 0; start < body.length;) {
    let end = Math.min(start + 180000, body.length);
    if (end < body.length && /[\uD800-\uDBFF]/.test(body[end - 1]!)) end--;
    statements.push(
      database
        .prepare(
          `INSERT INTO union_pages(page,body) SELECT ?2,?3 WHERE ${committed}
 ON CONFLICT(page) DO UPDATE SET body=excluded.body`,
        )
        .bind(stamp, page++, body.slice(start, end)),
    );
    start = end;
  }
  statements.push(database.prepare(`DELETE FROM union_pages WHERE page>=?2 AND ${committed}`).bind(stamp, page));
  if (pending)
    statements.push(database.prepare(`DELETE FROM union_events WHERE seq<=?2 AND ${committed}`).bind(stamp, pending));
  return statements;
}
