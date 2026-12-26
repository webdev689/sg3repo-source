import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crewOf, minute, now, sent, sortie } from './crewForTests.ts';
import { orderOf, runOrder } from './crewOrder.ts';
import { gearDesk } from './gearDesk.ts';
import { diagnose, effectFor, TICKETS } from './medical.ts';
import { quarters, type QuartersOrder } from './quarters.ts';
import { roll } from './recruitIdentity.ts';
import type { Applicant } from './recruitRoster.ts';
import { starfarerRecord } from './starfarer.ts';

type Asked = QuartersOrder extends infer Each ? (Each extends QuartersOrder ? Omit<Each, 'revision'> : never) : never;

/** A crew of `size` whose orders cross as the accounts take them. */
function vessel(size: number) {
  const made = crewOf(size);
  const revision = () => gearDesk(made.open, 'Mariner')!.revision;
  const ask = (order: Asked) => {
    const said = JSON.stringify({ desk: 'quarters', order: { ...order, revision: revision() } });
    runOrder(made.open, made.owner, orderOf(JSON.parse(said))!, now);
    return quarters(made.open, 'Mariner')!;
  };
  const rank = (place: number, points: number, title: string) =>
    made.have(({ soldiers }) => Object.assign(soldiers[place]!, { points, rank: title }));
  return { ...made, ask, rank, revision, ids: made.crew().soldiers.map(({ id }) => id) };
}

test('a Corporal has one drill and a Veteran two, chosen again at will and for nothing', () => {
  const { ask, rank, crew, ids } = vessel(1);
  const [id] = ids as [string];
  assert.throws(() => ask({ kind: 'train', id, drills: ['Rescue'] }), /promotion/);
  rank(0, 30, 'Corporal');
  const { credits } = crew();
  const [bunk] = ask({ kind: 'train', id, drills: ['Rescue'] }).bunks;
  assert.deepEqual([bunk!.slots, bunk!.drills], [1, ['Rescue']]);
  assert.equal(starfarerRecord(crew().soldiers[0], 'Mariner')!.drills[0]!.name, 'Rescue', 'the field reads it');
  assert.throws(() => ask({ kind: 'train', id, drills: ['Rescue', 'Movement'] }), /promotion/);
  assert.deepEqual(ask({ kind: 'train', id, drills: ['Movement'] }).bunks[0]!.drills, ['Movement']);
  rank(0, 100, 'Veteran');
  assert.throws(() => ask({ kind: 'train', id, drills: ['Rescue', 'Rescue'] }), /different/);
  assert.deepEqual(ask({ kind: 'train', id, drills: ['Equipment', 'Rescue'] }).bunks[0]!.drills, [
    'Rescue',
    'Equipment',
  ]);
  assert.deepEqual(ask({ kind: 'train', id, drills: [] }).bunks[0]!.drills, []);
  assert.equal(crew().credits, credits);
});

test('a Veteran looks after one Recruit or Trooper at a time, until told otherwise', () => {
  const { open, ask, rank, ids } = vessel(3);
  const [vet, junior, other] = ids as [string, string, string];
  assert.deepEqual(quarters(open, 'Mariner')!.bunks[1]!.mentors, []);
  assert.throws(() => ask({ kind: 'mentor', id: junior, mentor: vet }), /Veteran/);
  rank(0, 100, 'Veteran');
  const paired = ask({ kind: 'mentor', id: junior, mentor: vet }).bunks;
  assert.deepEqual([paired[0]!.mentors, paired[1]!.mentor], [null, vet]);
  assert.deepEqual(
    [paired[1]!.mentors!.map(({ id }) => id), paired[2]!.mentors],
    [[vet], []],
    'one each: free for who has them, not for the next',
  );
  assert.throws(() => ask({ kind: 'mentor', id: other, mentor: vet }), /no one to train/);
  assert.throws(() => ask({ kind: 'mentor', id: vet, mentor: vet }), /Recruits and Troopers/);
  assert.equal(ask({ kind: 'mentor', id: junior, mentor: '' }).bunks[1]!.mentor, '');
  assert.equal(ask({ kind: 'mentor', id: other, mentor: vet }).bunks[2]!.mentor, vet);
});

