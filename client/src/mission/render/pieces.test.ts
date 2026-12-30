import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderer } from './renderer.ts';
import { CAM, drawnFrom, picture, recordingDevice, screen } from './rendererForTests.ts';

test('what is kept is drawn only where it may show and, wider than 512 m, in pieces: the eye sees some, the sun others', async () => {
  const { device, passes, buffers } = recordingDevice();
  const g = await renderer(device, () => screen, undefined, true);
  const atmosphere = { haze: 0, zenith: 0, water: 0, visibility: 900, front: 0, moons: [] };
  const tree = picture('tree');
  // A fence north and south of the eye, a post each 100 m, and one tree of 9 m whose foot is out of the picture.
  const fence = () => {
    for (let z = -2450; z < 2500; z += 100) g.tri([0, 0, z], [1, 0, z], [0, 2, z], 0x948276);
  };
  const wood = () => g.sprite(tree, 0, -16, -29, 6, 9);
  /** The vertices of each draw of what is kept: into the sun's map, and into the frame. */
  const paint = (yaw: number) => {
    const from = passes.length;
    g.begin({ ...CAM, yaw, atmosphere: { ...atmosphere, sunKey: String(yaw) } }, true);
    g.cache('fence', fence);
    g.cache('wood', wood);
    g.end();
    return passes.slice(from).map((steps) => {
      let kept = false;
      return steps.flatMap((step) => {
        if ('depths' in step) kept = false;
        else if ('vertices' in step) kept = true;
        return 'draw' in step && kept ? [step.draw] : [];
      });
    });
  };
  const [sun, north] = paint(0) as [number[], number[]];
  assert.deepEqual(sun, [15, 15, 6], 'two of the ten squares of the fence, and the tree');
  assert.deepEqual(north, [15, 15, 15, 15, 15, 6]);
  const [, south] = paint(Math.PI) as [number[], number[]];
  assert.deepEqual(south, [15, 15, 15, 15, 15], 'the tree is behind');
  const posts = buffers.map(drawnFrom).find((data) => data.length === 50 * 3 * 8)!;
  assert.deepEqual(
    Array.from({ length: 50 }, (_, i) => posts[i * 24 + 2]),
    Array.from({ length: 50 }, (_, i) => -2450 + i * 100),
    'every post is kept, in its order',
  );
});

test("the sun's map takes what stands high by where its shadow falls, not by where it stands", async () => {
  const { device, passes } = recordingDevice();
  const g = await renderer(device, () => screen, undefined, true);
  const air = { haze: 0, zenith: 0, water: 0, visibility: 900, front: 0, moons: [], sunKey: 'day' };
  g.begin({ ...CAM, z: 0, atmosphere: air }, true);
  // The map reaches 160 m each way. At 100 m up the shadow falls 56 m east and 101 m south of what throws it.
  const mast = (x: number, z: number) => () => g.tri([x, 100, z], [x + 1, 100, z], [x, 101, z], 0x948276);
  const tower = (x: number, z: number) => () => g.box(x, 100, z, 1, 1, 1, 0x948276);
  g.cache('west', mast(-190, 0), '', 'light');
  g.cache('north', mast(0, -230), '', 'light');
  g.cache('east', tower(140, 0), '', 'light');
  g.cache('south', tower(0, 90), '', 'light');
  g.end();
  assert.deepEqual(
    passes[0]!.flatMap((step) => ('draw' in step ? [step.draw] : [])),
    [3, 3],
  );
});

test('over open country the nearest cell is drawn first and whole, and the frame after them; indoors all is as named', async () => {
  for (const field of [true, false]) {
    const { device, passes, buffers } = recordingDevice();
    const g = await renderer(device, () => screen, undefined, field);
    g.begin(CAM, field);
    const post = (z: number) => g.tri([0, 0, z], [1, 0, z], [0, 1, z], 0x948276);
    const sign = (z: number) => g.tile(picture('sign'), [0, 1, z], [1, 1, z], [1, 0, z], [0, 0, z]);
    post(-9);
    // Each cell's sign stands farther off than the next cell's post.
    for (const z of [-300, -20, -100]) g.cache(String(z), () => (post(z), sign(z - 150)));
    g.end();
    const named = [-300, -20, -100].map((z) => buffers.find(({ data, corners }) => corners && data[2] === z)!);
    const drawn = passes.at(-1)!.flatMap((step) => ('vertices' in step ? [named.indexOf(step.vertices)] : []));
    assert.deepEqual(drawn, field ? [1, 2, 0, -1] : [0, 1, 2, -1]);
  }
});
