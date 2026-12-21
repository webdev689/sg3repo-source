// UI 09. The field HUD and inspection use the same Armory glyphs and readings.
// The mission supplies remaining time. Drawing or pausing never advances it.
export const shapes = {
  fast: 'M3 5l7 7-7 7m9-14 7 7-7 7',
  cycle: 'M19 9a8 8 0 1 0 .4 5M19 3v6h-6M12 8v4l3 2',
  focus: 'M12 2v5m0 10v5M2 12h5m10 0h5M5 9a8 8 0 0 1 4-4m6 0a8 8 0 0 1 4 4m0 6a8 8 0 0 1-4 4m-6 0a8 8 0 0 1-4-4m6-3h2',
  well: 'M4 12a8 8 0 1 1 12 7m-4 1a8 8 0 0 1-6-3M2 17 22 7M9 12a3 3 0 1 1 6 0 3 3 0 1 1-6 0',
  medic: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  wave: 'M3 12h4l3-9 4 18 3-9h4M5 5l1 1m12 12 1 1',
  planet: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M5 7h8l2 2h4M4 14h5l3 3h7M8 11h3',
  frost: 'M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M3 11l4-2-1-4M18 19l-1-4 4-2M3 13l4 2-1 4M18 5l-1 4 4 2',
  reserve: 'M3 20V8l2-4 2 4v12zM10 20V8l2-4 2 4v12zM17 20V8l2-4 2 4v12zM3 16h4m3 0h4m3 0h4',
  skull: 'M4 15V8l4-4h8l4 4v7l-4 2v3H8v-3zM8 10l2 2H8zm8 0-2 2h2zM12 17v3',
  pulse: 'M2 12h4l3-8 5 16 3-8h5M15 6h6m-3-3v6',
  pressure: 'M4 18a10 10 0 1 1 16 0H4zM12 15l5-7M5 12h2m5-7v2m5 5h2M11 15h2',
  guard: 'M4 4l8-2 8 2v8l-8 9-8-9zM8 9h8m-6 4h4',
  heat: 'M10 3c3 7-6 9-3 15 2 4 9 4 11-1 2-6-2-9-4-11l-1 5zM11 20l1-5 2 5',
  pierce: 'M6 4v6m0 4v6m7-16v6m0 4v6M2 12h19m-4-4 4 4-4 4',
  supply: 'M3 8h18v12H3zM6 4h12v4H6zM12 11v6m-3-3h6',
};

export interface WeaponEffect {
  name: string;
  value: string;
  icon: keyof typeof shapes;
  tag: string;
  ms?: number;
  count?: number;
  ratio?: number;
  cooldown?: boolean;
}

export function effectTime(remaining: number) {
  return remaining <= 0 ? '0s' : (Math.ceil(remaining / 100) / 10).toFixed(1) + 's';
}

/** Bound to the equipped slot on a single mission tick. Issued guns have no roll. */
export interface WeaponEffectSnapshot {
  readonly weapon: string;
  readonly effects: readonly WeaponEffect[];
}

export function currentEffects(snapshot: WeaponEffectSnapshot | undefined, weapon: string | null | undefined) {
  if (!weapon || snapshot?.weapon !== weapon) return undefined;
  return snapshot.effects;
}

const empty: readonly WeaponEffect[] = [];

/** A passive or an idle trigger only appears in inspection. */
export function visibleEffects(effects?: readonly WeaponEffect[]): readonly WeaponEffect[] {
  if (!effects?.length) return empty;
  return effects.filter((effect) => effect.tag !== 'Ready' && effect.tag !== 'Passive');
}

const colors: Partial<Record<WeaponEffect['icon'], string>> = {
  well: '#e2b2ff',
  planet: '#ff9481',
  heat: '#ff9481',
  skull: '#ff9481',
  focus: '#9edaff',
  pressure: '#9edaff',
  frost: '#9edaff',
  medic: '#a4f7b5',
  guard: '#a4f7b5',
};

/** Time and stacks can coexist. Keep the count in a corner when the clock is present. */
export function buffIcon(effect: WeaponEffect) {
  const color = effect.cooldown ? '#ffca78' : effect.tag === 'Cold' ? '#9edaff' : (colors[effect.icon] ?? '#76f4da');
  const count = effect.count !== undefined ? String(effect.count) : effect.tag.startsWith('×') ? effect.tag : '';
  const clock = effect.ms === undefined ? '' : effectTime(effect.ms);
  return {
    path: shapes[effect.icon],
    color,
    time: clock || count,
    badge: clock ? count.replace(/^×/, '') : '',
    ratio: Math.min(1, Math.max(0, effect.ratio ?? 1)),
  };
}
