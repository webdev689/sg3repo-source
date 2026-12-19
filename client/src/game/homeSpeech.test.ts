import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Person } from '../gpu/raumData.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import { CourtSpeech } from './homeSpeech.ts';

const player = { x: 0, z: 0, yaw: 0 };
const stop = { kind: 'blurb', line: null, offset: 0 };

function resident(name: string, x: number, action = 'talk') {
  const person: Person = {
    id: name,
    name,
    lines: ['A fresh roster from the foundry floor.', 'Next.'],
    track: [],
    role: 'Envoy',
    outfit: 0,
  };
  return { person, pose: { x, z: 0, action } };
}

function fixture() {
  const commands: ScoreCommand[] = [];
  const speech = new CourtSpeech((command) => commands.push(command));
  return { speech, commands };
}

test('the caption takes priority and advances once per line, even if the player waits for the voice to end', () => {
  const { speech, commands } = fixture();
  const crowd = [resident('Irena Kade', 3), resident('Rae Tun', 2, 'idle')];
  const { person } = crowd[1]!;
  speech.follow(crowd, player, 60);
  speech.follow(crowd, player, 60.1, person, person.lines[0]);
  speech.follow(crowd, player, 60.2, person, person.lines[0]);
  speech.follow(crowd, player, 80, person, person.lines[0]);
  speech.follow(crowd, player, 80.1, person, person.lines[1]);
  speech.follow(crowd, player, 80.2);
  speech.follow(crowd, player, 81);
  assert.equal(commands.length, 4);
  const caption = commands[1];
  assert.ok(caption?.kind === 'blurb' && caption.line);
  assert.equal(caption.line.speaker, person.name);
  assert.equal(caption.line.text, person.lines[0]);
  assert.deepEqual(commands[2], {
    kind: 'blurb',
    line: { speaker: person.name, text: 'Next.', duration: 0.55, channel: 'near' },
    offset: 0,
    gain: 0.62,
    pan: 0,
  });
  assert.deepEqual(commands[3], stop);
});

test('the nearest talking resident follows the listener without issuing tiny or duplicate moves', () => {
  const { speech, commands } = fixture();
  const crowd = [resident('Idle', 1, 'idle'), resident('Far', 10), resident('Other', -5), resident('Near', 2)];
  speech.follow(crowd, player, 57);
  const first = commands[0];
  assert.ok(first?.kind === 'blurb' && first.line);
  assert.equal(first.line.speaker, 'Near');
  assert.equal(first.line.duration, 2.15);
  assert.equal(first.gain, 0.24);
  assert.ok(first.pan! > 0);
  speech.follow(crowd, { ...player, x: 0.01 }, 57.12);
  const turned = { ...player, x: -6, yaw: Math.PI };
  speech.follow(crowd, turned, 57.2);
  speech.follow(crowd, turned, 57.4);
  const update = commands[1];
  assert.ok(update?.kind === 'blurbMove' && update.gain < first.gain && update.pan < 0);
  assert.equal(commands.length, 2);
  speech.follow(crowd, { ...player, x: -9 }, 57.6);
  speech.follow(crowd, player, 57.8);
  assert.equal(commands.length, 3);
  assert.deepEqual(commands[2], stop);
});

test('a fresh talk pose or a fresh visit can repeat a greeting, walking back into range cannot', () => {
  const { speech, commands } = fixture();
  const local = resident('Rae Tun', 10);
  speech.follow([local], player, 65);
  assert.equal(commands.length, 0);
  local.pose.x = 3;
  speech.follow([local], player, 65.1);
  speech.follow([local], player, 68);
  assert.equal(commands.length, 1);
  local.pose.action = 'walk';
  speech.follow([local], player, 69);
  local.pose.action = 'talk';
  speech.follow([local], player, 70);
  speech.stop();
  speech.stop();
  speech.follow([local], player, 57);
  assert.deepEqual(commands, [commands[0], commands[0], stop, commands[0]]);
});
