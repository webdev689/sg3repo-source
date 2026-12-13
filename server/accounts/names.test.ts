import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BLOCKED } from './blockedWords.ts';
import { blocked, reserved, skeleton, usernameRefusal } from './names.ts';

const SWAPPED: Readonly<Record<string, string>> = { a: '4', e: '3', i: '1', o: '0', s: '5', t: '7' };

/** The ways a player might dress a root to slip it past: the words are built here, so the test shows none. */
function dressed(root: string): string[] {
  const upper = root.toUpperCase();
  const ways = [
    root,
    upper,
    root.replace(/[aeiost]/g, (letter) => SWAPPED[letter] ?? letter),
    root.replace(/a/g, '@').replace(/s/g, '$'),
    `${root}${root.at(-1) ?? ''}${root.at(-1) ?? ''}`,
    [...root].join(' '),
    [...root].join('-'),
    [...root].join('.'),
    [...root].join('_'),
    `${root.slice(0, 2)} ${root.slice(2)}`,
    `${root.slice(0, 3)} ${root.slice(3)}`,
    `${upper.slice(0, 2)}${root.slice(2)}`,
    `Big_${upper[0] ?? ''}${root.slice(1)}`,
    `Big${upper[0] ?? ''}${root.slice(1)}`,
    `the ${root} crew`,
  ];
  return root.length >= 4 ? [...ways, `x${root}y`, `Sir${root}alot`, `${root[0] ?? ''} ${root.slice(1)}ers`] : ways;
}

test('a blocked word is found however it is dressed', () => {
  assert.ok(BLOCKED.length >= 50 && BLOCKED.length <= 80, `${BLOCKED.length} roots`);
  for (const root of BLOCKED) for (const way of dressed(root)) assert.ok(blocked(way), JSON.stringify(way));
});

test('ordinary words and names pass, those that hold a short root among them', () => {
  const ordinary = [
    'Cassandra',
    'Bassoon',
    'Classic',
    'Assassin',
    'Embassy',
    'Sussex',
    'Middlesex',
    'Sextant',
    'Document',
    'Cucumber',
    'Cumbria',
    'Japan',
    'Fagan',
    'Wogan',
    'Swoop',
    'Yiddish',
    'Fukuoka',
    'Niger',
    'Nigeria',
    'Mississippi',
    'Arsenal',
    'Analyst',
    'Therapist',
    'Hancock',
    'Dickens',
    'Raccoon',
    'Conspicuous',
    'Squawk',
    'Lesbos',
    'Shih Tzu',
    'Nightwatch',
    'Bit Chasers',
    'Old_Salt',
    'Mariner',
    'We push it to the limit.',
    'This hit the mark.',
  ];
  for (const text of ordinary) assert.equal(blocked(text), false, text);
});

test('a name may not claim to speak for the game, whole or as its first or last word', () => {
  const claims = ['Admin', 'ADMIN', 'Adm1n', '4dmin', 'Adrnin', 'Ad_min', 'Admin_Ray', 'Ray_Admin', 'AdminRay'];
  const ours = ['Stargrim', 'STARGRIM', 'St4rgr1m', 'Stargrim_Crew', 'Ray_Stargrim'];
  for (const name of [...claims, ...ours, 'Moderator', 'GM', 'Gm_Ray', 'Dev', 'Null', 'Guest'])
    assert.ok(reserved(name), name);
  const fair = ['Ray_Admin_Bob', 'Adminton', 'Modesty', 'Mood', 'Devon', 'Staffordshire', 'Guesthouse', 'Stargrims'];
  for (const name of [...fair, 'G_M_Hopkins', 'Mo_D_Ray']) assert.equal(reserved(name), false, name);
});

test('names told apart only by look-alike letters share a skeleton', () => {
  for (const name of ['Mar1ner', 'MARlNER', 'Mari_ner', 'Mariner'])
    assert.equal(skeleton(name), skeleton('Mariner'), name);
  assert.equal(skeleton('VVade'), skeleton('Wade'));
  assert.equal(skeleton('Barn'), skeleton('Bam'));
  assert.equal(skeleton('Bar_ney'), skeleton('Barney'), 'a separator inside rn');
  assert.equal(skeleton('V_Vade'), skeleton('Wade'), 'a separator inside vv');
  assert.notEqual(skeleton('Mariner'), skeleton('Marina'));
});

test('a username is refused for its shape first, then for what it says', () => {
  assert.equal(usernameRefusal('Mariner'), null);
  assert.equal(usernameRefusal('Old_Salt_2'), null);
  assert.equal(usernameRefusal('Ad'), 'Use 3 to 20 letters, digits or underscores, starting with a letter.');
  assert.equal(usernameRefusal('Admin Ray'), 'Use 3 to 20 letters, digits or underscores, starting with a letter.');
  assert.equal(usernameRefusal('Admin_Ray'), 'That name is not allowed: choose another.');
});
