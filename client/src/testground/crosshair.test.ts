import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CROSSHAIR, crosshairMarks, crosshairOf, type Drawn, OPTIC, RED_DOT, sightMarks } from './crosshair.ts';
import { OVERLAY_FLOATS, packOverlay } from './overlayDraw.ts';

const INKS = {
  ink: [0.96, 0.96, 0.96],
  edge: [0, 0, 0],
  dot: [0.97, 0.29, 0.29],
  glow: [0.77, 0.15, 0.2],
  lines: [0.01, 0.01, 0.01],
  counter: [0.4, 0.9, 1],
} as const;
const MIDDLE = [480, 300] as const;

test('the rifle shows its circle while it can shoot what the crosshair is on, never raised; the blade its dot', () => {
  assert.deepEqual(crosshairOf('rifle', true, false, null), { reticle: 'circle', reload: null });
  assert.equal(crosshairOf('rifle', false, false, null), null);
  assert.equal(crosshairOf('rifle', true, true, null), null);
  assert.deepEqual(crosshairOf('rifle', true, false, 0.4), { reticle: 'circle', reload: 0.4 });
  assert.deepEqual(crosshairOf('blade', false, false, null), { reticle: 'melee', reload: null });
  assert.equal(crosshairOf('none', true, false, null), null);
});

/** The marks drawn over their dark edges, each mark after its edge. */
const own = (marks: readonly Drawn[]) => marks.filter((mark, place) => mark.colour.length === 4 && place % 2 === 1);

test('the melee dot is the dot alone; the rifle adds its circle, each over a dark edge a CSS pixel deep', () => {
  const melee = crosshairMarks({ reticle: 'melee', reload: null }, MIDDLE, INKS, 2);
  assert.equal(melee.length, 2);
  assert.deepEqual(melee[1], {
    kind: 'disc',
    at: MIDDLE,
    radius: 3,
    colour: [0.96, 0.96, 0.96, 1],
    soft: 0.5,
    clip: [0, 0, 0, 0],
  });
  assert.equal(melee[0]?.kind === 'disc' && melee[0].radius, 3 + CROSSHAIR.edge * 2);
  assert.deepEqual(melee[0]?.colour, [0, 0, 0, CROSSHAIR.edgeCover]);
  const rifle = own(crosshairMarks({ reticle: 'circle', reload: null }, MIDDLE, INKS, 2));
  const circle = rifle[1];
  assert.ok(circle?.kind === 'ring');
  assert.deepEqual([circle.radius, circle.width, circle.arc], [14, 4, [0, 1]]);
  const bloomed = own(crosshairMarks({ reticle: 'circle', reload: null }, MIDDLE, INKS, 2, 3))[1];
  assert.ok(bloomed?.kind === 'ring' && bloomed.radius === 20, 'the shots bloom the circle, not the dot');
});

test('a reload dims the ink by half and rings it from the top, its empty part faint', () => {
  const marks = own(crosshairMarks({ reticle: 'circle', reload: 0.25 }, MIDDLE, INKS, 1));
  const [filled, empty, dot] = marks;
  assert.ok(filled?.kind === 'ring' && empty?.kind === 'ring');
  assert.deepEqual([filled.radius, filled.width, filled.arc, filled.colour[3]], [14, 3, [0, 0.25], 1]);
  assert.deepEqual([empty.arc, empty.colour[3]], [[0.25, 1], CROSSHAIR.empty]);
  assert.equal(dot?.colour[3], CROSSHAIR.dimmed);
  const done = own(crosshairMarks({ reticle: 'circle', reload: 1 }, MIDDLE, INKS, 1));
  assert.equal(done.filter((mark) => mark.kind === 'ring').length, 2, 'a full ring and the circle');
});

test('the red dot sits in its frame, ringed, clipped to it; the optic draws a line each way through its lens and a mark', () => {
  const window = [470, 290, 30, 20] as const;
  const red = sightMarks({ sight: 'reddot', aim: MIDDLE, window }, INKS, 2, 3);
  assert.deepEqual(
    red.map((mark) => [mark.kind, mark.kind !== 'bar' && mark.radius, mark.colour[3], mark.clip]),
    [
      ['ring', (RED_DOT.across / 2 + RED_DOT.ring / 2) * 3, RED_DOT.ringCover, window],
      ['disc', (RED_DOT.across / 2) * 3, 1, window],
    ],
  );
  assert.deepEqual(
    red.map((mark) => mark.colour.slice(0, 3)),
    [INKS.glow, INKS.dot],
    'the ring a lower ember than the dot',
  );
  const lens = [480, 300, 60, 50] as const;
  const optic = sightMarks({ sight: 'optic', aim: [482, 301], lens }, INKS, 1);
  assert.deepEqual(
    optic.map((mark) => (mark.kind === 'bar' ? [mark.from, mark.to, mark.width] : mark.kind)),
    [[[420, 301], [540, 301], OPTIC.line], [[482, 250], [482, 350], OPTIC.line], 'disc'],
  );
  assert.ok(optic.every((mark) => mark.clip === lens));
  assert.deepEqual(sightMarks({ sight: 'iron', aim: MIDDLE }, INKS, 1), []);
  assert.deepEqual(sightMarks({ sight: 'optic', aim: MIDDLE }, INKS, 1), [], 'no lens, no reticle');
});

test('each overlay mark packs to its sixteen numbers', () => {
  const packed = packOverlay(crosshairMarks({ reticle: 'circle', reload: 0.5 }, MIDDLE, INKS, 1).slice(0, 2));
  assert.equal(packed.length, 2 * OVERLAY_FLOATS);
  assert.deepEqual(Array.from(packed.slice(OVERLAY_FLOATS, OVERLAY_FLOATS + 8)), [1, 0.5, 480, 300, 0, 0.5, 14, 3]);
});
