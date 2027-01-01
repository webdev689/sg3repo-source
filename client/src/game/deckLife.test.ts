import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ScoreCommand, ToPage } from '../platform/messages.ts';
import { PageLink } from './pageLink.ts';
import { fileOf, runAt, shellAt } from './shellForTests.ts';
import { hire, newRoster, pledge } from '../../../shared/crew/recruitRoster.ts';
import { watchMembers } from '../platform/deckRoster.ts';

globalThis.OffscreenCanvas = class {
  readonly getContext = () => ({ createImageData: () => ({ data: [] }) });
} as unknown as typeof OffscreenCanvas;
const { DeckLife } = await import('./deckLife.ts');
const crew = pledge(newRoster('Iron'), 'Crimson', 0, 10, { seed: 23, points: 0, kills: 0 });
crew.credits = 100000;
for (let i = 0; i < 3; i++) hire(crew, crew.candidates[0]!, 'credits', 10);
const members = watchMembers(crew, 'Iron', 100);
const listener = { x: 0, z: 11, yaw: 0 };

test('a delayed crew reply cannot switch a slot, a commander or a crew book', () => {
  const requests: ToPage[] = [];
  const page = new PageLink((message) => requests.push(message), undefined);
  page.deckRoster('Iron', 1, true);
  page.deckRoster('Iron', 1, true);
  page.heard({ kind: 'crewWatch', request: 1, members });
  assert.equal(page.deckRoster('Iron', 1, true), members);
  assert.deepEqual(page.deckRoster('Iron', 2, true), []);
  page.heard({ kind: 'crewWatch', request: 1, members });
  assert.deepEqual(page.deckRoster('Iron', 2, true), []);
  page.deckRoster('Iron', 2, false);
  page.deckRoster(null, 2, false);
  page.heard({ kind: 'crewWatch', request: 3, members });
  assert.deepEqual(page.deckRoster(null, 2, false), []);
  assert.equal(requests.length, 4);
});

test('the recruits on both sides of the exchange each use their own voice once, and shut doors mute it', () => {
  const said: ScoreCommand[] = [];
  const life = new DeckLife({ score: (cmd) => said.push(cmd) });
  for (const t of [13, 13.1, 16.1, 17, 17.3]) life.step(members, 63, t, listener, false, t * 1000);
  const speakers = () => said.flatMap((cmd) => (cmd.kind === 'blurb' && cmd.line ? [cmd.line.speaker] : []));
  assert.deepEqual(speakers(), [members[2]!.call, members[3]!.call]);
  // The voice each has in the field, from the same service record.
  const voices = said.flatMap((cmd) => (cmd.kind === 'blurb' && cmd.line ? [cmd.line.identity] : []));
  assert.deepEqual(voices, ['soldier/' + members[2]!.seed, 'soldier/' + members[3]!.seed]);
  life.leave();
  assert.deepEqual(said.at(-1), { kind: 'blurb', line: null, offset: 0 });
  life.step(members, 63, 13, { ...listener, z: 1.8 }, false, 20000);
  life.step(members, 63, 17, listener, true, 24000);
  assert.equal(speakers().length, 2);
});

test('a door or a menu can cut a voice short without restarting the same sentence', () => {
  const said: ScoreCommand[] = [];
  const life = new DeckLife({ score: (cmd) => said.push(cmd) });
  life.step(members, 63, 13, listener, false, 0);
  life.step(members, 63, 13.1, { ...listener, z: 1 }, false, 100);
  life.step(members, 63, 13.2, listener, false, 200);
  life.step(members, 63, 17, listener, false, 4000);
  life.step(members, 63, 17.1, listener, true, 4100);
  life.step(members, 63, 17.2, listener, false, 4200);
  const lines = said.flatMap((cmd) => (cmd.kind === 'blurb' ? [cmd.line?.speaker ?? null] : []));
  assert.deepEqual(lines, [members[2]!.call, null, members[3]!.call, null]);
});

