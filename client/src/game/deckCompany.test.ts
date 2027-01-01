import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ByteBuffer } from 'flatbuffers';
import { ToRoom, Walk } from '../../../generated/messages/ts/to_room.ts';
import { act, createRegistry, register, view } from '../../../shared/union/registry.ts';
import type { Sigil } from '../../../shared/union/types.ts';
import { updateUniforms } from '../platform/unionWear.ts';
import type { Registry } from '../mission/keel/keel.ts';
import { founderGlyph } from '../../../shared/crew/marketBanners.ts';
import { HandClock } from '../../../shared/rooms/clockForTests.ts';
import { CLOSES } from '../../../shared/rooms/closes.ts';
import { settled } from '../../../shared/rooms/hostForTests.ts';
import type { Profile } from '../mission/run.ts';
import type { Dial, Heard } from '../net/channels.ts';
import { people, welcome } from '../net/roomForTests.ts';
import type { Ties } from '../net/socialLink.ts';
import type { Paused } from '../platform/messages.ts';

// The crew's art makes a canvas as it is read; nothing here is painted on one.
globalThis.OffscreenCanvas = class {
  readonly getContext = () => ({ createImageData: () => ({ data: [] }) });
} as unknown as typeof OffscreenCanvas;
const { Keel, vesselSigil } = await import('../mission/keel/keel.ts');
const { ShipPainter } = await import('./shipPainter.ts');
const { DeckCompany, LANDING, inSight, seenAt } = await import('./deckCompany.ts');

const PROFILE = { alias: 'Wren', pledge: 'Dorset', intro: { commander: true, vessel: 'Iron Vow', livery: 1 } };
const LOOK = { face: 1, skin: 0, hair: 2, beard: 0, color: 3, headset: 1, outfit: 4 };
const mine = { ...PROFILE, look: LOOK } as unknown as Profile;
const HERON = { name: 'Night Heron', livery: 3, modules: 6, hangar: 5, interior: 26, pledge: 'Jovian' };

/** Ada, in the Company `leader` leads, on the deck over a room the test speaks for. */
function deck(leader: string | null) {
  const [clock, dials] = [new HandClock(), [] as { heard: Heard; left: boolean }[]];
  const walks: Walk[] = [];
  const dial: Dial = (heard) => {
    const channel = { heard, left: false };
    dials.push(channel);
    const send = (bytes: Uint8Array) => {
      const walk = new Walk();
      ToRoom.getRootAsToRoom(new ByteBuffer(bytes)).body(walk);
      walks.push(walk);
    };
    return Promise.resolve({ send, close: () => void (channel.left = true) });
  };
  const reads = { count: 0 };
  const social = { ties: null as Ties | null, read: () => void (reads.count += 1) };
  const led = (name: string | null) =>
    (social.ties = {
      username: 'Ada',
      company: name === null ? null : { leader: name, members: [] },
    } as unknown as Ties);
  led(leader);
  const company = new DeckCompany(dial, clock, social);
  const drawn = async (place: { x: number; z: number; yaw: number } | null = { ...LANDING, yaw: 0 }) => {
    clock.advance(17);
    company.frame(place, mine, false);
    await settled();
  };
  const boards = async (vessel?: typeof HERON) => {
    await drawn();
    const { heard } = dials.at(-1)!;
    heard.message(welcome(3));
    heard.message(people(0, [{ player: 7, name: 'Harrow', account: 'Ben', x: 1 }], vessel));
    await drawn();
  };
  return { company, dials, drawn, boards, led, reads, clock, walks };
}

test('a commander in no Company joins no one, and flies their own', async () => {
  const { company, dials, drawn } = deck(null);
  await drawn();
  assert.deepEqual([dials.length, company.fly(mine), company.arrival()], [0, mine, null]);
  assert.deepEqual([company.flies, company.below(mine)], ['', mine]);
});

test('one aboard their leader’s vessel flies its name, colours and Foundry, and is told whose it is once', async () => {
  const { company, boards, drawn } = deck('Ben');
  await boards(HERON);
  const { alias, pledge, intro } = company.fly(mine) as unknown as typeof PROFILE;
  assert.deepEqual([alias, pledge, company.guest], ['Wren', 'Jovian', true]);
  assert.deepEqual(intro, { commander: true, vessel: 'Night Heron', livery: 3, modules: 6, hangar: 5, interior: 26 });
  assert.equal(company.over({ vesselName: 'Iron Vow' } as Paused).vesselName, 'Night Heron');
  const { place, location, game } = company.roster(mine)!;
  assert.deepEqual([place, location, game.map(({ name }) => name)], ['orbit', 'Night Heron', ['Wren', 'Harrow']]);
  assert.equal(company.arrival(), 'Aboard Ben’s vessel, Night Heron.');
  assert.equal(company.arrival(), null);
  await drawn();
  assert.equal(company.arrival(), null);
});

