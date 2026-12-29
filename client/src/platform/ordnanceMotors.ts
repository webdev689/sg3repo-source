import type { Hangar } from '../../../shared/crew/hangar.ts';
import {
  accent,
  black,
  dark,
  iron,
  steel,
  rim,
  light,
  glass,
  lens,
  mint,
  ochre,
  brass,
  ember,
  blaze,
  flame,
  white,
  type Plate,
} from './ordnancePlate.ts';

function wheel({ circle, box, line }: Plate, x: number) {
  circle(x, 33, 8, black);
  circle(x, 33, 7, iron);
  circle(x, 34, 6, dark);
  for (const row of [30, 34, 38]) {
    line(x - 5, row + 1, x - 3, row, black);
    line(x + 3, row + 1, x + 5, row, black);
  }
  circle(x, 33, 4, black);
  circle(x, 33, 3, steel);
  circle(x, 34, 2, iron);
  box(x - 1, 32, 3, 2, accent);
  box(x, 32, 1, 1, rim);
}

export function panther(pen: Plate, supply: boolean) {
  const { plate, panel, box, line, dot, small } = pen;
  if (supply) {
    // The supply variant plugs the turret ring and stacks two ranks of mint-marked field crates.
    plate(4, 5, 17, 20, iron, light, dark);
    for (const y of [7, 15]) {
      box(6, y, 13, 7, dark);
      for (const x of [7, 17]) box(x, y, 1, 7, steel);
      box(9, y + 2, 6, 2, mint);
      box(11, y, 2, 6, mint);
    }
    small.box(0, 1, 5, 6, iron);
    small.box(0, 1, 5, 1, rim);
    small.box(1, 3, 3, 1, mint);
    small.box(2, 2, 1, 3, mint);
    small.box(1, 5, 3, 1, steel);
  } else {
    plate(20, 10, 9, 8, iron, steel, dark, 1);
    plate(17, 6, 14, 7, iron, accent, dark);
    for (const x of [20, 23]) line(x, 10, x + 1, 8, accent);
    box(30, 7, 17, 3, iron);
    box(30, 7, 17, 1, rim);
    plate(31, 6, 4, 5, iron, rim, dark, 1);
    plate(40, 5, 10, 7, iron, rim, dark, 1);
    for (const x of [42, 45]) box(x, 7, 2, 3, black);
    box(18, 5, 5, 2, steel);
    box(25, 8, 2, 1, lens);
    line(9, 11, 11, 21, rim);
    dot(9, 10, blaze);
    small.box(5, 1, 5, 2, iron);
    small.box(5, 1, 4, 1, accent);
    small.box(9, 1, 7, 1, rim);
    small.box(9, 2, 7, 1, '');
    small.box(13, 2, 3, 1, steel);
    small.dot(8, 2, lens);
    small.dot(2, 2, blaze);
  }
  panel(brass, 4, 21, 12, 21, 17, 14, 31, 14, 39, 22, 48, 24, 50, 29, 46, 33, 6, 33, 3, 30);
  panel(ochre, 5, 25, 47, 25, 47, 32, 6, 32);
  panel(dark, 11, 23, 17, 15, 31, 15, 39, 23);
  panel(glass, 14, 22, 18, 16, 23, 16, 23, 22);
  panel(glass, 26, 16, 30, 16, 36, 22, 26, 22);
  panel(lens, 18, 16, 22, 16, 17, 20, 15, 20);
  panel(lens, 27, 16, 30, 16, 33, 19, 27, 17);
  line(17, 14, 31, 14, light);
  line(32, 15, 39, 22, accent);
  box(4, 23, 39, 2, accent);
  line(39, 22, 48, 24, white);
  for (const x of [18, 25, 32]) box(x, 23, 1, 10, dark);
  box(20, 26, 4, 1, dark);
  box(27, 26, 4, 1, dark);
  box(18, 32, 15, 2, iron);
  for (const x of [19, 22]) line(x, 31, x + 1, 28, accent);
  box(3, 24, 3, 4, ember);
  box(3, 24, 2, 2, blaze);
  box(45, 25, 5, 3, light);
  box(47, 29, 4, 3, iron);
  small.box(5, 4, 5, 2, glass);
  small.box(5, 4, 2, 1, lens);
  small.box(8, 4, 2, 1, lens);
  small.box(7, 4, 1, 6, iron);
  small.box(0, 7, 14, 1, ochre);
  small.box(0, 7, 1, 2, blaze);
  small.box(14, 7, 2, 1, light);
  small.box(6, 10, 4, 1, '');
  for (const x of [12, 40]) {
    wheel(pen, x);
    line(x - 7, 29, x - 3, 25, dark);
    line(x - 3, 25, x + 3, 25, dark);
    line(x + 3, 25, x + 7, 29, dark);
    line(x - 3, 26, x + 3, 26, rim);
    const hub = x === 12 ? 3 : 12;
    small.circle(hub, 10, 2, iron);
    small.box(hub - 1, 8, 3, 1, rim);
    small.circle(hub, 10, 1, steel);
    small.dot(hub, 10, accent);
  }
}

