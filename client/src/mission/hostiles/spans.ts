// Cells of straight-alpha pixels kept as inked runs over one dictionary of colours, as `tools/stargrim/span_pack.py`
// writes them. Offsets index sparse spans: the same ink can occur in many cells at different locations.

/** A pixel that the cell beneath inks and this one does not. */
export const CLEAR = 0x01000000;

export class Spans {
  /** What the pack carries ahead of its cells. */
  readonly extra: Uint8Array;
  private readonly index: Uint32Array;
  private readonly refs: Uint32Array;
  private readonly colors: Uint32Array;

  constructor(bytes: ArrayBuffer, cells: number) {
    const [id, count, extra] = new Uint32Array(bytes, 0, 3);
    if (id !== 0x32524f44 || count !== cells) throw Error(`Expected ${cells} cells of Deaths v2 spans`);
    this.extra = new Uint8Array(bytes, 12, extra);
    this.index = new Uint32Array(bytes, 12 + extra!, cells + 1);
    this.refs = new Uint32Array(bytes, this.index.byteOffset + this.index.byteLength, 2 * this.index[cells]!);
    this.colors = new Uint32Array(bytes, this.refs.byteOffset + this.refs.byteLength);
  }

  /** Every pixel `cell` holds, and its colour. */
  visit(cell: number, ink: (pixel: number, colour: number) => void) {
    for (let i = 2 * this.index[cell]!, end = 2 * this.index[cell + 1]!; i < end; i += 2) {
      const span = this.refs[i]!;
      const base = this.refs[i + 1]!;
      const count = span >>> 16;
      const to = span & 65535;
      for (let j = 0; j < count; j++) ink(to + j, this.colors[base + j]!);
    }
  }

  /** Lays a cell over what `out` holds. No offscreen texture per page. */
  copy(cell: number, out: Uint32Array) {
    const { refs, colors } = this;
    // A run at a time, not through `visit`: a battle's crowd takes on hundreds of new cells a second.
    for (let i = 2 * this.index[cell]!, end = 2 * this.index[cell + 1]!; i < end; i += 2) {
      const span = refs[i]!;
      for (let to = span & 65535, from = refs[i + 1]!, last = to + (span >>> 16); to < last; to++, from++) {
        const colour = colors[from]!;
        out[to] = colour === CLEAR ? 0 : colour;
      }
    }
  }
}
