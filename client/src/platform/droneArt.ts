// One 48-pixel stencil for the HUD, the hand and every page. Twin lift fans flank
// a medical projector or a gun turret. Keep the grade clear of the keycap and clock.
import type { Drone } from '../../../shared/crew/supplies.ts';
import { gradeInk, supplyTier } from './supplyGrades.ts';

type Brush = (ink: string, x: number, y: number, width: number, height: number) => void;

const edge = '#080f19',
  dark = '#253441',
  iron = '#4c6574',
  light = '#98acb5',
  ivory = '#d4dfda';

export function dronePaint(kind: Drone) {
  const medical = kind === 'medDrone';
  const caseInk = medical ? ivory : iron;
  const trim = medical ? '#228e89' : '#df772e';
  const glow = medical ? '#88ffe5' : '#ffca68';
  return { edge, dark, iron, light, ivory, caseInk, trim, glow };
}

export function droneArt(kind: Drone, tier: number, draw: Brush, carried = false) {
  const medical = kind === 'medDrone';
  const { caseInk, trim, glow } = dronePaint(kind);
  const grade = supplyTier(tier);
  if (!carried) for (let i = 0; i <= grade; i++) draw(gradeInk[grade], 43 - 5 * i, 1, 4, 3);

  draw(edge, 8, 17, 32, 8);
  draw(iron, 9, 18, 30, 3);
  draw(light, 9, 18, 30, 1);
  for (const x of [1, 34]) {
    draw(edge, x + 2, 10, 9, 17);
    draw(edge, x, 12, 13, 13);
    draw(dark, x + 2, 16, 9, 9);
    draw(trim, x + 2, 21, 9, 2);
    draw(caseInk, x + 1, 13, 11, 6);
    draw(caseInk, x + 3, 11, 7, 9);
    draw(ivory, x + 3, 11, 7, 1);
    draw(edge, x + 2, 14, 9, 3);
    draw(edge, x + 4, 13, 5, 5);
    draw(iron, x + 3, 15, 7, 1);
    draw(light, x + 5, 14, 3, 2);
    draw(glow, x + 4, 25, 5, 2);
    draw(trim, x + 5, 28, 3, 2);
  }
  draw(edge, 16, 14, 16, 20);
  draw(edge, 19, 11, 10, 24);
  draw(edge, 14, 18, 20, 12);
  draw(dark, 16, 19, 16, 11);
  draw(caseInk, 17, 16, 14, 13);
  draw(caseInk, 19, 13, 10, 18);
  draw(ivory, 19, 13, 10, 1);
  draw(light, 17, 16, 14, 2);
  draw(trim, 16, 21, 16, 5);
  if (medical) {
    draw(trim, 19, 18, 10, 11);
    draw('#f2fff9', 20, 22, 8, 3);
    draw('#f2fff9', 23, 19, 2, 9);
    draw(edge, 20, 32, 8, 6);
    draw(iron, 21, 32, 6, 4);
    draw(glow, 22, 35, 4, 2);
    draw(trim, 23, 38, 2, 6);
  } else {
    draw(edge, 19, 20, 10, 9);
    draw(trim, 20, 21, 8, 3);
    draw(glow, 21, 21, 4, 2);
    draw(dark, 20, 26, 8, 5);
    draw(edge, 21, 30, 6, 14);
    draw(iron, 22, 31, 4, 10);
    draw(light, 22, 31, 1, 10);
    draw(edge, 20, 39, 8, 5);
    draw(iron, 21, 40, 6, 2);
    draw(trim, 22, 42, 4, 1);
  }
  // In the hand, the same marks are painted on the housing instead of floating above it.
  if (carried) {
    draw(dark, 18, 28, 12, 4);
    for (let i = 0; i <= grade; i++) draw(gradeInk[grade], 19 + 4 * i, 29, 2, 2);
  }
}

export function droneIcon(kind: Drone, tier: number) {
  let shape = '';
  droneArt(kind, tier, (ink, x, y, w, h) => {
    shape += `<path fill="${ink}" d="M${x} ${y}h${w}v${h}h-${w}Z"/>`;
  });
  return `<svg viewBox="0 0 48 48" shape-rendering="crispEdges" aria-hidden="true">${shape}</svg>`;
}
