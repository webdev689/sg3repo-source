import assert from 'node:assert/strict';
import { test } from 'node:test';
import { controls } from './controls.ts';
import { padOf, runAt, shellAt } from './shellForTests.ts';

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
