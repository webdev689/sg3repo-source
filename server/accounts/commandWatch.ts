// Accounts own a relationship. Only the leader holds reservations, and human membership always wins.
import type { Contact, Pilot, Watch } from '../../shared/commanders.ts';
import { closeHost, hostRelief } from './hostRelief.ts';
import { companyOf } from './companies.ts';
import { aboard, locations, pilot, population, roll } from './commandPopulation.ts';
import { validPilot } from './commandRecords.ts';
import { speak } from './commandVoice.ts';
import type { Db } from './database.ts';
import { HOUR, MINUTE } from './limits.ts';

interface Tie {
  pilot: string;
  bond: Contact['bond'];
  history: number;
  memory: string;
  line: string;
  muted: number;
  auxiliary: number;
  invited: number;
  cooldown: number;
  seen: number;
}

interface Preferences {
  fill: number;
  radio: number;
  invites: number;
  regiment: string;
  asked: number;
}

interface Duty {
  owner: string;
  pilot: string;
  automatic: number;
  since: number;
  until: number;
}

const defaults: Preferences = { fill: 0, radio: 1, invites: 1, regiment: '', asked: 0 };
const lease = 15 * MINUTE;

async function desk(database: Db, own: string, now: number) {
  const company = await companyOf(database, own);
  const leader = company?.leader ?? own;
  const free = 4 - (company?.members.length ?? 1);
  const [settings, friendships, seats, location] = await database.batch<
    Preferences &
      Tie &
      Duty & {
        planet: string;
        city: number;
        orbit: number;
        excluded: string;
      }
  >([
    database.prepare('SELECT * FROM command_preferences WHERE account_id = ?1').bind(own),
    database.prepare('SELECT * FROM command_contacts WHERE account_id = ?1').bind(own),
    database
      .prepare(
        `SELECT pilot, owner, automatic, since, until FROM command_duty WHERE until > ?1
       UNION ALL SELECT value AS pilot, '' AS owner, 0 AS automatic, 0 AS since, until
         FROM command_flights, json_each(command_flights.pilots)
         WHERE until > ?1 AND value NOT IN (SELECT pilot FROM command_duty WHERE until > ?1)
       ORDER BY automatic, since, pilot`,
      )
      .bind(now),
    database
      .prepare(
        `SELECT (SELECT copy FROM places WHERE account_id = ?1 AND until > ?2) AS city,
        (SELECT copy FROM orbits WHERE account_id = ?1 AND until > ?2) AS orbit,
        (SELECT planet FROM orbits WHERE account_id = ?1 AND until > ?2) AS planet,
        (SELECT json_group_array(pilot) FROM command_contacts WHERE bond = 'blocked'
           AND account_id IN (SELECT value FROM json_each(?3))) AS excluded`,
      )
      .bind(own, now, JSON.stringify(company?.members ?? [own])),
  ]);
  const preferences: Preferences = settings?.results[0] ?? defaults;
  const ties = new Map<string, Tie>(friendships?.results.map((tie) => [tie.pilot, tie]));
  const busy = new Map<string, Duty>(seats?.results.map((seat) => [seat.pilot, seat]));
  const here = location!.results[0]!;
  const excluded = new Set(JSON.parse(here.excluded || '[]') as string[]);
  const assigned = [...busy.values()]
    .filter((seat) => seat.owner === leader && !excluded.has(seat.pilot))
    .slice(0, free);
  return { preferences, ties, busy, here, excluded, assigned, free, leader, hosted: company?.members.length === 1 };
}

type Desk = Awaited<ReturnType<typeof desk>>;

function reserve(database: Db, owner: string, id: string, now: number, automatic: boolean, free: number, replace = '') {
  // Count inside the write, including other requests arriving while we were reading the board.
  return database
    .prepare(
      `INSERT INTO command_duty (pilot, owner, automatic, since, until)
     SELECT ?1, ?2, ?3, ?4, ?5
     WHERE (SELECT count(*) FROM command_duty WHERE owner = ?2 AND until > ?4 AND pilot != ?7) < ?6
       AND (SELECT count(*) FROM command_duty WHERE owner = ?2 AND until > ?4 AND pilot != ?7) <
          4 - max(1, (SELECT count(*) FROM company_members WHERE company_id =
            (SELECT company_id FROM company_members WHERE account_id = ?2)))
       AND NOT EXISTS (SELECT 1 FROM command_flights, json_each(command_flights.pilots) WHERE until > ?4 AND value = ?1)
       AND (?3 = 0 OR EXISTS (SELECT 1 FROM command_preferences WHERE account_id = ?2 AND fill = 1))
       AND NOT EXISTS (SELECT 1 FROM command_contacts WHERE account_id = ?2 AND pilot = ?1 AND bond = 'blocked')
       AND NOT EXISTS (SELECT 1 FROM company_members JOIN companies ON companies.id = company_id
         WHERE account_id = ?2 AND leader_id != ?2)
     ON CONFLICT (pilot) DO UPDATE SET owner = ?2, automatic = ?3, since = ?4, until = ?5
       WHERE command_duty.until <= ?4`,
    )
    .bind(id, owner, Number(automatic), now, now + lease, free, replace);
}

