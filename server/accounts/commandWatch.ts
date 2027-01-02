import { currentLessons } from './commandLessons.ts';
import { issue } from './commandLaunch.ts';
// Accounts own a relationship. Only the leader holds reservations, and human membership always wins.
import { type Experience, experience, respectSilence, willingness, reminisce } from './commandTrust.ts';
import {
  takingCalls,
  describePlan,
  type Connection,
  type Contact,
  type Lead,
  type Pilot,
  type Watch,
} from '../../shared/commanders.ts';
import { closeHost, hostRelief } from './hostRelief.ts';
import { affinity, orders } from './commandOrders.ts';
import { boardingReply, leadReply, lease, reserve } from './commandDuty.ts';
import { leading, leadOf, tellLead } from './commandLead.ts';
import { references } from './commandReferences.ts';
import { currentFlight } from './commandFlights.ts';
import { companyOf } from './companies.ts';
import { aboard, locations, pilot, population, roll } from './commandPopulation.ts';
import { validPilot } from './commandRecords.ts';
import { roster, volunteer } from './commandRoster.ts';
import { approaches, speak } from './commandVoice.ts';
import type { Db } from './database.ts';
import type { Foundry } from '../../shared/armory.ts';
import { games as slots, playingGame, publicMembership } from './unionTags.ts';
import { COURT_PLACES, ORBIT_PLACES } from '../../shared/rooms/roomNames.ts';
import { HOUR, MINUTE } from './limits.ts';
import type { Life } from '../../shared/minds/life.ts';
import { natureText } from '../../shared/minds/natures.ts';
import { wake } from './minds/wake.ts';

interface Tie extends Experience {
  feeling?: Connection;
  pilot: string;
  bond: Contact['bond'];
  line: string;
  muted: number;
  auxiliary: number;
  invited: number;
  cooldown: number;
  refill_after: number;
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
  plan: string | null;
}

const defaults: Preferences = { fill: 0, radio: 1, invites: 1, regiment: '', asked: 0 };
// Resolve these replies from the current agreement. A saved sentence can contradict a later
// cancellation, a settled mission or the expiry of the plan.
const planReply = '@agreement';
function lastReply(tie: Tie | undefined, now: number, lead?: Lead) {
  if (!tie || tie.muted || tie.bond === 'blocked' || (tie.invited && tie.invited <= now)) return '';
  if (tie.line === leadReply) return lead?.by === tie.pilot ? tellLead(lead) : '';
  if (tie.line !== planReply) return tie.line;
  const plan = tie.feeling?.promise;
  return plan ? describePlan(plan) + '. ' + (tie.feeling?.outcome ?? 'Still up for it?') : '';
}

/** A part of the file of the commander the player is as, in the location query below. */
const ofFile = (part: string) =>
  `(SELECT CASE WHEN json_valid(body) THEN json_extract(body, '$.${part}') END FROM saves WHERE account_id = ?1
     AND game = ${playingGame('?1', '?4', true)})`;

