import { ART } from '../platform/art.ts';

/** A structurally complete bank with mock decoder input for tests of the page's audio contexts. */
export function sfxFixture(...names: string[]): ArrayBuffer {
  const bytes = new ArrayBuffer(ART['sfx-01/bank'][2]);
  const view = new DataView(bytes);
  const data = new Uint8Array(bytes);
  data.fill(42);
  let size = bytes.byteLength;
  for (;;) {
    const cues = Object.fromEntries(names.map((name) => [name, [0, size]]));
    const header = new TextEncoder().encode(JSON.stringify({ version: 1, cues }));
    const next = bytes.byteLength - header.length - 4;
    if (next === size) {
      view.setUint32(0, header.length, true);
      data.set(header, 4);
      return bytes;
    }
    size = next;
  }
}
