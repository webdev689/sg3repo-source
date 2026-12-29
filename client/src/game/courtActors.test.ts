import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { courtSeats, seatedAt } from '../gpu/courtAnnex.ts';
import { COURT_LIMIT } from '../gpu/courtFigures.ts';
import { lens } from '../gpu/raumPath.ts';
import { load } from '../mission/crew/atlas.ts';
import { artAt, ART } from '../platform/art.ts';

// body.ts allocates its local transfer actor at import. Only raster I/O is stubbed.
let canvases = 0;
globalThis.OffscreenCanvas = class {
  constructor() {
    canvases++;
  }
  readonly getContext = (kind: string) => {
    assert.equal(kind, '2d');
    return this;
  };
  createImageData(width: number, height: number) {
    return { data: new Uint8ClampedArray(width * height * 4) };
  }
  putImageData() {}
  clearRect() {}
  drawImage() {}
} as unknown as typeof OffscreenCanvas;
const { peerMotion, gestureDuration, visibleCommanders, courtFacing, CourtActors, LANDINGS, landing } =
  await import('./courtActors.ts');
const view = lens([0, 1.65, 0], 0, 0, 0, 1.095);
const person = { id: 'pilot', name: 'Pilot', level: 0, x: 0, z: -8 };

test('two who land on different spots at Arrivals each see the other', () => {
  const spots = Array.from({ length: LANDINGS }, (_unused, spot) => landing(spot));
  assert.deepEqual(spots[0], { x: 0, z: 0 });
  for (const [index, { x, z }] of spots.entries()) {
    const others = spots.flatMap((other, id) => (id === index ? [] : [{ ...person, ...other, id: `lander-${id}` }]));
    assert.equal(visibleCommanders(others, '', [x, 1.65, z]).length, LANDINGS - 1, `from spot ${index}`);
  }
});

test('Dozens of nearer wall-hidden, offscreen and invalid records cannot crowd out visible commanders', () => {
  const blocked = Array.from({ length: COURT_LIMIT + 3 }, (_unused, index) => ({
    ...person,
    id: 'blocked' + index,
    z: -3,
  }));
  const side = blocked.map((peer) => ({ ...peer, id: 'off' + peer.id, x: -10 }));
  const back = blocked.map((peer) => ({ ...peer, id: 'behind' + peer.id, z: 0.6 }));
  const target = { ...person, id: 'visible', x: 7 };
  const obstacles = [{ x: 0, z: -2, w: 1.5, d: 0.3, c: 1, s: 0 }];
  const malformed = [
    { ...target, id: 'self' },
    { ...target, id: ' self' },
    { ...target, id: '\u200b' },
    { ...target, id: 'badname', name: '\u202e ' },
    { ...target, id: 'badlevel', level: NaN },
    { ...target, id: 'far', z: -60 },
    { ...target, id: 'badx', x: NaN },
    { ...target, id: 'badz', z: Infinity },
  ];
  const chosen = visibleCommanders(
    [...blocked, ...side, ...back, ...malformed, target],
    'self',
    view.eye,
    view,
    16 / 9,
    obstacles,
  );
  assert.deepEqual(chosen, [target]);
});

test('Keep the exact nearest valid roster record, with deterministic ties and a 24-cell cap', () => {
  const nearest = { ...person, z: -5, name: 'New name', level: 100, title: 'Survivor' };
  const stale = { ...person, name: 'Old name' };
  const others = Array.from({ length: COURT_LIMIT + 1 }, (_unused, index) => ({ ...person, id: 'pilot-' + index }));
  const roster = [stale, ...others, nearest];
  const choose = () => visibleCommanders(roster, 'me', view.eye, view, 16 / 9);
  const picked = choose();
  assert.equal(picked.length, COURT_LIMIT);
  assert.equal(picked[0], nearest);
  assert.equal(new Set(picked.map((peer) => peer.id)).size, COURT_LIMIT);
  roster.reverse();
  assert.deepEqual(choose(), picked);
});

test('The same lens keeps partially visible cards at the screen edge and culls the sky and rear', () => {
  const side = { ...person, x: 8.8 };
  assert.equal(visibleCommanders([side], 'me', view.eye, view, 16 / 9).length, 1);
  assert.equal(visibleCommanders([side], 'me', view.eye, view, 9 / 16).length, 1);
  assert.equal(visibleCommanders([{ ...side, x: 12 }], 'me', view.eye, view, 16 / 9).length, 0);
  assert.equal(visibleCommanders([{ ...side, x: 12 }], 'me', view.eye, view, 3).length, 1);
  const sky = lens(view.eye, 0, 1.2, 0, 1.095);
  assert.equal(visibleCommanders([person], 'me', view.eye, sky).length, 0);
  const reverse = lens(view.eye, Math.PI, 0, 0, 1.095);
  assert.equal(visibleCommanders([person], 'me', view.eye, reverse).length, 0);
});

