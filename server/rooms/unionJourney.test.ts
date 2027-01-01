// Two ordinary SG3 accounts go through the room's ticket, launch, settlement
// and reload paths. Only the room transport and win condition are controlled.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readChatFeed } from '../../shared/chat.ts';
import { now } from '../../shared/crew/crewForTests.ts';
import type { Roster } from '../../shared/crew/recruitRoster.ts';
import { settled } from '../../shared/rooms/hostForTests.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import type { UnionAction, UnionView } from '../../shared/union/types.ts';
import { accounts } from '../accounts/accountsForTests.ts';
import { crewOf } from '../accounts/crews.ts';
import { pay } from '../accounts/earnings.ts';
import { stay } from '../accounts/places.ts';
import { keepSave, loadSave } from '../accounts/saves.ts';
import { unionTags } from '../accounts/unionTags.ts';
import { redeem } from '../accounts/tickets.ts';
import { FILES, HOLD, pads } from './missionForTests.ts';

test('two registered commanders fly under one charter and spend their own Writs after a shared win', async () => {
  const service = accounts();
  const { database } = service.deps;
  service.clock.now = now;
  async function commander(name: string, seed: number) {
    let token = await service.named(name, '198.51.100.' + seed);
    const { id } = (await service.ask('GET', '/v1/me', { token })).body['account'] as { id: string };
    const file = {
      ...FILES.ada,
      alias: name,
      cleared: true,
      soldierServicePoints: 30,
      intro: { seed, kills: 3, vessel: name + ' Dawn' },
      haul: { bank: { credits: 15000 } },
    };
    assert.ok(await keepSave(database, id, savedGame(0), JSON.stringify(file), now, true));
    async function post(path: string, body: object = {}) {
      const answer = await service.ask('POST', '/v1/' + path, {
        token,
        body: path === 'chat' ? body : { slot: 0, ...body },
      });
      assert.equal(answer.status, 200, JSON.stringify(answer.body).slice(0, 130));
      return answer.body;
    }
    async function union(action?: UnionAction) {
      const read = await post('union');
      const result = action
        ? await post('union', { revision: read['revision'], nonce: crypto.randomUUID(), action })
        : read;
      assert.equal(result['refused'], null);
      return result['view'] as UnionView;
    }
    async function login() {
      const reply = await service.signIn(name);
      assert.equal(reply.status, 200);
      token = reply.body['token'] as string;
    }
    const crew = JSON.parse((await post('crew'))['crew'] as string) as Roster;
    return { id, post, union, login, squad: [crew.soldiers[0]!.id] };
  }
  const ada = await commander('Ada', 9);
  const ben = await commander('Ben', 10);
  await stay(
    database,
    0,
    [ada, ben].map(({ id }) => ({ account: id, network: id, slot: 0 })),
    [ada.id, ben.id],
    now,
  );
  await ada.union({ type: 'apply' });
  const charter = await ada.union({
    type: 'found',
    name: 'Northern Lights',
    tag: 'AURA',
    sigil: { base: 0, tint: 1, mark: 2 },
  });
  await ben.union({ type: 'request', tag: 'AURA' });
  await ada.union({ type: 'admit', id: (await ben.union()).me.id });
  await ada.post('social/ask', { ask: 'invite', name: 'Ben' });
  const accepted = await ben.post('social/ask', { ask: 'accept', name: 'Ada' });
  assert.equal((accepted['company'] as { members: { tag?: string }[] }).members[0]?.tag, 'AURA');
  const lobby = await ada.post('chat', { channel: 'court' });
  await ada.post('chat', { channel: 'court', scope: lobby['scope'], text: 'Meet at the pads.' });
  const feed = readChatFeed(await ben.post('chat', { channel: 'court' }));
  assert.equal(feed?.lines[0]?.name, 'Ada');
  assert.equal(feed?.lines[0]?.tag, 'AURA');
  const first = await ada.post('ticket', { room: 'mission' });
  const second = await ben.post('ticket', { room: 'mission' });
  assert.equal(first['room'], second['room']);
  const room = pads(
    {},
    {},
    undefined,
    undefined,
    undefined,
    undefined,
    {},
    {
      signIn: (ticket) => redeem(database, ticket, first['room'] as string, now),
      load: async ({ account, slot }) => {
        const file = await loadSave(database, account, savedGame(slot), now);
        const { crew } = await crewOf(database, account, slot, now);
        const [badge] = await unionTags(database, [{ account, slot }]);
        return JSON.stringify({ slot, file, crew, tag: badge?.tag });
      },
      pay: ({ account, slot }, award) => pay(database, account, savedGame(slot), JSON.stringify(award)),
    },
  );
  room.leads(ada.id);
  const lead = await room.arrives(first['ticket'] as string, { flight: HOLD, squad: ada.squad });
  const wing = await room.arrives(second['ticket'] as string, { squad: ben.squad });
  assert.deepEqual(
    lead.rally?.commanders.map(({ name, tag }) => [name, tag]),
    [
      ['Ada', 'AURA'],
      ['Ben', 'AURA'],
    ],
  );
  assert.equal(await service.rows('tickets'), 0);
  for (const page of [lead, wing]) page.says({ ready: true });
  room.pass(3.2);
  await settled();
  room.pass(0.2);
  for (const page of [lead, wing]) {
    assert.ok(page.rally?.start);
    assert.deepEqual(page.rally.start.tags, ['AURA', 'AURA']);
    page.lands();
  }
  room.pass(2);
  room.over.how = room.over.done = true;
  room.pass(2);
  await settled();
  assert.deepEqual(room.paid.map(({ account }) => account).sort(), [ada.id, ben.id].sort());
  assert.equal(await service.rows('union_receipts'), 1);
  assert.equal((await ada.union()).union!.missions, 1);
  for (const actor of [ada, ben]) {
    const { me, union } = await actor.union();
    assert.equal(me.writs, 13);
    assert.equal(union!.victories, 1);
    assert.equal(union!.xp, 94);
  }
  await ada.union({ type: 'pledge', credits: 6000 });
  await ada.union({ type: 'frigate' });
  await ada.union({ type: 'board' });
  await ben.union({ type: 'board' });
  await ben.union({ type: 'purchase', item: 'lamp' });
  await ben.union({ type: 'donate', kind: 'lamp' });
  await ada.union({ type: 'place', kind: 'lamp', x: 2, z: 2, turn: 0 });
  await ada.login();
  await ben.login();
  const reloaded = await ada.union();
  assert.equal(reloaded.me.id, charter.me.id);
  assert.equal(reloaded.me.writs, 13);
  assert.equal((await ben.union()).me.writs, 9);
  assert.deepEqual(
    reloaded.union?.ship?.props.map(({ kind }) => kind),
    ['lamp'],
  );
  assert.equal(reloaded.formations[0]!.aboard.length, 2);
});

test('the room says who has no Union, so no page lends them the tag of another with their callsign', async () => {
  const room = pads({}, { ada: { ...FILES.ada, alias: 'Ash' } });
  const ada = await room.arrives('ada', { flight: HOLD, ready: true });
  const ben = await room.arrives('ben', { ready: true });
  assert.deepEqual(
    ada.rally?.commanders.map(({ tag }) => tag),
    ['', ''],
  );
  room.pass(3.3);
  assert.deepEqual(ben.rally?.start?.tags, ['', '']);
});
