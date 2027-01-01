// A player explicitly hosting relief needs a stable Company room before anyone else accepts.
// The marker belongs only to that host. AI never occupy rows in company_members.
import type { Db } from './database.ts';

export async function hostRelief(database: Db, own: string, now: number): Promise<string | null> {
  const id = crypto.randomUUID();
  const [created] = await database.batch([
    database
      .prepare(
        `INSERT INTO companies (id, leader_id, created_at)
         SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM accounts WHERE id = ?2 AND username IS NOT NULL)
           AND NOT EXISTS (SELECT 1 FROM company_members WHERE account_id = ?2)
           AND NOT EXISTS (SELECT 1 FROM command_flights WHERE owner = ?2 AND until > ?3)
           AND EXISTS (SELECT 1 FROM command_duty AS duty WHERE owner = ?2 AND until > ?3
             AND NOT EXISTS (SELECT 1 FROM command_contacts WHERE account_id = ?2
               AND pilot = duty.pilot AND bond = 'blocked'))`,
      )
      .bind(id, own, now),
    database
      .prepare(
        `INSERT INTO company_members (account_id, company_id, joined_at)
         SELECT leader_id, id, created_at FROM companies WHERE id = ?1`,
      )
      .bind(id),
    database
      .prepare('INSERT INTO command_hosts (company_id, account_id) SELECT id, leader_id FROM companies WHERE id = ?1')
      .bind(id),
  ]);
  return created?.meta.changes ? null : 'Host before launch, with a squadmate and no other Company.';
}

export function closeHostEdits(database: Db, own: string, now: number) {
  // Remove the member first so captain_leaves can still see the leader and withdraw their notices and invites.
  return [
    database
      .prepare(
        `DELETE FROM company_members WHERE account_id = ?1
           AND company_id IN (SELECT host.company_id FROM command_hosts AS host JOIN companies AS team
             ON team.id = host.company_id WHERE host.account_id = ?1 AND team.leader_id = ?1)
           AND NOT EXISTS (SELECT 1 FROM company_members AS other
             WHERE other.company_id = company_members.company_id AND other.account_id != ?1)
           AND NOT EXISTS (SELECT 1 FROM command_flights WHERE owner = ?1 AND until > ?2)`,
      )
      .bind(own, now),
    database
      .prepare(
        `DELETE FROM companies WHERE leader_id = ?1
           AND id IN (SELECT company_id FROM command_hosts WHERE account_id = ?1)
           AND NOT EXISTS (SELECT 1 FROM company_members WHERE company_id = companies.id)`,
      )
      .bind(own),
  ];
}

export async function closeHost(database: Db, own: string, now = Date.now()): Promise<string | null> {
  const [closed] = await database.batch(closeHostEdits(database, own, now));
  return closed?.meta.changes ? null : 'Only the host can close an empty Company between missions.';
}
