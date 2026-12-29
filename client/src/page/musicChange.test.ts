import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changeTo, type Dying, type Now } from './musicChange.ts';
import { BAR, BEAT } from './scoreTables.ts';

const now = (diff: Partial<Now>): Now => ({
  ...{ from: 'signal', epoch: 10, sounding: true, dying: null, earliest: 17.43, begin: 17.43 },
  ...{ repairing: false, silent: false, planet: false, ...diff },
});
const whole = (value: number) => assert.ok(Math.abs(value - Math.round(value)) < 1e-6, `${value} is whole`);

test('a fight comes in on the next beat, on its home chord, and swells while the quiet dies away', () => {
  for (const [from, to] of [
    ['signal', 'hunt'],
    ['quarantine', 'hunt'],
    ['sky', 'siege'],
  ] as const) {
    const change = changeTo(to, now({ from }));
    whole((change.t - 10) / BEAT);
    assert.ok(change.t >= 17.43 && change.t < 17.43 + BEAT);
    whole(change.phase / (8 * BAR));
    assert.ok(Math.abs(change.t - change.epoch - change.phase) < 1e-9);
    assert.deepEqual([change.fade, change.rise], [BAR, BAR]);
    assert.ok(!change.rejoin);
  }
  // Out of a silent room there is no beat to wait for.
  const bare = changeTo('hunt', now({ from: 'ossuary', sounding: false }));
  assert.equal(bare.t, 17.43);
  assert.equal(bare.rise, BAR, 'and it still takes a bar to reach full level');
});

test('fights take turns between the two halves of their piece', () => {
  assert.equal(changeTo('hunt', now({ earliest: 12 })).phase, 0);
  assert.equal(changeTo('hunt', now({ earliest: 31 })).phase, 8 * BAR);
});

test('the bridge comes straight in after a composed planet but follows an album or film on its beat', () => {
  for (const from of ['planet.calm', 'planet.near', 'planet.fight', 'planet.last']) {
    const land = now({ from, sounding: false });
    const change = changeTo('vessel', land);
    assert.deepEqual([change.t, change.epoch, change.phase], [land.earliest, land.earliest, 0]);
    const album = changeTo('vessel', { ...land, sounding: true });
    assert.ok(album.t > land.earliest && album.t < land.earliest + BEAT);
    whole((album.t - 10) / BEAT);
  }
  for (const from of ['elegy', 'terms']) {
    const film = changeTo('vessel', now({ from }));
    whole((film.t - 10) / 0.8);
  }
});

test('a fight plays its bar out, and dies away over the next under whatever quiet follows', () => {
  for (const to of ['signal', 'pumps', 'quarantine', 'ossuary', 'triage']) {
    const change = changeTo(to, now({ from: 'hunt' }));
    whole((change.t - 10) / BAR);
    assert.ok(change.t >= 17.43 && change.t < 17.43 + BAR, to);
    assert.equal(change.phase, 0);
    assert.ok(change.fade >= BAR, to);
  }
  const after = changeTo('release', now({ from: 'bulwark' }));
  assert.equal(after.fade, BAR, 'the boss’s theme rings out too');
  assert.ok(after.t < 17.43 + BEAT, 'and what follows it still comes on the beat');
});

test('a fight that starts again before its music has gone goes on in step with it', () => {
  const dying = { cue: 'hunt', epoch: 3, gone: 20 } as Dying;
  const change = changeTo('hunt', now({ dying }));
  assert.deepEqual([change.t, change.epoch], [17.43, 3]);
  assert.ok(Math.abs(change.phase - 14.43) < 1e-9);
  assert.equal(change.rejoin, true);
  assert.equal(change.rise, change.fade);
  const late = changeTo('hunt', now({ dying, earliest: 19.9 }));
  assert.ok(Math.abs(late.rise - (BAR - 0.1)) < 1e-9, 'the quiet has almost taken over');
  assert.ok(!changeTo('siege', now({ from: 'sky', dying })).rejoin, 'another fight has its own clock');
  assert.notEqual(changeTo('hunt', now({ dying: { ...dying, gone: 15 } })).epoch, 3);
});

test("one place's music follows another's as before, and a film's keeps to its first frame", () => {
  assert.equal(changeTo('wreck', now({ from: 'survey', begin: 17.4 })).epoch, 17.4);
  assert.equal(changeTo('axis', now({ from: 'tank' })).fade, 1.4);
  assert.equal(changeTo('signal', now({ from: 'triage', sounding: false })).fade, 1.05);
});
