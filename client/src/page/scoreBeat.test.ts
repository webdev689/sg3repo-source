import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MUSIC } from '../platform/soundSheet.ts';
import { AudioBank } from './audioBank.ts';
import { Score } from './score.ts';
import { studio } from './scoreForTests.ts';
import { BAR, BEAT } from './scoreTables.ts';

test("the vessel's own theme plays aboard, and each music that is no film's starts on a beat of the one before it", async () => {
  const { audio, context, load, voices, files } = studio();
  const score = new Score(load);
  score.unlock(audio);
  let last: number | undefined;
  let beat = BEAT;
  for (const name of ['title', 'elegy', 'vessel', 'title', 'sky', 'elegy']) {
    context.currentTime += 5.03;
    const before = voices.length;
    score.cue(name);
    await score.ready();
    const start = voices.slice(before).find((voice) => voice.loop && voice.offset === 0)!.startTime!;
    if (name === 'elegy') assert.ok(start - context.currentTime < 0.02, 'a film has its music from its first frame');
    else if (last !== undefined) {
      const passed = (start - last) / beat;
      assert.ok(Math.abs(passed - Math.round(passed)) < 1e-6, `${name}, ${passed} beats after the music before it`);
      assert.ok(start - context.currentTime <= beat + 0.012, 'never waits longer than a beat');
    }
    last = start;
    beat = MUSIC[name]?.beat ?? BEAT;
    if (name === 'elegy') assert.ok(files.includes('music/vessel'), 'fetched on the way home');
  }
  assert.equal(score.state().error, '');
});

test("the Bulwark's theme comes in on a beat of the wreck's, and its death's music on a beat of the theme", async () => {
  const { audio, context, load, voices } = studio();
  const score = new Score(load);
  score.unlock(audio);
  const play = async (name: string) => {
    context.currentTime += 3.17;
    const before = voices.length;
    score.cue(name);
    await score.ready();
    // The music is the cue's first voice from the top of its loop; the room's is the vault's, already playing.
    return voices.slice(before).find((voice) => voice.loop && voice.offset === 0)!.startTime!;
  };
  const beats = [await play('signal'), await play('bulwark'), await play('release')];
  for (const [index, start] of beats.slice(1).entries()) {
    const passed = (start - beats[index]!) / BEAT;
    assert.ok(Math.abs(passed - Math.round(passed)) < 1e-6, `${passed} beats after the music before it`);
  }
  assert.ok(beats[2]! - context.currentTime <= BEAT + 0.012, 'never waits longer than a beat');
});

test("a film's music that comes late joins its picture where it has got to, and the fight after it lands on the bar", async () => {
  const { audio, context, load, voices } = studio();
  let arrive = () => {};
  const held = new Promise<void>((resolve) => (arrive = resolve));
  const score = new Score((name) => (name === 'music/axis' ? held.then(() => load(name)) : load(name)));
  score.unlock(audio);
  const music = (file: string) => voices.filter((voice) => voice.buffer?.file === file);
  score.cue('axis');
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(music('music/axis').length, 0);
  context.currentTime += 0.4;
  arrive();
  await score.ready();
  const [axis] = music('music/axis');
  assert.ok(Math.abs(axis!.startTime! - axis!.offset! - 1.012) < 1e-6, 'its beat 0 is still the first frame');
  assert.ok(axis!.offset! > 0.39);

  score.cue('chase');
  await score.ready();
  context.currentTime += 7.31;
  score.cue('tank');
  await score.ready();
  const [chase, tank] = [music('music/chase')[0]!, music('music/tank')[0]!];
  assert.ok(tank.startTime! > context.currentTime);
  assert.equal(tank.offset, 0, 'from its own first bar');
  const bars = (tank.startTime! - chase.startTime! + chase.offset!) / (4 * BEAT);
  assert.ok(Math.abs(bars - Math.round(bars)) < 1e-6, `${bars} bars into the chase's`);
});

test('a film paused while its music loads still has it in step with the picture', async () => {
  const { audio, context, load, voices } = studio();
  let arrive = () => {};
  const held = new Promise<void>((resolve) => (arrive = resolve));
  const score = new Score((name) => (name === 'music/axis' ? held.then(() => load(name)) : load(name)));
  score.unlock(audio);
  const first = context.currentTime + 0.012;
  score.cue('axis');
  context.currentTime += 0.4;
  score.pause(true);
  score.pause(false);
  context.currentTime += 0.3;
  arrive();
  await score.ready();
  const axis = voices.find((voice) => voice.buffer?.file === 'music/axis')!;
  assert.ok(Math.abs(axis.startTime! - axis.offset! - first) < 1e-6, 'its beat 0 is the first frame');
  assert.ok(axis.offset! > 0.68);
});

