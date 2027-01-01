import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, createRegistry, register, report, view } from '../../../shared/union/registry.ts';
import type { MenuSaid } from '../platform/messages.ts';
import type { UnionAnswer, UnionRequest } from '../platform/union.ts';
import { coatFor, hullFor, passengerCoat, updateUniforms } from '../platform/unionWear.ts';
import { UnionLink } from './unionLink.ts';

const mark = { base: 2, mark: 1, tint: 2 };
function fixture() {
  const state = createRegistry(2);
  const person = register(state, { id: 'one', name: 'Arden', ai: false, credits: 9000, foundry: 'Dorset' });
  person.writs = person.earned = 100;
  act(state, 'one', { type: 'apply' });
  act(state, 'one', { type: 'found', name: 'Lake Patrol', tag: 'LAKE', sigil: mark });
  return state;
}

test('a real charter, cosmetic equipment, boarding and physical presence flow through the authenticated client', async () => {
  const state = fixture();
  const requests: UnionRequest[] = [];
  const messages: MenuSaid[] = [];
  const refreshes: number[] = [];
  const link = new UnionLink();
  let revision = 1;
  const accounts = {
    revision: 0,
    unions(request: UnionRequest): Promise<UnionAnswer> {
      requests.push(request);
      let debit = 0;
      if (request.action) {
        assert.ok(request.nonce);
        assert.equal(request.revision, revision++);
        debit = act(state, 'one', request.action);
      }
      const positions: UnionAnswer['positions'] = {};
      if (request.position) positions.one = request.position;
      return Promise.resolve({
        view: view(state, 'one'),
        refused: null,
        revision,
        positions,
        ...(debit ? { crew: '{}' } : {}),
      });
    },
  };
  link.connect(
    accounts,
    (said) => messages.push(said),
    (slot) => refreshes.push(slot),
  );
  link.take([], 1, 0);
  await Promise.resolve();
  assert.equal(link.tag('Arden'), 'LAKE');
  link.open('vendor');
  let now = 10;
  for (const action of [
    { type: 'purchase', item: 'outfit' },
    { type: 'equip', item: 'outfit' },
    { type: 'purchase', item: 'insignia' },
    { type: 'equip', item: 'insignia' },
    { type: 'pledge', credits: 6000 },
    { type: 'frigate' },
    { type: 'board' },
  ] as const) {
    link.take([{ kind: 'union', action }], 1, now++);
    await Promise.resolve();
  }
  assert.deepEqual(coatFor('Arden'), mark);
  assert.deepEqual(hullFor(), mark);
  // Each equipment change and the pledge debit refresh the portable crew once.
  assert.deepEqual(refreshes, [1, 1, 1]);
  assert.equal(link.active, false);
  assert.equal(link.current()?.me.aboard, 'LAKE');
  const here = { x: 2, z: 3, yaw: 1 };
  const gaze = { yaw: -1, pitch: 0.4, seat: 0 };
  link.stand(here, gaze);
  assert.deepEqual(link.returning('one', 'LAKE'), { ...here, ...gaze });
  assert.equal(link.returning('other', 'LAKE'), undefined);
  assert.equal(link.returning('one', 'ROSE'), undefined);
  link.take([], 1, 500);
  assert.equal(requests.at(-1)?.position, undefined);
  link.take([], 1, 1500);
  await Promise.resolve();
  assert.deepEqual(link.positions().one, here);
  const count = requests.length;
  link.take([], 1, 3000);
  assert.equal(requests.length, count);
  assert.ok(messages.some((message) => message.kind === 'union' && message.done === 'equip'));
  link.take([], null, 3001);
  assert.equal(link.returning('one', 'LAKE'), undefined);
  assert.equal(link.current(), undefined);
  assert.equal(coatFor(), undefined);
  assert.equal(link.tag('Arden'), '');
});
test('an old slot response cannot update a new account, the page or a world actor', async () => {
  const state = fixture();
  let resolve!: (answer: UnionAnswer) => void;
  const pending = new Promise<UnionAnswer>((done) => {
    resolve = done;
  });
  const accounts = { revision: 1, unions: () => pending };
  const link = new UnionLink();
  link.connect(
    accounts,
    () => {},
    () => assert.fail('unexpected debit'),
  );
  link.take([], 1, 0);
  accounts.revision++;
  link.take([], null, 10);
  resolve({
    view: view(state, 'one'),
    revision: 2,
    refused: null,
    crew: '{}',
    positions: { one: { x: 2, z: 3, yaw: 1 } },
  });
  await Promise.resolve();
  assert.equal(link.current(), undefined);
  assert.deepEqual(link.positions(), {});
  assert.equal(link.tag('Arden'), '');
});

