// Hardware around a gun station. Cache the four corners, the jamb, two narrow rails and the meter block
// as separate pixel sprites. The opening between them costs no texture space and the world shows through it.
import { C, type Painter } from '../arms/painter.ts';
import {
  black,
  bolt,
  face,
  type Finish,
  finishes,
  type Frame,
  gasket,
  grille,
  lead,
  orange,
  rim,
  socket,
  sprite,
} from './vehicleOpticsMetal.ts';

/** An armored slot in the tank's glacis, the walker's swept canopy post, or a remote camera's eyecup. */
function brow(p: Painter, frame: Frame, skin: Finish) {
  const { box, bevel, line } = p;
  const { plate, low, high, trim } = skin;
  // Short bands of reflected light die away at the seal, before the centre of the glass.
  const reach = frame === 'meerkat' ? 53 : frame === 'mastiff' ? 34 : 22;
  face(p, 0, reach + 35, 0, 284, 0, 167, '#9ddfea10');
  face(p, 0, reach + 32, 0, 274, 0, 162, '#1021322b');
  face(p, 0, reach + 20, 0, 283, 0, 205, '#0517273f');
  face(p, 0, reach + 20, 82, 92, 144, 154, '#afe7dd1e');
  face(p, 0, reach + 24, 85, 87, 150, 152, '#c3f2f01c');
  if (frame === 'meerkat') {
    face(p, 0, 108, 0, 162, 0, 25, '#0d1c20a8');
    face(p, 0, 104, 0, 157, 0, 24, black);
    face(p, 0, 94, 0, 152, 0, 30, plate);
    face(p, 0, 84, 0, 141, 0, 30, low);
    face(p, 0, 72, 0, 125, 0, 31, lead);
    line(135, 17, 31, 97, high);
    line(93, 51, 40, 92, rim);
    face(p, 0, 42, 0, 288, 0, 219, black);
    face(p, 0, 37, 0, 282, 0, 215, low);
    face(p, 0, 31, 0, 265, 0, 215, plate);
    face(p, 0, 23, 0, 259, 0, 220, lead);
    box(48, 31, 162, 1, high);
    box(98, 38, 117, 2, black);
    box(116, 42, 84, 1, '#9dd9ae7f');
    for (let i = 0; i < 5; i++) {
      line(128 + i * 7, 24, 125 + i * 7, 30, black);
      line(130 + i * 7, 24, 127 + i * 7, 30, trim);
    }
    grille(p, 145, 4, 14, 10);
    face(p, 10, 35, 0, 42, 0, 11, black);
    box(98, 32, 113, 4, '#9bb7a527');
    box(110, 32, 32, 1, '#fff6da6f');
    bevel(19, -9, 76, 60, 9, black, lead);
    bevel(21, -7, 72, 55, 9, plate, low);
    bevel(36, -12, 44, 39, 3, black, plate);
    for (let i = 0; i < 5; i++) {
      box(39, i * 5, 38, 3, gasket);
      box(39, i * 5, 38, 1, high);
    }
    box(31, 32, 54, 9, lead);
    box(34, 33, 18, 3, trim);
    for (let i = 0; i < 4; i++) box(58 + 6 * i, 33, 3, 4, plate);
    bolt(p, 32, 20);
    bolt(p, 84, 20);
    bolt(p, 223, 23);
    return;
  }
  if (frame === 'mastiff') {
    // Two skins of glass meet on a slanted post. A bundled hose follows its inner edge.
    box(0, 0, 9, 128, black);
    box(1, 0, 5, 122, low);
    box(3, 0, 1, 116, high);
    face(p, 28, 149, 150, 174, 31, 55, '#74d5d811');
    line(97, 74, 39, 144, '#9ce6de60');
    face(p, 0, 158, 38, 155, 0, 23, '#10262d50');
    face(p, 0, 158, 58, 149, 0, 20, black);
    face(p, 0, 151, 60, 143, 0, 21, low);
    face(p, 0, 149, 71, 130, 0, 21, plate);
    face(p, 0, 149, 85, 126, 0, 16, lead);
    face(p, 0, 148, 96, 116, 0, 11, gasket);
    face(p, 0, 142, 106, 109, 5, 7, '#897861');
    for (let i = 0; i < 12; i++) {
      const x = 104 - i * 7,
        y = 10 + i * 10;
      line(x, y, x + 9, y + 6, black);
      line(x, y + 1, x + 7, y + 6, '#505756');
    }
    line(145, 3, 29, 145, high);
    line(139, 17, 38, 137, rim);
    line(116, 48, 73, 102, '#ffd59f');
    face(p, 0, 37, 0, 256, 0, 112, black);
    face(p, 0, 33, 0, 246, 0, 111, low);
    face(p, 0, 27, 0, 236, 0, 125, plate);
    face(p, 0, 21, 0, 216, 0, 121, gasket);
    grille(p, 136, -5, 8, 16);
    face(p, 33, 72, 81, 110, 56, 79, lead);
    face(p, 34, 69, 83, 106, 60, 78, orange);
    line(105, 34, 79, 67, '#ffbc68');
    face(p, 71, 125, 61, 76, 18, 35, '#080a0c99');
    face(p, 73, 122, 66, 72, 27, 32, '#eecfa647');
    line(71, 74, 31, 122, '#eaffff78');
    box(25, 123, 6, 9, black);
    line(89, 48, 95, 52, black);
    line(86, 52, 92, 56, black);
    bolt(p, 87, 33, 5);
    bolt(p, 65, 66, 4);
    bolt(p, 194, 10);
    return;
  }
  // Recessed protective rubber rings around the Panther's camera feed.
  for (let y = 0; y < 140; y++) {
    const opening = Math.sqrt(1 - ((140 - y) / 140) ** 2);
    const x = Math.round(13 + 183 * (1 - opening));
    box(0, y, x + 16, 1, '#193a4636');
    box(0, y, x + 10, 1, '#16323039');
    box(0, y, x + 5, 1, '#13242d69');
    box(0, y, x, 1, black);
    box(0, y, x - 3, 1, low);
    box(0, y, x - 6, 1, lead);
    if (x > 12) box(x - 10, y, 2, 1, plate);
  }
  face(p, 0, 22, 40, 262, 15, 130, black);
  face(p, 0, 18, 47, 246, 20, 132, plate);
  face(p, 0, 13, 58, 223, 38, 139, gasket);
  box(109, 10, 31, 2, trim);
  box(125, 9, 8, 1, C.ice);
  socket(p, 29, 30, 20, trim);
  bolt(p, 29, 30, 8);
  bolt(p, 157, 9, 3);
}

