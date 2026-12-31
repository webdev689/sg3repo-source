import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bindKey, type BindingId } from '../platform/keyBindings.ts';
import { readPrefs } from '../platform/fieldPreferences.ts';
import type { InputEvent } from '../platform/input.ts';
import { controls, hear } from './controls.ts';
import { key, runAt, shellAt, VIEW, padOf } from './shellForTests.ts';
import type { Shell } from './shell.ts';
import { holderOf, WalkingKeys } from './walkingKeys.ts';

function edit(shell: Shell, changes: Partial<Record<BindingId, string>>) {
  let prefs = shell.prefs;
  for (const [id, label] of Object.entries(changes))
    prefs = { ...prefs, customKeys: bindKey(prefs, id as BindingId, label) };
  shell.heardPrefs(readPrefs(JSON.stringify(prefs), false));
  shell.take();
}
const typed = (key: string, code: string, down = true): InputEvent => ({ kind: 'key', key, code, down, repeat: false });

test('remapped holds and tap actions go through the same worker in local and connected shell modes', () => {
  for (const online of [false, true]) {
    const { shell } = shellAt('breach', { context: 'deployment' }, online);
    edit(shell, {
      forward: '↑',
      sprint: 'L',
      jump: 'N',
      reload: 'O',
      grenade: 'R',
      fire: 'Z',
      aim: ';',
      melee: 'G',
      inventory: '9',
    });
    hear(shell, [key('ArrowUp'), key('l'), key('Z'), typed(':', 'Semicolon')], VIEW);
    assert.deepEqual(controls(shell, null), { x: 0, z: 1, sprint: true, tilt: 0, turn: 0, fire: true, aim: true });
    assert.deepEqual(shell.take(), { fire: true });
    hear(shell, [key('n'), key('n', true, true), key('o'), key('r'), key('g')], VIEW);
    assert.deepEqual(shell.take().acts, ['jump', 'reload', 'frag', 'quick']);
    hear(shell, [{ kind: 'blur' }, key('j'), key('k'), key('Shift'), key(' '), key('i')], VIEW);
    assert.deepEqual(controls(shell, null), { x: 0, z: 0, sprint: false, tilt: 0, turn: 0, fire: false, aim: false });
    // Still down as the window comes back, it sprints on by its repeats, as Shift does out of the box.
    hear(shell, [key('l', true, true), key('Z', true, true), key('n', true, true)], VIEW);
    assert.deepEqual(controls(shell, null), { x: 0, z: 0, sprint: true, tilt: 0, turn: 0, fire: false, aim: false });
    assert.deepEqual(shell.take(), {});
    assert.equal(shell.route, '');
    hear(shell, [key('9')], VIEW);
    assert.equal(shell.route, 'paused');
  }
});

test('walking under the Codex resumes only a held movement key, never its old binding', () => {
  const { shell } = shellAt('operation');
  edit(shell, { forward: 'L', codex: 'W', interact: 'O' });
  const walking = new WalkingKeys(shell);
  function frame(...events: InputEvent[]) {
    hear(shell, events, VIEW);
    walking.frame(events, holderOf(shell, false, false));
    shell.wrist.advance(1, shell.run!, shell.playable(), true);
    return controls(shell, null);
  }
  assert.equal(frame(typed('l', 'KeyL')).z, 1);
  frame(key('w'));
  assert.ok(shell.wrist.active);
  frame(key('o'));
  assert.ok(shell.wrist.zoom);
  frame(key('w', false), key('w'));
  assert.equal(frame().z, 1);
  assert.equal(frame(typed('£', 'KeyL', false)).z, 0);
  frame(typed('l', 'KeyL'), key('w'));
  edit(shell, { forward: 'N' });
  frame(key('w', false), key('w'));
  assert.equal(frame().z, 0);
});

test('a new key for Use releases under AltGr and across a seat change, and vehicles and the deck keep their own keys', () => {
  const { shell } = shellAt('operation', {
    hatch: { id: 1, does: 'wheel', gun: true, left: true, right: true, seconds: 1, held: 0 },
  });
  edit(shell, { interact: 'O', forward: 'L', melee: 'N', fire: 'Z' });
  hear(shell, [key('z'), key('z', false)], VIEW);
  assert.deepEqual(shell.take(), { acts: ['seatLeft'] }, 'boarding with the fire key must not also fire a shot');
  hear(shell, [key('e')], VIEW);
  assert.ok(!controls(shell, null).interact);
  hear(shell, [typed('o', 'KeyO')], VIEW);
  assert.ok(controls(shell, null).interact);
  const ride = { id: 1, chair: 'wheel', stuck: 0, tilt: [-1, 1], orbit: 0 } as const;
  shell.stepped({ ...shell.run!, ride }, []);
  hear(shell, [typed('ø', 'KeyO', false), key('v'), key('w')], VIEW);
  assert.equal(shell.interaction.held, false);
  assert.ok(shell.vehicleThirdPerson);
  assert.equal(controls(shell, null).z, 1);
  shell.resetInput();
  shell.stepped(runAt('orbit'), []);
  hear(shell, [key('l')], VIEW);
  assert.equal(controls(shell, null).z, 0);
  hear(shell, [key('w')], VIEW);
  assert.equal(controls(shell, null).z, 1);
});

test('the number row selects and releases a beacon even when the slot normally means movement', () => {
  const support = {
    available: [false, true, false, false],
    selected: 0 as const,
    cooldown: [0, 0, 0, 0],
    strikes: 2,
    flight: null,
    crate: null,
    impact: null,
    target: null,
  };
  const brought = [{ slot: 2, id: 'supply', ready: true, wait: 0 }];
  for (const ordnanceMode of ['toggle', 'hold'] as const) {
    const { shell } = shellAt('operation', { support, brought });
    shell.prefs = { ...shell.prefs, ordnanceMode };
    edit(shell, { forward: '1', primary: '6', secondary: 'W', orbitals: 'O' });
    // A weapon shortcut held before opening the list must never release slot one.
    hear(shell, [typed('6', 'Digit6')], VIEW);
    shell.take();
    hear(shell, [key('q'), key('q', false)], VIEW);
    assert.equal(shell.orbitalsOpen, false);
    hear(shell, [key('o')], VIEW);
    if (ordnanceMode === 'toggle') hear(shell, [key('o', false)], VIEW);
    assert.ok(shell.orbitalsOpen);
    hear(shell, [key('w'), key('w', false)], VIEW);
    assert.ok(shell.orbitalsOpen);
    hear(shell, [typed('!', 'Digit1')], VIEW);
    assert.equal(controls(shell, null).z, 0);
    assert.deepEqual(shell.take().acts, [{ call: 'supply' }]);
    shell.stepped(runAt('operation', { t: 4, ordnance: 'ready', support: { ...support, selected: 2 }, brought }), []);
    hear(shell, [typed('6', 'Digit6', false), key('w', false)], VIEW);
    assert.deepEqual(shell.take(), {});
    hear(shell, [typed('1', 'Digit1', false), key('o', false)], VIEW);
    assert.deepEqual(shell.take().acts, ['ordnance']);
  }
});

test('keyboard fire can change without changing a controller trigger', () => {
  const { shell } = shellAt('pad');
  edit(shell, { fire: 'L' });
  hear(shell, [key('j')], VIEW);
  assert.equal(controls(shell, null).fire, false);
  assert.equal(controls(shell, padOf([7])).fire, true);
});