async function staff(database: Db, own: string, view: Desk, people: Pilot[], now: number) {
  const { leader, assigned, free, preferences, ties, busy, excluded } = view;
  if (leader !== own) return false;
  const keep = assigned.map((seat) => seat.pilot);
  const stale = [...busy.values()].filter((seat) => seat.owner === own && !keep.includes(seat.pilot));
  const edits = stale.map((seat) =>
    database
      .prepare('DELETE FROM command_duty WHERE owner = ?1 AND pilot = ?2 AND since = ?3')
      .bind(own, seat.pilot, seat.since),
  );
  if (assigned.some((seat) => seat.until <= now + lease / 2))
    edits.push(
      database
        .prepare('UPDATE command_duty SET until = ?2 WHERE owner = ?1 AND until > ?3')
        .bind(own, now + lease, now),
    );
  if (preferences.fill && free > keep.length) {
    const used = new Set(keep.map((id) => people[Number(id.slice(1))]!.role));
    const options = people.filter(
      (person) =>
        person.online &&
        person.task !== 'On station' &&
        !excluded.has(person.id) &&
        !busy.has(person.id) &&
        (ties.get(person.id)?.cooldown ?? 0) <= now,
    );
    const interest = (person: Pilot) => {
      const tie = ties.get(person.id);
      return (
        (tie?.auxiliary ? 80 : 0) +
        (tie?.bond === 'friend' ? 40 : 0) +
        (person.union === preferences.regiment ? 18 : 0) +
        (person.planet === view.here.planet ? 8 : 0) +
        Math.min(10, tie?.history ?? 0) +
        (used.has(person.role) ? 0 : 15) +
        (roll(person.seed + Math.floor(now / HOUR)) % 9)
      );
    };
    for (let slot = keep.length; slot < free && options.length; slot++) {
      const best = options.reduce((a, b) => (interest(a) > interest(b) ? a : b));
      options.splice(options.indexOf(best), 1);
      used.add(best.role);
      edits.push(reserve(database, own, best.id, now, true, free));
    }
  }
  if (!edits.length) return false;
  await database.batch(edits);
  return true;
}

function canInvite(view: Desk, own: string, id: string) {
  return (
    view.leader === own &&
    !view.busy.has(id) &&
    !view.excluded.has(id) &&
    (view.assigned.length < view.free || view.assigned.some((seat) => seat.automatic))
  );
}

// An invitation requires an actual shared sortie. A declined invitation cannot repeat on the next poll.
async function approach(database: Db, own: string, view: Desk, people: Pilot[], now: number) {
  const { preferences, ties, busy } = view;
  if (!preferences.invites || (preferences.asked && now - preferences.asked < 6 * HOUR)) return;
  const list = [...ties.values()].filter((tie) => {
    if (!tie.history || tie.muted || tie.cooldown > now) return false;
    const pilot = people[Number(tie.pilot.slice(1))];
    if (!pilot?.online || (pilot.trait === 'Quiet' && tie.history < 2)) return false;
    if (tie.bond === 'friend') return canInvite(view, own, tie.pilot);
    return tie.bond === 'none' && (!busy.has(tie.pilot) || busy.get(tie.pilot)?.owner === view.leader);
  });
  const tie = list.sort((a, b) => b.seen - a.seen || b.history - a.history)[0];
  if (!tie) return;
  const pilot = people[Number(tie.pilot.slice(1))]!;
  const friend = tie.bond === 'friend';
  const line = friend
    ? 'Got room for another run? I can bring my ' + pilot.role.toLowerCase() + '.'
    : 'Good running with you. ' + tie.memory + ' Keep in touch?';
  const result = await database.batch([
    database.prepare('INSERT OR IGNORE INTO command_preferences (account_id) VALUES (?1)').bind(own),
    database
      .prepare(
        `UPDATE command_contacts SET line = ?3, bond = ?4, invited = ?5, cooldown = ?6
       WHERE account_id = ?1 AND pilot = ?2 AND muted = 0 AND bond = ?7
         AND EXISTS (SELECT 1 FROM command_preferences WHERE account_id = ?1 AND invites = 1 AND asked = ?8)`,
      )
      .bind(
        own,
        tie.pilot,
        line,
        friend ? 'friend' : 'request',
        friend ? now + 10 * MINUTE : 0,
        now + 24 * HOUR,
        tie.bond,
        preferences.asked,
      ),
    database
      .prepare('UPDATE command_preferences SET asked = ?2 WHERE account_id = ?1 AND asked = ?3 AND changes() = 1')
      .bind(own, now, preferences.asked),
  ]);
  if (!result[1]?.meta.changes) return false;
  Object.assign(tie, { line, bond: friend ? 'friend' : 'request', invited: friend ? now + 10 * MINUTE : 0 });
  return true;
}