function jamb(p: Painter, frame: Frame, skin: Finish) {
  const { plate, low, high, trim } = skin;
  const wide = frame === 'meerkat' ? 32 : frame === 'mastiff' ? 23 : 13;
  p.box(0, 0, wide + 16, 216, '#10283117');
  p.box(0, 0, wide + 9, 216, '#0d1b2226');
  p.box(0, 0, wide + 3, 216, '#1223306e');
  p.box(0, 0, wide, 216, black);
  p.box(0, 0, wide - 3, 216, plate);
  p.box(0, 0, wide - 6, 216, low);
  p.box(0, 0, wide - 10, 216, lead);
  p.box(wide - 3, 46, 1, 83, high);
  p.box(wide - 3, 66, 1, 27, rim);
  if (frame === 'panther') {
    for (let i = 0; i < 17; i++) {
      const len = i === 8 ? 11 : i % 4 === 0 ? 7 : 3;
      p.box(2, 48 + i * 7, 5, 1, i === 8 ? trim : high);
      p.box(14, 48 + i * 7, len, 1, i === 8 ? '#96e2ceb2' : '#9db3bb70');
    }
    return;
  }
  if (frame === 'meerkat') {
    for (const y of [24, 134]) {
      p.bevel(-6, y, 30, 58, 4, black, plate);
      p.bevel(-4, y + 2, 25, 52, 3, low, gasket);
      bolt(p, 10, y + 10);
      bolt(p, 10, y + 44);
      for (let i = 0; i < 5; i++) p.box(0, y + 17 + i * 4, 16, 2, black);
    }
  } else {
    p.box(5, 0, 8, 216, black);
    p.box(6, 0, 5, 216, plate);
    p.box(7, 0, 2, 216, rim);
    for (const y of [8, 145]) {
      p.bevel(-8, y, 26, 64, 4, black, low);
      p.box(0, y + 4, 13, 2, orange);
      p.box(0, y + 56, 13, 2, orange);
      for (let i = 0; i < 11; i++) p.box(0, y + 10 + i * 4, 15, 2, lead);
      p.box(7, y + 7, 2, 47, '#d1eeeb3c');
    }
  }
}

