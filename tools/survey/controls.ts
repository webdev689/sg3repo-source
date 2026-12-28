// Shared controls for the terrain survey, its map and the named landing selector.
export const find = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T;
export const button = (id: string) => find<HTMLButtonElement>(id);
export const input = (id: string) => find<HTMLInputElement>(id);
export const list = (id: string) => find<HTMLSelectElement>(id);
export const canvas = (id: string) => find<HTMLCanvasElement>(id);
export const pen = (id: string) => canvas(id).getContext('2d')!;
export const say = (id: string, words: string) => {
  const el = find(id);
  if (el.textContent !== words) el.textContent = words;
};
export const press = (id: string, act: () => void) => button(id).addEventListener('click', act);
export const lit = (id: string, on: boolean) => find(id).classList.toggle('on', on);
export const show = (id: string, on: boolean) => find(id).toggleAttribute('hidden', !on);
export const whole = (value: string, most: number) => Math.max(0, Math.min(most, Math.floor(Number(value)) || 0));
export const km = (metres: number) => (metres / 1000).toFixed(2) + ' km';

export function choice(id: string, mark: string, words: string, act: () => void) {
  const made = document.createElement('button'),
    sign = document.createElement('i');
  sign.textContent = mark;
  made.append(sign, words);
  if (id) made.id = id;
  made.addEventListener('click', act);
  return made;
}
export function options(id: string, values: readonly string[], names: readonly string[] = values) {
  list(id).replaceChildren(...values.map((value, i) => new Option(names[i], value)));
}

export const label = (at: string) =>
  at
    .split('/')[1]!
    .split('-')
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join(' ');

export function hide(on: boolean) {
  document.body.classList.toggle('cinema', on);
  show('reveal', on);
}

export function listWorlds(
  worlds: readonly { name: string }[],
  formations: readonly string[],
  modes: readonly string[],
) {
  options(
    'world',
    worlds.map((_, i) => String(i)),
    worlds.map(({ name }) => name),
  );
  options('formation', formations);
  options('mode', modes);
}

/** The survey keeps the weather still when reduced motion is requested. */
export function weatherButton(on: boolean) {
  lit('hold', on);
  button('hold').setAttribute('aria-pressed', String(on));
  say('hold', on ? 'Resume weather' : 'Hold weather');
}

export function mapGesture(openMap: () => void, radius: () => number, onMap: (at: { x: number; z: number }) => void) {
  canvas('mini').addEventListener('keydown', ({ key }) => key === 'Enter' && openMap());
  canvas('map').addEventListener('click', ({ clientX, clientY }) => {
    const box = canvas('map').getBoundingClientRect(),
      metres = (part: number) => (part * 2 - 1) * radius();
    onMap({ x: metres((clientX - box.left) / box.width), z: metres((clientY - box.top) / box.height) });
  });
}
export function preparingMap(on: boolean) {
  find('brief').setAttribute('aria-busy', String(on));
  for (const id of ['groundActions', 'journey', 'sites', 'places', 'local', 'reroll']) {
    find(id).toggleAttribute('inert', on);
  }
}

export function flightButtons(view: string, free: boolean, walking: boolean) {
  lit('fly', free && !walking);
  say('fly', free && !walking ? 'Reset' : 'Fly');
  button('walk').disabled = view === 'gallery';
  button('walk').setAttribute('aria-pressed', String(walking));
  lit('walk', walking);
  document.body.classList.toggle('free', free);
}

export function testButtons(view: string, on: boolean) {
  say('test', on ? 'Done' : 'Test damage');
  show('test', view !== 'gallery');
  show('charges', on);
  show('sight', on);
  say('damage', 'Aim at the center, or tap a target');
}

export function switchMap(map: boolean) {
  lit('toMap', map);
  lit('toField', !map);
  show('survey', map);
  show('field', !map);
}

export function pickButton(on: boolean) {
  lit('pickStart', on);
  say('pickStart', on ? 'Tap the map to walk' : 'Walk from map');
}

export function routeButton(on: boolean) {
  lit('showRoute', on);
  button('showRoute').setAttribute('aria-pressed', String(on));
  say('showRoute', on ? 'Hide route' : 'Show route');
}
