// The guardians' colours, dark to light. They follow the steel, ruby and bone in the Bulwark v3.3 rasterizer.
type Ramp = readonly number[];
const { max, min, round } = Math;

const rgba = (s: string) => (0xff000000 | parseInt(s.slice(4) + s.slice(2, 4) + s.slice(0, 2), 16)) >>> 0;
const ramp = (s: string) => s.split(' ').map(rgba);
export const iron = ramp('0b0a12 141421 212432 313746 465262 66747e 919c9d c4c2ac f1d5b3');
export const basalt = ramp('100d17 1d1822 302932 48404a 615455 836e5d aa9478 d0b993 fde5b3');
export const bone = ramp('1a1019 382229 563234 814b40 ae7353 cd9c6c debc89 f2d8a8 fff4d2');
export const scar = ramp('100a13 251020 440f1d 681627 93222c b33634 d2533d fa7861 ffa778');
export const red = ramp('1e0d1c 391626 621526 842131 b12434 dc3341 ff5b4c ff8c6d ffc5a3');
export const horn = ramp('0b0b15 191826 2b2632 453641 61505b 8f7576 b7a092 dbbe99 ffe5ba');
export const marrow = ramp('170918 2e111d 5a1d28 7a3235 9f5151 c06f55 de9d74 f1c495 ffd8a8');
export const bile = ramp('10161e 1b242b 293a3c 4a5751 677968 8f9f78 b5c795 daebac fffbd5');
export const frost = ramp('090f18 111f2c 143349 1a495e 1d7180 349c9d 65cfc6 a4eedc f0fff3');
export const royal = ramp('0d0918 1e142f 37234c 533365 7a4787 a161af c787d2 efa7ed ffddff');
export const gold = ramp('140e1e 2a1a28 513233 774139 995a3e c18446 d19e5d ecc681 fce8b1');
export const flare = ramp('330f18 6a1426 b6252e da3a26 fc6a32 ffad51 fed683 ffeaca fffbe5');

export const shade = (pal: Ramp, f: number) => pal[max(0, min(8, round(f)))]!;
