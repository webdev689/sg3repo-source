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

// The last column is the command understood by the play loop. Neither HUD text
// nor a player's choice of physical key is ever sent to the room.
const actions = [
  ['forward', 'Move forward', 'Movement', 'w'],
  ['left', 'Strafe left', 'Movement', 'a'],
  ['back', 'Move back', 'Movement', 's'],
  ['right', 'Strafe right', 'Movement', 'd'],
  ['sprint', 'Sprint', 'Movement', 'shift'],
  ['jump', 'Jump / Climb / Boost', 'Movement', ' '],
  ['crouch', 'Crouch / Slide', 'Movement', 'c'],
  ['interact', 'Interact / Revive', 'Movement', 'e'],
  ['lookUp', 'Look up', 'Look', 'arrowup'],
  ['lookDown', 'Look down', 'Look', 'arrowdown'],
  ['lookLeft', 'Turn left', 'Look', 'arrowleft'],
  ['lookRight', 'Turn right', 'Look', 'arrowright'],
  ['fire', 'Fire / Strike', 'Combat', 'j'],
  ['aim', 'Aim', 'Combat', 'k'],
  ['reload', 'Reload', 'Combat', 'r'],
  ['switch', 'Switch weapon', 'Combat', 'x'],
  ['primary', 'Primary weapon', 'Combat', '1'],
  ['secondary', 'Secondary weapon', 'Combat', '2'],
  ['grenade', 'Throw grenade', 'Combat', 'g'],
  ['melee', 'Melee attack', 'Combat', 'b'],
  ['blade', 'Draw / Sheathe blade', 'Combat', 'z'],
  ['utility', 'Use utility', 'Combat', 'f'],
  ['fuse', 'Lobber fuse', 'Combat', 'v'],
  ['orbitals', 'Orbitals', 'Support', 'q'],
  ['orders', 'Squad orders / Refill', 'Support', 't'],
  ['codex', 'Codex', 'Support', 'm'],
  ['inventory', 'Starfarer', 'Support', 'i'],
] as const;

export type BindingId = (typeof actions)[number][0];
export const bindingRows = actions.map(([id, name, group]) => ({ id, name, group }));
type Keys = Readonly<Record<BindingId, string>>;
type Changes = Partial<Keys>;
export type CustomKeys = Readonly<Partial<Record<KeyPreset, Changes>>>;
type Layout = { readonly keyPreset?: KeyPreset; readonly customKeys?: CustomKeys };
export const selectedPreset = (prefs: Layout) => keyPresets.find(({ id }) => id === prefs.keyPreset) ?? keyPresets[0];
export type FieldControls = Layout & { readonly ordnanceMode?: OrdnanceMode };

