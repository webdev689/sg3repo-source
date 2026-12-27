import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G } from '../render/g.ts';
import type { Host, Run } from '../run.ts';
import { platesOf } from './plates.ts';
import { edges, REF_SCREEN } from './screen.ts';

const edge = edges(REF_SCREEN);
const view = {
  cam: { x: 0, y: 1.6, z: -60, yaw: 0, pitch: 0 },
  project: (x: number, y: number, z: number) => ({
    x: 384 + (x / -z) * 400,
    y: 216 - ((y - 1.6) / -z) * 400,
    depth: -z,
  }),
} as unknown as Pick<G, 'cam' | 'project'>;
const major = { id: 1, kind: 'soldier', rank: 'major', x: 0, z: -80, t: 1, hp: 2, full: 5, appearance: 1 } as Host;
const seenBy = (by: typeof view, ...host: Host[]) =>
  platesOf({ step: 'pad', t: 10, fx: [], cover: [], craters: [], host } as unknown as Run, by, edge);
const seen = (...host: Host[]) => seenBy(view, ...host);

test('only a Major and above shows a plate, under the sight and within sixty metres', () => {
  assert.deepEqual(
    seen(major).map(({ rank, share }) => [rank, share]),
    [['major', 0.4]],
  );
  for (const rank of ['lesser', 'minor', 'boss'] as const) assert.equal(seen({ ...major, rank }).length, 0);
  for (const change of [{ x: 6 }, { z: -121 }, { hp: 0 }, { t: -0.1 }, { appearance: 0.5 }])
    assert.equal(seen({ ...major, ...change }).length, 0);
  // A cut throws the view further than a plate is wide, and the player still looks where they did.
  const { yaw, pitch } = view.cam;
  const thrown = { ...view, cam: { ...view.cam, yaw: yaw + 0.15, pitch: pitch - 0.06, look: [yaw, pitch] } } as const;
  assert.equal(seenBy(thrown, major).length, 1);
});
