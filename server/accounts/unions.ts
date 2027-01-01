// Every command names the revision the player saw. Never replay an old choice
// against a different price, office, layout or charter.
import { act, register, view } from '../../shared/union/registry.ts';
import type { UnionAction } from '../../shared/union/types.ts';
import { uniform } from '../../shared/union/uniform.ts';
import { welcome } from '../../shared/union/recruit.ts';
import { savedGame, slotOf } from '../../shared/rooms/roomNames.ts';
import type { Roster } from '../../shared/crew/recruitRoster.ts';
import { squadFirst } from '../../shared/crew/gearDesk.ts';
import { crewOf, CREW_MOST } from './crews.ts';
import { population } from './commandPopulation.ts';
import { manifest } from './unionManifest.ts';
import { activate, committed, pagesFor, snapshot } from './unionStore.ts';
import { bodyOf, refused, json } from './http.ts';
import { blocked, callsignOf, reserved } from './names.ts';
import { inCity } from './places.ts';
import type { Db } from './database.ts';
import type { Asked } from './routes.ts';
import type { Session } from './sessions.ts';

type Point = { x: number; z: number; yaw: number };
function position(raw: unknown): Point | null {
  if (!raw || typeof raw !== 'object') return null;
  const { x, z, yaw } = raw as Point;
  if (![x, z, yaw].every(Number.isFinite) || Math.abs(x) > 16 || Math.abs(z) > 12.5) return null;
  return { x, z, yaw: yaw % (Math.PI * 2) };
}

async function handle(database: Db, account: string, game: string) {
  const read = database.prepare('SELECT actor FROM union_handles WHERE account_id=?1 AND game=?2').bind(account, game);
  const seen = await read.first<{ actor: string }>();
  if (seen) return seen.actor;
  const [, added] = await database.batch<{ actor: string }>([
    database
      .prepare(
        `INSERT OR IGNORE INTO union_handles(account_id,game,actor)
 SELECT account_id,game,?3 FROM crews WHERE account_id=?1 AND game=?2`,
      )
      .bind(account, game, 'u' + crypto.randomUUID()),
    read,
  ]);
  return added?.results[0]?.actor;
}

