// A player's own view of the AI commanders, read and asked for through the accounts as the page does.
import assert from 'node:assert/strict';
import type { Watch } from '../../shared/commanders.ts';
import { accounts } from './accountsForTests.ts';
import { relief } from './commandWatch.ts';

type Result = Awaited<ReturnType<ReturnType<typeof accounts>['ask']>>;

export function accepted(result: Result) {
  assert.equal(result.status, 200, String(result.body['error']));
  return result.body;
}

export function snapshot(result: Result) {
  const watch = accepted(result)['watch'] as Watch | undefined;
  assert.ok(watch);
  assert.ok(Array.isArray(watch.contacts));
  return watch;
}

export function contact(watch: Watch, id: string) {
  const row = watch.contacts.find((pilot) => pilot.id === id);
  assert.ok(row, 'Missing contact ' + id);
  return row;
}

export const ids = (people: readonly { id: string }[]) => people.map((row) => row.id);

/** Every read and action goes through the accounts API, including authentication and the normal social limits. */
export function world() {
  const api = accounts();
  const { database } = api.deps;
  const player = async (username: string) => {
    const token = await api.named(username);
    const owner = await database
      .prepare('SELECT id FROM accounts WHERE username=?1')
      .bind(username)
      .first<{ id: string }>();
    assert.ok(owner);
    const account = owner.id;
    const roster = (court = false) =>
      api.ask('POST', '/v1/social', { token, body: { watch: true, ...(court && { ask: 'court', name: '' }) } });
    const read = async () => snapshot(await roster());
    const social = (ask: string, name: string) =>
      api.ask('POST', '/v1/social/ask', { token, body: { ask, name, watch: true } });
    const tryOrder = (verb: string, id = '') => social('watch', verb + ':' + id);
    const order = async (verb: string, id = '') => snapshot(await tryOrder(verb, id));
    const fill = async (enabled: boolean) => {
      const before = await read();
      const after = before.fill === enabled ? before : await order('fill');
      assert.equal(after.fill, enabled);
      return after;
    };
    const seats = () => relief(database, account, api.clock.now);
    // Fixture only. The production account API has no command to grant a player this sortie history.
    const served = (id: string) =>
      database
        .prepare(
          `INSERT INTO command_contacts (account_id, pilot, history, memory, seen) VALUES (?1, ?2, 2, ?3, ?4)
           ON CONFLICT (account_id, pilot) DO UPDATE SET history=2, memory=excluded.memory, seen=excluded.seen`,
        )
        .bind(account, id, 'We made it off Raum.', api.clock.now)
        .run();
    return { username, account, token, roster, read, social, tryOrder, order, fill, seats, served };
  };
  return { ...api, database, player };
}
