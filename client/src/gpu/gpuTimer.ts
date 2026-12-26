// The GPU's own time for a frame's passes, read with timestamp queries where the device has them. Each pass asks for
// its stamps (`writes`) and the GPU writes its clock as the pass begins and ends. A frame's stamps are resolved into
// one slot of a small ring and read back once the GPU is done with them, never waited for: a frame that finds every
// slot still out is not timed.
import { BUFFER_USAGE, MAP_READ } from './usage.ts';

/** Frames whose stamps may be out being read at once, and the most passes one frame times. */
export const RING = 3;
export const MOST_PASSES = 64;

/** The stamps each pass a frame begins asks for, so the frame's GPU time is all its passes'; none while untimed. */
export type Stamps = () => GPURenderPassTimestampWrites | undefined;
export const unstamped: Stamps = () => undefined;
/** What a pass's descriptor says of its stamps, if the frame is timed. */
export const timing = (stamps: Stamps) => {
  const timestampWrites = stamps();
  return timestampWrites && { timestampWrites };
};

/** Bytes a pass's two stamps take. */
const PASS_BYTES = 16;

/** One frame's stamps: their query set, the buffer they resolve into, the one they are read back from, and how many
 *  passes wrote into it. */
interface Slot {
  readonly stamps: GPUQuerySet;
  readonly resolved: GPUBuffer;
  readonly read: GPUBuffer;
  passes: number;
}

/** Milliseconds `passes` passes took in all, from `stamps`, two a pass in nanoseconds: its beginning, then its end. A
 *  pass whose end does not follow its beginning (never written, or both rounded to the same tick) counts nothing. */
export function passesTook(stamps: BigUint64Array, passes: number): number {
  let took = 0;
  for (let pass = 0; pass < passes; pass++) {
    const [begun, ended] = [stamps[pass * 2] ?? 0n, stamps[pass * 2 + 1] ?? 0n];
    if (begun > 0n && ended > begun) took += Number(ended - begun) / 1e6;
  }
  return took;
}

export class GpuTimer {
  private readonly device: GPUDevice;
  private readonly heard: (milliseconds: number) => void;
  private readonly free: Slot[];
  /** The slot this frame's passes write into, or null while it is not timed. */
  private slot: Slot | null = null;

  /** A timer on `device`, handing `heard` each timed frame's GPU milliseconds as they come back; null where the device
   *  has no clock. */
  static forDevice(device: GPUDevice, heard: (milliseconds: number) => void): GpuTimer | null {
    return device.features.has('timestamp-query') ? new GpuTimer(device, heard) : null;
  }

  private constructor(device: GPUDevice, heard: (milliseconds: number) => void) {
    [this.device, this.heard] = [device, heard];
    const size = MOST_PASSES * PASS_BYTES;
    this.free = Array.from({ length: RING }, () => ({
      stamps: device.createQuerySet({ type: 'timestamp', count: MOST_PASSES * 2 }),
      resolved: device.createBuffer({ size, usage: BUFFER_USAGE.queryResolve | BUFFER_USAGE.copySource }),
      read: device.createBuffer({ size, usage: BUFFER_USAGE.mapRead | BUFFER_USAGE.copyDestination }),
      passes: 0,
    }));
  }

  /** Starts a frame, timed if a slot of the ring is free. */
  start(): void {
    this.slot = this.free.pop() ?? null;
  }

  /** The stamps for the next pass begun in the frame; none while the frame is not timed or has timed its most. */
  writes(): GPURenderPassTimestampWrites | undefined {
    const slot = this.slot;
    if (!slot || slot.passes >= MOST_PASSES) return undefined;
    const index = slot.passes++;
    return { querySet: slot.stamps, beginningOfPassWriteIndex: index * 2, endOfPassWriteIndex: index * 2 + 1 };
  }

  /** Ends the frame: its stamps resolved and copied aside in a command buffer after the frame's own, and read back
   *  once the GPU has done them, when the slot goes back to the ring. */
  finish(): void {
    const slot = this.slot;
    this.slot = null;
    if (!slot) return;
    const passes = slot.passes;
    if (passes === 0) {
      this.free.push(slot);
      return;
    }
    const bytes = passes * PASS_BYTES;
    const encoder = this.device.createCommandEncoder();
    encoder.resolveQuerySet(slot.stamps, 0, passes * 2, slot.resolved, 0);
    encoder.copyBufferToBuffer(slot.resolved, 0, slot.read, 0, bytes);
    this.device.queue.submit([encoder.finish()]);
    slot.read.mapAsync(MAP_READ, 0, bytes).then(
      () => {
        const stamps = new BigUint64Array(slot.read.getMappedRange(0, bytes).slice(0));
        slot.read.unmap();
        slot.passes = 0;
        this.free.push(slot);
        this.heard(passesTook(stamps, passes));
      },
      // A device lost or destroyed reads nothing more; its slot is never needed again.
      () => undefined,
    );
  }
}