test('transfers discard the old pose, and a failed exit releases local controls without a stale reboarding', async () => {
  const state = fixture();
  act(state, 'one', { type: 'pledge', credits: 6000 });
  act(state, 'one', { type: 'frigate' });
  act(state, 'one', { type: 'board' });
  const link = new UnionLink();
  const messages: MenuSaid[] = [];
  const requests: UnionRequest[] = [];
  let exits = 0;
  let tag = 'LAKE';
  const accounts = {
    revision: 1,
    unions(request: UnionRequest): Promise<UnionAnswer> {
      requests.push(structuredClone(request));
      if (request.action?.type === 'visit') tag = 'WAVE';
      if (request.action?.type === 'exit') {
        if (++exits === 1) return Promise.reject(Error('Connection interrupted.'));
        if (exits === 3) tag = '';
      }
      const result = view(state, 'one');
      result.me.aboard = tag;
      return Promise.resolve({
        view: result,
        revision: exits >= 2 ? 4 : 3,
        refused: exits === 2 ? 'Register changed' : null,
        positions: tag === 'LAKE' ? { one: { x: 1, z: 0, yaw: 3 } } : {},
      });
    },
  };
  link.connect(
    accounts,
    (message) => messages.push(message),
    () => {},
  );
  link.take([], 1, 0);
  await Promise.resolve();
  assert.deepEqual(link.returning('one', 'LAKE'), { x: 1, z: 0, yaw: 3, pitch: 0.03 });
  link.stand({ x: 4, z: 3, yaw: 1 });
  link.open('social');
  link.take([{ kind: 'union', action: { type: 'visit', tag: 'WAVE' } }], 1, 1100);
  await Promise.resolve();
  assert.equal(requests.at(-1)?.position, undefined);
  assert.equal(link.current()?.me.aboard, 'WAVE');
  assert.equal(link.returning('one', 'WAVE'), undefined);
  link.take([], 1, 2450);
  await Promise.resolve();
  assert.equal(requests.length, 2);
  link.open('social');
  link.stand({ x: 0, z: 9, yaw: 3 });
  link.take([{ kind: 'union', action: { type: 'exit' } }], 1, 2800);
  await Promise.resolve();
  assert.equal(link.current()?.me.aboard, undefined);
  assert.equal(link.active, false);
  assert.deepEqual(link.positions(), {});
  assert.ok(messages.some((message) => message.kind === 'news' && message.text.includes('offline')));
  assert.deepEqual(link.take([], 1, 3000), [{ kind: 'resume' }]);
  link.take([], 1, 6900);
  await Promise.resolve();
  assert.equal(link.current(), undefined);
  link.take([], 1, 15000);
  await Promise.resolve();
  assert.equal(link.current()?.me.aboard, '');
  assert.equal(requests.at(-1)?.revision, 4);
  const sent = requests.slice(2);
  assert.equal(sent.length, 3);
  assert.equal(new Set(sent.map((request) => request.nonce)).size, 1);
  assert.ok(sent.every((request) => request.action?.type === 'exit' && !request.position));
});

test('an open wardrobe receives Starfarer roster changes even at an unchanged Union revision', async () => {
  const state = fixture();
  const link = new UnionLink();
  const shown: string[] = [];
  let name = 'Lena';
  const accounts = {
    revision: 0,
    unions(): Promise<UnionAnswer> {
      return Promise.resolve({
        revision: 1,
        view: view(state, 'one'),
        positions: {},
        refused: null,
        starfarers: [{ serial: 2, name }],
      });
    },
  };
  link.connect(
    accounts,
    (message) => {
      if (message.kind === 'union' && message.place && message.starfarers?.length)
        shown.push(message.starfarers[0]!.name);
    },
    () => {},
  );
  link.take([], 1, 0);
  await Promise.resolve();
  link.open('vendor');
  link.take([], 1, 10);
  await Promise.resolve();
  name = 'Finn';
  link.take([], 1, 4200);
  await Promise.resolve();
  assert.deepEqual(shown, ['Lena', 'Finn']);
});

