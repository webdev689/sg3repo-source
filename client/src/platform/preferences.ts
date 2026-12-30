import { isKeyPreset, isOrdnanceMode } from './keyBindings.ts';
import type { Prefs } from './messages.ts';

export const defaultVolume = 0.78;

/** Where the reference keeps the settings in the browser. */
export const PREFS_KEY = 'stargrim.hollow-orbit.3.mix';

/** The pause menu and the field restore the last nonzero level, including after a reload. */
export function flippedVolume(value: number, restore = defaultVolume) {
  return value ? 0 : restore;
}

/** `prefs` at the volume `next`, else muted or restored. A slider brought down to nothing passes every level on its
 *  way, so what a restore comes back to is the one it was taken hold of at, `from`. */
export function withVolume(
  prefs: Prefs,
  next = flippedVolume(prefs.volume, prefs.restoreVolume),
  from = prefs.volume,
): Prefs {
  if (!next && prefs.volume > 0) return { ...prefs, volume: 0, restoreVolume: from || prefs.volume };
  return { ...prefs, volume: next };
}

/** The settings a browser starts with, and returns to as its record is erased: reduced motion as it asks. */
export const freshPrefs = (steady: boolean): Prefs => ({
  steady,
  assist: true,
  story: false,
  volume: defaultVolume,
  keyPreset: 'standard',
  ordnanceMode: 'toggle',
  sens: 1,
  saver: false,
});

const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(value, high));

/** The settings as the reference reads them from `kept`, the browser's copy: fresh, reduced motion as `steady`, where
 *  there is none it can read. */
export function readPrefs(kept: string | null, steady: boolean): Prefs {
  const prefs = freshPrefs(steady);
  try {
    const read = JSON.parse(kept ?? 'null') as Partial<Record<keyof Prefs, unknown>> | null;
    if (read && typeof read.volume === 'number')
      return {
        keyPreset: isKeyPreset(read.keyPreset) ? read.keyPreset : 'standard',
        ordnanceMode: isOrdnanceMode(read.ordnanceMode) ? read.ordnanceMode : 'toggle',
        steady: !!read.steady,
        assist: read.assist !== false,
        story: !!read.story,
        volume: clamp(read.volume),
        ...(typeof read.restoreVolume === 'number' &&
          read.restoreVolume > 0 && { restoreVolume: clamp(read.restoreVolume) }),
        ...(typeof read.speech === 'number' && { speech: clamp(read.speech) }),
        ...(typeof read.music === 'number' && { music: clamp(read.music) }),
        ...(typeof read.effects === 'number' && { effects: clamp(read.effects) }),
        ...(typeof read.ambience === 'number' && { ambience: clamp(read.ambience) }),
        ...(typeof read.shake === 'number' && { shake: clamp(read.shake) }),
        ...(typeof read.damageFlash === 'number' && { damageFlash: clamp(read.damageFlash) }),
        ...(typeof read.adsSens === 'number' && { adsSens: clamp(read.adsSens, 0.25, 2) }),
        ...(typeof read.padSens === 'number' && { padSens: clamp(read.padSens, 0.25, 2) }),
        ...(typeof read.invertY === 'boolean' && { invertY: read.invertY }),
        ...(typeof read.blood === 'boolean' && { blood: read.blood }),
        ...(typeof read.hitMarkers === 'boolean' && { hitMarkers: read.hitMarkers }),
        ...(typeof read.damageNumbers === 'boolean' && { damageNumbers: read.damageNumbers }),
        ...(typeof read.largeCaptions === 'boolean' && { largeCaptions: read.largeCaptions }),
        sens: clamp(Number(read.sens) || 1, 0.25, 2),
        saver: !!read.saver,
      };
  } catch {
    // A copy it cannot read leaves the settings fresh.
  }
  return prefs;
}