test('Company deck storage and Pause send the same busy badge, and Social follows live insignia', async () => {
  const { company, dials, boards, clock, walks } = deck('Ben');
  await boards(HERON);
  const { heard } = dials[0]!;
  const ben = { player: 7, name: 'Harrow', account: 'Ben', x: 1, level: 30 };
  const pose = { ...LANDING, yaw: 0 };
  for (const [still, busy] of [
    [false, true],
    [true, true],
    [false, false],
  ] as const) {
    clock.advance(101);
    const [glyph, title] = busy ? ([founderGlyph, 12] as const) : ([0, 0] as const);
    company.glyph = glyph;
    company.frame(pose, { look: LOOK, title }, still, busy);
    const walk = walks.at(-1)!;
    assert.deepEqual([walk.busy(), walk.glyph(), walk.title()], [busy, glyph, title]);
    heard.message(people(clock.now(), [{ ...ben, busy, title, glyph }], HERON));
    const peer = company.roster(mine)!.game[1]!;
    assert.deepEqual(
      [peer.id, peer.level, !!peer.busy, peer.glyph, peer.title],
      ['@Ben', 30, busy, glyph, busy ? 'Pathfinder' : undefined],
    );
  }
});

test('with others round the planet, the menu lists them after those aboard, and names the planet', async () => {
  const { company, boards, drawn } = deck('Ben');
  assert.equal(company.aboardOf, null, 'not on the deck yet');
  await boards(HERON);
  assert.equal(company.aboardOf, 'Ben');
  const around = [{ id: '@Cal', name: 'Rook', level: 1, vessel: 'Red Wake', online: true }];
  const { location, game } = company.roster({ ...mine, planet: 'Raum' }, around)!;
  assert.deepEqual([location, game.map(({ name }) => name)], ['Raum', ['Wren', 'Harrow', 'Rook']]);
  await drawn(null);
  assert.equal(company.aboardOf, null);
});

test('one who leaves the Company on the deck is listed aboard their own vessel alone', async () => {
  const { company, boards, drawn, led } = deck('Ben');
  await boards(HERON);
  led(null);
  await drawn();
  const { location, game } = company.roster(mine)!;
  assert.deepEqual([location, game.map(({ name }) => name)], ['Iron Vow', ['Wren']]);
  await drawn(null);
  assert.equal(company.roster(mine), null, 'off the deck it says nothing');
});

test('the leader’s own stays theirs, as does a member’s while the leader has none', async () => {
  for (const [leader, vessel] of [
    ['Ada', HERON],
    ['Ben', undefined],
  ] as const) {
    const { company, boards } = deck(leader);
    await boards(vessel);
    assert.deepEqual([company.fly(mine), company.guest], [mine, false]);
    assert.deepEqual(
      company.roster(mine)!.game.map(({ name }) => name),
      ['Wren', 'Harrow'],
    );
  }
});

test('leaving the deck or the Company leaves the room, and another leader’s is joined anew', async () => {
  const { company, dials, boards, drawn, led } = deck('Ben');
  await boards(HERON);
  await drawn(null);
  assert.deepEqual([dials.length, dials[0]!.left, company.fly(mine)], [1, true, mine]);
  // They go down to a mission: the vessel over it is still the leader's.
  const { pledge, intro } = company.below(mine);
  assert.deepEqual([company.flies, pledge, intro?.vessel], ['Ben', 'Jovian', 'Night Heron']);
  await boards(HERON);
  assert.equal(dials.length, 2);
  led('Cal');
  await drawn();
  assert.deepEqual([dials.length, dials[1]!.left, company.fly(mine)], [3, true, mine]);
  led(null);
  await drawn();
  assert.deepEqual([dials.length, dials[2]!.left], [3, true]);
});

test('one the room lets go hears at once whether they are still in the Company', async () => {
  const { dials, boards, drawn, reads } = deck('Ben');
  await boards(HERON);
  assert.equal(reads.count, 0);
  dials[0]!.heard.closed(CLOSES.elsewhere.code, CLOSES.elsewhere.reason);
  for (let frame = 0; frame < 5; frame += 1) await drawn();
  assert.deepEqual([reads.count, dials.length], [1, 1]);
});

test('a name shows across the bridge’s table and through its doorway, and not through a wall', () => {
  const head = (x: number, z: number) => ({ x, y: 1.6, z });
  assert.ok(inSight(head(0, -6.15), head(0.5, -16)), 'across the table');
  assert.ok(inSight(head(2, -9), head(-3, -13)), 'on the bridge');
  assert.ok(inSight(head(0.4, -3.6), head(-1.2, -8.2)), 'from the passage');
  assert.ok(inSight(head(-1.2, -8.2), head(0.4, -3.6)), 'and into it');
  assert.equal(inSight(head(0, -3), head(3.6, -8.5)), false, 'round the doorway');
  assert.equal(inSight(head(4, -9), head(0, 2)), false, 'nor from beside it');
});

