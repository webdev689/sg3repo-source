import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encodePlan } from '../../shared/commandPlan.ts';
import { stockFor } from '../../shared/crew/marketStock.ts';
import { priceOf, marketKey } from '../../shared/crew/market.ts';
import { marketDay } from '../../shared/crew/marketLimits.ts';
import { mustered } from '../../shared/crew/muster.ts';
import { awardGun } from '../../shared/crew/workshop.ts';
import { ledger } from './commandCampaign.ts';
import { organize } from './commandCircles.ts';
import { observe } from './commandDiscovery.ts';
import { regalia, wishlist } from './commandGoals.ts';
import { heritageQuestion, heritageReply } from './commandHeritage.ts';
import { foundryOf, groupOf, identity } from './commandNames.ts';
import { opinionOf, rivals, witnessed } from './commandPeers.ts';
import { pilot, startWatch } from './commandPopulation.ts';
import { unionWeight } from './commandSociety.ts';
import { roll } from './commandTemper.ts';
import { noticeFlight, popular, regularFlight, trendExercise, watchTrends } from './commandTrends.ts';
import { enlist, prepare } from './commandVessel.ts';
import { HOUR } from './limits.ts';

const site = 'tern/cold-harbor';
const now = 42 * marketDay;
const hour = now / HOUR;

function squad() {
  const rows = startWatch().slice(0, 4);
  for (const [id, row] of rows.entries()) {
    row.front = site;
    row.order = 'Defense';
    row.acted = hour;
    row.crew = row.crew.slice(0, 1);
    row.bank = 0;
    enlist(row, identity(id), now);
  }
  const issued = rows.map((row) => mustered(row.hold!.crew, now)!.crew[0]!);
  return { rows, issued };
}

test('observations need two distinct pilots, fade across saves and cannot override a failed trial', () => {
  const { rows, issued } = squad();
  const target = rows[0]!;
  const plan = encodePlan(63, 19, 2, 3);
  for (const id of [1, 2]) {
    for (const score of [40, 55]) observe(id, rows[id]!, 19, plan, score, hour, 'practice');
  }
  const strangers = structuredClone(rows);
  noticeFlight(strangers, [0, 1, 2], hour, issued.slice(0, 3));
  assert.equal(trendExercise(strangers[0]!, hour, 19), undefined);
  const bond = { at: hour, trust: 60, respect: 55, affinity: 60, resentment: 0 };
  for (const id of [1, 2]) {
    rows[id]!.temper!.peers.push({ ...bond, id: 0 });
    target.temper!.peers.push({ ...bond, id });
  }
  for (let i = 0; i < 4; i++) noticeFlight(rows, [0, 1], hour, issued.slice(0, 2));
  assert.equal(popular(target, hour).frame, 0);
  assert.equal(trendExercise(target, hour, 19), undefined);
  noticeFlight(rows, [0, 2], hour, [issued[0]!, issued[2]!]);
  const fresh = structuredClone(target);
  assert.equal(trendExercise(fresh, hour + 2, 19), plan);
  assert.equal(trendExercise(fresh, hour + 2, 18), undefined);
  assert.equal(fresh.research, undefined);
  observe(0, fresh, 19, plan, -90, hour + 3, 'field');
  assert.equal(trendExercise(fresh, hour + 4, 19), undefined);
  assert.equal(trendExercise(target, hour + 169, 19), undefined);
  assert.equal(trendExercise(target, hour - 1, 19), undefined);
  assert.ok(JSON.stringify(target.scene).length < 200);
});

