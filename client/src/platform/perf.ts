/** The link to the room as the game measures it: its smoothed lag and how much that strays, milliseconds. */
export interface LinkSaid {
  readonly lagMs: number;
  readonly strayMs: number;
}

/** What the game's frames cost, averaged over the readout's last frames: the time between frames and its worst, the
 *  game's own work in each, and the GPU's, or null where the device has no clock to time it. Milliseconds. With them,
 *  the link to the room. */
export interface PerfSaid {
  readonly frameMs: number;
  readonly worstMs: number;
  readonly cpuMs: number;
  readonly gpuMs: number | null;
  readonly link?: LinkSaid;
}
