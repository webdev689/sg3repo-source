// Local bounced light is painted in short, connected strokes in the same
// coordinates as the plates. It never extends into empty space or the hand.
module.exports = (rgba, { k: K, s: S, z: Z }, id) => {
  const w = 384;
  const paint = (x, y, hex) => {
    const i = x + w * y;
    if (!Z[i] || !S[i] || ![0, 1, 4].includes(K[i])) return;
    rgba[i * 4] = hex >> 16;
    rgba[i * 4 + 1] = (hex >> 8) & 255;
    rgba[i * 4 + 2] = hex & 255;
  };
  const line = (color, x1, y1, x2, y2) => {
    const n = Math.max(Math.abs(x1 - x2), Math.abs(y1 - y2), 1);
    for (let j = 0; j <= n; j++)
      paint(Math.round(x1 + ((x2 - x1) * j) / n), Math.round(y1 + ((y2 - y1) * j) / n), color);
  };
  // Cool occluded steel and warm edges. A single light direction is retained.
  for (let i = 0; i < Z.length; i++) {
    if (!Z[i] || !S[i] || ![0, 1, 4].includes(K[i])) continue;
    const c = 4 * i;
    if (S[i] <= 4) {
      rgba[c] = Math.max(6, rgba[c] - 3);
      rgba[c + 1] = Math.max(10, rgba[c + 1] - 1);
      rgba[c + 2] += 5;
    } else if (S[i] >= 12) {
      rgba[c] += 9;
      rgba[c + 1] += 6;
    } else if (S[i] >= 8) {
      rgba[c + 1] += 4;
      rgba[c + 2] += 6;
    }
  }
  if (id === 'claret') {
    line(0x913742, 264, 146, 269, 151);
    line(0x622433, 270, 152, 278, 152);
    line(0x602938, 271, 154, 277, 154);
    line(0x462434, 278, 154, 280, 154);
    line(0x526172, 269, 158, 269, 161);
    line(0x526172, 269, 161, 262, 172);
    line(0x818f94, 269, 161, 266, 166);
    line(0x869599, 264, 176, 275, 176);
    line(0xe2e8de, 265, 176, 268, 176);
    line(0x171f29, 270, 177, 288, 177);
    line(0xd8e4de, 251, 168, 257, 175);
    line(0x939fa2, 260, 180, 264, 184);
    line(0x95a5ae, 265, 190, 274, 190);
    line(0xe2e6d8, 268, 190, 272, 190);
    line(0x8794a0, 284, 190, 287, 190);
    line(0x92807c, 296, 199, 300, 203);
    line(0x354550, 276, 209, 282, 215);
    line(0x87989d, 247, 182, 247, 188);
    line(0xbc8a83, 234, 151, 238, 155);
    line(0xf2ecdd, 237, 149, 242, 149);
  } else if (id === 'm16') {
    line(0xa6b7cf, 241, 126, 254, 131);
    line(0xd4e3ec, 242, 126, 247, 128);
    line(0x8195af, 254, 131, 254, 141);
    line(0x8397ae, 264, 142, 264, 151);
    line(0xc7dae4, 264, 146, 264, 149);
    line(0x95a6c7, 268, 151, 275, 151);
    line(0x586a8a, 275, 151, 286, 151);
    line(0x465674, 269, 163, 276, 163);
    line(0x172337, 269, 164, 280, 164);
    line(0x625474, 232, 154, 232, 163);
    line(0x675f82, 233, 162, 236, 166);
    line(0x74688c, 233, 165, 234, 170);
    line(0x8b9eb9, 238, 168, 244, 174);
    line(0x647895, 244, 175, 258, 190);
    line(0xb9cfe1, 250, 181, 254, 186);
    line(0x657c94, 269, 188, 276, 188);
    line(0x7e96ae, 278, 188, 282, 188);
    line(0xb6c8d9, 278, 198, 284, 196);
  } else if (id === 'horizon') {
    line(0x303c83, 259, 153, 267, 158);
    line(0x25316d, 286, 154, 294, 149);
    line(0x4b5fbb, 262, 154, 266, 157);
    line(0x71819e, 255, 138, 258, 140);
    line(0x8898b9, 260, 163, 268, 163);
    line(0xd2e2ff, 263, 163, 266, 163);
    line(0x43569b, 268, 185, 279, 198);
    line(0x607dd9, 270, 188, 274, 193);
    line(0x293779, 275, 185, 282, 185);
    line(0x424e95, 282, 187, 293, 198);
    line(0x7188cb, 285, 189, 288, 193);
    line(0xafb9d1, 282, 183, 296, 183);
    line(0xdddfec, 286, 183, 289, 183);
    line(0x8ea1c1, 300, 183, 302, 183);
    line(0xb6c2e4, 264, 185, 269, 191);
    line(0x48557b, 274, 200, 288, 216);
    line(0x475799, 239, 202, 241, 212);
  } else if (id === 'furrow') {
    line(0x417c6b, 262, 136, 262, 141);
    line(0x276052, 286, 139, 288, 139);
    line(0x6ca997, 272, 168, 281, 168);
    line(0x273f3c, 276, 169, 283, 169);
    line(0x9cc2ad, 264, 177, 266, 180);
    line(0xe4f5db, 268, 174, 276, 174);
    line(0x29745d, 271, 185, 276, 206);
    line(0x399774, 271, 187, 272, 191);
    line(0x1d4a44, 300, 187, 300, 210);
    line(0x407565, 300, 192, 300, 197);
    line(0x73a694, 235, 163, 238, 167);
    line(0x417965, 228, 165, 231, 170);
    line(0xe3eee0, 228, 154, 228, 161);
    line(0xa2baac, 265, 179, 268, 182);
  }
};