export async function desk(database: Db, own: string, now: number, size?: number) {
  const company = await companyOf(database, own);
  const leader = company?.leader ?? own;
  const free = 4 - (company?.members.length ?? 1);
  const [settings, friendships, seats, location, roll] = await database.batch<
    Preferences &
      Tie &
      Duty & {
        planet: string;
        city: number;
        orbit: number;
        people: number;
        berths: number;
        membership: string | null;
        passengers: string | null;
        actor: string | null;
        excluded: string;
        deployed: string | null;
        pledge: Foundry | null;
        credits: number | null;
      }
  >([
    database.prepare('SELECT * FROM command_preferences WHERE account_id = ?1').bind(own),
    database.prepare('SELECT * FROM command_contacts WHERE account_id = ?1').bind(own),
    database
      .prepare(
        `SELECT pilot, owner, automatic, since, until, plan FROM command_duty WHERE until > ?1
       UNION ALL SELECT value AS pilot, '' AS owner, 0 AS automatic, 0 AS since, until, NULL AS plan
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
        (SELECT count(*) FROM places WHERE until > ?2 AND copy =
           (SELECT copy FROM places WHERE account_id = ?1 AND until > ?2)) AS people,
        (SELECT count(DISTINCT place) FROM orbits WHERE until > ?2 AND (planet, copy) =
           (SELECT planet, copy FROM orbits WHERE account_id = ?1 AND until > ?2)) AS berths,
        ${ofFile('pledge')} AS pledge, ${ofFile('haul.bank.credits')} AS credits,
        (SELECT (SELECT json_group_array(value) FROM json_each(flight.pilots)
           WHERE value NOT IN (SELECT value FROM json_each(flight.inactive)))
           FROM command_flights AS flight WHERE ${currentFlight} ORDER BY flight.until DESC, flight.receipt DESC LIMIT 1) AS deployed,
        (SELECT json_group_array(pilot) FROM command_contacts WHERE bond = 'blocked'
           AND account_id IN (SELECT value FROM json_each(?3))) AS excluded`,
      )
      .bind(own, now, JSON.stringify(company?.members ?? [own]), slots),
    publicMembership(database, own, now),
  ]);
  const publicRoll = roll?.results[0];
  const registry = publicRoll?.membership ? (JSON.parse(publicRoll.membership) as Record<string, string>) : null;
  const preferences: Preferences = { ...(settings?.results[0] ?? defaults) };
  if (registry) preferences.regiment = registry[publicRoll?.actor ?? ''] ?? '';
  const count =
    size ?? (friendships?.results.length || seats?.results.length ? (await population(database, now)).length : 0);
  const known = (id: string) => validPilot(id) && Number(id.slice(1)) < count;
  const ties = new Map<string, Tie>(
    friendships?.results.filter((tie) => known(tie.pilot)).map((tie) => [tie.pilot, tie]),
  );
  for (const tie of ties.values()) {
    const feeling = experience(tie, now);
    if (feeling) tie.feeling = feeling;
  }
  const busy = new Map<string, Duty>(seats?.results.map((seat) => [seat.pilot, seat]));
  const here = location!.results[0]!;
  const excluded = new Set(JSON.parse(here.excluded || '[]') as string[]);
  const assigned = [...busy.values()]
    .filter((seat) => seat.owner === leader && known(seat.pilot) && !excluded.has(seat.pilot))
    .slice(0, free);
  return {
    registry,
    passengers: new Set(publicRoll?.passengers ? (JSON.parse(publicRoll.passengers) as string[]) : []),
    preferences,
    ties,
    busy,
    here,
    excluded,
    assigned,
    free,
    leader,
    hosted: company?.members.length === 1,
  };
}

type Desk = Awaited<ReturnType<typeof desk>>;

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
  if (preferences.fill && view.here.deployed === null && free > keep.length) {
    const used = new Set(keep.map((id) => people[Number(id.slice(1))]!.role));
    const options = people.filter(
      (person) =>
        volunteer(person) &&
        !excluded.has(person.id) &&
        !busy.has(person.id) &&
        (ties.get(person.id)?.cooldown ?? 0) <= now &&
        (ties.get(person.id)?.refill_after ?? 0) <= now,
    );
    // Break otherwise identical ties differently across leaders arriving on the same watch.
    const rotation = Array.from(own).reduce((seed, char) => roll(seed + char.charCodeAt(0)), Math.floor(now / HOUR));
    const reports = references(people, ties, now);
    const interest = (person: Pilot) => {
      const tie = ties.get(person.id);
      return (
        // On contested fronts, a commander cannot deploy on the opposing side.
        (person.pledge === view.here.pledge ? 180 : 0) +
        (tie?.auxiliary ? 80 : 0) +
        (tie?.bond === 'friend' ? 40 : 0) +
        (preferences.regiment && person.union === preferences.regiment ? 18 : 0) +
        (person.planet === view.here.planet ? 8 : 0) +
        Math.min(10, tie?.history ?? 0) +
        willingness(tie?.feeling) +
        (reports.get(person.id) ?? 0) +
        affinity(
          person,
          keep.map((id) => people[Number(id.slice(1))]!),
        ) +
        (used.has(person.role) ? 0 : 15) +
        (roll(person.seed + rotation) % 900) / 100
      );
    };
    for (let slot = keep.length; slot < free && options.length; slot++) {
      const best = options.reduce((a, b) => (interest(a) > interest(b) ? a : b));
      options.splice(options.indexOf(best), 1);
      used.add(best.role);
      // The next choice should see wingmates picked in this pass as well as existing reservations.
      keep.push(best.id);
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
    view.here.deployed === null &&
    !view.busy.has(id) &&
    !view.excluded.has(id) &&
    (view.assigned.length < view.free || view.assigned.some((seat) => seat.automatic))
  );
}

