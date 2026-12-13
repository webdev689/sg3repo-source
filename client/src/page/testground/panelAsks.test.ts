import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BINDINGS, type Shown } from '../../platform/testground.ts';
import { askOf, CHOICES, controlLines, keyWords, moveWords, valuesOf } from './panelAsks.ts';

const SHOWN: Shown = {
  dress: { body: 'man', skin: 'skin_mid', outfit: true, helmet: true },
  weapon: 'none',
  firstPerson: false,
};

test('the panel offers the body, skin tone, outfit, helmet, weapon and view in plain words', () => {
  assert.deepEqual(
    CHOICES.map(({ label, options }) => `${label}: ${options.map((option) => option.label).join(', ')}`),
    [
      'Body: Man, Woman',
      'Skin tone: Fair, Medium, Deep',
      'Outfit: USC patrol, None',
      'Helmet: On, Off',
      'Weapon: None, Blade, Rifle',
      'View: Third person, First person',
    ],
  );
});

test('each choice asks for the figure as it is with that one thing changed', () => {
  const dress = SHOWN.dress;
  assert.deepEqual(askOf('body', 'woman', SHOWN), { kind: 'dress', dress: { ...dress, body: 'woman' } });
  assert.deepEqual(askOf('skin', 'skin_deep', SHOWN), { kind: 'dress', dress: { ...dress, skin: 'skin_deep' } });
  assert.deepEqual(askOf('outfit', 'off', SHOWN), { kind: 'dress', dress: { ...dress, outfit: false } });
  assert.deepEqual(askOf('helmet', 'off', SHOWN), { kind: 'dress', dress: { ...dress, helmet: false } });
  assert.deepEqual(askOf('weapon', 'rifle', SHOWN), { kind: 'arm', weapon: 'rifle' });
  assert.deepEqual(askOf('view', 'first', SHOWN), { kind: 'person', first: true });
  assert.equal(askOf('weapon', 'cannon', SHOWN), null);
  assert.equal(askOf('body', 'helmet', SHOWN), null);
});

test('the panel shows the figure as the thread says it is, a key’s change included', () => {
  assert.deepEqual(valuesOf(SHOWN), {
    body: 'man',
    skin: 'skin_mid',
    outfit: 'on',
    helmet: 'on',
    weapon: 'none',
    view: 'third',
  });
  const changed: Shown = { dress: { ...SHOWN.dress, helmet: false }, weapon: 'blade', firstPerson: true };
  assert.deepEqual(valuesOf(changed), { ...valuesOf(SHOWN), helmet: 'off', weapon: 'blade', view: 'first' });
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
  assert.ok(lines.includes('Right button: swing the blade'));
  assert.ok(lines.includes('Left button: fire the rifle'));
  assert.ok(lines.includes('V, Back side button: first or third person'));
});
