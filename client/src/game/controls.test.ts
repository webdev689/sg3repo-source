import assert from 'node:assert/strict';
import { test } from 'node:test';
import { controls, hear } from './controls.ts';
import { padOf, painted, pointer, runAt, shellAt, VIEW } from './shellForTests.ts';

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

test('a crate in reach is taken by a press beside a hull that a hold would mend', () => {
  const car = { id: 1, frame: 'panther', x: 0, z: 0, yaw: 0, hp: 40, full: 100, wrecked: null };
  const yard = (near: boolean) =>
    ({ tool: true, vehicles: [car], support: { crate: { near } } }) as unknown as Parameters<typeof runAt>[1];
  for (const near of [true, false]) {
    const { shell } = shellAt('repair', yard(near), false);
    controls(shell, padOf([0]));
    const { acts } = shell.take();
    assert.deepEqual(
      [acts, controls(shell, padOf([0])).interact ?? false],
      near ? [['use'], false] : [undefined, true],
    );
  }
});