function chin(p: Painter, frame: Frame, skin: Finish) {
  const { plate, low, high, trim } = skin;
  const tank = frame === 'meerkat';
  const mech = frame === 'mastiff';
  const h = mech ? 9 : tank ? 27 : 40,
    overhang = mech ? 105 : tank ? 86 : 70;
  face(p, h, 138, 0, 38, 0, overhang + 105, '#0918232f');
  face(p, h + 8, 140, 0, 36, 0, overhang + 86, '#bce3ea13');
  face(p, h, 122, 0, 2, 0, overhang + 48, '#141d25b5');
  face(p, h + 5, 125, 0, 1, 0, overhang + 44, black);
  face(p, h + 9, 125, 0, 0, 0, overhang + 38, plate);
  face(p, h + 14, 125, 0, 0, 0, overhang + 31, low);
  face(p, h + 25, 125, 0, 0, 0, overhang + 28, lead);
  if (mech) {
    face(p, 35, 112, 0, 20, 50, 98, black);
    face(p, 41, 104, 0, 17, 51, 89, plate);
    face(p, 44, 101, 1, 16, 52, 86, low);
    face(p, 54, 96, 12, 30, 50, 72, orange);
    bolt(p, 18, 57);
    bolt(p, 64, 91);
    for (let i = 0; i < 6; i++) p.line(31 + i * 4, 59 + i * 4, 20 + i * 4, 67 + i * 4, black);
  } else {
    p.bevel(-8, 38, 39, 60, 5, black, low);
    socket(p, 9, 61, 15, trim);
    bolt(p, 9, 61, 4);
  }
  const top = tank ? 72 : mech ? 87 : 105;
  face(p, top - 8, 143, 0, 103, 0, 300, '#0812188f');
  face(p, top, 150, 0, 109, 0, 300, black);
  face(p, top + 4, 150, 0, 107, 0, 286, plate);
  face(p, top + 9, 150, 0, 102, 0, 274, low);
  face(p, top + 12, 150, 0, 102, 0, 261, lead);
  p.box(0, top + 3, 104, 1, high);
  p.box(34, top + 3, 50, 1, rim);
  p.line(108, top + 3, 274, 148, high);
  p.line(124, top + 6, 194, top + 6 + (tank ? 29 : mech ? 24 : 17), '#a4c8c053');
  if (tank) {
    // The folded back edge of the glacis and its punched guide rail.
    face(p, top + 5, top + 34, 0, 101, 0, 161, plate);
    face(p, top + 10, top + 29, 0, 101, 0, 145, low);
    p.box(0, top + 33, 150, 1, high);
    for (let i = 0; i < 11; i++) {
      const x = i * 10 + 7;
      p.box(x, top + 15, 7, 9, black);
      p.box(x, top + 24, 7, 1, high);
    }
    p.bevel(19, top + 37, 115, 42, 5, black, low);
    grille(p, 36, top + 46, 15, 28);
    bolt(p, 26, top + 47);
    bolt(p, 122, top + 47);
    p.bevel(139, top + 43, 58, 26, 4, black, plate);
    p.box(144, top + 47, 47, 12, gasket);
    for (let i = 0; i < 7; i++) p.line(151 + i * 6, top + 48, 146 + i * 6, top + 57, i === 2 ? rim : trim);
  } else if (mech) {
    grille(p, 69, top + 16, 11, 21);
    bolt(p, 57, top + 21);
    p.bevel(-8, top + 12, 55, 53, 6, black, low);
    for (let i = 0; i < 3; i++) {
      p.box(2, top + 21 + i * 11, 37, 8, lead);
      p.box(5, top + 22 + i * 11, 27 - i * 5, 5, i ? plate : trim);
    }
    face(p, top + 21, 150, 92, 135, 145, 192, black);
    face(p, top + 25, 150, 102, 131, 149, 187, plate);
    face(p, top + 30, 150, 111, 129, 154, 181, low);
    bolt(p, 127, top + 34);
    bolt(p, 162, top + 56);
  } else {
    socket(p, 23, top + 28, 21, trim);
    bolt(p, 23, top + 28, 8);
    p.bevel(49, top + 13, 81, 35, 4, black, low);
    for (let i = 0; i < 3; i++) {
      const y = top + 20 + i * 6;
      p.box(56, y, 64, 4, black);
      p.box(56, y, 64, 1, plate);
    }
  }
}