test('those who board together stand apart and in view of each other, and where they are once they walk off', () => {
  const landed = [0, 1, 2, 3].map((number) => seenAt({ ...LANDING, yaw: 0 }, number));
  for (const [index, one] of landed.entries()) {
    const [aside, ahead] = [Math.abs(one.x - LANDING.x), LANDING.z - one.z];
    assert.ok(ahead > 1.5 && aside / ahead < 1, `${index} is in view`);
    const round = Math.hypot(one.x, one.z + 11.8);
    assert.ok(round > 1.91 && round < 5.48, `${index} is on the bridge’s floor`);
    for (const other of landed.slice(index + 1)) assert.ok(Math.hypot(one.x - other.x, one.z - other.z) > 1);
  }
  assert.deepEqual(seenAt({ x: 0.5, z: 3, yaw: 1 }, 2), { x: 0.5, z: 3, yaw: 1 });
});

const ownMark = { base: 0, mark: 1, tint: 2 };
const hostMark = { base: 4, mark: 10, tint: 3, metal: 1 };
function charters() {
  const state = createRegistry(2);
  for (const [id, name, tag, sigil] of [
    ['one', 'Wren', 'LAKE', ownMark],
    ['two', 'Harrow', 'WAVE', hostMark],
  ] as const) {
    const pilot = register(state, { id, name, credits: 9000, foundry: 'Dorset', ai: false });
    pilot.writs = pilot.earned = 50;
    act(state, id, { type: 'apply' });
    act(state, id, { type: 'found', name: tag + ' Union', tag, sigil });
    act(state, id, { type: 'purchase', item: 'insignia' });
    act(state, id, { type: 'equip', item: 'insignia' });
  }
  // The local slot remains unambiguous even when two aliases are identical.
  register(state, { id: 'third', name: 'Wren', credits: 0, foundry: 'Dorset', ai: false });
  updateUniforms(view(state, 'one'));
  return state;
}

test('The leader’s marked hull retains the visitor’s own identity on deck and over a mission', async (context) => {
  const state = charters();
  context.after(() => updateUniforms());
  const { company, dials, boards, drawn, led } = deck('Ben');
  assert.deepEqual(vesselSigil(mine), ownMark);
  await boards(HERON);
  assert.equal(company.fly(mine).unionSigil, null);
  assert.equal(vesselSigil(company.fly(mine)), undefined);
  const { heard } = dials[0]!;
  heard.message(
    people(
      1,
      [
        { player: 4, name: 'Wren [LAKE]', account: 'Cal', x: -1 },
        { player: 7, name: 'Harrow [WAVE]', account: 'Ben', x: 1 },
      ],
      HERON,
    ),
  );
  await drawn();
  const host = company.fly(mine);
  assert.equal(host.alias, 'Wren');
  assert.equal(host.intro?.vessel, 'Night Heron');
  assert.deepEqual(vesselSigil(host), hostMark);
  heard.message(people(2, [{ player: 4, name: 'Wren [LAKE]', account: 'Cal', x: -1 }], HERON));
  await drawn();
  assert.deepEqual(vesselSigil(company.fly(mine)), hostMark, 'the leader went down to the mission first');
  await drawn(null);
  assert.deepEqual(vesselSigil(company.below(mine)), hostMark);
  act(state, 'two', { type: 'equip', item: 'insignia' });
  updateUniforms(view(state, 'one'));
  assert.equal(company.below(mine).unionSigil, null);
  led('Cal');
  await drawn();
  assert.deepEqual(vesselSigil(company.fly(mine)), ownMark);
});

test('Steady inspection redraws once for a new Union mark or its removal, never for an unchanged poll', (context) => {
  const state = charters();
  context.after(() => updateUniforms());
  const seen: (Sigil | null | undefined)[] = [];
  context.mock.method(Keel, 'inspect', (_camera: unknown, _target: GPUTexture, profile: Registry) => {
    seen.push(profile.unionSigil);
  });
  const canvas = {
    getContext: () => ({ configure() {}, getCurrentTexture: () => ({}) }),
  } as unknown as OffscreenCanvas;
  const preview = new ShipPainter({} as GPUDevice, 'rgba8unorm');
  const shown = { part: 'ship' as const, vessel: 'Iron Vow', livery: 1, interior: 0, modules: 0 };
  const draw = () => preview.draw({ canvas, width: 512, height: 256 }, shown, mine, 100, true);
  draw();
  updateUniforms(view(state, 'one'));
  draw();
  const newMark = { ...ownMark, frame: 3 };
  act(state, 'one', { type: 'sigil', sigil: newMark });
  updateUniforms(view(state, 'one'));
  draw();
  act(state, 'one', { type: 'equip', item: 'insignia' });
  updateUniforms(view(state, 'one'));
  draw();
  draw();
  assert.deepEqual(seen, [ownMark, newMark, null]);
});