function undercarriage({ box, plate, circle, line, panel }: Plate) {
  plate(4, 28, 43, 13, dark, steel, iron, 5);
  for (const x of [11, 18, 25, 32, 39]) {
    circle(x, 34, 4, black);
    circle(x, 34, 3, steel);
    circle(x, 35, 2, iron);
    box(x - 1, 33, 2, 2, rim);
    box(x, 35, 1, 1, brass);
  }
  for (let x = 9; x < 43; x += 4) box(x, 39, 2, 1, steel);
  panel(ochre, 3, 30, 7, 22, 33, 22, 45, 26, 48, 30);
  panel(brass, 7, 22, 32, 22, 42, 25, 6, 25);
  line(7, 22, 33, 22, white);
  plate(4, 26, 43, 6, iron, rim, dark, 2);
  for (const x of [8, 16, 24]) box(x, 27, 5, 3, accent);
  for (const x of [32, 35, 38]) line(x, 29, x + 1, 27, accent);
  box(43, 26, 4, 2, light);
  box(4, 27, 3, 2, blaze);
  for (const x of [6, 44]) {
    circle(x, 32, 3, black);
    circle(x, 32, 2, iron);
    box(x - 1, 31, 2, 2, brass);
  }
}

export function meerkat(pen: Plate, gun: 'auto' | 'cannon' | 'launcher') {
  const { plate, circle, box, panel, line, dot, small } = pen;
  undercarriage(pen);
  if (gun === 'launcher') {
    panel(iron, 23, 15, 37, 5, 44, 11, 29, 23);
    panel(steel, 25, 15, 37, 5, 40, 8, 27, 18);
    line(24, 15, 37, 5, light);
    for (const x of [30, 34, 38]) {
      const y = 38 - x + 4;
      line(x - 1, y, x + 5, y + 7, dark);
      line(x, y, x + 6, y + 7, x === 38 ? accent : rim);
    }
    line(39, 4, 45, 11, brass);
    panel(blaze, 43, 5, 47, 3, 50, 4, 50, 6, 46, 8);
    line(44, 5, 48, 3, flame);
    dot(47, 4, white);
  } else if (gun === 'cannon') {
    plate(21, 10, 29, 9, iron, rim, dark);
    box(31, 12, 11, 2, steel);
    for (const x of [29, 37]) box(x, 11, 2, 6, accent);
    plate(41, 9, 10, 11, iron, light, dark);
    for (const x of [43, 46]) box(x, 12, 2, 5, black);
    box(49, 10, 1, 8, accent);
  } else {
    plate(24, 12, 10, 7, iron, rim, dark);
    box(33, 13, 14, 3, steel);
    box(33, 13, 14, 1, light);
    for (const x of [27, 30, 36, 41, 45]) box(x, 12, 2, 5, x === 41 ? accent : iron);
    for (const y of [10, 14, 18]) line(47, 14, 50, y, flame);
    box(47, 13, 3, 3, white);
    for (const x of [29, 35, 41]) {
      line(x, 8, x + 3, 6, brass);
      box(x, 8, 2, 1, accent);
    }
  }
  plate(12, 6, 12, 6, iron, rim, dark, 1);
  box(18, 8, 4, 2, lens);
  panel(ochre, 7, 15, 11, 11, 23, 11, 29, 16, 29, 21, 9, 21);
  panel(brass, 7, 15, 11, 11, 23, 11, 18, 16, 9, 17);
  line(11, 11, 23, 11, light);
  // Just as on the vehicle, the turret kit belongs to the gun.
  if (gun === 'auto') {
    plate(6, 13, 12, 9, ochre, accent, dark, 1);
    for (const x of [8, 11, 14]) box(x, 15, 2, 5, brass);
    for (const x of [16, 18, 20]) box(x, 15, 1, 4, rim);
    small.box(2, 4, 4, 2, iron);
    for (const x of [2, 4]) small.dot(x, 4, rim);
  } else if (gun === 'cannon') {
    plate(3, 11, 6, 10, iron, rim, dark, 1);
    for (const x of [9, 13, 17]) {
      box(x, 13, 4, 7, dark);
      for (const y of [14, 16, 18]) box(x, y, 3, 1, rim);
    }
    small.box(0, 3, 2, 3, iron);
    small.box(2, 4, 4, 2, steel);
    small.box(2, 3, 4, 1, iron);
    for (const x of [2, 4]) small.dot(x, 4, rim);
  } else {
    box(5, 14, 15, 7, dark);
    for (const x of [5, 8, 11, 14, 17]) {
      box(x, 14, 2, 6, steel);
      dot(x + 1, 13, white);
      box(x, 14, 2, 2, accent);
    }
    box(5, 17, 15, 1, iron);
    small.box(1, 4, 5, 2, iron);
    for (const x of [1, 3, 5]) small.dot(x, 4, accent);
  }
  circle(23, 16, 4, dark);
  circle(23, 16, 3, steel);
  circle(23, 17, 2, iron);
  box(22, 15, 2, 2, accent);
  box(9, 20, 19, 2, dark);
  line(8, 15, 6, 6, steel);
  dot(6, 5, blaze);
  small.box(0, 9, 15, 1, iron);
  small.box(4, 1, 3, 1, steel);
  small.dot(6, 1, lens);
  small.box(3, 2, 4, 1, iron);
  small.box(5, 2, 2, 1, lens);
  small.box(2, 7, 11, 1, ochre);
  small.box(0, 8, 14, 1, brass);
  for (const x of [1, 4, 7, 10]) small.box(x, 8, 2, 1, accent);
  small.dot(14, 8, light);
  for (let x = 1; x < 15; x += 3) {
    small.box(x, 10, 2, 1, rim);
    small.dot(x + 2, 10, iron);
  }
  small.box(2, 11, 11, 1, steel);
  small.box(2, 12, 11, 1, iron);
  small.box(9, 0, 7, 6, '');
  if (gun === 'auto') {
    for (const x of [9, 11, 13]) small.dot(x, 1, accent);
    small.box(9, 3, 6, 1, rim);
    small.box(15, 2, 1, 3, flame);
    small.dot(14, 3, white);
  } else if (gun === 'cannon') {
    small.box(9, 3, 4, 2, steel);
    small.box(9, 3, 4, 1, rim);
    small.box(13, 2, 3, 4, steel);
    small.box(13, 3, 3, 2, black);
    small.box(15, 2, 1, 4, accent);
  } else {
    small.line(9, 4, 12, 1, rim);
    small.line(10, 4, 13, 1, iron);
    small.line(10, 5, 13, 2, steel);
    small.box(14, 0, 2, 1, flame);
    small.dot(15, 1, blaze);
  }
}

