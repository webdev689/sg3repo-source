import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addCargo } from '../../../shared/crew/cargo.ts';
import { crewOf, sent, sortie } from '../../../shared/crew/crewForTests.ts';
import { boardOf } from '../../../shared/crew/gearDesk.ts';
import { CrewBooks } from './crewBook.ts';
import type { Promotion } from './promotionRecord.ts';
import { promotionPanel } from './promotionView.ts';
import { commanderExperience } from './commanderProgress.ts';
import { experience } from './starfarerService.ts';

function fixture() {
  const { open, owner, have, crew, fly } = crewOf(1);
  const books = new CrewBooks(() => assert.fail('the local desk cannot send an account order'));
  const notices: Promotion[] = [];
  books.progress.announce = (events) => notices.push(...events);
  have((roster) => {
    Object.assign(roster.soldiers[0]!, { rank: 'Trooper', points: 29 });
    Object.assign(roster.guns[0]!, { level: 4, xp: 970, rarity: 1, perks: ['Entrenched'] });
    addCargo(roster, 'material', 0, 20);
  });
  const person = crew().soldiers[0]!;
  const gun = person.weapon;
  const award = () => fly([sortie('relay', [sent(person, { gun, shots: 5 })], { credits: 180 })]);
  const heard = (slot: number, now: number, raw: string | null) =>
    books.heard({ slot, now, crew: raw, kind: 'crew', refused: null });
  return { books, open, owner, gun, crew, notices, award, heard };
}

test('account baseline, replay, older reply and a different commander slot cannot manufacture awards', () => {
  const { books, crew, notices, award, heard } = fixture();
  const start = JSON.stringify(crew());
  heard(0, 10, start);
  award();
  const paid = JSON.stringify(crew());
  heard(1, 18, paid);
  assert.equal(notices.length, 0);
  heard(0, 20, paid);
  heard(0, 21, paid);
  heard(0, 19, start);
  heard(0, 22, paid);
  heard(0, 23, 'unreadable');
  heard(0, 24, paid);
  heard(0, 25, null);
  heard(0, 26, paid);
  books.progress.select(1);
  heard(1, 28, paid);
  books.progress.select(null);
  heard(1, 30, start);
  books.progress.select(0);
  heard(0, 31, paid);
  assert.deepEqual(
    notices.map((event) => event.kind),
    ['commander', 'soldier', 'ready'],
  );
});

test('a refused write or unreadable reply cannot swallow a paid promotion, but an empty slot resets the baseline', () => {
  for (const interrupted of [
    { crew: null, refused: 'Try again.' },
    { crew: 'unreadable', refused: null },
    { crew: null, refused: null },
  ]) {
    const { books, crew, notices, award, heard } = fixture();
    heard(0, 10, JSON.stringify(crew()));
    books.heard({ kind: 'crew', slot: 0, now: 11, ...interrupted });
    assert.equal(notices.length, 0);
    award();
    const paid = JSON.stringify(crew());
    // The account can settle the mission and then refuse an order based on an earlier board revision.
    books.heard({ kind: 'crew', slot: 0, now: 12, crew: paid, refused: 'The gear changed.' });
    heard(0, 13, paid);
    const empty = interrupted.crew === null && interrupted.refused === null;
    assert.deepEqual(
      notices.map(({ kind }) => kind),
      empty ? [] : ['commander', 'soldier', 'ready'],
    );
  }
});

test('a failed dismissal cannot block commander selection or carry promotions between sessions', () => {
  const { books, crew, heard, notices, award } = fixture();
  heard(0, 1, JSON.stringify(crew()));
  const progress = books.progress;
  const present = progress.announce!;
  progress.announce = () => {
    throw Error('panel removed');
  };
  progress.select(null);
  progress.select(0);
  progress.announce = present;
  award();
  heard(0, 2, JSON.stringify(crew()));
  assert.deepEqual(notices, []);
});

test('the local payout and an actual Workshop purchase render the same records as inspection', async () => {
  const { open, owner, gun, crew, books, notices, award } = fixture();
  const desk = books.book({ alias: owner.alias, localCrew: true }, 0, open);
  assert.equal(books.progress.local(0, open, owner.alias, award).error, undefined);
  const purchase = { desk: 'workshop', order: { kind: 'upgrade', revision: boardOf(crew()).revision, gun } } as const;
  await desk.ask(purchase);
  await assert.rejects(desk.ask(purchase), /changed/);
  const [cmd, service, ready, weapon] = notices;
  assert.equal(notices.length, 4);
  assert.ok(
    cmd?.kind === 'commander' && service?.kind === 'soldier' && ready?.kind === 'ready' && weapon?.kind === 'weapon',
  );
  assert.ok(promotionPanel(cmd).includes(commanderExperience(cmd.progress, true)));
  const panel = promotionPanel(service);
  assert.ok(panel.includes(experience(service.person)));
  assert.match(panel, /Trooper.*Corporal/);
  assert.match(panel, /Training slot unlocked/);
  assert.match(promotionPanel(ready), /Level 5 requires 12 Materials/);
  assert.doesNotMatch(promotionPanel(ready), /Weapon level up|Unlocked Entrenched/);
  assert.match(promotionPanel(weapon), /Weapon level up/);
  assert.match(promotionPanel(weapon), /Horizon/);
  assert.match(promotionPanel(weapon), /gunFrame/);
  assert.match(promotionPanel(weapon), /\+1% base damage · Unlocked Entrenched/);
  assert.match(promotionPanel(weapon), /155 \/ 1000 XP/);
  assert.match(promotionPanel({ ...cmd, commander: '<img onerror="x">' }), /&lt;img onerror=&quot;x&quot;&gt;/);
});

test('a failed presentation cannot turn an accepted local transaction into a failed one', () => {
  const { books, open, owner, award, crew } = fixture();
  books.progress.announce = () => {
    throw Error('display lost');
  };
  assert.equal(books.progress.local(0, open, owner.alias, award).error, undefined);
  assert.equal(crew().banked, 180);
});
