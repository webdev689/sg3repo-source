import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOUR_NOW, warWith } from '../../../shared/war/warForTests.ts';
import { campaignMail, campaignPost } from './campaignMail.ts';
import type { WarLink } from '../net/warLink.ts';
import type { MailSaid } from '../platform/mail.ts';

const hour = HOUR_NOW;
const war = {
  ...warWith(
    { region: 'tern/chain-ridge', attacker: 'Crimson', defender: 'Dorset' },
    { region: 'nacre/east-pier', attacker: 'Lattice', defender: 'Crimson' },
    { region: 'juniper/loom-valley', attacker: 'Jovian', defender: 'Saturnian' },
    { region: 'nacre/breakwater', attacker: null, defender: 'Lattice', ends: hour },
  ),
  news: [
    { at: hour, what: 'saved', place: 'tern/cold-harbor', by: 'Crimson', from: 'Lattice' },
    { at: hour, what: 'took', place: 'tern/cold-harbor', by: 'Lattice', from: 'Crimson' },
    { at: hour, what: 'arrived', place: 'nacre', by: 'Lattice', from: null },
    { at: hour - 24, what: 'held', place: 'juniper/sower-fen', by: 'Jovian', from: 'Dorset' },
    { at: hour + 1, what: 'repelled', place: 'nacre', by: 'Crimson', from: 'Lattice' },
  ] as const,
};
const theater = { war, hour: hour + 0.25, pledge: 'Crimson' } as const;

test('backfill includes reversals in the same hour and all relevant opening orders, without stale or future mail', () => {
  const letters = campaignMail(theater);
  assert.equal(letters.length, 5);
  assert.equal(new Set(letters.map((letter) => letter.id)).size, 5);
  assert.match(letters[0]!.body, /Crimson saved Cold Harbor on Tern/);
  assert.match(letters[1]!.body, /Lattice took Cold Harbor on Tern/);
  assert.equal(letters[2]!.body, 'The Axis came to Nacre.');
  assert.match(letters[3]!.subject, /Chain Ridge on Tern/);
  assert.match(letters[4]!.subject, /East Pier on Nacre/);
  assert.deepEqual(campaignMail({ ...theater, hour: hour + 2 }), []);
});
test('an attack the council launched is dated by the hour its front opened, not by the round', () => {
  const plain = warWith();
  const round = plain.councils!.Dorset;
  const { region, defender } = round.choices[0]!;
  const opened = round.opened + 9;
  const previous = { region, status: 'launched', opened: round.opened - 24, votes: 3, total: 5 } as const;
  const launch = {
    ...warWith({ region, attacker: 'Dorset', defender, opened, ends: opened + 48 }),
    news: [],
    hour: opened + 1,
    councils: { ...plain.councils!, Dorset: { ...round, previous } },
  };
  const council = { busy: false, back: () => {} };
  const letters = campaignMail({ war: launch, hour: opened + 1.2, pledge: 'Dorset', council });
  const attack = letters.find((letter) => letter.subject === 'Council operation');
  assert.equal(attack?.at, opened * 3600000);
});
test('the campaign link posts on a snapshot or commander change, never from practice or a missing war', () => {
  const received: MailSaid[] = [];
  const link = { ...theater, war: war as typeof war | null };
  const send = campaignPost(link as unknown as WarLink, (mail) => received.push(mail));
  const profile = { alias: 'Kestrel', pledge: theater.pledge };
  send(1, undefined, false);
  send(1, { ...profile, practice: true }, false);
  send(1, { ...profile, drill: true }, false);
  send(1, profile, false);
  send(1, profile, false);
  assert.deepEqual(received, [{ kind: 'mail', slot: 1, alias: profile.alias, letters: campaignMail(theater) }]);
  send(2, profile, false);
  link.war = null;
  send(2, { ...profile, alias: 'Changed' }, false);
  assert.equal(received.length, 2);
  link.war = { ...war };
  send(2, { ...profile, alias: 'Changed' }, false);
  assert.equal(received[2]?.alias, 'Changed');
});