export function mastiff(pen: Plate, gun: NonNullable<Hangar['mastiff']>) {
  const { plate, panel, box, circle, line, small } = pen;
  // The pilot's cell slung between two shoulder shields. Both arms brace a single gun.
  plate(13, 6, 22, 20, iron, rim, dark);
  plate(15, 25, 18, 8, steel, rim, dark);
  box(20, 29, 7, 2, dark);
  box(22, 29, 3, 1, lens);
  for (const side of [-1, 1]) {
    const leg = 23 + side * 8;
    panel(iron, leg - 4, 30, leg + 4, 30, leg + 4 + side * 4, 41, leg - 5 + side * 4, 41);
    line(leg + 1, 32, leg + 1 + side * 4, 40, rim);
    const joint = leg + 5 * side;
    circle(joint, 34, 4, black);
    circle(joint, 34, 3, steel);
    circle(joint, 34, 2, iron);
    box(joint, 33, 1, 2, rim);
    plate(leg - 4, 29, 9, 8, brass, accent, ochre);
    box(leg - 2, 31, 5, 4, iron);
    line(leg - 2, 31, leg + 1, 31, dark);
    line(leg - 1, 34, leg + 1, 32, rim);
    line(leg - 1, 37, leg + side - 1, 39, steel);
    line(leg + 3 * side, 37, leg + 4 * side, 40, black);
    plate(leg + side * 4 - 6, 39, 14, 6, iron, rim, dark);
    const toe = leg + side * 4;
    box(toe + 1, 41, 5, 2, accent);
    box(toe - 4, 41, 3, 2, dark);
    box(toe - 3, 41, 1, 1, light);
    const arm = 23 + side * 14;
    circle(arm, 20, 6, black);
    circle(arm, 20, 5, steel);
    circle(arm, 20, 3, iron);
    const top = side < 0 ? 8 : 6;
    plate(arm - 6, top, 13, 19 - top, brass, accent, ochre, 3);
    box(arm - 4, 12, 9, 3, iron);
    for (const x of [arm - 3, arm, arm + 3]) box(x, 12, 1, 3, rim);
    line(arm - 3, top + 1, arm + 3, top + 1, white);
    if (side > 0) for (const x of [34, 37, 40]) line(x, 10, x + 1, 8, dark);
  }
  plate(16, 5, 15, 17, steel, light, iron, 3);
  plate(17, 8, 13, 8, dark, rim, black);
  box(19, 10, 9, 3, glass);
  box(19, 10, 8, 2, lens);
  box(24, 10, 3, 1, light);
  box(18, 7, 2, 2, blaze);
  for (const x of [17, 28]) box(x, 12, 2, 1, lens);
  plate(4, 21, 14, 8, iron, rim, dark);
  circle(9, 24, 3, black);
  circle(9, 24, 2, steel);
  box(8, 23, 3, 2, accent);
  box(12, 23, 2, 4, dark);
  small.box(5, 2, 4, 2, iron);
  small.box(5, 2, 4, 1, lens);
  for (const x of [1, 10]) {
    small.box(x, 3, 3, 1, iron);
    small.dot(x + 1, 3, steel);
  }
  small.dot(4, 1, blaze);
  for (const x of [4, 9]) {
    small.box(x - 1, 9, 3, 1, accent);
    small.box(x - 1, 10, 3, 1, iron);
    small.dot(x, 10, steel);
    const toe = x < 5 ? x - 2 : x - 1;
    small.box(toe, 12, 5, 1, steel);
    small.box(toe, 13, 5, 1, iron);
    small.box(toe + 2, 12, 2, 1, accent);
  }
  if (gun === 'salvo') grenadier(pen);
  else if (gun === 'siege') siege(pen);
  else if (gun === 'repeater') repeater(pen);
  else machine(pen);
}

