import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sitting } from './hullPictures.ts';

const near = (value: number, wanted: number) => assert.ok(Math.abs(value - wanted) < 1e-9, `${value}, not ${wanted}`);

test('a vessel is drawn from where the bridge sees it: astern, abeam or turned, its bow toward its own -x', () => {
  const [astern] = [sitting({ at: [0, 0, -60], heading: 0 })];
  near(astern.eye[0], 60);
  near(astern.eye[2], 0);
  // Off to the right and flying the same way, it shows its left side, which is +z for a bow toward -x.
  const abeam = sitting({ at: [60, 0, 0], heading: 0 });
  near(abeam.eye[0], 0);
  near(abeam.eye[2], 60);
  // Straight ahead and turned to the right, it shows its right side, which is -z.
  const turned = sitting({ at: [0, 0, -60], heading: Math.PI / 2 });
  near(turned.eye[0], 0);
  near(turned.eye[2], -60);
  // Above the bridge, it is seen from below.
  near(sitting({ at: [0, 30, -40], heading: 0 }).eye[1], -30);
});

test('one far off is drawn from no farther than a hull needs, and as large in its picture', () => {
  const [close, far] = [60, 600].map((metres) => sitting({ at: [0, 0, -metres], heading: 0 }));
  assert.equal(Math.hypot(...far!.eye), 90);
  const reach = ({ eye, hfov }: NonNullable<typeof far>) => Math.hypot(...eye) * Math.tan((hfov * Math.PI) / 360);
  near(reach(close!), reach(far!));
});
