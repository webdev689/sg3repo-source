// From the Foundry fleet in the opening kit v8, src/fleet.hpp. Measurements stay in film units.
import type { CapitalKit, Point } from './capitalKit.ts';

export function saturnian(kit: CapitalKit) {
  // Crop habitats on an axial spindle. The rings carry a band of lit terraces.
  kit.hull(
    0,
    0,
    'slate',
    [
      [-43, 8, 8],
      [-34, 8, 8],
      [-29, 4, 4],
      [24, 3, 3],
      [38, 8, 7],
      [45, 6, 5],
      [50, 2.4, 1.8],
    ],
    0.55,
  );
  kit.hull(
    0,
    0,
    'bone',
    [
      [27, 5, 5],
      [34, 8, 7],
      [39, 8, 7],
      [44, 6.6, 5.6],
    ],
    0.62,
  );
  kit.ring(0, 0, 39.8, 8.2, 0, 2.3, 'paint', 12);
  kit.ring(0, 0, 28.8, 7.1, 0, 3.6, 'enamel', 12);
  // Fore observation cupola and stepped docking collar.
  kit.ring(0, 0, 44.87, 6.23, 4.2, 1.04, 'iron', 20);
  kit.ring(0, 0, 45.66, 5.99, 4.75, 0.92, 'bone', 20);
  kit.ring(0, 0, 47.01, 4.53, 3.11, 1.92, 'paint', 16);
  kit.ring(0, 0, 48.75, 3.69, 2.4, 0.96, 'titan');
  kit.ring(0, 0, 49.88, 2.76, 0, 0.88, 'iron');
  kit.ring(0, 0, 50.41, 2.26, 0, 0.45, 'glass');
  kit.box(0, 0.09, 50.84, 3.33, 0.48, 0.5, 'teal');
  for (let i = 0; i < 14; i++) {
    const a = (i * Math.PI) / 7;
    kit.light([Math.cos(a) * 4.96, Math.sin(a) * 4.96, 46.34], i % 4 ? 'teal' : 'amber');
  }
  kit.bridge(5.7, 35.1, 3.83, 2.1);
  for (const z of [-17, 11]) {
    kit.drum = z < 0 ? -1 : 1;
    const radius = z < 0 ? 21 : 17.8;
    kit.ring(0, 0, z, radius, radius - 6, 8.2, 'iron', 24);
    for (const side of [-1, 1]) {
      kit.ring(0, 0, z + 4.1 * side, radius + 0.4, radius - 5.2, 1.72, 'bone', 24);
      kit.ring(0, 0, z + 5.2 * side, radius - 1.2, radius - 4.9, 0.98, 'paint', 24);
    }
    kit.ring(0, 0, z, radius + 0.3, radius - 5.8, 5.65, 'enamel', 24);
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12,
        cosine = Math.cos(a),
        sine = Math.sin(a);
      kit.rod(
        [cosine * (radius - 5.36), sine * (radius - 5.36), z + 5.83],
        [cosine * (radius - 0.61), sine * (radius - 0.61), z + 5.83],
        i % 3 ? 'iron' : 'brass',
        64,
      );
      for (let j = 0; j < 3; j++) {
        const w = a + 0.054 * (j + 1);
        kit.light([(radius - 3) * Math.cos(w), (radius - 3) * Math.sin(w), z + 5.86], i % 5 < 2 ? 'amber' : 'teal');
      }
      if (i % 4 === 0) {
        for (const k of [-1, 1])
          kit.rod([cosine, sine, z + 1.6 * k], [cosine * (radius - 4), sine * (radius - 4), z + 2.6 * k], 'titan', 23);
        // Triangular ribs painted from the same indented brass as the couplings.
        kit.spoke(cosine, sine, z, radius);
      }
      if (i % 8 === 2) {
        const x = cosine * radius,
          y = sine * radius;
        kit.box(x, y, z, 2.46, 2.46, 7.75, 'brass');
        kit.light([cosine * (radius + 1.6), sine * (radius + 1.6), z], 'amber', 0.64, true);
      }
      kit.rod(
        [cosine * (radius + 0.5), sine * (radius + 0.5), z - 4.5],
        [cosine * (radius + 0.5), sine * (radius + 0.5), z + 4.5],
        i % 2 ? 'slate' : 'brass',
        60,
      );
      for (const angle of [-0.056, 0.056]) {
        const pos: Point = [Math.cos(a + angle) * (radius + 0.44), Math.sin(a + angle) * (radius + 0.44), z - 0.52];
        kit.light(pos, i % 5 ? 'teal' : 'amber', 0.57);
      }
    }
  }
  kit.drum = 0;
  kit.ring(0, 0, -35, 9.3, 0, 9.6, 'paint');
  kit.ring(0, 0, -38, 9.6, 0, 2.1, 'bone');
  kit.ring(0, 0, -1, 5.6, 0, 12, 'enamel');
  for (const z of [-4, 2, 20]) kit.ring(0, 0, z, 5.91, 0, 2.34, 'brass');
  for (const side of [-1, 1]) {
    for (const y of [-5, 5]) kit.engine(side * 5.1, y, -49.5, 4.22, 'bone');
    kit.rod([side * 2.8, 0, -34], [side * 2.8, 0, 34], 'titan', 30);
    kit.rod([side * 2.8, 1.2, -34], [side * 2.8, 1.2, 34], 'bone', 60);
    kit.box(side * 9, 0, -35, 3, 10, 6, 'iron');
    kit.mast(side * 4, -4, 32, -7, false);
    kit.row(side * 8.3, 1, 34, 4, 1.4, 'teal');
  }
  kit.engine(0, 0, -47, 2.58);
}