function machine({ plate, box, small }: Plate) {
  plate(14, 18, 20, 11, iron, rim, dark);
  for (const x of [28, 31]) {
    box(x, 19, 2, 9, dark);
    box(x, 20, 1, 5, steel);
  }
  box(16, 20, 11, 2, accent);
  box(17, 24, 10, 3, black);
  for (const x of [18, 21, 24]) box(x, 24, 1, 3, brass);
  for (const y of [20, 24]) {
    box(33, y, 16, 3, iron);
    box(34, y, 15, 1, rim);
  }
  for (const x of [35, 43]) plate(x, 19, 4, 9, iron, rim, dark, 1);
  box(48, 20, 2, 6, accent);
  box(49, 21, 1, 3, light);
  plate(33, 24, 11, 6, iron, rim, dark);
  for (const x of [35, 38, 41]) box(x, 26, 1, 2, brass);
  small.box(4, 6, 12, 1, iron);
  small.box(10, 5, 5, 1, rim);
  small.dot(15, 6, accent);
}

// Long jacket with cooling slots, a rangefinder on the receiver and a narrow stepped muzzle.
function repeater({ plate, box, line, small }: Plate) {
  plate(14, 18, 18, 10, steel, rim, iron);
  plate(16, 16, 13, 5, iron, light, dark, 1);
  box(25, 17, 3, 2, lens);
  box(16, 22, 9, 2, dark);
  for (const x of [19, 22, 25]) line(x, 24, x + 1, 21, accent);
  box(30, 20, 19, 4, iron);
  box(30, 20, 19, 1, light);
  plate(28, 18, 14, 8, iron, rim, dark);
  for (const x of [30, 33, 36, 39]) box(x, 21, 2, 2, black);
  box(42, 19, 2, 6, brass);
  plate(46, 19, 5, 6, iron, rim, dark, 1);
  box(49, 20, 1, 4, accent);
  plate(31, 24, 9, 6, steel, rim, dark);
  for (const x of [33, 35, 37]) box(x, 25, 1, 3, iron);
  small.box(5, 4, 4, 1, iron);
  small.dot(8, 4, lens);
  small.box(5, 6, 3, 1, accent);
  small.box(9, 5, 7, 3, '');
  small.box(9, 5, 4, 1, steel);
  small.box(9, 6, 7, 1, light);
  small.box(9, 7, 3, 1, iron);
  small.dot(12, 6, accent);
}

