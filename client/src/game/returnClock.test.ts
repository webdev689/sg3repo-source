import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Start } from '../../../shared/rooms/rally.ts';
import type { SharedMission } from '../rules/company.ts';
import type { MissionInput } from '../rules/input.ts';
import { together } from './sharedPlay.ts';
import { runAt, shellAt } from './shellForTests.ts';

test('a passenger crossing with a live menu still sees the timer without losing input focus', () => {
  for (const names of [['Pilot', 'Rook'], ['Pilot']]) {
    const seat = names.length - 1;
    const start: Start = {
      number: 3,
      names,
      seed: 1,
      manifest: '',
      ground: '',
      soldiers: [],
      planned: { at: 'calyx/lost-harbor', kind: 'open', level: 2, day: 20000, won: 1, cause: null, drop: null },
    };
    const ticked: MissionInput[] = [];
    let left = 0;
    const rules = {
      state: () =>
        runAt('operation', {
          ride: { id: 7, chair: 'left', stuck: 0, tilt: [0, 0], orbit: 0 },
          ...(left > 0 && { returnToArea: { left, span: 10, bearing: 0 } }),
        }),
    } as SharedMission;
    const play = together(
      { lands: () => undefined, tick: (input) => void ticked.push(input) },
      rules,
      start,
      seat,
      null,
    );
    const state = () => ({ ...play.state(), context: 'deployment' as const, company: play.company! });
    const { shell, said, clear } = shellAt('operation', state());
    shell.togglePause();
    play.tick(shell.take());
    clear();
    for (left of [9.99, 9.91, 2.14, 1 / 60, 0]) {
      play.tick({ fire: true });
      shell.stepped(state(), []);
    }
    assert.equal(shell.route, 'paused');
    assert.equal(ticked.length, seat ? 6 : 0);
    assert.ok(ticked.every((input) => !input.fire));
    assert.deepEqual(
      said,
      seat ? ['10 s', '2.2 s', '0.1 s', null].map((reading) => ({ kind: 'returnClock', reading })) : [],
    );
    shell.togglePause();
    play.tick(shell.take());
    left = 3.5;
    shell.stepped(state(), []);
    shell.togglePause();
    const opening = said.at(-1);
    assert.ok(opening?.kind === 'menu' && opening.menu?.kind === 'paused');
    assert.equal(opening.menu.returnIn, seat ? '4 s' : null);
  }
});
