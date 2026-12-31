import assert from 'node:assert/strict';
import { test } from 'node:test';
import { settled } from '../../../shared/rooms/hostForTests.ts';
import { AccountLink } from '../net/accounts.ts';
import { tiesOf } from '../net/socialLink.ts';
import type { ChatAsk, ChatAnswer, ChatState } from '../platform/chat.ts';
import { ChatDesk } from './chatDesk.ts';

const read: ChatAsk = { kind: 'chat', ask: 1, channel: 'court' };
const scope = 'a'.repeat(64);
const feed = { self: 'Rey', scope, lines: [] };

test('the game sends only changed context, keeps chat separate from menu choices and blocks through Social', async () => {
  const said: (ChatState | ChatAnswer)[] = [];
  const accounts = {
    revision: 0,
    chat: (choice: ChatAsk) => Promise.resolve<ChatAnswer>({ kind: 'chatAnswer', ask: choice.ask, answer: feed }),
  };
  const blocks: string[] = [];
  const social = {
    ties: tiesOf({ username: 'Rey' }),
    ask: (action?: string, name?: string) => {
      blocks.push(action + ' ' + name);
      return Promise.resolve(null);
    },
  };
  const desk = new ChatDesk(accounts, social, (answer) => said.push(answer));
  desk.frame('court', '');
  desk.frame('court', '');
  assert.equal(said.length, 1);
  desk.frame('court', '', 129);
  assert.equal((said.at(-1) as ChatState).below, 129, 'the button moves with what is drawn over it');
  desk.frame('court', '', 129);
  assert.equal(said.length, 2);
  assert.deepEqual(desk.take([read, { kind: 'resume' }]), [{ kind: 'resume' }]);
  await settled();
  assert.deepEqual(said.at(-1), { kind: 'chatAnswer', ask: 1, answer: feed });
  desk.take([{ ...read, ask: 2, block: 'Ace' }]);
  await settled();
  assert.deepEqual(blocks, ['block Ace']);
  desk.take([read]);
  accounts.revision++;
  desk.frame(null, '');
  await settled();
  assert.deepEqual(said.at(-1), {
    kind: 'chatState',
    here: null,
    below: 0,
    location: '',
    session: 1,
    self: '',
    company: false,
    blocked: [],
  });
});

test('the account transport includes the current token, scope and words and never retries an expired send', async () => {
  const calls: unknown[] = [];
  const token = 'b'.repeat(64);
  const store = { read: () => Promise.resolve(token), keep: () => Promise.resolve() };
  const accounts = new AccountLink('http://localhost', store, async (url, init) => {
    const posted = new Request(url, init);
    assert.equal(posted.headers.get('Authorization'), 'Bearer ' + token);
    calls.push([posted.url, await posted.json()]);
    return calls.length === 1
      ? Response.json(feed)
      : calls.length === 2
        ? Response.json({ reported: true })
        : Response.json({ error: 'Moved.' }, { status: 409 });
  });
  assert.deepEqual((await accounts.chat(read)).answer, feed);
  assert.equal((await accounts.chat({ ...read, ask: 2, scope, id: 'one' })).answer, true);
  assert.deepEqual(await accounts.chat({ ...read, ask: 3, scope, text: 'Ready.' }), {
    kind: 'chatAnswer',
    ask: 3,
    answer: 'Moved.',
    reset: true,
  });
  assert.deepEqual(calls, [
    ['http://localhost/v1/chat', { channel: 'court', radio: true }],
    ['http://localhost/v1/chat/report', { channel: 'court', scope, id: 'one' }],
    ['http://localhost/v1/chat', { channel: 'court', scope, text: 'Ready.', radio: true }],
  ]);
});

test('out-of-context channels and late failures from a prior sign-in never issue or overwrite a chat', async () => {
  const said: (ChatState | ChatAnswer)[] = [];
  const calls: ChatAsk[] = [];
  const accounts = {
    revision: 1,
    chat: (choice: ChatAsk) => {
      calls.push(choice);
      return Promise.reject<ChatAnswer>(new Error('offline'));
    },
  };
  const social = { ties: tiesOf({ username: 'Rey' }), ask: () => Promise.resolve(null) };
  const desk = new ChatDesk(accounts, social, (answer) => said.push(answer));
  desk.frame('court', '');
  desk.take([{ ...read, channel: 'company' }, { ...read, channel: 'orbit' }, read]);
  assert.deepEqual(calls, [read]);
  accounts.revision++;
  desk.frame('orbit', 'Raum');
  await settled();
  assert.equal(said.at(-1)?.kind, 'chatState');
});

test('a 401 invalidates every channel without retrying the request under another session', async () => {
  let calls = 0;
  const store = { read: () => Promise.resolve('c'.repeat(64)), keep: () => Promise.resolve() };
  const accounts = new AccountLink('http://localhost', store, () => {
    calls++;
    return Promise.resolve(Response.json({ error: 'Session expired.' }, { status: 401 }));
  });
  assert.deepEqual(await accounts.chat(read), {
    kind: 'chatAnswer',
    ask: 1,
    answer: 'Session expired.',
    expired: true,
    reset: true,
  });
  assert.equal(calls, 1);
});