/** The operator's right side. A knurled focus wheel on the periscope, a return hose on the walker,
 * and a lever with two guarded contacts on the twin mount. */
function controls(p: Painter, frame: Frame, skin: Finish) {
  const { bevel, box, line, circle, arc } = p;
  const { plate, low, high, trim } = skin;
  if (frame === 'meerkat') {
    face(p, 47, 123, 71, 128, 14, 174, black);
    face(p, 50, 123, 75, 125, 18, 170, plate);
    face(p, 55, 123, 77, 121, 23, 162, low);
    // A stationary graduation ring sits behind the blackened knurled drum.
    socket(p, 103, 74, 39, trim);
    circle(109, 82, 29, black);
    circle(105, 76, 29, plate);
    circle(106, 78, 26, gasket);
    for (let i = 0; i < 44; i++) {
      const a = (i * Math.PI) / 22;
      const x = Math.sin(a),
        y = Math.cos(a);
      line(105 + x * 29, 76 + y * 29, 108 + x * 23, 80 + y * 23, i % 2 === 0 ? black : low);
    }
    circle(109, 82, 23, black);
    circle(109, 82, 21, lead);
    arc(109, 82, 19, -1.45, 1.25, '#4f5a53');
    arc(109, 82, 19, -0.58, 0.32, '#88908a');
    for (let i = 0; i < 3; i++) line(110 + i, 78, 117 + i, 60, i === 0 ? trim : rim);
    bolt(p, 109, 82, 7);
    box(99, 37, 7, 5, trim);
    return;
  }
  if (frame === 'mastiff') {
    // A curved bundle of fuel lines bends around the armoured sill. Pinch clamps
    // follow the hose so their pitch changes with the bend.
    for (const row of [0, 14]) {
      for (const [r, tone, shift] of [
        [8, black, 0],
        [6, gasket, 0],
        [4, row ? '#5d4435' : '#49575b', -1],
        [1, row ? '#b68a64' : '#879699', -3],
      ] as const) {
        for (let i = 0; i < 85; i++) {
          const a = (i / 84) * Math.PI * 0.74 - 0.46;
          const x = 90 + Math.sin(a) * 78,
            y = 94 - Math.cos(a) * 46 + row;
          circle(x, y + shift, r, tone);
        }
      }
      for (let i = 0; i < 85; i += 3) {
        const a = (i / 84) * Math.PI * 0.74 - 0.46;
        const x = 90 + Math.sin(a) * 78,
          y = 94 - Math.cos(a) * 46 + row;
        const u = Math.sin(a) * 6,
          v = Math.cos(a) * 6;
        line(x - u, y + v, x + u, y - v, black);
      }
    }
    bevel(42, 30, 29, 75, 4, black, low);
    box(48, 32, 11, 63, plate);
    box(49, 32, 3, 61, rim);
    box(44, 42, 25, 12, black);
    box(45, 44, 21, 5, trim);
    bevel(129, 55, 21, 52, 4, black, low);
    box(135, 56, 4, 49, plate);
    bolt(p, 139, 63, 5);
    bolt(p, 56, 36, 4);
    return;
  }
  bevel(63, 70, 87, 53, 7, black, low);
  bevel(67, 73, 79, 56, 5, plate, lead);
  box(76, 76, 29, 3, trim);
  for (const x of [81, 104]) {
    socket(p, x, 95, 13, trim);
    line(x - 2, 95, x + 1, 87, high);
    line(x - 1, 95, x + 2, 87, rim);
    line(x, 95, x + 3, 87, plate);
  }
  bevel(117, 63, 19, 49, 4, black, plate);
  box(121, 68, 9, 27, lead);
  box(121, 82, 9, 8, trim);
  bolt(p, 126, 105);
}