// Heavy recoil cradle and deep muzzle brake with two broad ports.
function siege({ plate, box, line, circle, small }: Plate) {
  plate(14, 17, 17, 13, ochre, accent, dark);
  plate(18, 19, 24, 9, steel, rim, iron);
  box(24, 21, 16, 2, light);
  box(25, 24, 15, 1, dark);
  for (const x of [26, 32, 38]) plate(x, 17, 4, 13, iron, rim, black, 1);
  circle(20, 23, 5, black);
  circle(20, 23, 4, steel);
  circle(20, 23, 3, dark);
  box(19, 21, 2, 4, brass);
  plate(40, 15, 11, 16, iron, light, dark);
  for (const x of [42, 45]) {
    box(x, 19, 2, 8, black);
    line(x, 26, x + 1, 26, rim);
  }
  box(48, 17, 2, 12, accent);
  line(48, 18, 48, 26, light);
  small.box(5, 5, 4, 3, iron);
  small.box(5, 6, 2, 1, accent);
  small.box(9, 5, 4, 1, rim);
  small.box(9, 6, 4, 2, steel);
  small.box(13, 4, 3, 5, iron);
  small.box(13, 4, 2, 1, light);
  small.box(13, 5, 2, 3, black);
  small.box(15, 4, 1, 5, accent);
}

// Short, elevated grenade tube over a rotary feed. Show its angle even at watch size.
function grenadier({ plate, panel, circle, box, dot, line, small }: Plate) {
  plate(14, 20, 17, 9, iron, rim, dark);
  panel(black, 23, 21, 45, 9, 50, 18, 28, 30);
  panel(steel, 24, 21, 44, 10, 48, 17, 28, 28);
  panel(iron, 28, 23, 46, 13, 48, 17, 30, 27);
  line(27, 20, 44, 10, light);
  for (const x of [32, 37, 42]) {
    const y = x === 32 ? 15 : x === 37 ? 12 : 9;
    line(x - 1, y, x + 5, y + 11, black);
    line(x, y, x + 6, y + 11, x === 42 ? accent : rim);
  }
  line(45, 9, 50, 18, black);
  line(45, 11, 48, 16, dark);
  circle(24, 24, 8, black);
  circle(24, 24, 7, brass);
  circle(24, 24, 6, iron);
  for (const x of [-1, 1]) {
    circle(24, 24 + 4 * x, 1, accent);
    for (const y of [-1, 1]) circle(24 + 4 * x, 24 + 2 * y, 1, accent);
  }
  circle(24, 24, 2, dark);
  dot(24, 23, white);
  box(33, 22, 7, 3, iron);
  for (const x of [34, 36, 38]) box(x, 22, 1, 2, rim);
  small.circle(7, 6, 2, brass);
  small.circle(7, 6, 1, iron);
  small.dot(7, 6, accent);
  small.box(10, 4, 6, 5, '');
  small.box(10, 7, 2, 1, iron);
  small.line(9, 5, 14, 2, light);
  small.line(9, 6, 14, 3, steel);
  small.line(10, 6, 15, 3, iron);
  small.line(14, 2, 15, 4, accent);
}
