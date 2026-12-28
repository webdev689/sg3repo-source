// Sparse half-metre squares shared by footprints, wheel tracks and burns. Count them independently so an old
// footprint leaving the history cannot restore grass beside a more recent fire.
const sector = (n: number) => Math.floor(n / 64);
const key = (i: number, j: number) => i + j * 65536;
const burn = 65536;
const square = (x: number, z: number) => (x & 127) + ((z & 127) << 7);
const state = (n: number) => (n >= burn ? 2 : n ? 1 : 0);
let revision = 0;

class Patch {
  readonly contact = new Map<number, number>();
  private readonly roots = new Set<number>();
  private changed = true;
  private next = 0;
  key = '';

  change(cell: number, by: number) {
    const before = this.contact.get(cell) ?? 0;
    const after = before + by;
    if (after) this.contact.set(cell, after);
    else this.contact.delete(cell);
    if (state(before) !== state(after) && this.roots.has(cell)) this.changed = true;
  }

  /** The visible square already asks where each plant grows. Keep that answer so tracks through a gap are free. */
  at(x: number, z: number) {
    const cell = square(Math.floor(2 * x), Math.floor(2 * z));
    this.roots.add(cell);
    return state(this.contact.get(cell) ?? 0);
  }

  /** Many consecutive prints can touch the same clump. Rebuild its 64 m batch at most once a second. */
  advance(t: number) {
    if (this.changed && t >= this.next) {
      this.next = t + 1;
      this.changed = false;
      this.key = '/pressed' + ++revision;
    }
    return this;
  }
}

export class PressedCover {
  private readonly patches = new Map<number, Patch>();
  reset() {
    this.patches.clear();
  }
  patch(x: number, z: number, time: number) {
    return this.patches.get(key(sector(x), sector(z)))?.advance(time);
  }
  press(x: number, z: number, radius: number, burnt: boolean, add: boolean) {
    const change = (burnt ? burn : 1) * (add ? 1 : -1);
    for (let j = Math.floor((z - radius) * 2); j <= (z + radius) * 2; j++)
      for (let i = Math.floor((x - radius) * 2); i <= (x + radius) * 2; i++) {
        if ((i * 0.5 + 0.25 - x) ** 2 + (j * 0.5 + 0.25 - z) ** 2 > radius * radius) continue;
        const id = key(i >> 7, j >> 7);
        let row = this.patches.get(id);
        if (!row) this.patches.set(id, (row = new Patch()));
        row.change(square(i, j), change);
        if (!row.contact.size) this.patches.delete(id);
      }
  }
}
