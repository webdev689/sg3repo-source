// The page's own parts, by their ids.
export const find = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T;
export const say = (id: string, words: string) => (find(id).textContent = words);
export const show = (id: string, on: boolean) => find(id).toggleAttribute('hidden', !on);
export const lit = (id: string, on: boolean) => find(id).classList.toggle('on', on);
export const press = (id: string, act: () => void) => find(id).addEventListener('click', act);

/** A button with a mark before its words. */
export function choice(id: string, mark: string, words: string, act: () => void) {
  const made = document.createElement('button'),
    sign = document.createElement('i');
  sign.textContent = mark;
  made.append(sign, words);
  if (id) made.id = id;
  made.addEventListener('click', act);
  return made;
}
export const options = (id: string, values: readonly string[], names: readonly string[] = values) =>
  find(id).replaceChildren(...values.map((value, i) => new Option(names[i], value)));
