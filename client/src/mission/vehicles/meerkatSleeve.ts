// Split collars around the moving tubes. Distances here are in the original Meerkat model's metres.
// Build one rigid part per weapon and fasten it to the same sliding joint as the actual gun.
import type { MeerkatGun } from '../field/meerkatRig.ts';
import { bank } from '../field/pantherRig.ts';
import type { Model } from '../render/g.ts';
import { alloy, black, chalk, chrome, dark, iron, mastiffSkin, metal, paint, signal } from './mastiffMetal.ts';

const fitted: Partial<Record<MeerkatGun, Model>> = {};

export function sleeve(arms: MeerkatGun): Model {
  const cached = fitted[arms];
  if (cached) return cached;
  const { tube, panel, finish } = metal(mastiffSkin(), true);
  const band = (z: number, radius: number, width: number, colour: number) =>
    tube(colour, [0, 1.5, -z + width / 2], [0, 1.5, -z - width / 2], radius, 16);
  const collar = (z: number, r: number) => {
    band(z, r, 0.056, dark);
    band(z, r + 0.002, 0.038, alloy);
    band(z + 0.018, r + 0.003, 0.006, chrome);
    panel(iron, 0, 1.5 + r, -z, 0.061, 0.019, 0.05, 0.006);
    for (const s of [-1, 1]) {
      const x = s * 0.019;
      tube(black, [x, 1.5 + r, -z], [x, 1.513 + r, -z], 0.008, 6);
      tube(chrome, [x, 1.513 + r, -z], [x, 1.515 + r, -z], 0.004, 6);
    }
  };
  if (arms === 'cannon') {
    // Heat shield, two bolted split rings, witness stripe and the longitudinal seam on the fume extractor.
    band(1.597, 0.069, 0.235, paint);
    for (const z of [1.515, 1.705]) collar(z, 0.074);
    band(1.412, 0.096, 0.032, signal);
    band(1.366, 0.096, 0.011, chalk);
    panel(iron, 0, 1.593, -1.346, 0.043, 0.013, 0.189, 0.005);
    for (const s of [-1, 1]) {
      panel(dark, s * 0.063, 1.564, -1.344, 0.026, 0.018, 0.167, 0.005, bank(-s * 0.78));
      for (let i = 0; i < 3; i++)
        panel(black, s * 0.042, 1.575, -1.866 - i * 0.039, 0.053, 0.012, 0.022, 0, bank(-s * 0.54));
    }
  } else if (arms === 'auto') {
    band(1.419, 0.047, 0.37, dark);
    for (let i = 0; i < 8; i++) band(1.27 + i * 0.036, 0.056, 0.016, i < 2 ? signal : iron);
    collar(1.582, 0.054);
    band(1.769, 0.051, 0.009, chalk);
  } else {
    band(0.912, 0.087, 0.169, paint);
    collar(0.859, 0.09);
    for (let i = 0; i < 3; i++) band(0.93 + i * 0.028, 0.091, 0.012, i === 0 ? chalk : signal);
    collar(1.055, 0.094);
  }
  return (fitted[arms] = finish());
}
