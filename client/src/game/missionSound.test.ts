// A whole mission in the real rules, heard: what the game tells the page to play from the landing to its end.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { missionOf } from '../mission/scene/missionHud.ts';
import { SOUNDS, soundsOn } from '../platform/soundSheet.ts';
import { flight, OPTIONS } from './deploymentForTests.ts';
import { SoundTracks } from './soundTracks.ts';
import { ThreatMusic } from './threatMusic.ts';

const MODULE = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));

/** What is heard of a mission nobody lifts a hand in, second by second, until `over` or for five minutes. */
function heard(search: string, over = 300) {
  const { mission } = flight(MODULE, search),
    said: { when: number; what: string }[] = [],
    music = new ThreatMusic();
  let [{ run }, when] = [mission.land(OPTIONS), 0];
  const beds = new Set<string>(),
    tracks = new SoundTracks((command) => {
      if (command.kind === 'fx') said.push({ when, what: command.voice });
      if (command.kind === 'held') for (const { voice } of command.sounds) beds.add(voice);
    });
  music.update(run);
  said.push({ when, what: music.scene(run.step) });
  for (let tick = 1; tick < over * 60 && !missionOf(run)!.outcome; tick++) {
    const step = mission.tick({})!;
    [run, when] = [step.run, tick / 60];
    tracks.follow(run, false, step.events);
    const cue = music.update(run);
    if (cue) said.push({ when, what: cue });
  }
  return {
    said,
    beds,
    ground: run.world!.ground,
    first: (what: string) => said.find((one) => one.what === what)?.when,
  };
}

test('a place nobody holds is heard set up, warned of, fought over and lost', () => {
  const { said, first } = heard('?operation=hold&at=rusk/gunmetal-rise&level=1');
  assert.equal(said[0]!.what, 'planet.near');
  const [warned, fight, lost] = [first('wave'), first('planet.fight'), first('mission.lost')];
  assert.ok(warned! > 30 && warned! < 60, `warned at ${warned}`);
  assert.ok(fight! > warned! && lost! > fight!, `warned ${warned}, fought ${fight}, lost ${lost}`);
  assert.equal(said.filter(({ what }) => what === 'mission.lost').length, 1);
  assert.equal(first('mission.won'), undefined);
});

test('open country is quiet, under the air its own ground has', () => {
  for (const place of ['briar/weir-gate', 'tern/cold-harbor', 'mire/reed-line', 'suture/split-arch']) {
    const { said, beds, ground } = heard(`?operation=open&at=${place}&level=1`, 20);
    assert.match(said[0]!.what, /^planet\.(calm|near)$/, place);
    assert.ok(beds.size > 1, `${place}: ${[...beds].join()}`);
    const own = new Set(soundsOn(ground));
    for (const voice of beds) assert.ok(!SOUNDS[voice]!.on || own.has(voice), `${place} has no ${voice}`);
  }
});

test('a fight for posts has its planet’s music and air, and is heard as posts are taken', () => {
  const { said, beds } = heard('?operation=conquest&at=rusk/gunmetal-rise&level=1', 180);
  for (const { what } of said.filter(({ what }) => what.startsWith('planet.')))
    assert.match(what, /^planet\.(calm|near|fight)$/);
  assert.ok(beds.has('air.lava'), [...beds].join());
  assert.ok(
    said.some(({ what }) => what === 'job.done' || what === 'wave'),
    'no post changes hands in three minutes',
  );
});