export async function watch(database: Db, own: string, now: number, named = true, note = ''): Promise<Watch> {
  const records = await population(database, now);
  const people = records.map((record, index) => pilot(index, record, now));
  let view = await desk(database, own, now);
  if (named && (await staff(database, own, view, people, now))) view = await desk(database, own, now);
  if (named && (await approach(database, own, view, people, now)) === false) view = await desk(database, own, now);
  const { preferences, here, assigned, ties, busy, leader } = view;
  const planet = here.planet ?? 'Raum';
  const available = people.filter((person) => !busy.has(person.id));
  const where = locations(available, planet, now, here.city ?? 1, here.orbit ?? 0);
  const visible = (person: Pilot) => ties.get(person.id)?.bond !== 'blocked';
  const court = where.court.filter(visible);
  const orbit = where.orbit.filter(visible);
  const party = assigned.map((seat) => aboard(people[Number(seat.pilot.slice(1))]!, now, planet));
  const cards = new Map<string, Pilot>();
  for (const id of ties.keys()) {
    const tie = ties.get(id)!;
    if (tie.history && !tie.auxiliary && tie.bond === 'none' && !tie.muted && now - tie.seen > 7 * 24 * HOUR) continue;
    const person = people[Number(id.slice(1))]!;
    cards.set(id, busy.has(id) ? { ...person, task: 'Attached to another crew', listing: '' } : person);
  }
  for (const person of available.filter((entry) => entry.union === preferences.regiment)) cards.set(person.id, person);
  for (const person of available.filter((entry) => entry.listing && visible(entry)).slice(0, 8))
    cards.set(person.id, person);
  for (const person of [...court, ...orbit, ...party]) cards.set(person.id, person);
  const contacts = [...cards.values()].map((person): Contact => {
    const tie = ties.get(person.id);
    const assigned = party.some((other) => other.id === person.id);
    const muted = !!tie?.muted;
    return {
      ...person,
      bond: tie?.bond ?? 'none',
      assigned,
      invited: !!(preferences.invites && !muted && tie && tie.invited > now && canInvite(view, own, person.id)),
      shared: tie?.history ?? 0,
      memory: tie?.memory ?? '',
      line: muted ? '' : (tie?.line ?? ''),
      auxiliary: !!tie?.auxiliary,
      muted,
    };
  });
  return {
    now,
    planet,
    court,
    orbit,
    party,
    contacts,
    leader: leader === own,
    hosted: view.hosted,
    note,
    union: preferences.regiment,
    fill: !!preferences.fill,
    invites: !!preferences.invites,
    radio: !!preferences.radio,
  };
}

export async function relief(database: Db, own: string, now: number): Promise<Pilot[]> {
  const { assigned } = await desk(database, own, now);
  if (!assigned.length) return [];
  const records = await population(database, now);
  return assigned.map(({ pilot: id }) => {
    const index = Number(id.slice(1));
    return pilot(index, records[index]!, now);
  });
}