test('a composed piece is let go once it neither plays nor comes next', async () => {
  const { audio, load, files } = studio();
  const score = new Score(load);
  score.unlock(audio);
  const fetched = (file: string) => files.filter((name) => name === file).length;
  const run = ['mend', 'depart', 'chase', 'tank', 'axis', 'elegy', 'vessel', 'terms', 'vessel'];
  for (const cue of run) {
    score.cue(cue);
    await score.ready();
  }
  for (const file of new Set(run)) assert.equal(fetched('music/' + file), 1, file);
  score.cue('mend');
  await score.ready();
  assert.equal(fetched('music/mend'), 2);
});

test('after the last film the album is let go but for the title, which a commander can go back to from anywhere', async () => {
  const { audio, load, files } = studio();
  const score = new Score(load);
  score.unlock(audio);
  const fetched = (file: string) => files.filter((name) => name === file).length;
  for (const cue of ['title', 'siege', 'axis', 'siege', 'vessel', 'title']) {
    score.cue(cue);
    await score.ready();
  }
  assert.deepEqual([fetched('album/siege'), fetched('album/title')], [1, 1]);
  score.cue('siege');
  await score.ready();
  assert.deepEqual([fetched('album/siege'), fetched('album/title')], [2, 1]);
});

test('skipping a film during decode cannot put the retired piece back into the bank', async () => {
  const { audio, load, files } = studio();
  let arrive = () => {};
  const held = new Promise<void>((resolve) => (arrive = resolve));
  const bank = new AudioBank(audio, (name) => (name === 'music/axis' ? held.then(() => load(name)) : load(name)));
  const first = bank.buffer('music/axis');
  bank.ahead('vessel', 'title');
  assert.ok(!files.includes('music/terms'), 'a direct visit has no pledge to fetch');
  arrive();
  await first;
  assert.equal(bank.peek('music/axis'), undefined);
  await bank.buffer('music/axis');
  assert.equal(files.filter((key) => key === 'music/axis').length, 2);
});

test('gunfire keeps the chase crossfade and the first downbeat of the Meerkat intact', async () => {
  const { audio, context, load, voices } = studio();
  const score = new Score(load);
  score.unlock(audio);
  score.guns(['gatling']);
  score.cue('depart');
  await score.ready();
  context.currentTime += 13;
  for (const name of ['chase', 'tank']) {
    score.cue(name);
    await score.ready();
    const voice = voices.find(({ buffer }) => buffer?.file === 'music/' + name)!;
    assert.ok(voice.startTime! > context.currentTime);
    score.fx('gatling');
    assert.match(voices.at(-1)!.buffer!.file, /^guns\/gatling\.fire/);
    assert.equal(voice.next!.gain.targets.length, 0, 'the opening is protected');
    context.currentTime = voice.startTime! + 2;
    score.fx('gatling');
    assert.equal(voice.next!.gain.targets.length, 2, 'a later hit still lifts the piece');
    context.currentTime += 0.1;
  }
});

test('the four Foundry instruments keep to their marks even when the deck is partway through a beat', async () => {
  const { audio, context, load, voices } = studio();
  const score = new Score(load);
  score.unlock(audio);
  score.cue('vessel');
  await score.ready();
  context.currentTime += 5.08;
  const first = context.currentTime + 0.012;
  score.cue('terms');
  await score.ready();
  const terms = voices.filter(({ buffer }) => buffer?.file === 'music/terms');
  assert.equal(terms.length, 1);
  assert.ok(Math.abs(terms[0]!.startTime! - terms[0]!.offset! - first) < 1e-6);
  context.currentTime += 30;
  score.cue('terms');
  await score.ready();
  assert.equal(voices.filter(({ buffer }) => buffer?.file === 'music/terms').length, 1);
});

