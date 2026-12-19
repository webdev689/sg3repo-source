import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Person } from '../gpu/raumData.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import { canAddress, courtResident } from './courtResidents.ts';
import { CourtSpeech } from './homeSpeech.ts';

function npc(id: string): Person {
  return {
    id,
    name: 'Sera',
    outfit: 0,
    role: 'Resident',
    lines: ['Morning.', 'Next.', 'Ask at the stall.'],
    track: [],
  };
}

test('no local, vendor or unrecognized civilian can take the interaction from an envoy, transfer or photo', () => {
  for (const [group, count] of [
    ['local', 24],
    ['vendor', 4],
  ] as const) {
    for (let i = 0; i < count; i++) {
      const resident = courtResident(npc(group + '-' + i));
      assert.equal(canAddress(resident), false);
      assert.equal(resident.lines.length, 1);
      assert.equal(resident.name, '');
      assert.equal(resident.role, '');
    }
  }
  assert.equal(canAddress({ ...npc('visitor-1'), role: 'Crimson representative' }), false);
  assert.equal(canAddress(npc('envoy-4')), false);
});

test('the four envoys keep their greetings and point at landmarks instead of named citizens', () => {
  for (const [i, landmark] of ['presses', 'pumps', 'seed trays', 'watch post'].entries()) {
    const source = npc('envoy-' + i);
    const envoy = courtResident(source);
    assert.equal(canAddress(envoy), true);
    assert.deepEqual(envoy.lines.slice(0, 2), source.lines.slice(0, 2));
    assert.ok(envoy.lines.at(-1)?.includes(landmark));
    assert.equal(source.lines.at(-1), 'Ask at the stall.');
  }
});

test('only a matched service record identifies a member of the portable squad', () => {
  const member = { ...npc('squad/123'), soldier: '123' };
  assert.ok(canAddress(member));
  assert.equal(canAddress(npc(member.id)), false);
  const wrong = { ...member, soldier: '456' };
  assert.equal(canAddress(wrong), false);
});

test('anonymous residents still trigger positional chatter with their original voice identity', () => {
  const commands: ScoreCommand[] = [];
  const speech = new CourtSpeech((event) => commands.push(event));
  const source = npc('vendor-2');
  source.lines = ['Bring me a seal.'];
  const vendor = courtResident(source);
  speech.follow([{ person: vendor, pose: { x: 2, z: 0, action: 'talk' } }], { x: 0, z: 0, yaw: 0 }, 60);
  const command = commands[0];
  assert.ok(command?.kind === 'blurb' && command.line);
  assert.equal(command.line.speaker, source.name);
  assert.equal(command.line.text, vendor.lines[0]);
  assert.notEqual(command.line.text, source.lines[0]);
  assert.equal(canAddress(vendor), false);
});
