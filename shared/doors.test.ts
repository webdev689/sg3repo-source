import assert from 'node:assert/strict';
import { test } from 'node:test';
import { takeOut } from './doors.ts';

test('an address past 2 GiB, which WebAssembly hands over as a negative number, is read as the address it is', () => {
  const released: (readonly [number, number])[] = [];
  // Too small a memory to copy from, so only what is given back shows where the bytes were read to be.
  const memory = { buffer: new ArrayBuffer(16) } as WebAssembly.Memory;
  const exports = { memory, release: (address: number, length: number) => void released.push([address, length]) };
  const packed = BigInt.asIntN(64, (0x8000_0000n << 32n) | 5n);
  assert.throws(() => takeOut(exports, packed), RangeError);
  assert.deepEqual(released, [[0x8000_0000, 5]]);
});
