import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ConquestPass } from '../gpu/conquestPass.ts';
import { soundOf } from '../platform/soundSheet.ts';
import { Conquest } from './conquest.ts';
import { chart } from './conquestJourneyForTests.ts';
import { ChartSignals, drawSignals, siteSignal } from './conquestSignal.ts';
import type { Paint } from './conquestTypes.ts';

const room = { player: 1, commanders: [{ player: 1 }, { player: 2 }] };

function rig() {
  const { state, activate, path, navigation } = chart();
  const sent: string[] = [];
  const sounds: { voice: string; pan: number; gain?: number }[] = [];
  const feed = (state.signals = new ChartSignals(
    (cue) => sounds.push(cue),
    (target) => !!sent.push(target),
  ));
  const images: number[] = [];
  const lines: number[] = [];
  const paint = {
    line: (left: number) => lines.push(left),
    glow: () => undefined,
    image: (_id: string, left: number) => images.push(left),
  } as unknown as Paint;
  return { state, activate, path, navigation, sent, sounds, feed, paint, images, lines };
}

test('a chart ping works for a guest, never changes selection and waits for the room to draw it', () => {
  const { state, activate, path, sent, feed } = rig();
  state.guest = true;
  const previous = path();
  activate('ping');
  assert.deepEqual(sent, []);
  feed.update(1000, room, new Map(), false);
  activate('ping', 'ping');
  assert.deepEqual(sent, ['nacre']);
  assert.equal(feed.sent(state.time), false);
  assert.equal(feed.match('nacre'), undefined);
  assert.deepEqual(path(), previous);
  assert.equal(state.course, undefined);
  feed.update(1020, { ...room, commanders: [{ player: 1, beacon: 'nacre' }, { player: 2 }] }, new Map(), false);
  assert.ok(feed.sent(state.time));
  assert.ok(feed.match('nacre'));
  feed.update(3000, null, new Map(), false);
  assert.equal(feed.match('nacre'), undefined);
  assert.equal(feed.canMark, false);
});

test('a region ping is visible on its parent planet and only at its own site on the globe', () => {
  const { state, feed, paint, lines } = rig();
  feed.update(
    1000,
    { ...room, commanders: [{ player: 1 }, { player: 2, beacon: 'nacre/breakwater' }] },
    new Map(),
    false,
  );
  assert.ok(feed.match('nacre'));
  siteSignal(paint, state, 'nacre/east-pier', 24, 16);
  assert.equal(lines.length, 0);
  siteSignal(paint, state, 'nacre/breakwater', 24, 16);
  assert.equal(lines.length, 8);
  drawSignals(paint, state, state.world, 0, 0, 25);
  assert.equal(lines.length, 16);
  state.cinematic = true;
  drawSignals(paint, state, state.world, 0, 0, 25);
  siteSignal(paint, state, 'nacre/breakwater', 24, 16);
  assert.equal(lines.length, 16);
});

test('a new target plays one quiet directional score effect even offline, repeated frames stay silent', () => {
  const { sounds, feed } = rig();
  feed.update(0, null, new Map(), false);
  feed.focus('raum', 0);
  feed.focus('nacre', -0.55);
  feed.focus('nacre', 0.7);
  feed.focus('rusk', 0.36);
  feed.update(200, null, new Map(), true);
  feed.focus('tern', 0.5);
  assert.equal(sounds.length, 2);
  assert.ok(sounds[0]!.pan < 0 && sounds[1]!.pan > 0);
  assert.ok(sounds.every(({ voice, gain }) => soundOf(voice).recording && gain && gain < 1));
  feed.reset();
  feed.focus('raum', 0);
  assert.equal(sounds.length, 2);
});

test('only the occupied orbit shows contacts; approach, withdrawal and reduced motion use bridge flight state', () => {
  const { state, feed, paint, images } = rig();
  const contact = { arrived: 0.4, leaving: false };
  const ships = new Map([[0, contact]]);
  feed.update(1200, null, ships, false);
  state.time = 0;
  const render = () => drawSignals(paint, state, state.world, 0, 0, 155);
  state.at = null;
  render();
  assert.deepEqual(images, []);
  state.at = state.world;
  render();
  contact.arrived = 1;
  render();
  assert.ok(images[0]! > images[1]!);
  contact.leaving = true;
  contact.arrived = 0.4;
  render();
  assert.equal(images[0], images[2]);
  feed.update(2400, null, ships, true);
  render();
  assert.equal(images.length, 3);
});

test('the incoming bearing skips self and unknown places and resolves a region by identity', () => {
  const { state, feed, activate } = rig();
  const remote = state.data.worlds.find((world) => world.id === 'tern')!;
  const show = (beacon: string) => {
    const commanders = [
      { player: 1, beacon: 'nacre' },
      { player: 2, beacon },
    ];
    feed.update(1500, { player: 1, commanders }, new Map(), false);
    return feed.incoming(state.data);
  };
  assert.equal(show('mist'), undefined);
  assert.equal(show('tern/unknown'), undefined);
  assert.deepEqual(show('tern'), { world: remote, label: 'Ping · tern' });
  assert.deepEqual(show('tern/chain-ridge'), { world: remote, label: 'Ping · tern', site: 1 });
  const berth = state.at;
  activate('rendezvous');
  assert.deepEqual([state.world, state.site, state.level], [remote, 1, 2]);
  assert.deepEqual([state.at, state.course, state.plan], [berth, undefined, undefined]);
  feed.reset();
  assert.equal(feed.incoming(state.data), undefined);
  activate('rendezvous');
  assert.deepEqual([state.world, state.site, state.level], [remote, 1, 2]);
});

function trip() {
  const { state, activate, navigation, feed } = rig();
  const map = new Conquest(state.data, state.map, {}, {} as ConquestPass);
  Object.assign(map, { navigation });
  feed.update(
    500,
    { player: 1, commanders: [{ player: 1 }, { player: 2, beacon: 'tern/chain-ridge' }] },
    new Map(),
    false,
  );
  activate('rendezvous');
  feed.reset();
  return { map, state, activate };
}

test('a remote region remains in view on the first matching arrival, without choosing a mission', () => {
  const { map, state, activate } = trip();
  activate('position', 'up', 'warp');
  assert.equal(map.course, 'tern');
  assert.equal(state.at?.id, 'raum');
  map.open('tern');
  assert.deepEqual([state.world.id, state.level, state.site], ['tern', 3, 1]);
  assert.deepEqual([map.asked(), map.landing, map.course], [undefined, undefined, undefined]);
  map.open('tern');
  assert.equal(state.site, 0);
});

test('a declined, redirected or ordinary trip cannot apply an old ping or override the leader', () => {
  for (const action of ['declined', 'redirected', 'ordinary', 'guest', 'chosen']) {
    const { map, state, activate } = trip();
    if (action === 'ordinary') activate('planet-nacre', 'planet-tern');
    activate('warp');
    if (action === 'declined') map.open('raum');
    if (action === 'redirected') map.open('nacre');
    const ordered = action === 'guest' || action === 'chosen';
    if (ordered) map.tell(null, { at: 'tern/south-cut', locked: true });
    map.open('tern', action === 'guest');
    assert.equal(state.site, ordered ? 2 : 0, action);
    assert.equal(map.asked(), undefined);
  }
});
