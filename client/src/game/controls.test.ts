import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spot, touchButtons } from '../mission/scene/touch.ts';
import { controls, hear } from './controls.ts';
import { key, padOf, painted, pointer, runAt, shellAt, VIEW } from './shellForTests.ts';

for (const [name, button] of Object.entries({ Start: 9, B: 1, A: 0 }))
  test(`the pad's ${name} that closes the pause menu does nothing in the game, and works again once let go`, () => {
    const { shell } = shellAt('pad', { frags: 2 }, false);
    controls(shell, padOf([9]));
    assert.deepEqual(shell.take(), { acts: ['pause'] });
    shell.stepped(runAt('pad', { paused: true, frags: 2 }), []);
    assert.equal(shell.route, 'paused');
    controls(shell, padOf([9]));
    controls(shell, padOf());
    // The page's menu heard the press first, and its choice comes with the pad's new state.
    shell.choose({ kind: 'resume' });
    shell.stepped(runAt('pad', { frags: 2 }), []);
    shell.take();
    for (let frame = 0; frame < 3; frame++) controls(shell, padOf([button]));
    assert.deepEqual(shell.take(), {});
    assert.equal(shell.route, '');
    controls(shell, padOf());
    assert.deepEqual(shell.take(), {}, 'nor as it is let go');
    controls(shell, padOf([9]));
    assert.deepEqual(shell.take(), { acts: ['pause'] });
  });

const turret = { pursuit: { tilt: [-0.52, 0.8], raiders: [] } } as unknown as Partial<ReturnType<typeof runAt>>;

test('a turret turns the look only as far as its gun tilts', () => {
  const { shell } = shellAt('chase', turret);
  shell.turn(0, -3);
  assert.equal(shell.facing()?.pitch, 0.8);
  shell.turn(0, 9);
  assert.equal(shell.facing()?.pitch, -0.52);
  const { shell: walker } = shellAt('pad');
  walker.turn(0, -3);
  assert.equal(walker.facing()?.pitch, 1.26);
});

test('in a turret a finger anywhere turns the look, and no hidden plate of the field HUD takes a press', () => {
  const { shell } = shellAt('chase', turret);
  painted(shell);
  // Where the move stick, the weapon plates and the Orbital tab are on foot.
  [
    [90, 330],
    [60, 400],
    [700, 24],
  ].forEach(([x, y], id) => {
    hear(shell, [pointer('down', 'touch', x! * 2, y! * 2, 0, id)], VIEW);
    assert.equal(shell.touches.get(id)?.k, 'turn', `${x}, ${y}`);
  });
  assert.deepEqual(shell.take(), {});
});

type Fields = NonNullable<Parameters<typeof runAt>[1]>;
const car = { id: 1, frame: 'panther', x: 0, z: 0, yaw: 0, hp: 40, full: 100, wrecked: null };
const carried = (held: boolean) => ({ held, stock: 1, item: { kind: 'repairTool', grade: 1 } });
const beside = (held = false) => ({ tool: true, vehicles: [car], utility: carried(held) }) as unknown as Fields;

test('a crate in reach is taken by a press beside a vehicle that a hold would open', () => {
  const door = (near: boolean) =>
    ({ hatch: { id: 1, does: 'wheel' }, support: { crate: { near } } }) as unknown as Fields;
  for (const near of [true, false]) {
    const { shell } = shellAt('operation', door(near), false);
    controls(shell, padOf([0]));
    const { acts } = shell.take();
    assert.deepEqual(
      [acts, controls(shell, padOf([0])).interact ?? false],
      near ? [['use'], false] : [undefined, true],
    );
  }
});

test('the Repair Tool has a key, a held button and a finger of its own, and Use is only a press beside a hull', () => {
  const { shell } = shellAt('repair', beside(), false);
  hear(shell, [key('3'), key('3', false), key('e')], VIEW);
  assert.deepEqual([shell.take().acts, controls(shell, null).interact ?? false], [['tool', 'use'], false]);
  // Y switches the gun as it is let go, or takes out the tool once it has been held.
  controls(shell, padOf([3]));
  assert.deepEqual(shell.take(), {});
  controls(shell, padOf());
  assert.deepEqual(shell.take(), { acts: ['switch'] });
  controls(shell, padOf([3]));
  shell.run = { ...shell.run!, t: shell.run!.t + 0.3 };
  controls(shell, padOf([3]));
  controls(shell, padOf());
  assert.deepEqual(shell.take(), { acts: ['tool'] });
  // With nothing about to mend, the switch is at once.
  shell.run = { ...shell.run, vehicles: [] };
  controls(shell, padOf([3]));
  assert.deepEqual(shell.take(), { acts: ['switch'] });
});

test('a finger takes the tool out, holds its trigger, and puts it away', () => {
  for (const held of [false, true]) {
    const { shell } = shellAt('repair', { ...beside(held), gun: 'Crimson', ammo: { Crimson: 20 } }, true);
    painted(shell);
    const place = (name: string) => spot(touchButtons().find(([label]) => label === name)!);
    hear(shell, [pointer('down', 'touch', ...place(held ? 'STOW' : 'TOOL'))], VIEW);
    assert.deepEqual(shell.take(), { acts: ['tool'] });
    const names = touchButtons().map(([label]) => label);
    assert.deepEqual([names.includes('FIRE'), names.includes('REPAIR')], [!held, held]);
    if (!held) continue;
    hear(shell, [pointer('down', 'touch', ...place('REPAIR'), 0, 7)], VIEW);
    assert.equal(controls(shell, null).fire, true);
  }
});

test('nobody without the tool asks for it', () => {
  const { shell } = shellAt('pad', {}, false);
  hear(shell, [key('3')], VIEW);
  assert.deepEqual(shell.take(), {});
});