test('Native heading follows camera and commander yaw, independent of pitch and rotation wraps', () => {
  for (let step = 0; step < 8; step++) {
    const angle = (step * Math.PI) / 4;
    assert.equal(courtFacing(Math.PI - angle, 0, -5, view.eye), step);
    assert.equal(courtFacing(Math.PI - angle + 2 * Math.PI, 0, -5, view.eye), step);
    assert.equal(courtFacing(Math.PI - angle, 0, 0, [Math.sin(angle), 1.2, Math.cos(angle)]), 0);
  }
  assert.equal(courtFacing(undefined, 0, -5, view.eye), 0);
  assert.equal(courtFacing(NaN, 0, -5, view.eye), 0);
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage)
  test('Real rig reuses its canvases through roster churn, moving poses and in-place edits', async () => {
    const original = globalThis.fetch;
    globalThis.fetch = (request) => {
      const file = request === artAt('mission/crew/rig') ? 'mission/crew/rig' : 'mission/crew/skin';
      return Promise.resolve(new Response(readFileSync(join(stage, ART[file][0]))));
    };
    try {
      await load();
    } finally {
      globalThis.fetch = original;
    }
    const cache = new CourtActors();
    assert.equal(gestureDuration('wave'), 2.1);
    assert.equal(gestureDuration('salute'), 1.44);
    const waving = { ...person, gesture: 'wave' as const, gestureAge: 0.35 };
    assert.deepEqual(peerMotion(waving, 0, view.eye), { clip: 'wave', frame: 5 });
    assert.equal(peerMotion({ ...waving, walking: true, sprint: true }, 0, view.eye).clip, 'sprint');
    assert.equal(peerMotion({ ...waving, gestureAge: 3 }, 0, view.eye).clip, 'idle');
    assert.equal(peerMotion({ ...waving, z: -22 }, 0, view.eye).clip, 'idle');
    const terrace = new CourtActors();
    for (const seat of courtSeats) {
      const visitor = { ...person, ...seat, yaw: seat.yaw + Math.PI, gesture: 'sit' as const };
      const peer = terrace.figures([visitor], 'me', 0, [seat.x, 3.8, seat.z + 4])[0]!;
      assert.deepEqual({ x: peer.x, z: peer.z }, seatedAt(seat));
      assert.equal(peer.person.yaw, seat.yaw);
      assert.equal(peer.person.x, peer.x);
      assert.equal(peer.person.z, peer.z);
    }
    const seated = terrace.figures([{ ...person, x: 21, z: -80, gesture: 'sit' }], 'me', 0, [21, 3.8, -75])[0]!;
    assert.equal(seated.y, 2.45);
    assert.equal(seated.person.y, 2.45 + 1.51);
    const stood = terrace.figures([{ ...person, x: 21, z: -80 }], 'me', 0, [21, 3.8, -75])[0]!;
    assert.equal(stood.person.y, 2.45 + 1.85);
    assert.notEqual(seated.revision, stood.revision);
    const next = { ...person, yaw: 0, walking: false, look: { face: 0, outfit: 4 } };
    const start = canvases;
    const render = (time = 0) => cache.figures([next], 'me', time, view.eye, view)[0]!;
    assert.deepEqual(cache.figures([next], 'me', NaN, view.eye, view), []);
    assert.equal(render().revision, 1);
    next.level = 100;
    next.look.face = 1;
    assert.equal(render().revision, 1);
    next.look.outfit = 1;
    assert.equal(render().revision, 2);
    next.yaw = Math.PI;
    assert.equal(render().revision, 3);
    next.walking = true;
    assert.equal(render().revision, 4);
    assert.equal(render(0.081).revision, 5);
    for (let group = 0; group < 4; group++) {
      const roster = Array.from({ length: COURT_LIMIT }, (_unused, index) => ({ ...person, id: group + '-' + index }));
      const crowd = cache.figures(roster, 'me', group, view.eye, view);
      assert.equal(new Set(crowd.map((peer) => peer.portrait)).size, COURT_LIMIT);
    }
    assert.equal(canvases - start, 2 * COURT_LIMIT);
    // A crowd that walks changes its pictures a few at a time, not all of them in one frame.
    const walkers = Array.from({ length: 15 }, (_unused, index) => ({ ...next, x: index - 7, id: `walker-${index}` }));
    const pictures = (time: number) => cache.figures(walkers, 'me', time, view.eye, view).map((peer) => peer.revision);
    let before = pictures(9);
    for (let frame = 1; frame <= 60; frame++) {
      const now = pictures(9 + frame / 60);
      const painted = now.filter((revision, index) => revision !== before[index]).length;
      assert.ok(painted <= 6, `${painted} painted in one frame`);
      before = now;
    }
  });
else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