/** The narrow stretch of metal between the corners. */
function rail(p: Painter, skin: Finish, h: number) {
  p.box(0, 0, 128, h, black);
  p.box(0, 2, 128, h - 5, skin.low);
  p.box(0, 2, 128, 1, skin.plate);
  p.box(0, h - 4, 128, 1, skin.high);
  p.box(8, h - 4, 27, 1, rim);
  if (h > 12) {
    p.box(16, 5, 96, 3, lead);
    p.box(6, 2, 2, h - 5, black);
    bolt(p, 117, Math.floor(h / 2) - 1, 3);
  }
}

// The tank has a deep armoured shelf. The centre is a darker inlay on a plane which slopes up
// towards the periscope. Bearing and the two inclinometers are separate mechanical parts.
function turretDeck(p: Painter, skin: Finish) {
  const { plate, low, high, trim } = skin;
  const { box, line, bevel, circle } = p;
  face(p, 7, 90, 68, 312, 0, 380, black);
  face(p, 10, 90, 70, 310, 4, 376, plate);
  face(p, 11, 90, 78, 302, 8, 372, low);
  face(p, 15, 90, 94, 286, 40, 340, gasket);
  face(p, 17, 90, 99, 281, 77, 303, lead);
  box(70, 10, 240, 1, high);
  for (const side of [-1, 1]) {
    const x = 190 + side * 127;
    line(190 + side * 121, 11, 190 + side * 169, 70, rim);
    line(190 + side * 104, 16, 190 + side * 153, 77, high);
    // Paired locking pins sit on the rear face, beside the tilted drum.
    bevel(x - 11, 25, 23, 51, 5, black, plate);
    bolt(p, x, 32, 4);
    face(p, 49, 90, x - 21, x + 21, x - 37, x + 37, black);
    face(p, 51, 90, x - 17, x + 17, x - 34, x + 34, plate);
    for (let i = 0; i < 7; i++) {
      circle(x - side * 9 + i * side, 51 + 2 * i, 24, i % 2 ? low : plate);
    }
    socket(p, x, 64, 24, trim);
    for (let i = 0; i < 4; i++) {
      const cx = 190 + side * (100 + i * 5);
      box(cx - 3, 20 + i * 4, 5, 3, black);
      box(cx - 3, 23 + i * 4, 5, 1, high);
    }
    grille(p, side === 1 ? 236 : 109, 29, 7, 7);
    // The near edge has a thin, worn fold over the casting.
    bevel(190 + side * 89 - 8, 44, 16, 60, 4, black, plate);
    box(190 + side * 89 - 5, 49, 2, 39, high);
    bolt(p, 190 + side * 89, 78, 4);
  }
  bevel(89, 5, 202, 19, 4, black, low);
  bevel(99, 8, 182, 13, 2, black, lead);
  for (let i = 0; i < 21; i++) box(110 + 8 * i, 10, 1, i % 5 === 0 ? 9 : 4, i % 5 === 0 ? rim : plate);
  box(189, 8, 3, 10, trim);
  bolt(p, 95, 15, 3);
  bolt(p, 285, 15, 3);
  bevel(147, 26, 86, 14, 2, black, '#978e70');
  box(151, 28, 77, 1, '#cabe96');
  box(97, 42, 186, 47, black);
  box(103, 43, 174, 4, plate);
  box(103, 43, 174, 1, high);
  for (const x of [112, 268]) {
    bolt(p, x, 53, 4);
    bolt(p, x, 80, 4);
    box(x - 3, 63, 7, 8, lead);
    box(x - 2, 64, 5, 3, trim);
  }
  bevel(118, 49, 144, 36, 3, low, '#181e18');
}

