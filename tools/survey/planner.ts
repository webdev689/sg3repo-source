// Where to and what for, before a mission: a world's regions, and the open zone or the objective in the one picked.
import { provinces } from '../../client/src/mission/operations/provinces.ts';
import { landingSeed, orders } from './landings.ts';

const find = (id: string) => document.getElementById(id)!;
const say = (id: string, words: string) => (find(id).textContent = words);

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
function activity(kind: string, name: string, size: string, act?: () => void) {
  const made = document.createElement(act ? 'button' : 'div'),
    [what, title, note] = ['small', 'b', 'span'].map((tag) => document.createElement(tag));
  [what!.textContent, title!.textContent, note!.textContent] = [kind, name, size];
  made.append(what!, note!, title!);
  if (act) made.addEventListener('click', act);
  return made;
}

export class Planner {
  /** The objective is picked, which holds a built place, and not the open zone. */
  held = true;
  /** The world and the region a mission is set in. */
  where = '';
  private readonly names: Readonly<Record<string, readonly string[]>>;
  private readonly picked: (seed: number) => void;

  constructor(names: Planner['names'], picked: Planner['picked']) {
    this.names = names;
    this.picked = picked;
  }
  /** Shows what is picked. Land from any other seed has no name. */
  show(world: number, seed: number) {
    const { id, name } = provinces[world]!,
      { zone, objective, dungeon } = orders[id]!,
      names = this.names[id]!,
      at = names.findIndex((_name, i) => landingSeed(world, i) === seed),
      region = names[at] ?? `Seed ${seed}`;
    this.where = `${name} / ${region}`;
    say('world-name', `Deployment / ${name}`);
    say('region-name', region);
    find('regions').replaceChildren(
      ...names.map((title, i) => {
        const made = choice('', String(i + 1), title, () => this.picked(landingSeed(world, i)));
        made.classList.toggle('on', i === at);
        return made;
      }),
    );
    const pick = (held: boolean) => () => {
      this.held = held;
      this.picked(seed);
    };
    const open = activity('Open zone', zone[0], '800 m', pick(false)),
      built = activity('Objective', objective[0], '200 m', pick(true));
    open.classList.toggle('on', !this.held);
    built.classList.toggle('on', this.held);
    find('activities').replaceChildren(open, built, activity('Dungeon', dungeon, 'Not made yet'));
    say('order', `${(this.held ? objective : zone)[1]}.`);
  }
}
