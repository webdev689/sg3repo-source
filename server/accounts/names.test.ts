import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BLOCKED, BLOCKED_WHOLE } from './blockedWords.ts';
import { blocked, reserved, skeleton, usernameRefusal } from './names.ts';

const SWAPPED: Readonly<Record<string, string>> = { a: '4', e: '3', g: '9', i: '1', o: '0', s: '5', t: '7' };

/** The ways a player might dress a root to slip it past: the words are built here, so the test shows none. */
function dressed(root: string): string[] {
  const upper = root.toUpperCase();
  const ways = [
    root,
    upper,
    root.replace(/[aegiost]/g, (letter) => SWAPPED[letter] ?? letter),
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
  assert.ok(BLOCKED.length >= 50 && BLOCKED.length <= 90, `${BLOCKED.length} roots`);
  for (const root of BLOCKED) for (const way of dressed(root)) assert.ok(blocked(way), JSON.stringify(way));
});

test('a root honest names hold is found as a whole word alone, and a code however it is written', () => {
  for (const root of BLOCKED_WHOLE) {
    for (const way of [
      root,
      root.toUpperCase(),
      `Big_${root}`,
      `${root}88`,
      `The${root[0]?.toUpperCase()}${root.slice(1)}`,
    ])
      assert.ok(blocked(way), JSON.stringify(way));
    assert.equal(blocked(`b${root}el`), false, `inside a word: ${root}`);
  }
  const code = `${14}${88}`;
  assert.ok(blocked(`Ray_${code}`) && blocked(`x${code}x`));
  assert.ok(blocked('K'.repeat(3)) && blocked(`${'k'.repeat(3)}_Ray`));
  assert.equal(blocked('Brokkkoli'), false);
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
    'Nazir',
    'Drapery',
    'Spicy',
    'Pakistan',
    'Torpedo',
    'Rook99',
    'Sable-9',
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
  const numbered = ['Admin1', 'Admin01', 'Admin2', '1Admin', 'Admin1_Ray', 'Mod1', 'Stargrim7', 'GM11'];
  for (const name of [...claims, ...ours, ...numbered, 'Moderator', 'GM', 'Gm_Ray', 'Dev', 'Null', 'Guest'])
    assert.ok(reserved(name), name);
  const fair = [
    'Devi1',
    'Titan1',
    'Modi11',
    'Ray_Admin_Bob',
    'Adminton',
    'Modesty',
    'Mood',
    'Devon',
    'Staffordshire',
    'Guesthouse',
    'Stargrims',
  ];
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