test('a popular model breaks ties between owned guns without changing a locked serial', () => {
  const { rows, issued } = squad();
  const lead = rows.findIndex((_unused, id) => identity(id).role === 'Medic');
  const others = rows.flatMap((_unused, id) => (id === lead ? [] : [id]));
  const target = rows[lead]!;
  const crew = target.hold!.crew;
  const baseline = awardGun(crew, 4, 1, 'rifle', 'Recovered.');
  const choice = awardGun(crew, 6, 1, 'shotgun', 'Recovered.');
  const locked = structuredClone(target);
  locked.hold!.crew.guns.find((gun) => gun.id === choice)!.locked = true;
  const without = structuredClone(target);
  for (const id of others) {
    const one = issued[id]!;
    issued[id] = { ...one, gun: { ...one.gun!, variant: 6 } };
  }
  noticeFlight(rows, [0, 1, 2, 3], hour, issued);
  assert.equal(popular(target, hour).frame, 4);
  locked.scene = structuredClone(target.scene!);
  assert.equal(prepare(without, identity(lead), now)!.issued.held, baseline);
  assert.equal(prepare(locked, identity(lead), now)!.issued.held, baseline);
  assert.equal(prepare(target, identity(lead), now)!.issued.held, choice);
  assert.equal(crew.credits, 0);
  const prompt = heritageQuestion('what’s popular lately?')!;
  const reply = heritageReply(prompt, pilot(lead, target, now), target, hour);
  assert.match(reply.text, /I keep seeing/);
});

test('cosmetic interest uses the real Atelier day, Shards and collection, and cannot start from an unseen display', () => {
  const { rows } = squad();
  const offer = stockFor('atelier', now).items.find((item) => item.kind === 'outfit')!;
  assert.ok(offer.kind === 'outfit');
  const target = rows[0]!;
  for (const id of [1, 2]) {
    rows[id]!.wishes = ['', 0, offer.id, 0];
    rows[id]!.temper!.stories.push({ at: hour + id, kind: 'advised', id: 0 });
    target.temper!.stories.push({ at: hour + id, kind: 'advised', id });
    watchTrends(rows, hour + id, [0], groupOf);
    assert.equal(popular(target, hour + id).coat, 0);
    watchTrends(rows, hour + id, [0, id], groupOf);
  }
  assert.equal(popular(target, hour + 2).coat, offer.id);
  assert.equal(wishlist(target, hour + 2), marketKey(offer));
  assert.equal(regalia(target).outfit, undefined);
  const poor = structuredClone(target);
  poor.hold!.crew.shards = priceOf(offer) - 1;
  prepare(poor, identity(0), now + 2 * HOUR);
  assert.equal(regalia(poor).outfit, undefined);
  assert.equal(poor.hold!.crew.shards, priceOf(offer) - 1);
  target.hold!.crew.shards = priceOf(offer);
  prepare(target, identity(0), now + 2 * HOUR);
  assert.equal(regalia(target).outfit, offer.id);
  assert.equal(target.hold!.crew.shards, 0);
  assert.deepEqual(target.hold!.crew.market?.outfits, [offer.id]);
});

test('a regular squad shares a meeting place and planet, survives a lead change and releases retirees', () => {
  const { rows, issued } = squad();
  const group = [0, 1, 2];
  noticeFlight(rows, group, hour, issued.slice(0, 3));
  assert.equal(regularFlight(rows[0]!, hour), undefined);
  for (const id of group) {
    rows[id]!.acted++;
    Object.assign(ledger(rows[id]!), {
      leader: 0,
      partners: group.filter((other) => other !== id),
      active: hour,
      since: hour,
    });
  }
  noticeFlight(rows, [1, 2, 0], hour + 1, [issued[1]!, issued[2]!, issued[0]!]);
  const formation = regularFlight(rows[1]!, hour + 1)!;
  assert.deepEqual(formation.partners, group);
  assert.deepEqual(regularFlight(rows[0]!, hour + 1), formation);
  assert.equal(formation.site, 'tern');
  assert.ok(unionWeight(rows[1]!, hour + 2, site, group) > 0);
  assert.equal(unionWeight(rows[1]!, hour + 2, site, [1, 2]), 0);
  assert.equal(unionWeight(rows[1]!, hour + 2, site), 0);
  const prompt = heritageQuestion('where does your regular squad meet?')!;
  assert.match(heritageReply(prompt, pilot(1, rows[1]!, now), rows[1]!, hour + 1).text, /Sol Court.*Tern/);
  rows[0]!.retired = hour + 2;
  rows[1]!.temper!.flight = { id: 0, until: hour + 8 };
  ledger(rows[3]!).invitation = [0, hour + 1];
  organize(rows, [1, 2], hour + 2, foundryOf);
  watchTrends(rows, hour + 2, [1, 2], groupOf);
  assert.equal(rows[1]!.temper!.flight, undefined);
  assert.equal(ledger(rows[3]!).invitation, undefined);
  assert.equal(ledger(rows[0]!).leader, undefined);
  assert.equal(ledger(rows[1]!).leader, ledger(rows[2]!).leader);
  assert.deepEqual(ledger(rows[1]!).partners, [2]);
  assert.equal(regularFlight(rows[1]!, hour + 2), undefined);
  assert.equal(rows[0]!.scene, undefined);
});

