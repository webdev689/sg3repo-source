import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CrewOrder } from '../../../shared/crew/crewOrder.ts';
import { settled } from '../../../shared/rooms/hostForTests.ts';
import { SignInDown } from '../net/accounts.ts';
import type { Choice, MenuSaid } from '../platform/messages.ts';
import { CrewDesk } from './crewDesk.ts';

const order: CrewOrder = { desk: 'market', id: 'black', order: { revision: '1', key: 'throwable/Frag' } };

test("the page's asks go to the accounts one at a time, for the commander played, and the rest are the game's", async () => {
  const asked: unknown[] = [];
  const answers: (() => void)[] = [];
  const said: MenuSaid[] = [];
  const crew = (slot: number, wanted?: CrewOrder) => {
    asked.push([slot, wanted]);
    return new Promise<{ crew: string; refused: null }>((done) =>
      answers.push(() => done({ crew: `crew ${asked.length}`, refused: null })),
    );
  };
  const desk = new CrewDesk({ crew, revision: 0 }, (message) => said.push(message));
  const resume: Choice = { kind: 'resume' };
  assert.deepEqual(desk.take([{ kind: 'crew', ask: 4, order }, resume], 2), [resume]);
  desk.ask(2);
  await settled();
  assert.deepEqual(asked, [[2, order]], 'the second waits for the first');
  answers[0]!();
  await settled();
  assert.deepEqual(asked, [
    [2, order],
    [2, undefined],
  ]);
  answers[1]!();
  await settled();
  assert.deepEqual(said, [
    { kind: 'crew', slot: 2, crew: 'crew 1', refused: null, ask: 4 },
    { kind: 'crew', slot: 2, crew: 'crew 2', refused: null },
  ]);
});

test('accounts that do not answer leave the crew as it was, and the next ask is still sent', async () => {
  const said: MenuSaid[] = [];
  let down = true;
  const crew = () =>
    down
      ? Promise.reject(new SignInDown('the accounts did not answer'))
      : Promise.resolve({ crew: null, refused: null });
  const desk = new CrewDesk({ crew, revision: 0 }, (message) => said.push(message));
  desk.take([{ kind: 'crew', ask: 1, order }], 0);
  await settled();
  const [first] = said;
  assert.ok(first?.kind === 'crew' && first.refused && !('crew' in first));
  down = false;
  desk.ask(0);
  await settled();
  assert.deepEqual(said[1], { kind: 'crew', slot: 0, crew: null, refused: null });
});

test('an account switch discards the old reply and never sends queued orders as the new commander', async () => {
  const replies: MenuSaid[] = [];
  const done: (() => void)[] = [];
  const accounts = {
    revision: 1,
    crew: () =>
      new Promise<{ crew: string; refused: null }>((resolve) => {
        done.push(() => resolve({ crew: 'previous account', refused: null }));
      }),
  };
  const desk = new CrewDesk(accounts, (reply) => replies.push(reply));
  desk.ask(1);
  desk.take([{ kind: 'crew', ask: 2, order }], 1);
  await settled();
  accounts.revision++;
  done[0]!();
  await settled();
  desk.take([{ kind: 'crew', ask: 3, order }], 2, false);
  assert.equal(done.length, 1);
  assert.equal(replies.length, 3);
  for (const reply of replies) assert.ok(reply.kind === 'crew' && reply.refused && !('crew' in reply));
});
