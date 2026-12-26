// Dorset's colours, in the renderer's order of stuffs. The violets are the eight on Dorset's painted rifles, dark to
// light; steel, plate and polymer are blue, their lights cool. There is no bronze and no brass.
const row = (s) => s.split(' ').map((h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)));
const NONE = '000000 000000 000000 000000 000000 000000 000000 000000',
  VIOLET = '1e1a31 281f40 342c52 493b65 675284 8f76ab b39bc9 e6dbf0';
// A sight's clear glass, drawn thin over what is behind it, and the ember of its dot.
// How solid each step of the glass is, of 255.
const CLEAR = [190, 140, 90, 56, 22, 33, 44, 67, 90, 110, 130, 152, 175, 200, 225, 225];
const GLASS = '07060c 0b0a14 51456f 62548a 7d6cab a08ed0 cdbff0 ffffff',
  EMBER = '2a0d0a 5a1710 94251a c8361f ea4c28 ff7443 ffb48c fff0e2';
const FINISHES = {
  Steel: [
    '05060b 0e131d 1a2231 2a3546 435064 68768a a0a9b4 e0e4ec',
    '06080e 111827 1d283b 2c3a51 43546d 677a91 9fabb7 e2e7ef',
    NONE,
    VIOLET,
    '050609 0c0f16 151a23 212935 333d4b 4e5a69 7c8893 bfc4c4',
    GLASS,
    EMBER,
    NONE,
    NONE,
    '6b5c3a 9c8a5c c9b684 e6d7a8 f6ebc6 fff7de fffcee ffffff',
  ].map(row),
};

const STEEL = FINISHES.Steel;
// A picture's tones run in half steps: sixteen to a stuff, each odd one midway between two of its eight.
const halves = (r) =>
  Array.from({ length: 16 }, (_, i) =>
    i % 2 && i < 15 ? r[i >> 1].map((v, c) => Math.round((v + r[(i >> 1) + 1][c]) / 2)) : r[i >> 1],
  );
if (typeof module !== 'undefined') module.exports = { FINISHES, CLEAR, STEEL, halves };
