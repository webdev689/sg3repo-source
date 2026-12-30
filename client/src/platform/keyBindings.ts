// The page, keyboard and HUD share the same field layout. Pad and touch send
// actions directly and never go through the keyboard's translation.
export const keyPresets = [
  { id: 'standard', name: 'Standard', hint: 'V for melee, 3 for the blade and F for utility.' },
  { id: 'close', name: 'Close quarters', hint: 'F for melee, 3 for the blade and 4 for utility.' },
  { id: 'classic', name: 'Classic', hint: 'B for melee, Z for the blade and F for utility.' },
] as const;
export const ordnanceModes = [
  { id: 'toggle', name: 'Toggle', hint: 'Press Q to open Orbitals. Press Q again to close.' },
  { id: 'hold', name: 'Hold', hint: 'Hold Q to open Orbitals. Release Q to close.' },
] as const;
export type KeyPreset = (typeof keyPresets)[number]['id'];
export type OrdnanceMode = (typeof ordnanceModes)[number]['id'];
export const isKeyPreset = (value: unknown): value is KeyPreset => keyPresets.some(({ id }) => id === value);
export const isOrdnanceMode = (value: unknown): value is OrdnanceMode => ordnanceModes.some(({ id }) => id === value);

const layouts = {
  standard: { melee: 'V', blade: '3', utility: 'F', fuse: 'B', inventory: 'Tab / I' },
  close: { melee: 'F', blade: '3', utility: '4', fuse: 'V', inventory: 'Tab / I' },
  classic: { melee: 'B', blade: 'Z', utility: 'F', fuse: 'V', inventory: 'I' },
} as const satisfies Record<KeyPreset, Record<string, string>>;

type Layout = { readonly keyPreset?: KeyPreset };
export type FieldControls = Layout & { readonly ordnanceMode?: OrdnanceMode };
export const orbitalHint = (prefs?: FieldControls) => (prefs?.ordnanceMode === 'hold' ? 'Hold Q' : 'Tap Q');
export const fieldKeys = (prefs?: Layout) => layouts[prefs?.keyPreset ?? 'standard'];

/** Translate a physical field shortcut to the action name already shared by
 * keyboard, touch and pad. An old shortcut must not leak through a new layout. */
export function fieldAction(prefs: Layout, key: string) {
  if (key === 'tab') return prefs.keyPreset === 'classic' ? 'tab' : 'i';
  const keys = fieldKeys(prefs);
  switch (key.toUpperCase()) {
    case keys.melee:
      return 'b';
    case keys.blade:
      return 'z';
    case keys.utility:
      return 'f';
    case keys.fuse:
      return 'v';
  }
  return ['b', 'z', 'f', 'v'].includes(key) ? undefined : key;
}
