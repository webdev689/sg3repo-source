// Heavy guns carry raw material IDs through the entire shot. Preserve those
// IDs until each live indicator, illumination band and moving plate is resolved.
import type { Board, Rgb } from './ordnanceArt.ts';
import { MADE } from './ordnanceLight.ts';

// Split the broad, previously almost white plate bands into a mid-value
// enamel and a narrow cool reflection. Orange belongs to the fuel, rounds
// and warning bars. The three largest surfaces stay cold even on the rim.
const finishes: Readonly<Record<number, string>> = {
  [MADE.steel]:
    '040811 080d16 0e1520 131e2c 192739 203247 293e55 30455e 39526d 496380 597992 7394ad 93aecb adcbe0 dff0fa f1faff',
  [MADE.plate]:
    '040613 080c18 0d1322 101828 161f33 1b283f 22334e 273858 2e4465 375272 466586 56789b 7996b8 8daccc d5e6fd eff6ff',
  [MADE.rubber]:
    '040610 080a13 0b0e19 111622 161c2a 1d2534 262f40 313c4e 414e5e 516071 657382 778694 8999a8 a2aeba b6c2ce c5ced6',
  [MADE.amber]:
    '180c12 281016 421917 5b2217 7a2a14 9c3812 b64613 cb5919 e4701b ed8528 fb9b36 ffaf44 ffc568 ffd483 ffe4a1 fff2ca',
  [MADE.brass]:
    '170e13 261417 371e1a 502a1c 6b3822 844727 9a5629 b26a30 c3813b d59447 e9aa5e f6bd76 ffd48b ffdfa5 ffedc7 fff5d9',
};
export const wrist =
  '060812 0a0d16 0f121b 141721 191d27 222631 2b303a 373c46 434852 575c67 6b707b 878b93 a3a5aa c1c2c2 dfdcd9 f2f0eb';
const rgba = ([r, g, b]: Rgb) => (0xff000000 | r | (g << 8) | (b << 16)) >>> 0;

export function finishOrdnance(ramps: readonly string[], parse: (row: string) => Rgb[]) {
  const icons = new Map<number, number>();
  const ramp = ramps.map((row, i) => {
    const original = parse(row),
      ink = finishes[i];
    // Guard alternate sheets with their own material codes.
    if (!ink || !ramps[MADE.steel]?.startsWith('05060b ')) return original;
    const palette = parse(ink);
    for (let j = 0; j < original.length; j++) {
      const key = rgba(original[j]!);
      if (!icons.has(key)) icons.set(key, rgba(palette[j]!));
    }
    return palette;
  });
  return { ramp, icons };
}

// The packed exposure has only one sample per native pixel. Cut a thin
// light-facing lip on the fine grid, never expanding the silhouette.
// Neighbour agreement prevents an isolated rivet from becoming a spark.
// Work on the composed frame so a loose drum can eclipse the open well.
const ink = 0xff100905;
const nickel = 0xfffaeee0;
const silver = 0xffded0b8;
const dark = 0xff28190e;
function halfway(a: number, b: number) {
  return ((a & b) + (((a ^ b) & 0xfefefefe) >>> 1)) >>> 0;
}
export function trimOrdnance(board: Board, data: Uint8ClampedArray, stride: number, pad: number) {
  const fine = new Uint32Array(data.buffer, data.byteOffset, data.byteLength / 4);
  const { wide: w, high: h, material: m, protectedMask } = board;
  for (let y = 1; y < h; y++) {
    for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
      const key = m[i]!;
      if (key === 255) continue;
      const mat = key >> 4,
        value = key & 15;
      const hand = mat === MADE.skin && board.tone === 6;
      if (!hand && (protectedMask[i] || mat > MADE.plate)) continue;
      const j = y * 2 * stride + (x + pad) * 2;
      const top = m[i - w]!,
        left = m[i - 1]!,
        right = m[i + 1]!;
      const base = fine[j]!;
      if (hand) {
        if (top === 255) fine[j] = fine[j + 1] = ink;
        if (left === 255) fine[j] = fine[j + stride] = ink;
        if (right === 255) fine[j + 1] = fine[j + 1 + stride] = ink;
        continue;
      }
      if (value < 3 || !base) continue;
      const over = top === 255 ? 0 : top & 15;
      const side = left === 255 ? 0 : left & 15;
      // Respect Scale2x's clipped corners and the mask on the live dial.
      if (value >= 7 && value - over >= 4 && !protectedMask[i - w] && (right === key || left === key)) {
        const ledge = left === key && right === key && m[i - w - 1] === top && m[i - w + 1] === top;
        const lip = ledge && value >= 11 ? nickel : halfway(base, value >= 10 ? nickel : silver);
        if (fine[j] === base) fine[j] = lip;
        if (fine[j + 1] === base) fine[j + 1] = lip;
      } else if (value >= 7 && value - side >= 5 && !protectedMask[i - 1] && (top === key || m[i + w] === key)) {
        const lip = halfway(base, silver);
        fine[j] = lip;
        if (fine[j + stride] === base) fine[j + stride] = lip;
      }
      if (y < h - 1 && value >= 6 && left === key && right === key && (m[i + w]! & 15) <= 2 && !protectedMask[i + w]) {
        const shadow = halfway(base, dark);
        if (fine[j + stride] === base) fine[j + stride] = shadow;
        if (fine[j + stride + 1] === base) fine[j + stride + 1] = shadow;
      }
    }
  }
}