test('looking around the cabin never sends a preview as a purchase or a shared edit', async () => {
  const state = fixture();
  act(state, 'one', { type: 'pledge', credits: 6000 });
  act(state, 'one', { type: 'frigate' });
  act(state, 'one', { type: 'board' });
  const received: UnionRequest[] = [];
  const link = new UnionLink();
  link.connect(
    {
      revision: 0,
      unions(request: UnionRequest) {
        received.push(request);
        return Promise.resolve({ view: view(state, 'one'), revision: 1, refused: null, positions: {} });
      },
    },
    () => {},
    () => {},
  );
  link.take([], 1, 5000);
  await Promise.resolve();
  link.open('layout');
  const draft = { kind: 'bench' as const, id: 0, x: -3, z: -4, turn: 3 };
  link.take([{ kind: 'union', action: 'preview', draft }], 1, 5001);
  assert.deepEqual(link.draft, draft);
  await Promise.resolve();
  link.take([{ kind: 'union', action: 'preview' }], 1, 5002);
  assert.equal(link.draft, undefined);
  link.take([{ kind: 'union', action: 'preview', draft }], 1, 5003);
  link.close();
  assert.equal(link.draft, undefined);
  assert.ok(received.every((request) => !request.action && !Object.hasOwn(request, 'draft')));
  assert.deepEqual(state.unions.LAKE!.ship!.props, []);
});

test('one slot supplies background Writ and equipment updates, fresh mirror pixels, and no stale wardrobe on switch', async () => {
  const state = fixture();
  const messages: MenuSaid[] = [];
  const link = new UnionLink();
  const uniforms: (typeof mark)[] = [];
  const pilot = state.members['one']!;
  link.uniform = (sigil) => {
    uniforms.push(sigil);
    return { width: 48, height: 64 } as ImageData;
  };
  let revision = 1;
  link.connect(
    {
      revision: 0,
      unions(request: UnionRequest) {
        if (request.action) {
          act(state, pilot.id, request.action);
          revision++;
        }
        return Promise.resolve({ view: view(state, pilot.id), revision, refused: null, positions: {} });
      },
    },
    (said) => messages.push(said),
    () => {},
  );
  const last = () => {
    const latest = messages.at(-1);
    assert.ok(latest?.kind === 'union');
    return latest;
  };
  link.take([], 2, 0);
  await Promise.resolve();
  assert.deepEqual(last().record, {
    slot: 2,
    tag: 'LAKE',
    foundry: 'Dorset',
    writs: 100,
    owned: false,
    equipped: false,
    outfit: false,
    sigil: mark,
  });
  assert.equal(last().view, undefined);
  link.open('vendor');
  assert.equal(last().uniform?.height, 64);
  link.take([{ kind: 'union', action: { type: 'purchase', item: 'insignia' } }], 2, 10);
  await Promise.resolve();
  assert.equal(last().record?.owned, true);
  assert.equal(last().record?.writs, 76);
  assert.equal(last().uniform, undefined);
  link.take(
    [
      { kind: 'union', action: 'close' },
      { kind: 'union', action: 'equipment' },
    ],
    2,
    20,
  );
  assert.equal(last().place, 'equipment');
  await Promise.resolve();
  link.take([{ kind: 'union', action: { type: 'equip', item: 'insignia' } }], 2, 30);
  await Promise.resolve();
  assert.equal(last().record?.equipped, true);
  assert.deepEqual(uniforms, [mark, mark]);
  link.take([], null, 40);
  assert.equal(last().record, null);
});

test('a purchase keeps its confirmation revision through a failed in-flight read and station reopen', async () => {
  const state = fixture();
  const messages: MenuSaid[] = [];
  let fail!: (error: Error) => void;
  const wait = new Promise<UnionAnswer>((_resolve, reject) => {
    fail = reject;
  });
  const link = new UnionLink();
  let reads = 0;
  const orders: UnionRequest[] = [];
  link.connect(
    {
      revision: 0,
      unions(request: UnionRequest) {
        if (request.action) orders.push(request);
        else if (++reads === 2) return wait;
        return Promise.resolve({ view: view(state, 'one'), revision: 4, refused: null, positions: {} });
      },
    },
    (said) => messages.push(said),
    () => {},
  );
  link.take([], 1, 0);
  await Promise.resolve();
  link.open('vendor');
  link.take([], 1, 1);
  const buy = { kind: 'union', action: { type: 'purchase', item: 'outfit' }, revision: 4 } as const;
  link.take([buy, { kind: 'union', action: 'close' }, { kind: 'union', action: 'equipment' }], 1, 2);
  const latest = messages.at(-1);
  assert.ok(latest?.kind === 'union' && latest.pending);
  fail(Error('Read failed'));
  await Promise.resolve();
  assert.equal(messages.at(-1), latest);
  link.take([buy], 1, 3);
  await Promise.resolve();
  assert.equal(orders.length, 1);
  assert.equal(orders[0]?.revision, 4);
  link.take([], null, 4);
});