const named = new Map([
  [' ', 'Space'],
  ['shift', 'Shift'],
  ['arrowup', '↑'],
  ['arrowdown', '↓'],
  ['arrowleft', '←'],
  ['arrowright', '→'],
]);
const keyName = (key: string) => named.get(key) ?? key.toUpperCase();
const punctuation = "-=[];',.\u0060\\";
const allowed = new Set([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', ...punctuation, ...named.values()]);
// Reserved by the pause menu, chat, mute and the hand drill.
for (const key of ['P', 'Y', 'U', 'H']) allowed.delete(key);

const shifted = new Map([...'_+{}:"<>~|'].map((key, i) => [key, punctuation[i]!] as const));
export function physicalKey(key: string, code: string) {
  if (/^Digit\d$/.test(code)) return code.slice(-1);
  return shifted.get(key) ?? key.toLowerCase();
}

/** Capture only single, reachable keys. Leave system shortcuts and IME composition alone. */
export function captureKey(event: {
  key: string;
  code: string;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  repeat?: boolean;
  isComposing?: boolean;
}) {
  if (event.ctrlKey || event.altKey || event.metaKey || event.repeat || event.isComposing) return;
  const key = keyName(physicalKey(event.key, event.code));
  return allowed.has(key) ? key : undefined;
}

const classic = Object.fromEntries(actions.map(([id, , , command]) => [id, keyName(command)])) as Keys;
const layouts: Record<KeyPreset, Keys> = {
  classic,
  standard: { ...classic, melee: 'V', blade: '3', fuse: 'B' },
  close: { ...classic, melee: 'F', blade: '3', utility: '4' },
};

const numbered = (id: BindingId, key: string) => (id === 'orbitals' || id === 'orders') && /^\d$/.test(key);

/** Validate complete layouts, since discarding only one side of a swap
 * could leave another action unreachable. Unknown actions are ignored. */
export function readCustomKeys(saved: unknown): CustomKeys {
  const valid: Partial<Record<KeyPreset, Changes>> = {};
  if (!saved || typeof saved !== 'object') return valid;
  for (const { id: preset } of keyPresets) {
    const entries = (saved as Record<string, unknown>)[preset];
    if (!entries || typeof entries !== 'object' || Array.isArray(entries)) continue;
    const keys = { ...layouts[preset] };
    const overrides: Partial<Record<BindingId, string>> = {};
    const seen = new Set<string>();
    for (const { id } of bindingRows) {
      const key = Object.hasOwn(entries, id) ? (entries as Record<string, unknown>)[id] : keys[id];
      if (typeof key !== 'string' || !allowed.has(key) || numbered(id, key) || seen.has(key)) break;
      seen.add(key);
      if (keys[id] !== key) overrides[id] = key;
    }
    if (seen.size === actions.length && Object.keys(overrides).length) valid[preset] = overrides;
  }
  return valid;
}

// Build the inverse once per immutable layout. Frame and hint readers reuse it.
function compile(preset: KeyPreset, changes?: Changes) {
  const keys = { ...layouts[preset], ...changes };
  const byKey = new Map(actions.map(([id, , , command]) => [keys[id], command]));
  const hints = preset === 'classic' ? keys : { ...keys, inventory: 'Tab / ' + keys.inventory };
  return { keys, byKey, hints, preset };
}
const defaults = { standard: compile('standard'), classic: compile('classic'), close: compile('close') };
const cache = new WeakMap<Changes, ReturnType<typeof compile>>();
function layout(prefs?: Layout) {
  const preset = prefs?.keyPreset ?? 'standard';
  const changed = prefs?.customKeys?.[preset];
  if (!changed) return defaults[preset];
  let active = cache.get(changed);
  if (active?.preset !== preset) {
    active = compile(preset, changed);
    cache.set(changed, active);
  }
  return active;
}
export const bindingKeys = (prefs?: Layout): Keys => layout(prefs).keys;
export const fieldKeys = (prefs?: Layout): Keys => layout(prefs).hints;
export function movementKeys(prefs?: Layout) {
  const { forward, left, back, right } = bindingKeys(prefs);
  const keys = [forward, left, back, right];
  return keys.join(keys.some((key) => key.length > 1) ? ' ' : '');
}

/** Brought slots and the field selector use the same face buttons in the same order. */
const orbitalButtons = ['A', 'B', 'X', 'Y'];
export const orbitalKey = (row: number, pad: boolean) =>
  pad ? orbitalButtons[row % orbitalButtons.length]! : String(row + 1);

export const orbitalHint = (prefs?: FieldControls) =>
  (prefs?.ordnanceMode === 'hold' ? 'Hold ' : 'Tap ') + fieldKeys(prefs).orbitals;
export const ordnanceHint = (prefs: FieldControls, mode: OrdnanceMode) =>
  ordnanceModes.find((choice) => choice.id === mode)!.hint.replaceAll('Q', fieldKeys(prefs).orbitals);

export function conflictFor(prefs: Layout, id: BindingId, key: string) {
  const keys = bindingKeys(prefs);
  return bindingRows.find((row) => row.id !== id && keys[row.id] === key)?.id;
}

export function bindingError(prefs: Layout, id: BindingId, key: string) {
  if (!allowed.has(key)) return 'Choose a different key.';
  const other = conflictFor(prefs, id, key);
  if (numbered(id, key) || (other && numbered(other, bindingKeys(prefs)[id])))
    return 'Orbitals and squad orders use the number row.';
  return undefined;
}

export function resetKeys(prefs: Layout): CustomKeys {
  const changes = { ...prefs.customKeys };
  delete changes[prefs.keyPreset ?? 'standard'];
  return changes;
}

/** A confirmed swap is one preference change. Store only differences from the preset. */
export function bindKey(prefs: Layout, id: BindingId, key: string): CustomKeys {
  if (bindingError(prefs, id, key)) return prefs.customKeys ?? {};
  const preset = prefs.keyPreset ?? 'standard';
  const other = conflictFor(prefs, id, key);
  const next = { ...prefs.customKeys?.[preset] };
  const set = (name: BindingId, value: string) => {
    if (layouts[preset][name] === value) delete next[name];
    else next[name] = value;
  };
  if (other) set(other, bindingKeys(prefs)[id]);
  set(id, key);
  return Object.keys(next).length ? { ...prefs.customKeys, [preset]: next } : resetKeys(prefs);
}

/** A released shortcut has no fallback to its old action. Unmanaged menu
 * controls such as Escape pass through. Tab is contextual in the intro. */
export function fieldAction(prefs: Layout, key: string) {
  if (key === 'tab') return prefs.keyPreset === 'classic' ? 'tab' : 'i';
  const name = keyName(key);
  return allowed.has(name) ? layout(prefs).byKey.get(name) : key;
}
