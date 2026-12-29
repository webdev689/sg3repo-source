import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blurbPlan } from '../../platform/blurbPlan.ts';
import { callPlan } from '../../platform/callPlan.ts';
import { timeline } from '../../platform/directions.ts';
import type { MissionState } from '../../rules/mission.ts';
import type { Performed } from '../dialogue.ts';
import { reading } from './reading.ts';
import { mouthOf } from './speech.ts';

const cue: Performed = { who: 'Venn', text: 'Hold. Just hold the line.', born: 4, end: 7 };

test('the radio fades on the approach to the ring, never the nearby crew or the next scene', () => {
  const line = (step: 'axis' | 'tank' | 'boarding', born: number, offset = 0, who = 'Venn') =>
    reading({ step, profile: {}, t: 200 + born + offset, age: born + offset } as MissionState, {
      who,
      born: 200 + born,
      end: 203 + born,
      text: 'Hold.',
    })!;
  const tank = line('tank', 6.4),
    clear = line('axis', 6.4),
    warning = line('axis', 17);
  assert.ok(tank.interference! > 0 && tank.interference! < clear.interference!);
  assert.ok(clear.interference! < warning.interference! && warning.interference! < line('axis', 38.4).interference!);
  assert.equal(line('axis', 17, 1.6).interference, warning.interference);
  assert.equal(line('axis', 21.4, 0, 'Moss').interference, undefined);
  assert.equal(line('boarding', 0).interference, undefined);
  assert.equal(reading({ step: 'axis' } as MissionState, { ...cue, who: 'Kovac', text: 'RUN!' })!.mood, 'panicked');
});

test('the actor and the portrait use the correct speaker even on identical captions', () => {
  const state = { step: 'boarding', profile: {} } as MissionState;
  const one = reading(state, cue)!;
  const two = reading(state, { ...cue, who: 'You' })!;
  assert.equal(one.room, 'cabin');
  assert.equal(one.mood, 'exhausted');
  assert.equal(two.mood, 'nervous');
  const cast = [one, two].map((line) => ({ line, grains: blurbPlan(line).grains }));
  let different = 0;
  for (let i = 0; i <= 180; i++) {
    const t = i / 60;
    const shapes = cast.map(({ line, grains }) => {
      const shape = mouthOf(line, t);
      assert.equal(shape, grains.find((g) => g.begin <= t && t < g.begin + g.length)?.vowel ?? 0);
      return shape;
    });
    if (shapes[0] !== shapes[1]) different++;
  }
  assert.ok(different > 12);
});

test('a callsign closes on the same consonants and leaves the remainder of an effect silent', () => {
  const script = '{call} *static*';
  const [name, fx] = timeline(script, 'Patch', 3);
  const actor = { speaker: 'Venn', text: 'Patch', script, duration: 3, alias: 'Patch', channel: 'radio' } as const;
  const plan = callPlan('Patch', name!.seconds);
  for (const unit of plan.units) {
    const midpoint = (plan.duration * (unit.start + unit.end)) / (2 * plan.natural);
    assert.equal(!!mouthOf(actor, midpoint), unit.id !== 'p');
  }
  assert.equal(mouthOf(actor, fx!.start + 0.02), 0);
});

test('route actual rooms, helmet and failing links while keeping silent documents off the channel', () => {
  const run = { step: 'descent', profile: {} } as MissionState;
  assert.ok(reading(run, cue)!.interference! > 0);
  assert.equal(reading({ ...run, step: 'radio' }, { ...cue, who: 'You' })!.room, 'helmet');
  const radio = { ...cue, channel: 'radio' as const, who: 'Dispatch' };
  for (const acoustics of ['duct', 'steel', 'hold', 'tunnel', 'stone', 'chamber'] as const) {
    const state = {
      ...run,
      step: 'operation',
      expedition: { acoustics, returnLine: { strength: 0.5 }, exit: { phase: 'locked' } },
    } as MissionState;
    assert.equal(reading(state, cue), null);
    const out = reading(state, radio)!;
    assert.equal(out.room, ['duct', 'steel', 'hold'].includes(acoustics) ? 'cabin' : 'cavern');
    assert.equal(out.interference, 0.275);
    const field = reading(state, {
      ...cue,
      voice: { speaker: 'Venn', identity: 'soldier/31', mood: 'injured', slot: 0, channel: 'near', take: 112 },
    })!;
    assert.equal(field.room, 'helmet');
    assert.equal(field.identity, 'soldier/31');
    assert.equal(field.mood, 'injured');
  }
});

test('directed speech and silent effects own their timing even with a legacy face track', () => {
  const line = {
    speaker: 'Venn',
    channel: 'radio',
    text: 'Copy. [Static]',
    script: 'Copy. *static*',
    duration: 2,
  } as const;
  const legacy = { ...line, beats: [[0, 2, '00000']] } as const;
  const frames = (actor: typeof line) => Array.from({ length: 120 }, (_, i) => mouthOf(actor, i / 60));
  const expected = frames(line);
  assert.ok(expected.some(Boolean));
  assert.deepEqual(frames(legacy), expected);
});

test('invalid durations cannot lend their face track to the next speaker', () => {
  const line = { speaker: 'Venn', channel: 'radio', text: 'Cover me.', duration: 2 } as const;
  const at = blurbPlan(line).grains[0]!.begin + 0.01;
  assert.ok(mouthOf(line, at));
  assert.equal(mouthOf({ ...line, duration: Number.NaN }, at), 0);
  assert.ok(mouthOf(line, at));
  assert.equal(mouthOf({ ...line, text: '...', beats: [[0, 1, '123']] }, 0.1), 0);
});
