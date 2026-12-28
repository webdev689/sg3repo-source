// Every pose of every model in a frame, drawn together: one draw for each distinct part and one upload of poses, with
// no mesh or atlas copied twice. Cached and moving scenery share it.
import { BUFFER_USAGE } from '../../gpu/usage.ts';
import type { Model, Picture } from './g.ts';
import { FLOATS, modelVisible, type modelPlanes } from './geometry.ts';

type Planes = ReturnType<typeof modelPlanes>;
interface Resident {
  readonly buffer: GPUBuffer;
  readonly poses: number[];
  drawn: number;
  revision: number | undefined;
  capacity: number;
}

/** A buffer that advances only between instances: the basis's three columns, the origin and the tint, with no padding,
 *  then what a worn vehicle's pose adds. */
const poseOf = (more: readonly GPUVertexFormat[], size: number): GPUVertexBufferLayout => ({
  arrayStride: size * 4,
  stepMode: 'instance',
  attributes: [
    ...[3, 4, 5, 6, 7].map((shaderLocation, i) => ({ shaderLocation, offset: i * 12, format: 'float32x3' as const })),
    ...more.map((format, i) => ({ shaderLocation: 8 + i, offset: 60 + i * 16, format })),
  ],
});
export const [POSE_FLOATS, WORN_FLOATS] = [15, 22];
export const POSE = poseOf([], POSE_FLOATS);
/** Its four sides' damage, then its dirt, which vehicle it is and which part. */
export const WORN_POSE = poseOf(['float32x4', 'float32x3'], WORN_FLOATS);

export function modelFleet(device: GPUDevice, floats: number) {
  const vertices = BUFFER_USAGE.vertex | BUFFER_USAGE.copyDestination;
  const resident = new Map<Model, Resident>();
  let poses = new Float32Array(0),
    poseBuffer: GPUBuffer | null = null;
  return {
    /** Draws what `batches` hold and the eye can see. `bind` readies the atlas a mesh is painted from. */
    draw(
      pass: GPURenderPassEncoder,
      pipeline: GPURenderPipeline,
      batches: Iterable<Map<Model, number[]> | undefined>,
      planes: () => Planes,
      frame: number,
      bind: (atlas: Picture) => void,
    ): void {
      let count = 0;
      let seen: Planes | undefined;
      for (const models of batches) {
        if (!models) continue;
        // A cached pose can re-enter the view when the player turns. Cull here, after the camera has been set.
        seen ??= planes();
        for (const [mesh, rows] of models) {
          let part = resident.get(mesh);
          for (let i = 0; i < rows.length; i += floats) {
            if (!modelVisible(mesh, seen, rows, i)) continue;
            if (!part || part.capacity < mesh.vertices.byteLength) {
              part?.buffer.destroy();
              const bytes = mesh.vertices.byteLength;
              // Round animated surfaces up to a power of two, so opening a fist or lifting
              // a shutter does not allocate again for a handful of newly visible facets.
              const capacity = mesh.stream ? 2 ** Math.ceil(Math.log2(bytes)) : bytes;
              const buffer = device.createBuffer({ size: capacity, usage: vertices });
              device.queue.writeBuffer(buffer, 0, mesh.vertices);
              part = { buffer, poses: [], drawn: frame, capacity, revision: mesh.stream?.revision };
              resident.set(mesh, part);
            } else if (mesh.stream && part.revision !== mesh.stream.revision) {
              device.queue.writeBuffer(part.buffer, 0, mesh.vertices);
              part.revision = mesh.stream.revision;
            }
            part.drawn = frame;
            for (let j = 0; j < floats; j++) part.poses.push(rows[i + j]!);
            count += floats;
          }
        }
      }
      if (!count) return;
      if (!poseBuffer || poses.length < count) {
        poses = new Float32Array(Math.max(poses.length * 2, count));
        poseBuffer?.destroy();
        poseBuffer = device.createBuffer({ size: poses.byteLength, usage: vertices });
      }
      pass.setPipeline(pipeline);
      pass.setVertexBuffer(1, poseBuffer);
      let cursor = 0;
      let atlas: Picture | undefined;
      for (const [mesh, part] of resident) {
        if (!part.poses.length) continue;
        const start = cursor;
        poses.set(part.poses, cursor);
        cursor += part.poses.length;
        part.poses.length = 0;
        if (atlas !== mesh.texture) {
          atlas = mesh.texture;
          bind(atlas);
        }
        pass.setVertexBuffer(0, part.buffer);
        pass.draw(mesh.vertices.length / FLOATS, (cursor - start) / floats, 0, start / floats);
      }
      device.queue.writeBuffer(poseBuffer, 0, poses, 0, count);
    },
    /** Lets go of what no frame since `oldest` has drawn. */
    prune(oldest: number): void {
      for (const [mesh, { buffer, drawn }] of resident) {
        if (drawn >= oldest) continue;
        buffer.destroy();
        resident.delete(mesh);
      }
      if (resident.size || !poseBuffer) return;
      poseBuffer.destroy();
      poseBuffer = null;
      poses = new Float32Array(0);
    },
  };
}
