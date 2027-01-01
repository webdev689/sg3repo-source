// Ramps of cloth, from the deepest fold to the brightest light, and the one a fold's tone falls on.

/** The ramp of these six-digit inks, each packed as a canvas keeps a pixel. */
export const palette = (row: string) =>
  row.split(' ').map((ink) => {
    const value = parseInt(ink, 16);
    return (0xff000000 | ((value & 255) << 16) | (value & 65280) | (value >> 16)) >>> 0;
  });
export const colour = (ramp: readonly number[], tone: number) =>
  ramp[Math.max(0, Math.min(ramp.length - 1, Math.round(tone)))]!;