export async function unions({ request, deps, now }: Asked, { account }: Session) {
  const asked = await bodyOf(request);
  const slot = slotOf(asked?.['slot']);
  if (!asked || slot === null) return refused(400, 'Select a commander first.');
  const { action: raw, revision, nonce } = asked;
  if (
    raw !== undefined &&
    (!raw ||
      typeof raw !== 'object' ||
      typeof nonce !== 'string' ||
      !/^[\w.-]{8,64}$/.test(nonce) ||
      !Number.isSafeInteger(revision))
  )
    return refused(400, 'Supply the command, revision and receipt.');
  const action = raw as UnionAction | undefined;
  const point = position(asked['position']);
  if (asked['position'] !== undefined && !point) return refused(400, 'Invalid deck position.');
  const database = deps.database;
  const game = savedGame(slot);
  if (!action && Number.isSafeInteger(revision)) {
    const quick = point
      ? await move(database, account, game, now, point, revision as number)
      : await idle(database, account, game, now, revision as number);
    if (quick) return quick;
  }
  const enabled = await database
    .prepare('SELECT enabled,revision FROM union_clock WHERE id=1')
    .first<{ enabled: number; revision: number }>();
  if (!enabled?.enabled) await activate(database);
  const records = await population(database, now, !enabled?.revision);
  for (let tries = 0; tries < 4; tries++) {
    let save = '',
      paid: string | null = null;
    const { crew, refused: failed } = await crewOf(database, account, slot, now, null, (file, earned) => {
      save = file;
      paid = earned;
    });
    if (failed) return refused(409, failed);
    if (!crew) return refused(409, 'Pledge to a foundry before opening the register.');
    const roster = JSON.parse(crew) as Roster;
    const { faction: foundry, credits } = roster;
    const name = callsignOf(roster.commander);
    if (!foundry) return refused(409, 'Choose a foundry.');
    const actor = await handle(database, account, game);
    if (!actor) return refused(409, 'The save changed. Reopen the register.');
    const world = await snapshot(database, now);
    const { state } = world;
    if (!world.revision) return refused(409, 'The first watch has not settled yet.');
    const previous = state.members[actor];
    if (!previous || previous.name !== name || previous.foundry !== foundry || previous.seen !== state.day)
      world.dirty = true;
    const member = register(state, { id: actor, name, foundry, credits, ai: false });
    if (!previous) {
      const muted = world.newcomers.get(actor);
      if (muted) member.muted = muted;
      if (!action) welcome(state, member);
    }
    const before = member.aboard;
    const active = new Map(
      roster.soldiers.filter((person) => person.status === 'active').map(({ id, serial }) => [id, serial]),
    );
    if (member.dress) {
      const serials = new Set(active.values());
      for (const key of Object.keys(member.dress)) {
        if (serials.has(Number(key))) continue;
        delete member.dress[Number(key)];
        world.dirty = true;
      }
      if (!Object.keys(member.dress).length) delete member.dress;
    }
    const starfarers = squadFirst(roster).flatMap(({ id, name, seed, faction, bionics, points }) => {
      const serial = active.get(id);
      return serial === undefined ? [] : [{ serial, name, seed, faction, bionics, points }];
    });
    const repeated = action
      ? await database
          .prepare('SELECT action FROM union_commands WHERE actor=?1 AND nonce=?2')
          .bind(actor, nonce as string)
          .first<{ action: string }>()
      : null;
    let problem: string | null = null;
    let atDesk = false;
    let executed = false;
    let next = crew;
    if (repeated) {
      if (repeated.action !== JSON.stringify(action)) problem = 'That receipt was used for another order.';
    } else if (action) {
      // A mission queued before a transfer, admission or expulsion must
      // settle against the old roster. Never jump over a full page of receipts.
      if (world.pending < world.frontier) problem = 'Reopen the register once mission rewards settle.';
      else if (world.revision !== revision) problem = 'Review the updated register before confirming again.';
      else {
        atDesk = action.type === 'apply' || action.type === 'found' || (action.type === 'purchase' && !member.aboard);
        if (atDesk && !(await inCity(database, account, slot, now))) problem = 'Visit the Unionmaster in Sol Court.';
        else if (
          action.type === 'found' &&
          (typeof action.name !== 'string' ||
            typeof action.tag !== 'string' ||
            blocked(action.name) ||
            reserved(action.name) ||
            blocked(action.tag))
        )
          problem = 'Choose another name or tag.';
        else if (action.type === 'dress' && !starfarers.some((passenger) => passenger.serial === action.serial))
          problem = 'Choose a Starfarer aboard this vessel.';
        else {
          const backup = structuredClone(state);
          try {
            const debit = act(state, actor, action);
            if (debit !== credits - member.credits || debit < 0 || member.credits < 0)
              throw Error('Invalid Credit balance.');
            if (debit || roster.unionKit || uniform(member)) {
              roster.credits = member.credits;
              roster.unionKit = uniform(member, state.unions[member.tag]?.sigil);
              next = JSON.stringify(roster);
            }
            world.dirty = executed = true;
          } catch (error) {
            world.state = backup;
            problem = error instanceof Error ? error.message : 'Order refused.';
          }
        }
      }
    }
    let version = world.revision;
    const person = world.state.members[actor]!;
    const equipped = uniform(person, world.state.unions[person.tag]?.sigil);
    if (JSON.stringify(roster.unionKit ?? null) !== JSON.stringify(equipped)) {
      roster.unionKit = equipped;
      next = JSON.stringify(roster);
      world.dirty = true;
    }
    if (next.length > CREW_MOST) return refused(409, 'Crew file too large.');
    const tag = person.aboard;
    const old = world.presence.find((row) => row.actor === actor && row.tag === tag);
    // A transfer never carries coordinates from the old interior to the new one.
    const entering = !!tag && tag !== before;
    const overdue = !!old && old.until > now + 100000;
    const fresh = !overdue && (revision === undefined || revision === world.revision);
    const pos = (entering ? null : (fresh && point) || old) ?? { x: 0, z: 9.6, yaw: 0 };
    const positions: Record<string, Point> = {};
    for (const { x, z, yaw, actor: id, tag: where } of world.presence)
      if (tag && where === tag && world.state.members[id]?.aboard === tag) positions[id] = { x, z, yaw };
    const stamp = crypto.randomUUID();
    const writes = [];
    if (world.dirty) {
      writes.push(
        database
          .prepare(
            `UPDATE union_clock SET revision=revision+1,stamp=?1
 WHERE id=1 AND revision=?2 AND EXISTS(
 SELECT 1 FROM crews JOIN union_handles USING(account_id,game)
 WHERE actor=?3 AND body=?4 AND account_id=?5 AND game=?6)
 AND (?7=0 OR EXISTS(SELECT 1 FROM places WHERE account_id=?5 AND slot=?8 AND until>?9))
 AND NOT EXISTS(SELECT 1 FROM union_commands WHERE actor=?3 AND nonce=?10)
 AND EXISTS(SELECT 1 FROM saves WHERE account_id=?5 AND game=?6 AND body=?11)
 AND (SELECT body FROM earnings WHERE account_id=?5 AND game=?6) IS ?12
 AND coalesce((SELECT max(seq) FROM union_events),0)=?13`,
          )
          .bind(
            stamp,
            version,
            actor,
            crew,
            account,
            game,
            Number(executed && atDesk),
            slot,
            now,
            executed ? (nonce as string) : null,
            save,
            paid,
            world.frontier,
          ),
      );
      writes.push(...pagesFor(database, world, stamp));
      if (executed)
        writes.push(
          database
            .prepare(
              `INSERT INTO union_commands(actor,nonce,action,at)
 SELECT ?2,?3,?4,?5 WHERE ${committed}`,
            )
            .bind(stamp, actor, nonce as string, JSON.stringify(action), now),
        );
      if (next !== crew)
        writes.push(
          database
            .prepare(`UPDATE crews SET body=?2 WHERE account_id=?3 AND game=?4 AND ${committed}`)
            .bind(stamp, next, account, game),
        );
      version++;
    }
    if (executed && entering)
      writes.push(
        database
          .prepare(
            `DELETE FROM orbits WHERE ((account_id=?2 AND slot=?3) OR (ship=?2 AND account_id<>?2)) AND ${committed}`,
          )
          .bind(stamp, account, slot),
      );
    if (tag) {
      positions[actor] = { x: pos.x, z: pos.z, yaw: pos.yaw };
      if (!overdue)
        writes.push(
          database
            .prepare(
              `INSERT INTO union_positions(actor,tag,x,z,yaw,until) SELECT ?2,?3,?4,?5,?6,?7
 WHERE EXISTS(SELECT 1 FROM union_clock WHERE revision=?1 AND (?8 IS NULL OR stamp=?8))
 AND EXISTS(SELECT 1 FROM union_handles WHERE actor=?2)
 ON CONFLICT(actor) DO UPDATE SET tag=excluded.tag,x=excluded.x,z=excluded.z,yaw=excluded.yaw,until=excluded.until
 WHERE union_positions.until<=excluded.until`,
            )
            .bind(version, actor, tag, pos.x, pos.z, pos.yaw, now + 100000, world.dirty ? stamp : null),
        );
    } else if (executed)
      writes.push(database.prepare(`DELETE FROM union_positions WHERE actor=?2 AND ${committed}`).bind(stamp, actor));
    if (writes.length) {
      const [updated] = await database.batch(writes);
      if (!updated!.meta.changes) continue;
    }
    const result = view(world.state, actor);
    await manifest(database, result, records);
    return json({
      view: result,
      revision: version,
      refused: problem,
      positions,
      starfarers,
      ...((action || next !== crew) && { crew: next }),
    });
  }
  return refused(409, 'The register is busy. Please reopen it.');
}

