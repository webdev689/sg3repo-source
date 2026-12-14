import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BINDINGS, type Shown } from '../../platform/testground.ts';
import { askOf, CHOICES, controlLines, keyWords, moveWords, valuesOf } from './panelAsks.ts';

const SHOWN: Shown = {
  dress: { body: 'unisex', skin: 'skin_mid', hair: 'crop', outfit: 'usc_patrol', helmet: true },
  weapon: 'none',
  firstPerson: false,
  sight: 'iron',
};

test('the panel offers the skin tone, hair, outfit, helmet, weapon, view and rifle sight in plain words', () => {
  assert.deepEqual(
    CHOICES.map(({ label, options }) => `${label}: ${options.map((option) => option.label).join(', ')}`),
    [
      'Skin tone: Fair, Medium, Deep',
      'Hair: Crop, Shoulder, Tied, Topknot, Warrior, Crest, Long, Short, Braid, Tails, Crown, Bun, Sidebraid, Ponytail',
      'Outfit: USC patrol, Meridian, None',
      'Helmet: On, Off',
      'Weapon: None, Blade, Rifle',
      'View: Third person, First person',
      'Rifle sight: Iron sights, Red dot, Optic',
    ],
  );
});

test('each choice asks for that one thing changed, the rest kept as it is', () => {
  assert.deepEqual(askOf('skin', 'skin_deep'), { kind: 'dress', dress: { skin: 'skin_deep' } });
  assert.deepEqual(askOf('hair', 'sidebraid'), { kind: 'dress', dress: { hair: 'sidebraid' } });
  assert.deepEqual(askOf('outfit', 'meridian'), { kind: 'dress', dress: { outfit: 'meridian' } });
  assert.deepEqual(askOf('outfit', 'none'), { kind: 'dress', dress: { outfit: 'none' } });
  assert.deepEqual(askOf('helmet', 'off'), { kind: 'dress', dress: { helmet: false } });
  assert.deepEqual(askOf('weapon', 'rifle'), { kind: 'arm', weapon: 'rifle' });
  assert.deepEqual(askOf('view', 'first'), { kind: 'person', first: true });
  assert.deepEqual(askOf('sight', 'reddot'), { kind: 'sight', sight: 'reddot' });
  assert.equal(askOf('weapon', 'cannon'), null);
  assert.equal(askOf('skin', 'helmet'), null);
});

test('the panel shows the figure as the thread says it is, a key’s change included', () => {
  assert.deepEqual(valuesOf(SHOWN), {
    skin: 'skin_mid',
    hair: 'crop',
    outfit: 'usc_patrol',
    helmet: 'on',
    weapon: 'none',
    view: 'third',
    sight: 'iron',
  });
  const changed: Shown = {
    dress: { ...SHOWN.dress, helmet: false },
    weapon: 'blade',
    firstPerson: true,
    sight: 'optic',
  };
  assert.deepEqual(valuesOf(changed), {
    ...valuesOf(SHOWN),
    helmet: 'off',
    weapon: 'blade',
    view: 'first',
    sight: 'optic',
  });
  for (const choice of CHOICES) {
    const value = valuesOf(changed)[choice.name];
    assert.ok(
      choice.options.some((option) => option.value === value),
      `${choice.name} shows ${value}`,
    );
  }
});

test('moves read as words, and keys and buttons as a player names them', () => {
  assert.equal(moveWords('blade_over_walk'), 'blade over walk');
  assert.equal(keyWords('KeyW'), 'W');
  assert.equal(keyWords('Digit1'), '1');
  assert.equal(keyWords('button2'), 'Right button');
  assert.equal(keyWords('ShiftLeft'), 'Shift');
});

test('the controls list names every key and button the testground binds', () => {
  const lines = controlLines();
  const listed = lines.join('\n');
  for (const [action, names] of Object.entries(BINDINGS))
    for (const name of names.filter((each) => each !== 'ShiftRight'))
      assert.ok(listed.includes(keyWords(name)), `${action}'s ${name}`);
  assert.ok(lines.includes('W, A, S, D: move'));
  assert.ok(lines.includes('Right button: swing the blade; with empty hands, draw the last weapon'));
  assert.ok(lines.includes('Right button: aim the rifle: over the shoulder, or down the sights in first person'));
  assert.ok(lines.includes('Left button: fire the rifle; with empty hands, draw the last weapon'));
  assert.ok(lines.includes('V, Back side button: first or third person'));
});