// A suspended yoke bridges the leg instruments. Bright rods go through rubber dust boots.
// The two gauge pods are keyed differently from the driver's pitch and roll gauges.
function walkerYoke(p: Painter, skin: Finish) {
  const { plate, low, high, trim } = skin;
  const { box, line, bevel } = p;
  face(p, 42, 90, 51, 329, 0, 380, black);
  face(p, 48, 90, 45, 335, 4, 376, low);
  face(p, 55, 90, 55, 325, 15, 365, lead);
  for (const side of [-1, 1]) {
    const x = 190 + side * 127;
    // A polished ram is tucked under each of the orange guides.
    for (const [start, width, colour] of [
      [0, 25, black],
      [2, 20, low],
      [5, 16, plate],
      [8, 8, high],
      [9, 3, rim],
      [16, 2, lead],
    ] as const) {
      const a = 190 + side * (125 + start) - (side < 0 ? width : 0);
      face(p, 28, 90, a, a + width, a + side * 40, a + width + side * 40, colour);
    }
    for (let i = 0; i < 9; i++) {
      const cx = 190 + side * (151 + i * 2),
        y = 68 + i * 3;
      line(cx, y, cx + side * 18, y - 12, black);
      line(cx, y + 1, cx + side * 18, y - 11, '#69716d');
    }
    bevel(x - 29, 6, 58, 100, 9, black, low);
    bevel(x - 26, 9, 52, 95, 7, high, plate);
    bevel(x - 23, 15, 46, 88, 6, low, lead);
    box(x - 18, 11, 36, 4, trim);
    box(x - 10, 11, 11, 1, '#ffd598');
    socket(p, x, 42, 22, trim);
    bolt(p, x - 18, 20, 3);
    bolt(p, x + 18, 20, 3);
    grille(p, x - 16, 71, 7, 19);
    bevel(x - side * 35 - 6, 25, 13, 69, 3, black, low);
    box(x - side * 35 - 4, 31, 9, 35, trim);
    for (let i = 0; i < 4; i++) line(x - side * 35 - 4, 35 + i * 7, x - side * 35 + 4, 31 + i * 7, lead);
    bolt(p, x - side * 35, 78);
  }
  bevel(109, 33, 162, 69, 9, black, low);
  bevel(112, 36, 156, 66, 7, plate, lead);
  bevel(122, 42, 136, 48, 5, black, '#0c242b');
  box(128, 44, 124, 1, '#487679');
  box(131, 44, 26, 1, '#87c9c8');
  for (const x of [113, 258]) {
    box(x, 50, 8, 33, plate);
    box(x + 2, 50, 2, 33, high);
    box(x + 1, 55, 6, 7, black);
  }
  bevel(112, 9, 156, 28, 7, black, low);
  bevel(116, 11, 148, 23, 6, high, lead);
  for (let i = 0; i < 8; i++) {
    box(129 + i * 5, 22, 3, 9, gasket);
    box(214 + i * 5, 22, 3, 9, gasket);
  }
  box(169, 13, 42, 9, '#141d1f');
  box(181, 24, 18, 3, black);
  box(181, 27, 18, 1, plate);
}