test('the first burst leaves a full bar of crossfade in the wreck and on the flats', async () => {
  for (const [quiet, fight] of [
    ['signal', 'hunt'],
    ['sky', 'siege'],
  ] as const) {
    const { audio, context, load, voices } = studio();
    const score = new Score(load);
    score.guns(['gatling']);
    score.cue(quiet);
    score.unlock(audio);
    await score.ready();
    const loop = (name: string) => voices.findLast((voice) => voice.buffer?.file === 'album/' + name)!;
    const first = loop(quiet);
    context.currentTime += 8.41;
    score.cue(fight);
    await score.ready();
    const battle = loop(fight);
    const start = battle.startTime!;
    const gain = battle.next!.gain;
    const incoming = gain.ramps;
    const outgoing = first.next!.gain.ramps;
    const full = incoming.at(-1)![0];
    assert.ok(start > context.currentTime + 0.1, 'the next beat is still ahead');
    for (const t of [context.currentTime, start + 0.1, start + BAR - 0.1]) {
      context.currentTime = t;
      score.fx('gatling');
      assert.match(voices.at(-1)!.buffer!.file, /^guns\/gatling\.fire/);
      assert.deepEqual(gain.targets, [], 'a shot cannot overwrite a pending beat or an active fade');
    }
    assert.ok(incoming[0]![0] <= 0.1 * full, 'the drums enter softly');
    assert.equal(incoming.at(-1)![1], start + BAR);
    assert.equal(outgoing.at(-1)![1], start + BAR);
    const quietLevel = outgoing.at(-17)![0];
    for (const [index, [level, time]] of incoming.entries()) {
      const [before, when] = outgoing.at(index - incoming.length)!;
      assert.equal(when, time);
      assert.ok(Math.abs((before / quietLevel) ** 2 + (level / full) ** 2 - 1) < 1e-9);
    }
    context.currentTime = start + BAR + 0.2;
    score.fx('gatling');
    assert.equal(gain.targets.length, 2, 'the usual lift returns after the fade');

    context.currentTime += 6.4;
    score.fx('gatling');
    context.currentTime += 0.15;
    // Simulate the gain during a lift. Chromium can start a replacement ramp at the last
    // event instead of the next downbeat if the gain isn't explicitly held until then.
    const lifted = full * 1.12;
    const anchors: [number, number][] = [];
    Object.assign(battle.next!, { context });
    Object.assign(gain, {
      value: lifted,
      setValueAtTime: (value: number, when: number) => anchors.push([value, when]),
    });
    score.cue(quiet);
    await score.ready();
    const rest = loop(quiet);
    assert.deepEqual(anchors, [
      [lifted, context.currentTime],
      [lifted, rest.startTime!],
    ]);
    assert.equal(rest.offset, 0);
    assert.equal(rest.next!.gain.ramps.at(-1)![1], rest.startTime! + BAR);
    assert.equal(gain.ramps.at(-1)![1], rest.startTime! + BAR);
    // The fake mixer records the final zero straight away, so provide the in-flight value.
    const elapsed = fight === 'hunt' ? 1.7 : -0.1;
    context.currentTime = rest.startTime! + elapsed;
    gain.value = lifted * Math.cos((Math.PI * Math.max(0, elapsed)) / (2 * BAR));
    score.cue(fight);
    await score.ready();
    const again = loop(fight);
    assert.ok(Math.abs(again.startTime! - again.offset! - start) < 1e-9, 'same bar and beat');
    const end = gain.ramps.at(-1)![1];
    assert.deepEqual(again.next!.gain.ramps, [[full, end]], 'two in-phase copies trade gain linearly');
    assert.equal(anchors.at(-1)![1], again.startTime!, 'the old copy holds its actual level until the handoff');
    if (elapsed > 0) assert.ok(end - again.startTime! > 1.6, 'allow the quiet to subside');
    assert.equal(rest.next!.gain.ramps.at(-1)![1], end);
    assert.equal(score.state().error, '');
  }
});

test('a skirmish called off during decode leaves the original fade and loop alone', async () => {
  const { audio, context, load, voices } = studio();
  let arrive!: () => void;
  const delay = new Promise<void>((done) => (arrive = done));
  const score = new Score((name) => (name === 'album/hunt' ? delay.then(() => load(name)) : load(name)));
  score.cue('signal');
  score.unlock(audio);
  await score.ready();
  const music = voices.find((voice) => voice.buffer?.file === 'album/signal')!;
  const fade = [...music.next!.gain.ramps];
  context.currentTime += 0.14;
  score.cue('hunt');
  const pending = score.ready();
  context.currentTime += 0.25;
  score.cue('signal');
  await score.ready();
  arrive();
  await pending;
  assert.equal(score.state().current, 'signal');
  assert.equal(music.stopTime, undefined);
  assert.deepEqual(music.next!.gain.ramps, fade);
  assert.deepEqual(
    voices.filter((voice) => voice.buffer?.file.startsWith('album/')),
    [music],
  );
});