test('Duplicate callsigns use the passenger handle on deck and matching tags in Court and orbit', () => {
  const data = view(fixture(), 'one');
  const pilot = data.people[0]!;
  pilot.aboard = pilot.tag;
  pilot.equipped = ['insignia', 'outfit'];
  data.people.push({ ...pilot, id: 'two', tag: 'ROSE', equipped: [] });
  try {
    updateUniforms(data);
    assert.equal(hullFor(pilot.name), undefined);
    assert.equal(coatFor(pilot.name), undefined);
    assert.deepEqual(hullFor(pilot.name, pilot.tag), mark);
    assert.deepEqual(coatFor(pilot.name, pilot.tag), mark);
    assert.equal(coatFor(pilot.name, 'ROSE'), undefined);
    data.people.push({ ...pilot, id: 'three', equipped: [] });
    updateUniforms(data);
    assert.equal(coatFor(pilot.name, pilot.tag), undefined);
    assert.deepEqual(passengerCoat(pilot.id), mark);
    assert.equal(passengerCoat('three'), undefined);
  } finally {
    updateUniforms();
  }
  assert.equal(passengerCoat(pilot.id), undefined);
});

test('A settled debrief announces only new Writs once, even when spending during a return', async () => {
  const state = fixture();
  const news: string[] = [];
  const link = new UnionLink();
  let revision = 0;
  const accounts = {
    revision: 0,
    unions() {
      return Promise.resolve({ view: view(state, 'one'), revision, refused: null, positions: {} });
    },
  };
  link.connect(
    accounts,
    (said) => {
      if (said.kind === 'news') news.push(said.text);
    },
    () => {},
  );
  async function read(slot: number) {
    link.returned();
    link.take([], slot, revision + 1);
    await Promise.resolve();
  }
  await read(1);
  assert.deepEqual(news, []);
  const result = { key: 'launch', members: ['one'], won: true, hard: true, planet: 'raum' };
  assert.ok(report(state, result));
  act(state, 'one', { type: 'purchase', item: 'insignia' });
  revision++;
  await read(1);
  assert.deepEqual(news, ['Union tasks complete · +9 Writs']);
  assert.equal(link.current()?.me.writs, 85);
  assert.equal(report(state, result), false);
  await read(1);
  report(state, { ...result, key: 'second' });
  report(state, { ...result, key: 'third' });
  revision++;
  await read(2);
  await read(2);
  assert.equal(news.length, 1);
  link.take([], null, 9000);
});

test('A passive read refreshes an issued kit once for an officer’s new sigil and once on removal', async () => {
  const state = fixture();
  const pilot = register(state, { id: 'two', name: 'Cato', foundry: 'Crimson', credits: 0, ai: false });
  pilot.earned = pilot.writs = 100;
  act(state, 'one', { type: 'invite', id: pilot.id });
  act(state, pilot.id, { type: 'accept', tag: 'LAKE' });
  act(state, pilot.id, { type: 'purchase', item: 'starfarer' });
  act(state, pilot.id, { type: 'equip', item: 'starfarer' });
  const refreshes: number[] = [];
  const link = new UnionLink();
  let revision = 1;
  link.connect(
    {
      revision: 0,
      unions(request) {
        assert.equal(request.action, undefined);
        return Promise.resolve({ view: view(state, pilot.id), positions: {}, revision, refused: null });
      },
    },
    () => {},
    (slot) => refreshes.push(slot),
  );
  let now = 0;
  async function poll(slot = 2) {
    link.take([], slot, now);
    now += 31000;
    await Promise.resolve();
  }
  await poll();
  assert.equal(refreshes.length, 0);
  act(state, 'one', { type: 'sigil', sigil: { ...mark, metal: 2 } });
  revision++;
  await poll();
  await poll();
  assert.deepEqual(refreshes, [2]);
  act(state, 'one', { type: 'pledge', credits: 1 });
  revision++;
  await poll();
  assert.deepEqual(refreshes, [2]);
  act(state, 'one', { type: 'remove', id: pilot.id });
  revision++;
  await poll();
  await poll();
  assert.deepEqual(refreshes, [2, 2]);
  link.take([], null, now);
});