// An invitation requires an actual shared sortie. A declined invitation cannot repeat on the next poll.
async function approach(database: Db, own: string, view: Desk, people: Pilot[], now: number) {
  const { preferences, ties, busy } = view;
  if (view.here.deployed !== null || !preferences.invites || (preferences.asked && now - preferences.asked < 6 * HOUR))
    return;
  const list = [...ties.values()].filter((tie) => {
    if (!tie.history || tie.muted || tie.cooldown > now || willingness(tie.feeling) < -9) return false;
    const pilot = people[Number(tie.pilot.slice(1))];
    if (!pilot || !takingCalls(pilot) || (pilot.trait === 'Quiet' && tie.history < 2)) return false;
    if (tie.bond === 'friend') return canInvite(view, own, tie.pilot);
    return tie.bond === 'none' && (!busy.has(tie.pilot) || busy.get(tie.pilot)?.owner === view.leader);
  });
  const priority = (row: Tie) => row.seen / HOUR + willingness(row.feeling);
  const tie = list.sort((a, b) => priority(b) - priority(a) || b.history - a.history)[0];
  if (!tie) return;
  const pilot = people[Number(tie.pilot.slice(1))]!;
  const friend = tie.bond === 'friend';
  const [again, keepInTouch] = approaches(pilot);
  const plan = tie.feeling?.promise;
  const line = friend
    ? plan && !tie.feeling?.outcome
      ? planReply
      : again
    : (tie.feeling?.episodes[0] ?? tie.memory) + ' ' + keepInTouch;
  const result = await database.batch([
    database.prepare('INSERT OR IGNORE INTO command_preferences (account_id) VALUES (?1)').bind(own),
    database
      .prepare(
        `UPDATE command_contacts SET line = ?3, bond = ?4, invited = ?5, cooldown = ?6
       WHERE account_id = ?1 AND pilot = ?2 AND muted = 0 AND bond = ?7
         AND cooldown <= ?9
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
        now,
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
  const saved = await population(database, now);
  let view = await desk(database, own, now, saved.length);
  const people = roster(saved, now, view.busy);
  if (view.registry) for (const person of people) person.union = view.registry[person.id] ?? '';
  for (let attempt = 0; named && attempt < 3; attempt++) {
    if (!(await staff(database, own, view, people, now))) break;
    view = await desk(database, own, now, saved.length);
    if (!view.preferences.fill || view.assigned.length >= view.free) break;
  }
  if (named && (await approach(database, own, view, people, now)) === false)
    view = await desk(database, own, now, saved.length);
  const { preferences, here, assigned, ties, busy, leader } = view;
  const ready = assigned.map((seat) => seat.pilot);
  const records = await currentLessons(database, saved, ready, now);
  if (records !== saved)
    for (const id of ready) {
      const index = Number(id.slice(1));
      const updated = pilot(index, records[index]!, now);
      if (view.registry) updated.union = view.registry[id] ?? '';
      people[index] = updated;
    }
  respectSilence(people, ties.values());
  const planet = here.planet ?? 'Raum';
  const available = people.filter((person) => !busy.has(person.id));
  const ashore = available.filter((person) => !view.passengers.has(person.id));
  const where = locations(ashore, planet, now, here.city ?? 1, here.orbit ?? 0);
  const visible = (person: Pilot) => ties.get(person.id)?.bond !== 'blocked';
  // A player takes a place before any viewer's block list is applied. The same pilots
  // are present for everyone in a copy, including the speakers on its radio.
  const court = where.court.slice(0, Math.max(0, COURT_PLACES - here.people)).filter(visible);
  const orbit = where.orbit.slice(0, Math.max(0, ORBIT_PLACES - here.berths)).filter(visible);
  // In the field there is nothing to plan, and the next is planned once this one is settled.
  const planner = { pledge: here.pledge, credits: here.credits ?? 0 };
  const lead =
    leader === own && here.deployed === null
      ? await leadOf(database, own, planner, assigned, ties, records, now)
      : undefined;
  const party = assigned.map((seat) => {
    const person = aboard(people[Number(seat.pilot.slice(1))]!, now, planet);
    return seat.pilot === lead?.by ? { ...person, task: lead.ready ? 'At the pads' : 'At the chart' } : person;
  });
  const deployed =
    here.deployed === null
      ? undefined
      : (JSON.parse(here.deployed) as string[])
          .filter((id) => validPilot(id) && Number(id.slice(1)) < people.length && !view.excluded.has(id))
          .map((id) => ({ ...people[Number(id.slice(1))]!, online: true, task: 'In the field', listing: '', planet }));
  const cards = new Map<string, Pilot>();
  for (const id of ties.keys()) {
    const tie = ties.get(id)!;
    if (
      (tie.history || tie.agreement) &&
      !tie.auxiliary &&
      tie.bond === 'none' &&
      !tie.muted &&
      !tie.feeling?.promise &&
      now - tie.seen > 7 * 24 * HOUR &&
      tie.invited <= now
    )
      continue;
    const person = people[Number(id.slice(1))]!;
    cards.set(id, busy.has(id) ? { ...person, task: 'Attached to another crew', listing: '' } : person);
  }
  for (const person of available.filter((entry) => !!preferences.regiment && entry.union === preferences.regiment))
    cards.set(person.id, person);
  for (const person of available.filter((entry) => entry.listing && visible(entry)).slice(0, 8))
    cards.set(person.id, person);
  for (const person of [...court, ...orbit, ...party, ...(deployed ?? [])]) cards.set(person.id, person);
  const reports = references(people, ties, now);
  const contacts = [...cards.values()].map((person): Contact => {
    const tie = ties.get(person.id);
    const assigned = party.some((other) => other.id === person.id);
    const reachable = takingCalls(person, assigned || person.task === 'In the field');
    const available = reachable && canInvite(view, own, person.id);
    const muted = !!tie?.muted;
    const report = reports.get(person.id);
    return {
      ...person,
      bond: tie?.bond ?? 'none',
      assigned,
      available,
      invited: !!(available && preferences.invites && !muted && tie && tie.invited > now),
      shared: tie?.bond === 'blocked' ? 0 : (tie?.history ?? 0),
      ...(tie?.feeling && { connection: tie.feeling }),
      ...(report && { reference: report > 0 ? 'endorsed' : 'wary' }),
      line: reachable && (!tie?.invited || available) ? lastReply(tie, now, lead) : '',
      auxiliary: !!tie?.auxiliary,
      muted,
    };
  });
  return structuredClone({
    now,
    planet,
    court,
    orbit,
    party,
    ...(lead && { lead }),
    ...(deployed && { deployed }),
    contacts,
    leader: leader === own,
    hosted: view.hosted,
    note,
    union: preferences.regiment,
    ...(view.registry && { registered: true }),
    fill: !!preferences.fill,
    invites: !!preferences.invites,
    radio: !!preferences.radio,
  });
}

export async function relief(database: Db, own: string, now: number) {
  const { assigned, leader, ties, registry } = await desk(database, own, now);
  if (!assigned.length) return [];
  const ids = assigned.map((seat) => seat.pilot);
  // Whoever cannot be woken flies as they did before there were minds.
  const asleep = (error: unknown) => console.error('Commanders go down without their minds:', error);
  const [equipped, woken] = await Promise.all([issue(database, ids, now), wake(database, ids, now).catch(asleep)]);
  return equipped.map(({ index, record, issued, supplies }) => {
    const person = pilot(index, record, now);
    if (registry) person.union = registry[person.id] ?? '';
    const awake = woken?.get(person.id);
    const life: Life | undefined = awake && { mind: awake.text, nature: natureText(awake.nature), hour: awake.hour };
    return {
      ...person,
      issued,
      supplies,
      tactics: orders(person, leader === own ? ties.get(person.id)?.feeling : undefined),
      ...(life && { life }),
    };
  });
}

export async function watchAction(database: Db, own: string, name: unknown, now: number) {
  if (typeof name !== 'string' || name.length > 36) return 'Choose a commander.';
  if (name === 'host:') return hostRelief(database, own, now);
  if (name === 'standdown:') return closeHost(database, own, now);
  const [verb, id, extra] = name.split(':');
  if (!verb || extra !== undefined || (['fill', 'radio', 'invites', 'leave'].includes(verb) && id !== ''))
    return 'Choose a commander.';
  const view = await desk(database, own, now);
  const { preferences, leader, ties, free, busy, assigned } = view;
  if (view.registry && ['leave', 'enlist', 'auxiliary'].includes(verb)) return 'Open the Union hall in Social.';
  const edits = [database.prepare('INSERT OR IGNORE INTO command_preferences (account_id) VALUES (?1)').bind(own)];
  const release = () =>
    database.prepare('DELETE FROM command_duty WHERE owner = ?1 AND pilot = ?2').bind(own, id ?? '');
  if (verb === 'fill' || verb === 'radio' || verb === 'invites') {
    if (verb === 'fill' && leader !== own) return 'Only the Company leader can call reinforcements.';
    edits.push(
      database.prepare(`UPDATE command_preferences SET ${verb} = 1 - ${verb} WHERE account_id = ?1`).bind(own),
    );
    if (verb === 'fill')
      edits.push(
        database
          .prepare(
            'DELETE FROM command_duty WHERE owner = ?1 AND automatic = 1 AND EXISTS (SELECT 1 FROM command_preferences WHERE account_id = ?1 AND fill = 0)',
          )
          .bind(own),
      );
    if (verb === 'invites')
      edits.push(
        database
          .prepare(
            "UPDATE command_contacts SET invited = 0, line = '', bond = CASE WHEN bond = 'request' THEN 'none' ELSE bond END WHERE account_id = ?1 AND (invited > 0 OR bond = 'request') AND EXISTS (SELECT 1 FROM command_preferences WHERE account_id = ?1 AND invites = 0)",
          )
          .bind(own),
      );
  } else if (verb === 'leave') {
    edits.push(database.prepare('UPDATE command_contacts SET auxiliary = 0 WHERE account_id = ?1').bind(own));
    edits.push(database.prepare("UPDATE command_preferences SET regiment = '' WHERE account_id = ?1").bind(own));
  } else {
    if (!validPilot(id)) return 'Choose a commander.';
    const index = Number(id.slice(1));
    const record = (await population(database, now))[index];
    if (!record) return 'Choose a commander.';
    const original = pilot(index, record, now);
    if (view.registry) original.union = view.registry[original.id] ?? '';
    const deployed = (JSON.parse(view.here.deployed ?? '[]') as string[]).includes(id);
    const attached = assigned.some((seat) => seat.pilot === id);
    const person = deployed
      ? { ...original, online: true, task: 'In the field', listing: '' }
      : attached
        ? aboard(original, now, view.here.planet ?? 'Raum')
        : original;
    const reachable = takingCalls(person, attached || deployed) && (attached || deployed || !busy.has(id));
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
          set(
            "bond = 'friend', line = ?3",
            !reachable ? '' : bond === 'request' ? 'Good. See you at the pads.' : 'Added you. Fly safe.',
          ),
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
        if (verb === 'block')
          edits.push(release(), set('agreement=NULL, agreed_at=0, flown_at=NULL, flown_level=NULL'));
        break;
      case 'mute':
        edits.push(set("muted = 1 - muted, invited = 0, line = ''"));
        break;
      case 'pass':
        edits.push(set("invited = 0, line = '', cooldown = ?3", now + 24 * HOUR));
        break;
      case 'dismiss':
        if (leader !== own) return 'Only the leader can dismiss a crew.';
        edits.push(release(), set("invited = 0, line = '', cooldown = ?3", now + HOUR));
        break;
      case 'answer':
      case 'invite': {
        if (view.here.deployed !== null) return 'Wait until your squad is back on deck.';
        if (leader !== own || view.excluded.has(id)) return 'This crew cannot accept that invitation.';
        if (!takingCalls(person)) return 'Off duty. Try again later.';
        if (busy.has(id)) return 'Already assigned to a crew.';
        const replace = assigned.length >= free ? assigned.findLast((seat) => seat.automatic) : undefined;
        if (assigned.length >= free && !replace) return 'The Company is full.';
        const spot = edits.length;
        // Their run, their plan.
        const leads = verb === 'answer' || (tie?.invited ?? 0) > now;
        edits.push(reserve(database, own, id, now, false, free, replace?.pilot, '', leads));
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
              'UPDATE command_contacts SET invited = 0, line = ?3 WHERE account_id = ?1 AND pilot = ?2 AND ' +
                confirmed,
            )
            .bind(own, id, leads ? leadReply : boardingReply),
        );
        const result = await database.batch(edits);
        return result[spot]?.meta.changes ? null : 'That spot has already been taken.';
      }
      case 'enlist':
        if (preferences.regiment) return 'Leave your current Union first.';
        edits.push(
          database
            .prepare("UPDATE command_preferences SET regiment = ?2 WHERE account_id = ?1 AND regiment = ''")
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
        if (!reachable) return 'This commander is unavailable right now.';
        {
          const feeling = tie?.feeling;
          const plan = feeling?.promise;
          const memory = reminisce(feeling, tie?.line ?? '', tie?.memory ?? '');
          const reply =
            verb !== 'plan'
              ? speak(person, verb, now, memory, attached || deployed)
              : leader === own && leading(assigned)?.pilot === id
                ? leadReply
                : plan
                  ? planReply
                  : speak(person, verb, now, memory, attached || deployed);
          edits.push(set('line = ?3, invited = CASE WHEN invited <= ?4 THEN 0 ELSE invited END', reply, now));
        }
        break;
      default:
        return 'Unknown commander action.';
    }
  }
  await database.batch(edits);
  return null;
}