function twinMount(p: Painter, skin: Finish) {
  const { plate, low, high, trim } = skin;
  const { bevel, line, box } = p;
  face(p, 34, 90, 105, 275, 4, 376, black);
  face(p, 38, 90, 107, 273, 14, 366, low);
  face(p, 44, 90, 109, 271, 28, 352, gasket);
  line(105, 37, 11, 89, high);
  line(275, 37, 369, 89, high);
  bevel(100, 32, 180, 66, 7, black, plate);
  bevel(104, 35, 172, 59, 5, high, lead);
  bevel(120, 48, 140, 36, 2, black, '#112328');
  for (const side of [-1, 1]) {
    const x = 190 + side * 115;
    bevel(x - 22, 59, 44, 40, 6, black, low);
    bevel(x - 18, 62, 36, 37, 3, plate, lead);
    for (let i = 0; i < 7; i++) box(x + i * 4 - 13, 68, 3, 10, gasket);
    box(x - 13, 81, 27, 1, trim);
    bolt(p, 190 + side * 79, 44, 4);
    bolt(p, 190 + side * 79, 78, 4);
  }
  box(126, 40, 34, 1, trim);
  box(220, 40, 34, 1, trim);
}

function consolePlate(p: Painter, frame: Frame, skin: Finish) {
  if (frame === 'meerkat') turretDeck(p, skin);
  else if (frame === 'mastiff') walkerYoke(p, skin);
  else twinMount(p, skin);
  const { box, line } = p;
  box(125, 51, 128, 1, '#485955');
  for (let i = 0; i < 8; i++) box(126 - i, 52 + i, 89, 1, '#b4f8ff0a');
  line(232, 52, 208, 81, '#8ce1ee0c');
  line(235, 52, 211, 81, '#8ce1ee0c');
  box(126, 81, 125, 1, '#425552');
}

type Station = Record<'brow' | 'post' | 'chin' | 'top' | 'bottom' | 'control' | 'console', OffscreenCanvas>;

// Make just one piece in an approach frame. Rejoining an active gun completes the same build immediately.
function* station(frame: Frame): Generator<void, Station> {
  const skin = finishes[frame];
  const [top, bottom]: [number, number] = frame === 'meerkat' ? [26, 42] : frame === 'panther' ? [7, 20] : [9, 29];
  const cap = sprite(288, 158, (p) => brow(p, frame, skin));
  yield;
  const post = sprite(48, 216, (p) => jamb(p, frame, skin));
  yield;
  const base = sprite(300, 150, (p) => chin(p, frame, skin));
  yield;
  const header = sprite(128, top, (p) => rail(p, skin, top));
  yield;
  const sill = sprite(128, bottom, (p) => rail(p, skin, bottom));
  yield;
  const control = sprite(185, 123, (p) => controls(p, frame, skin));
  yield;
  const panel = sprite(380, 90, (p) => consolePlate(p, frame, skin));
  return { brow: cap, post, chin: base, top: header, bottom: sill, control, console: panel };
}

const cache = new Map<Frame, Station>();
const builds = new Map<Frame, ReturnType<typeof station>>();
export const opticsReady = (frame: Frame) => cache.has(frame);
export function warmOptics(frame: Frame) {
  if (cache.has(frame)) return;
  let build = builds.get(frame);
  if (!build) builds.set(frame, (build = station(frame)));
  const step = build.next();
  if (step.done) {
    cache.set(frame, step.value);
    builds.delete(frame);
  }
}

export function caseOf(frame: Frame) {
  while (!cache.has(frame)) warmOptics(frame);
  return cache.get(frame)!;
}
