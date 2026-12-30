// The vertices of what is kept on the GPU, each different one held once: a corner of a hill is six triangles' own, and
// a wall's is two. A battle's ground so takes half the memory, and the card works each corner out once, not each time.
import { BUFFER_USAGE } from '../../gpu/usage.ts';
import { FLOATS } from './geometry.ts';

/** Where in a kept batch's buffer the numbers of its corners lie, behind the corners themselves. */
export interface Corners {
  readonly format: GPUIndexFormat;
  readonly at: number;
}

/** The different vertices of `data`, which it packs together at its start, and for each vertex which of them it is. */
export function shared(data: Float32Array) {
  const bits = new Uint32Array(data.buffer, data.byteOffset, data.length),
    count = data.length / FLOATS,
    size = 2 ** Math.ceil(Math.log2(2 * count + 1)),
    places = new Int32Array(size),
    which = new Uint32Array(count);
  let kinds = 0;
  for (let i = 0; i < count; i++) {
    const from = i * FLOATS;
    let hash = 0;
    for (let k = 0; k < FLOATS; k++) {
      hash = Math.imul(hash ^ bits[from + k]!, 0x9e3779b1);
      hash ^= hash >>> 15;
    }
    let place = hash & (size - 1),
      kind = places[place]!;
    for (; kind; kind = places[(place = (place + 1) & (size - 1))]!) {
      const to = (kind - 1) * FLOATS;
      let k = 0;
      while (k < FLOATS && bits[to + k] === bits[from + k]) k++;
      if (k === FLOATS) break;
    }
    if (!kind) {
      const to = kinds * FLOATS;
      for (let k = 0; k < FLOATS; k++) bits[to + k] = bits[from + k]!;
      places[place] = kind = ++kinds;
    }
    which[i] = kind - 1;
  }
  return { corners: data.subarray(0, kinds * FLOATS), which: kinds > 0xffff ? which : even(which) };
}

/** Numbers under 65,536 in two bytes each, as many as a buffer's whole words take. */
function even(which: Uint32Array): Uint16Array {
  const short = new Uint16Array(which.length + (which.length & 1));
  short.set(which);
  return short;
}

/** A buffer of the different vertices of `data`, which it packs together at its start, with their numbers behind. */
export function onceEach(device: GPUDevice, data: Float32Array): { buffer: GPUBuffer; corners: Corners } {
  const { corners, which } = shared(data),
    at = corners.byteLength;
  const usage = BUFFER_USAGE.vertex | BUFFER_USAGE.index | BUFFER_USAGE.copyDestination;
  const buffer = device.createBuffer({ size: at + which.byteLength, usage });
  device.queue.writeBuffer(buffer, 0, corners);
  device.queue.writeBuffer(buffer, at, which);
  return { buffer, corners: { format: which.BYTES_PER_ELEMENT === 2 ? 'uint16' : 'uint32', at } };
}

/** Has `pass` draw from a batch's buffer. */
export function drawFrom(pass: GPURenderPassEncoder, buffer: GPUBuffer, corners: Corners | undefined): void {
  pass.setVertexBuffer(0, buffer);
  if (corners) pass.setIndexBuffer(buffer, corners.format, corners.at);
}

/** Draws `len` of a batch's vertices from its vertex `off` on, by their corners where it is kept as those. */
export function drawFaces(pass: GPURenderPassEncoder, len: number, off: number, corners: Corners | undefined): void {
  if (corners) pass.drawIndexed(len, 1, off);
  else pass.draw(len, 1, off);
}