test('the quarters say who is off duty, and the revision is the armory’s, so an old order is refused', () => {
  const { open, fly, crew, revision, ids } = vessel(2);
  const old = revision();
  const [hurt] = crew().soldiers as [Applicant];
  const how = { status: 'carried', cause: 'fire' } as const;
  const id = Array.from({ length: 500 }, (_none, each) => `m${each}`).find(
    (each) => diagnose(sent(hurt, how), [], each, 0).outcome === 'injured',
  )!;
  fly([sortie(id, [sent(hurt, how)])]);
  const { bunks, report } = quarters(open, 'Mariner')!;
  const bunk = bunks.find((each) => each.id === hurt.id)!;
  assert.deepEqual([bunk.injury, bunk.recoveryUntil], ['Burn', now + 60 * minute]);
  assert.equal(report!.results[0]!.injury, 'Burn');
  const stale: QuartersOrder = { kind: 'mentor', revision: old, id: ids[1]!, mentor: '' };
  assert.throws(() => quarters(open, 'Mariner', stale), /changed/);
});

test('whoever feels the Empty Seat leaves a message, and another who came back can answer it once', () => {
  const { open, crew, fly, ask, ids } = vessel(3);
  const [lost, author, friend] = crew().soldiers as [Applicant, Applicant, Applicant];
  const how = { status: 'carried' } as const;
  const feels = (who: string, mission: string) =>
    effectFor('E4', Math.floor(roll(who, mission, 'effect') * TICKETS), mission);
  const id = Array.from({ length: 20_000 }, (_none, each) => `m${each}`).find(
    (each) =>
      diagnose(sent(lost, how), [], each, 0).outcome === 'dead' && feels(author.id, each) && !feels(friend.id, each),
  )!;
  fly([sortie(id, [sent(lost, how), sent(author), sent(friend)])]);
  const [fallen] = quarters(open, 'Mariner')!.memorial;
  assert.deepEqual([fallen!.authors, fallen!.messages.length], [[author.id], 1]);
  assert.match(fallen!.messages[0]!, new RegExp(`^${author.call} · `));
  assert.deepEqual(fallen!.answers, [{ id: friend.id, call: friend.call }]);
  assert.throws(() => ask({ kind: 'reply', id: author.id, fallen: lost.id }), /another who came back/);
  const [answered] = ask({ kind: 'reply', id: friend.id, fallen: lost.id }).memorial;
  assert.deepEqual([answered!.messages.length, answered!.reply, answered!.answers], [2, friend.id, []]);
  assert.throws(() => ask({ kind: 'reply', id: friend.id, fallen: lost.id }), /another who came back/);
  assert.equal(ids.length, 3);
});

test('they speak of a quiet run, of who helped whom and of a new limb, in their own words', () => {
  const { open, crew, fly, have } = vessel(2);
  const [one, two] = crew().soldiers as [Applicant, Applicant];
  const says = (place: number) => quarters(open, 'Mariner')!.bunks[place]!.says;
  assert.deepEqual(says(0), []);
  fly([sortie('m1', [sent(one, { rescued: [two.id] }), sent(two, { downs: 1 })])]);
  assert.deepEqual([says(0).length, says(1).length], [1, 1]);
  assert.notEqual(says(0)[0], says(1)[0]);
  have(({ soldiers }) => soldiers[0]!.bionics.push('left leg'));
  assert.equal(says(0).length, 2);
  const quiet = Array.from({ length: 5000 }, (_none, each) => `q${each}`).find((each) =>
    effectFor('E7', Math.floor(roll(one.id, each, 'effect') * TICKETS), each),
  )!;
  fly([sortie(quiet, [sent(one)], { place: 'Kestrel $& Reach' })]);
  assert.match(says(0)[0]!, /Kestrel \$& Reach/);
  fly([sortie('m3', [sent(one)], { primary: false })]);
  assert.equal(says(0).length, 2, 'until the next mission');
});

test('nothing but an order of the quarters is taken for one', () => {
  const order = { revision: 'x', id: 's1-1' };
  for (const bad of [
    { ...order, kind: 'train', drills: ['Rest'] },
    { ...order, kind: 'train', drills: 'Rescue' },
    { ...order, kind: 'train', drills: ['Rescue', 'Rescue', 'Rescue', 'Rescue'] },
    { ...order, kind: 'mentor' },
    { ...order, kind: 'reply', fallen: 4 },
    { ...order, kind: 'retire' },
    { kind: 'mentor', mentor: '', id: 's1-1' },
    null,
  ])
    assert.equal(orderOf({ desk: 'quarters', order: bad }), null);
});