test('the sensors read off-camera crew, recovery time, a Company visitor and the commander', () => {
  const people: { x: number; z: number }[] = [];
  const life = new DeckLife({ score() {} }, { onWatch: () => people, aboard: () => [] });
  const roster = members.slice(0, 3).map((member, i) => (i === 2 ? { ...member, wait: 1000 } : member));
  const stand = { ...listener, z: 0 };
  life.step(roster, 63, 1.5, stand, false, 0);
  assert.equal(life.gaps[0], 0);
  life.step(roster, 63, 1.5, stand, false, 1001);
  assert.ok(life.gaps[0] > 1.5);
  people.push({ x: 1, z: 5 });
  life.step(roster, 63, 1.6, stand, false, 1100);
  assert.ok(life.gaps[1] > 1.5);
  life.leave();
  life.step([], 0, 0, { ...stand, z: -5 }, false, 1200);
  assert.deepEqual(life.gaps, [1.54, 1.54]);
});

test('an unrelated roster change never interrupts or replays the recruit speaking', () => {
  const said: ScoreCommand[] = [];
  const life = new DeckLife({ score: (cmd) => said.push(cmd) });
  life.step([...members, { ...members[0]!, id: 's99-5' }], 63, 13, listener, false, 0);
  life.step(members, 63, 13.1, listener, false, 100);
  life.step([], 63, 13.2, listener, false, 200);
  const lines = said.flatMap((cmd) => (cmd.kind === 'blurb' ? [cmd.line?.speaker ?? null] : []));
  assert.deepEqual(lines, [members[2]!.call, null]);
});

test('a Company visit reads the player’s own crew and yields cleanly to the next scene', () => {
  const profile = fileOf({ cleared: true, alias: 'Iron', pledge: 'Crimson' });
  const player = { ...runAt('orbit').p, ...listener };
  const { shell, score } = shellAt('orbit', { age: 13, p: player, profile });
  const life = new DeckLife({ score: (cmd) => score.push(cmd) });
  const requests: (string | null)[] = [];
  const page = {
    deckRoster(commander: string | null, slot: number, localCrew: boolean) {
      assert.equal(slot, 2);
      assert.equal(localCrew, false);
      requests.push(commander);
      return members;
    },
  };
  const host = { alias: 'Dune', pledge: 'Jovian', intro: { modules: 63 } };
  life.follow(shell, page, 2, host, false, 100);
  shell.stepped(runAt('survey', { age: 2, t: 16, profile }), []);
  assert.equal(life.follow(shell, page, 2, host, false, 116), undefined);
  assert.deepEqual(life.gaps, [0, 0]);
  assert.deepEqual(requests, ['Iron', null]);
  const lines = score.flatMap((cmd) => (cmd.kind === 'blurb' ? [cmd.line?.speaker ?? null] : []));
  assert.deepEqual(lines, [members[2]!.call, 'Iles']);
});

test('a drill, unsigned commander or mismatched cached crew cannot populate an offline deck', () => {
  const life = new DeckLife({ score() {} });
  const requested: (string | null)[] = [];
  for (const fields of [{ drill: true }, { pledge: null }, { pledge: 'Jovian' }] as const) {
    const profile = fileOf({ cleared: true, alias: 'Iron', pledge: 'Crimson', ...fields });
    const { shell } = shellAt('orbit', { profile, age: 1.5 }, false);
    const page = {
      deckRoster(commander: string | null, slot: number, localCrew: boolean) {
        assert.equal(slot, 0);
        assert.ok(localCrew);
        requested.push(commander);
        return members;
      },
    };
    life.follow(shell, page, 0, { intro: { modules: 63 } }, false, 100);
    assert.deepEqual(life.gaps, [0, 0]);
  }
  assert.deepEqual(requested, [null, null, 'Iron']);
});

test('editing a Starfarer outfit while on deck updates that watch without reassigning stations', () => {
  const life = new DeckLife({ score: () => {} });
  life.step(members, 63, 13, listener, false, 0);
  const before = life.fit;
  const uniform = { outfit: true, headgear: 2 };
  const dressed = members.map((member, i) => (i === 1 ? { ...member, uniform } : member));
  life.step(dressed, 63, 13.1, listener, false, 100);
  assert.equal(life.fit[1]?.uniform, uniform);
  assert.deepEqual(
    life.fit.map((member) => member.id),
    before.map((member) => member.id),
  );
  assert.equal(life.fit[2], before[2]);
  life.step(members, 63, 13.2, listener, false, 200);
  assert.deepEqual(life.fit, before);
});
