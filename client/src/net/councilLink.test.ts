import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOUR_NOW, warWith } from '../../../shared/war/warForTests.ts';
import { addVote } from '../../../shared/war/council.ts';
import { AccountLink } from './accounts.ts';
import { WarLink, warOf } from './warLink.ts';

function waiting() {
  let resolve!: (answer: Record<string, unknown>) => void;
  const promise = new Promise<Record<string, unknown>>((done) => (resolve = done));
  return { promise, resolve };
}

const report = warWith();
const councils = report.councils!;
const { opened, choices } = councils.Dorset;
const region = choices[0]!.region;
const ballot = { opened, region, faction: 'Dorset', counted: false };
const hour = 3_600_000;
const again = () => new Promise(setImmediate);
const clock = { now: () => 17 } as ConstructorParameters<typeof WarLink>[1];
const today = () => HOUR_NOW * hour;

test('the only private choice shown is a real proposal of the current round', () => {
  const reply = warOf({ ...report, ballot: { ...ballot, account: 'private' } });
  assert.deepEqual(reply?.ballot, ballot);
  assert.ok(!Object.hasOwn(reply, 'counted'));
  for (const bad of [
    null,
    { ...ballot, opened: opened - 24 },
    { ...ballot, region: 'elsewhere' },
    { ...ballot, counted: 1 },
    { ...ballot, faction: 'Lattice' },
  ])
    assert.equal(warOf({ ...report, ballot: bad })?.ballot, undefined);
  for (const bad of [
    null,
    undefined,
    { ...councils.Dorset, choices: [null] },
    { ...councils.Dorset, choices: [choices[0], choices[0]] },
    { ...councils.Dorset, choices: [{ ...choices[0], votes: -1 }] },
    { ...councils.Dorset, previous: { status: 'queued', ranked: [{}] } },
  ]) {
    const read = warOf({ ...report, ballot, councils: { ...councils, Dorset: bad } });
    assert.equal(read?.held, report.held);
    assert.equal(read?.councils, undefined);
    assert.equal(read?.ballot, undefined);
  }
});

test('a signed-in player sends only a slot and a target for this round, once per confirmation', async () => {
  const token = 'b'.repeat(64);
  const requests: Request[] = [];
  const real = new AccountLink(
    'https://accounts.test',
    { read: () => Promise.resolve(token), keep: () => Promise.resolve() },
    (url, init) => {
      requests.push(new Request(url, init));
      return Promise.resolve(Response.json(init?.method === 'GET' ? report : { ...report, ballot }));
    },
    5000,
    (_key, held) => held(),
  );
  const link = new WarLink(real, clock, today, () => 3);
  link.frame(true);
  await again();
  link.back(opened - 24, region);
  link.back(opened, 'not-a-place');
  link.back(opened, region);
  link.back(opened, region);
  assert.equal(link.busy, true);
  assert.equal(link.war?.ballot, undefined);
  await again();
  assert.equal(requests.length, 2);
  assert.equal(requests[1]!.url, 'https://accounts.test/v1/council');
  assert.equal(requests[1]!.method, 'POST');
  assert.equal(requests[1]!.headers.get('Authorization'), 'Bearer ' + token);
  assert.deepEqual(await requests[1]!.json(), { slot: 3, opened, region });
  assert.deepEqual(link.war?.ballot, ballot);
  assert.equal(link.war?.councils?.Dorset.choices[0]!.votes, 0);
});

test('an old read cannot undo a new choice, and a post-mission refresh locks the result for every commander', async () => {
  const first = waiting();
  let reads = 0,
    asks = 0;
  const link = new WarLink(
    {
      war: () => {
        reads++;
        return Promise.resolve(
          reads === 1
            ? { ...report }
            : reads === 2
              ? first.promise
              : { ...addVote(report, 'Dorset', opened, region), ballot: { ...ballot, counted: true } },
        );
      },
      council: () => {
        asks++;
        return Promise.resolve({ ...report, ballot });
      },
    },
    clock,
    today,
  );
  link.frame(true);
  await again();
  link.stale();
  link.frame(true);
  link.back(opened, region);
  link.stale();
  link.frame(true);
  await again();
  first.resolve({ ...report });
  await again();
  assert.equal(link.war?.ballot?.counted, false);
  assert.equal(reads, 2);
  link.frame(true);
  await again();
  assert.equal(link.war?.ballot?.counted, true);
  assert.equal(link.war?.councils?.Dorset.choices[0]?.votes, 1);
  link.back(opened, choices[1]!.region);
  assert.equal(asks, 1);
});

test('lost acknowledgement reads back the vote without posting again or claiming a win', async () => {
  let sent = 0;
  const link = new WarLink(
    {
      war: () => Promise.resolve({ ...report, ...(sent && { ballot }) }),
      council: () => {
        sent++;
        return Promise.reject(new Error('offline'));
      },
    },
    clock,
    today,
  );
  link.frame(true);
  await again();
  link.back(opened, region);
  await again();
  assert.match(link.error!, /unconfirmed/);
  assert.equal(link.war?.ballot, undefined);
  link.frame(true);
  await again();
  assert.equal(sent, 1);
  assert.deepEqual(link.war?.ballot, ballot);
  assert.equal(link.error, undefined);
});

test('account changes cancel an outstanding request and hide private data immediately', async () => {
  const reply = waiting();
  const service = {
    revision: 0,
    war: () => Promise.resolve({ ...report, ...(!service.revision && { ballot }) }),
    council: () => reply.promise,
  };
  const link = new WarLink(service, clock, today);
  link.frame(true);
  await again();
  assert.deepEqual(link.war?.ballot, ballot);
  link.back(opened, choices[1]!.region);
  service.revision++;
  assert.equal(link.war, null);
  link.frame(true);
  await again();
  reply.resolve({ ...report, ballot: { ...ballot, region: choices[1]!.region } });
  await again();
  const refreshed = () => link.war;
  assert.ok(refreshed());
  assert.equal(refreshed()?.ballot, undefined);
  assert.equal(link.busy, false);
});

test('the service clock preserves the last minutes of a round on a fast device', async () => {
  const minute = 60_000;
  const now = (opened + 24) * hour - 5 * minute;
  const link = new WarLink(
    { war: () => Promise.resolve({ ...report, hour: opened + 23, now }) },
    clock,
    () => now + 13 * hour,
  );
  link.frame(true);
  await again();
  assert.ok(Math.abs((opened + 24 - link.hour) * 60 - 5) < 0.0001);
});

test('a stale poll cannot undo a sealed vote and the next account can start at a different version', async () => {
  let answer: Record<string, unknown> = { ...report, version: 7, ballot: { ...ballot, counted: true } };
  const service = { revision: 0, war: () => Promise.resolve(answer) };
  const link = new WarLink(service, clock, today);
  const read = async () => {
    link.stale();
    link.frame(true);
    await again();
    return link.war;
  };
  const sealed = await read();
  answer = { ...report, version: 6, ballot };
  assert.equal(await read(), sealed);
  answer = { ...report, version: 7 };
  assert.equal(await read(), sealed);
  answer = { ...report, councils: undefined, version: 8, fronts: [] };
  const partial = await read();
  assert.equal(partial?.fronts.length, 0);
  assert.equal(partial?.ballot?.counted, true);
  answer = { ...report, version: 8, ballot };
  assert.equal(await read(), partial);
  answer = { ...report, councils: undefined, hour: opened + 24, version: 9, fronts: [] };
  assert.equal((await read())?.ballot, undefined);
  service.revision++;
  answer = { ...report, version: 2, ballot };
  assert.equal((await read())?.ballot?.counted, false);
});