export async function watchAction(database: Db, own: string, name: unknown, now: number) {
  if (typeof name !== 'string' || name.length > 36) return 'Choose an AI commander.';
  if (name === 'host:') return hostRelief(database, own, now);
  if (name === 'standdown:') return closeHost(database, own, now);
  const [verb, id, extra] = name.split(':');
  if (!verb || extra !== undefined || (['fill', 'radio', 'invites', 'leave'].includes(verb) && id !== ''))
    return 'Choose an AI commander.';
  const view = await desk(database, own, now);
  const { preferences, leader, ties, free, busy, assigned } = view;
  const edits = [database.prepare('INSERT OR IGNORE INTO command_preferences (account_id) VALUES (?1)').bind(own)];
  const release = (automatic: boolean) =>
    database
      .prepare('DELETE FROM command_duty WHERE owner = ?1 AND (pilot = ?2 OR (?3 = 1 AND automatic = 1))')
      .bind(own, id ?? '', Number(automatic));
  if (verb === 'fill' || verb === 'radio' || verb === 'invites') {
    if (verb === 'fill' && leader !== own) return 'Only the Company leader can call reinforcements.';
    edits.push(
      database.prepare(`UPDATE command_preferences SET ${verb} = 1 - ${verb} WHERE account_id = ?1`).bind(own),
    );
    if (verb === 'fill' && preferences.fill) edits.push(release(true));
    if (verb === 'invites' && preferences.invites)
      edits.push(
        database
          .prepare(
            "UPDATE command_contacts SET invited = 0, bond = CASE WHEN bond = 'request' THEN 'none' ELSE bond END WHERE account_id = ?1",
          )
          .bind(own),
      );
  } else if (verb === 'leave') {
    edits.push(database.prepare('UPDATE command_contacts SET auxiliary = 0 WHERE account_id = ?1').bind(own));
    edits.push(database.prepare("UPDATE command_preferences SET regiment = '' WHERE account_id = ?1").bind(own));
  } else {
    if (!validPilot(id)) return 'Choose an AI commander.';
    const person = pilot(Number(id.slice(1)), (await population(database, now))[Number(id.slice(1))]!, now);
    const tie = ties.get(id);
    const bond = tie?.bond ?? 'none';
    if (bond === 'blocked' && verb !== 'unblock') return 'That commander is blocked.';
    if (verb === 'unblock' && bond !== 'blocked') return 'That commander is not blocked.';
    edits.push(
      database.prepare('INSERT OR IGNORE INTO command_contacts (account_id, pilot) VALUES (?1, ?2)').bind(own, id),
    );
    const guard =
      verb === 'block' || verb === 'unblock'
        ? ''
        : verb === 'auxiliary'
          ? " AND bond='friend' AND EXISTS (SELECT 1 FROM command_preferences WHERE account_id=?1 AND regiment!='')"
          : " AND bond != 'blocked'";
    const set = (columns: string, ...values: (string | number)[]) =>
      database
        .prepare('UPDATE command_contacts SET ' + columns + ' WHERE account_id = ?1 AND pilot = ?2' + guard)
        .bind(own, id, ...values);
    switch (verb) {
      case 'friend':
        edits.push(
          set("bond = 'friend', line = ?3", bond === 'request' ? 'Good. See you at the pads.' : 'Added you. Fly safe.'),
        );
        break;
      case 'remove':
      case 'decline':
      case 'block':
      case 'unblock':
        edits.push(
          set(
            "bond = ?3, invited = 0, auxiliary = 0, line = '', cooldown = ?4",
            verb === 'block' ? 'blocked' : 'none',
            now + 7 * 24 * HOUR,
          ),
        );
        if (verb === 'block') edits.push(release(false));
        break;
      case 'mute':
        edits.push(set('muted = 1 - muted, invited = 0'));
        break;
      case 'pass':
        edits.push(set('invited = 0, cooldown = ?3', now + 24 * HOUR));
        break;
      case 'dismiss':
        if (leader !== own) return 'Only the leader can dismiss a crew.';
        edits.push(release(false), set('invited = 0, cooldown = ?3', now + HOUR));
        break;
      case 'invite': {
        if (leader !== own || view.excluded.has(id)) return 'This crew cannot accept that invitation.';
        if (!person.online && (tie?.invited ?? 0) <= now) return 'Off duty. Try again later.';
        if (busy.has(id)) return 'Already assigned to a crew.';
        const replace = assigned.length >= free ? assigned.findLast((seat) => seat.automatic) : undefined;
        if (assigned.length >= free && !replace) return 'The Company is full.';
        const spot = edits.length;
        edits.push(reserve(database, own, id, now, false, free, replace?.pilot));
        const confirmed = 'EXISTS (SELECT 1 FROM command_duty WHERE owner = ?1 AND pilot = ?2 AND automatic = 0)';
        if (replace)
          edits.push(
            database
              .prepare('DELETE FROM command_duty WHERE owner = ?1 AND pilot = ?3 AND automatic = 1 AND ' + confirmed)
              .bind(own, id, replace.pilot),
          );
        edits.push(
          database
            .prepare(
              "UPDATE command_contacts SET invited = 0, line = 'I’ll meet you at the pads.' WHERE account_id = ?1 AND pilot = ?2 AND " +
                confirmed,
            )
            .bind(own, id),
        );
        const result = await database.batch(edits);
        return result[spot]?.meta.changes ? null : 'That spot has already been taken.';
      }
      case 'enlist':
        edits.push(
          database
            .prepare('UPDATE command_preferences SET regiment = ?2 WHERE account_id = ?1')
            .bind(own, person.union),
        );
        break;
      case 'auxiliary':
        if (!preferences.regiment) return 'Join a Union first.';
        if (bond !== 'friend') return 'Add this commander as a friend first.';
        edits.push(set('auxiliary = 1 - auxiliary'));
        break;
      case 'hail':
      case 'plan':
      case 'recall':
        if (tie?.muted) return 'Unmute this commander first.';
        edits.push(set('line = ?3', speak(person, verb, now, tie?.memory ?? '')));
        break;
      default:
        return 'Unknown commander action.';
    }
  }
  await database.batch(edits);
  return null;
}