// A page with no deck or hall open asks all session long. Only a change is worth the whole register, or a mission's
// rewards not settled yet: the read that finds them settles them.
const SETTLED = 'NOT EXISTS(SELECT 1 FROM union_events)';
async function idle(database: Db, account: string, game: string, now: number, revision: number) {
  const same = await database
    .prepare(
      `SELECT 1 FROM union_handles JOIN union_clock ON revision=?4 WHERE account_id=?1 AND game=?2 AND ${SETTLED}
 AND NOT EXISTS(SELECT 1 FROM union_positions WHERE union_positions.actor=union_handles.actor AND until>?3)`,
    )
    .bind(account, game, now, revision)
    .first();
  return same ? json({ revision, pulse: true, positions: {} }) : undefined;
}

// At walking speed only read the other passengers on this deck. A changed
// register or expired berth falls back to a full authenticated read.
async function move(database: Db, account: string, game: string, now: number, point: Point, revision: number) {
  const actor = '(SELECT actor FROM union_handles WHERE account_id=?1 AND game=?2)';
  const [updated, crew] = await database.batch<Point & { actor: string }>([
    database
      .prepare(
        `UPDATE union_positions SET x=?3,z=?4,yaw=?5,until=?6 WHERE actor=${actor}
 AND until>?7 AND until<=?6 AND EXISTS(SELECT 1 FROM union_clock WHERE revision=?8) AND ${SETTLED}`,
      )
      .bind(account, game, point.x, point.z, point.yaw, now + 100000, now, revision),
    database
      .prepare(
        `SELECT actor,x,z,yaw FROM union_positions
 WHERE tag=(SELECT tag FROM union_positions WHERE actor=${actor}) AND until>?3`,
      )
      .bind(account, game, now),
  ]);
  if (!updated!.meta.changes) return;
  return json({
    revision,
    pulse: true,
    positions: Object.fromEntries(crew!.results.map(({ actor, x, z, yaw }) => [actor, { x, z, yaw }])),
  });
}
