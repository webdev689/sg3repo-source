// Give reloads the Honorblade's 15 fps cadence, four simulation ticks per pose.
// Use the clock of the fitted variant, including its final partial exposure.
// Always land on the authored return cel before idle takes over.
export function reloadTime(age: number, duration: number) {
  const step = Math.floor(Math.max(0, age) * 15 + 1e-7);
  return step + 1 >= duration * 15 - 1e-7 ? duration : step / 15;
}

/** Both the tank and the drum leave their cradle on cel 16 and lock on 48. Read the cel the player can see. */
export function detached(clip: string, frame: number) {
  return clip === 'Reload' && frame >= 16 && frame < 48;
}
