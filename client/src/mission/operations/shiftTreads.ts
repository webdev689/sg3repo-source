// One set of replaceable fittings for the work faces. The seed chooses which pieces
// have been changed. Plate caches only see the two states of each physical fitting.
import { black, dark, edge, iron, steel } from '../wreck/kit.ts';
import { random } from './land.ts';
import { canvas } from './shiftKit.ts';

export function grip(worn: boolean) {
  return canvas('grip/' + worn, 192, 16, (b) => {
    const r = random(worn ? 1371 : 137);
    b.fillStyle = black;
    b.fillRect(0, 0, 192, 16);
    for (let i = 0; i < 6; i++) {
      const x = i * 32;
      const bare = worn && (i === 2 || i === 3);
      b.fillStyle = bare ? '#685446' : iron;
      b.fillRect(x, 1, 31, 14);
      b.fillStyle = bare ? '#dcc599' : '#a5b9b8';
      b.fillRect(x, 1, 31, 2);
      for (let j = 4; j < 30; j += 5) {
        b.fillStyle = black;
        b.fillRect(x + j, 5, 3, 9);
        b.fillStyle = bare ? '#c0a277' : steel;
        b.fillRect(x + j - 1, 4, 2, 8);
      }
      b.fillStyle = '#ded3ad';
      b.fillRect(x + 1, 8, 2, 2);
      b.fillRect(x + 28, 8, 2, 2);
    }
    // Wear is strongest over the two centre sections where boots cross the lip.
    for (let i = 0; i < (worn ? 86 : 24); i++) {
      b.fillStyle = i % 3 ? '#f9e8c755' : '#17161980';
      b.fillRect(Math.floor((r() + r()) * 94), Math.floor(r() * 15), 1 + Math.floor(r() * 5), 1);
    }
  });
}

// The ship's chilled cargo slides into gasketed drawers. The crash lifts have
// concertina guards in the space behind the two moving arms.
export function casing(cold: boolean, worn: boolean) {
  return canvas('hoist/' + cold + '/' + worn, 160, 80, (b) => {
    const r = random((cold ? 884 : 421) + Number(worn));
    b.fillStyle = black;
    b.fillRect(0, 0, 160, 80);
    if (cold) {
      for (const x of [1, 81]) {
        b.fillStyle = edge;
        b.fillRect(x, 3, 78, 73);
        b.fillStyle = '#405f77';
        b.fillRect(x + 2, 5, 74, 68);
        b.fillStyle = '#223a50';
        b.fillRect(x + 5, 8, 68, 58);
        b.fillStyle = '#345169';
        b.fillRect(x + 6, 10, 66, 55);
        b.fillStyle = black;
        b.fillRect(x + 25, 17, 28, 10);
        b.fillStyle = steel;
        b.fillRect(x + 27, 17, 24, 4);
        for (let i = 0; i < 10; i++) {
          b.fillStyle = dark;
          b.fillRect(x + 20 + i * 4, 49, 2, 8);
        }
        for (let j = 0; j < 35; j++) {
          b.fillStyle = '#b1dcec49';
          b.fillRect(x + 2 + Math.floor(r() * 73), 4, 1 + Math.floor(r() * 3), Math.floor(r() * (worn ? 21 : 9)));
        }
      }
    } else {
      for (let y = 2; y < 79; y += 10) {
        b.fillStyle = '#461f1b';
        b.fillRect(1, y, 158, 8);
        b.fillStyle = '#934b32';
        b.fillRect(2, y + 2, 156, 4);
        b.fillStyle = '#c7794a';
        b.fillRect(2, y + 2, 156, 1);
      }
      b.fillStyle = '#16192180';
      for (const x of [14, 136]) b.fillRect(x, 1, 9, 78);
      if (worn) for (let j = 0; j < 14; j++) b.fillRect(109 + Math.floor(r() * 16), 12, 3, Math.floor(r() * 54));
    }
    for (let i = 0; i < 130; i++) {
      b.fillStyle = i % 4 ? '#090f1e52' : '#fff6d43d';
      b.fillRect(Math.floor(r() * 158), Math.floor(r() * 80), 1 + Math.floor(r() * 4), 1);
    }
  });
}
