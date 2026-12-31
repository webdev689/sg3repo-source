// The menu adds field controls to the same device record the opening film reads for sound and motion.
import { isKeyPreset, isOrdnanceMode, readCustomKeys } from './keyBindings.ts';
import type { Prefs } from './messages.ts';
import { freshPrefs as freshDevice, readPrefs as readDevice } from './preferences.ts';

const defaults = { keyPreset: 'standard', ordnanceMode: 'toggle' } as const;

export const freshPrefs = (steady: boolean): Prefs => ({ ...freshDevice(steady), ...defaults });

/** Read both parts from the same saved string. Older records have a volume but no keyboard choices. */
export function readPrefs(kept: string | null, steady: boolean): Prefs {
  if (!kept) return freshPrefs(steady);
  const device = readDevice(kept, steady);
  try {
    const saved = JSON.parse(kept) as Partial<Record<keyof Prefs, unknown>> | null;
    const customKeys = readCustomKeys(saved?.customKeys);
    if (saved && typeof saved.volume === 'number')
      return {
        ...device,
        ...(Object.keys(customKeys).length && { customKeys }),
        keyPreset: isKeyPreset(saved.keyPreset) ? saved.keyPreset : defaults.keyPreset,
        ordnanceMode: isOrdnanceMode(saved.ordnanceMode) ? saved.ordnanceMode : defaults.ordnanceMode,
      };
  } catch {
    // An unreadable record has no saved bindings.
  }
  return { ...device, ...defaults };
}