test('a trusted report influences an impression until direct experience supersedes it', () => {
  const { rows } = squad();
  const person = rows[0]!.temper!;
  person.peers.push({ id: 1, at: hour, trust: 60, respect: 55, affinity: 60, resentment: 0 });
  person.heard = { source: 1, story: { id: 2, kind: 'argued', at: hour } };
  const report = opinionOf(rows[0]!, 2, hour);
  assert.ok(report < 0);
  assert.equal(opinionOf(rows[0]!, 2, hour + 73), 0);
  person.peers[0]!.resentment = 33;
  assert.equal(opinionOf(rows[0]!, 2, hour), 0);
  person.peers[0]!.resentment = 0;
  witnessed(rows, 0, 2, hour + 1, 'supplied');
  assert.ok(opinionOf(rows[0]!, 2, hour + 1) > Math.abs(report));
  const cue = heritageQuestion('what do you think of your wingmates?')!;
  assert.match(heritageReply(cue, pilot(0, rows[0]!, now), rows[0]!, hour + 1).text, /shared supplies/);
});

test('a captain can mediate between two present wingmates without settling an absent pilot’s dispute', () => {
  const { rows } = squad();
  const group = [0, 1, 2];
  for (const id of group) {
    const row = rows[id]!;
    Object.assign(ledger(row), {
      leader: 0,
      partners: group.filter((other) => other !== id),
      active: hour,
      since: hour,
    });
    row.temper!.warmth = row.temper!.loyalty = 80;
  }
  for (let tick = hour - 2; tick <= hour; tick++) witnessed(rows, 1, 2, tick, 'objected');
  const when = Array.from({ length: 30 }, (_unused, i) => hour + i + 1).find(
    (tick) => roll(2 + tick * 307) % 100 < 44,
  )!;
  for (const pair of [
    [1, 2],
    [0, 2],
    [0, 1],
  ]) {
    const copy = structuredClone(rows);
    organize(copy, pair, when, foundryOf);
    assert.ok(rivals(copy, 1, 2));
    assert.equal(ledger(copy[2]!).leader, 0);
  }
  const cold = structuredClone(rows);
  cold[2]!.temper!.warmth = cold[2]!.temper!.loyalty = 0;
  organize(cold, group, when, foundryOf);
  assert.ok(rivals(cold, 1, 2));
  assert.equal(ledger(cold[2]!).leader, undefined);
  assert.deepEqual(ledger(cold[0]!).partners, [1]);
  organize(rows, group, when, foundryOf);
  assert.equal(rivals(rows, 1, 2), false);
  for (const id of [1, 2]) assert.deepEqual(ledger(rows[id]!).log[0], [when, 'settled', 3 - id]);
  assert.ok(!ledger(rows[0]!).log.some((event) => event[1] === 'settled'));
});
