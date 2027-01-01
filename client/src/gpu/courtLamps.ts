import { localPoint, type Lamp } from './raumData.ts';
import { clamp, scaled, type Pose, type View } from './raumPath.ts';
import { LAMPLIT } from './raumShaders.ts';

/** How many lamps the shader lights a surface with. */
const LAMPS = 16;

/** Union Avenue, between the tall walls of the streets either side: half its width, and where it leaves Arrivals. */
const AVENUE = { half: 4.8, from: 24.8 };

/** The shader's lights go to the lamps nearest in view, in the city's order where two are as near. A lamp outside the
 * widest view, 60 degrees from its middle, counts as further off, over five times as far straight behind, and so
 * leaves its place to one ahead, but not one whose light the eye stands well inside: that light falls on what is in
 * view. Dropped all at once there, it would move the cut in one step as the head turns. The last third of the way to
 * the first lamp left out fades, so that none comes on or goes off at once in view. */
export function courtLights(lights: readonly Lamp[]) {
  const lamps = lights.map(([source, radius, colour, gain, id]) => ({
    source,
    point: source,
    radius,
    id,
    distance: 0,
    radiance: scaled(colour, gain * 2.14),
  }));
  const nearby: typeof lamps = [];
  const cut = () => nearby[LAMPS]?.distance ?? LAMPLIT;
  return (params: Float32Array, poses: Map<string, Pose>, { eye, front }: View) => {
    nearby.length = 0;
    for (const lamp of lamps) {
      const point = localPoint(poses, lamp.source, lamp.id);
      if (!point) continue;
      const deltaX = point[0] - eye[0],
        deltaY = point[1] - eye[1],
        deltaZ = point[2] - eye[2];
      const length = Math.hypot(deltaX, deltaY, deltaZ);
      const facing = front[0] * deltaX + front[1] * deltaY + front[2] * deltaZ;
      const behind = Math.max(0, length / 2 - facing) * clamp(length / lamp.radius - 0.5);
      // From either of those streets its lamps are out of sight, and count as further off the further up the eye is.
      const beside = Math.abs(eye[0]) > AVENUE.half && Math.abs(point[0]) < AVENUE.half && point[2] > AVENUE.from;
      const walled = beside ? Math.max(0, eye[2] - AVENUE.from) : 0;
      const distance = length - lamp.radius + 3 * behind + 5 * walled;
      if (distance >= cut()) continue;
      lamp.point = point;
      lamp.distance = distance;
      let index = Math.min(nearby.length, LAMPS);
      while (index > 0 && distance < nearby[index - 1]!.distance) {
        nearby[index] = nearby[index - 1]!;
        index--;
      }
      nearby[index] = lamp;
    }
    const end = cut();
    const count = Math.min(nearby.length, LAMPS);
    for (let i = 0; i < count; i++) {
      const { point, radius, radiance, distance } = nearby[i]!;
      const share = clamp((end - distance) / Math.max(1, end / 3));
      const offset = 20 + i * 8;
      params.set(point, offset);
      params[offset + 3] = 1 / (radius * radius);
      params[offset + 4] = radiance[0] * share;
      params[offset + 5] = radiance[1] * share;
      params[offset + 6] = radiance[2] * share;
      params[offset + 7] = 1;
    }
    // A zero inverse radius also ends the shader loop on quiet streets.
    params.fill(0, 20 + count * 8, 20 + LAMPS * 8);
  };
}
