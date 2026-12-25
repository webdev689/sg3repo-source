import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { reels } from '../../platform/introStage.ts';
import { BRIDGE_MOUTH, BRIDGE_Z } from '../../platform/vessel.ts';
import { basis, project } from '../render/geometry.ts';

// The cast's own walk is the rig's. Its picture is not needed.
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === '../crew/atlas.ts'
      ? {
          url: 'data:text/javascript,export const rig={timing:{walk:{frames:12,ms:80,travelPx:36}}}',
          shortCircuit: true,
        }
      : next(specifier, context),
});
const { aboard, fromSpace, marksLit, vesselCamera, vesselCast, vesselFade } = await import('./vesselFilm.ts');
const { KNOWN, MARKS, SALUTE, WALKS } = await import('./vesselClock.ts');

const films = ['boarding', 'foundries', 'meeting'] as const;
const frames = (film: string) => [...Array(Math.round(reels[film]! * 30)).keys()].map((frame) => frame / 30);
const roles = (film: string, u: number) => vesselCast(film, u, undefined, false);

test('each form opens on the picture the film before it ends on, and an older file sees none of them', () => {
  assert.deepEqual(aboard('create', 9, true), { film: 'boarding', u: reels['boarding'] });
  assert.deepEqual(aboard('history', 9, true), { film: 'boarding', u: reels['boarding'] });
  assert.deepEqual(aboard('pledge', 9, true), { film: 'foundries', u: reels['foundries'] });
  assert.deepEqual(aboard('meeting', 2, false), { film: 'meeting', u: 2 });
  assert.equal(aboard('create', 9, false), undefined);
  for (const step of ['commission', 'orbit', 'chase']) assert.equal(aboard(step, 1, true), undefined);
});

test('the vessel is seen from space first, and the cut to its deck is through black', () => {
  for (const film of films) {
    const cut = frames(film).find((u) => !fromSpace(film, u))!;
    if (film === 'meeting') assert.equal(cut, 0);
    else assert.ok(cut > 4 && vesselFade(film, cut) > 0.95, film);
    assert.equal(vesselFade(film, 0), 1);
    assert.ok(vesselFade(film, reels[film]!) === 0, 'the form opens in the light');
  }
});

test('on the deck the camera stands in the round of the bridge or its aisle, over the table, with someone in sight', () => {
  for (const film of films)
    for (const u of frames(film)) {
      if (fromSpace(film, u)) continue;
      for (const steady of [false, true]) {
        const eye = vesselCamera(film, u, steady),
          lens = basis(eye);
        const inside = eye.z > BRIDGE_MOUTH ? Math.abs(eye.x) < 1.35 : Math.hypot(eye.x, eye.z - BRIDGE_Z) < 5.55;
        assert.ok(inside && eye.y > 1.25 && eye.y < 3.9, `${film} at ${u} from ${eye.x} ${eye.y} ${eye.z}`);
        const seen = roles(film, u).filter(({ x, z }) => {
          const chest = project(eye, lens, x, 1.35, z);
          return chest.depth > 0.04 && chest.x > 20 && chest.x < 748;
        });
        // The camera comes down from under the roof as the film first shows the deck.
        if (film !== 'boarding' || u > 19) assert.ok(seen.length, `${film} at ${u}, steady ${steady}`);
        for (const { x, z } of seen) {
          if (film === 'boarding' && u < 19) continue;
          const head = project(eye, lens, x, 1.85, z);
          assert.ok(head.y > 23, `${film} at ${u}: a head at ${head.y} is behind the bar`);
        }
      }
    }
});

test('reduced motion holds each shot still, and the film never jumps but at a cut', () => {
  for (const film of films) {
    const held = new Set(frames(film).map((u) => JSON.stringify(vesselCamera(film, u, true))));
    let cuts = 0;
    for (const u of frames(film)) {
      const [a, b] = [vesselCamera(film, u, false), vesselCamera(film, u + 1 / 30, false)];
      if (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > 0.12) cuts++;
    }
    assert.equal(held.size, cuts + 1, film);
  }
});

test('the commander is a shape in the dark until the light finds them, and nobody jumps across the deck', () => {
  for (const film of films)
    for (const u of frames(film)) {
      const [now, next] = [roles(film, u), roles(film, u + 1 / 30)];
      for (const i of [0, 1] as const)
        assert.ok(Math.hypot(next[i].x - now[i].x, next[i].z - now[i].z) * 30 < 1.6, `${film} at ${u}`);
      const { shade = 0 } = now[0];
      if (film === 'boarding') assert.ok(u <= KNOWN ? shade === 1 : shade < 1, `${u}`);
      else assert.equal(shade, 0);
    }
  const [commander, recruit] = roles('boarding', reels['boarding']!);
  assert.deepEqual([commander.shade, commander.clip, recruit.clip], [0, 'idle', 'idle']);
  assert.deepEqual([commander.x, recruit.x], [1.16, -1.16]);
  assert.equal(roles('boarding', WALKS.recruit + 0.5)[1].clip, 'walk');
  assert.equal(roles('boarding', WALKS.commander + 0.5)[0].clip, 'walk');
  // The player turns the commander as they choose their look.
  assert.equal(typeof vesselCast('boarding', 42, undefined, true)[0].faces, 'object');
});

test('only whoever has the line talks, and the recruit answers the salute', () => {
  const said = { who: 'You', t: 0.4, open: true };
  const [commander, recruit] = vesselCast('foundries', 10, said, false);
  assert.deepEqual([commander.clip, commander.speaking], ['idle', false]);
  assert.deepEqual([recruit.clip, recruit.speaking, recruit.t], ['talk', true, 0.4]);
  const clips = (u: number) => roles('meeting', u).map(({ clip }) => clip);
  assert.deepEqual(clips(SALUTE.at - 0.1), ['idle', 'idle']);
  assert.deepEqual(clips(SALUTE.at + 0.1), ['salute', 'idle']);
  assert.deepEqual(clips(SALUTE.at + 0.5), ['salute', 'salute']);
});

test('each Foundry’s mark is brightest as it is named, and all four stand for the choice', () => {
  assert.deepEqual(marksLit(MARKS.up), [0, 0, 0, 0]);
  const brightest = (u: number) => marksLit(u).indexOf(Math.max(...marksLit(u)));
  assert.deepEqual([11, 15, 16.8, 21].map(brightest), [3, 0, 1, 2]);
  assert.deepEqual(marksLit(reels['foundries']!), [1, 1, 1, 1]);
});
