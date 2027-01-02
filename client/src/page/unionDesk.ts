import { pilotName } from '../platform/pilotGlyph.ts';
import type { UnionAction, UnionView, Sigil, Item, Prop, RoomPlan } from '../../../shared/union/types.ts';
import type { UnionPlace, Passenger } from '../platform/union.ts';
import { plainText as text } from './starfarerService.ts';
import { sigilKey } from '../platform/unionSigil.ts';
import { enamels, tints } from '../../../shared/union/catalog.ts';
export { text };
export type Tab =
  | 'Orders'
  | 'Members'
  | 'Recruit'
  | 'Directory'
  | 'Charter'
  | 'Market'
  | 'Equipment'
  | 'Frigate'
  | 'Build'
  | 'Archive'
  | 'Invites';
export const metric = (n: number) => n.toLocaleString('en-US');
export const reading = (value: string | number) => `<span class="uhNumber">${value}</span>`;
export const heading = (title: string, detail = '') =>
  `<div class="uhHeading"><h2>${title}</h2><i></i><small>${detail}</small></div>`;
export const info = (title: string, detail: string, numeric = true) =>
  `<div class="uhInfo"><small>${title}</small><strong${numeric ? ' class="uhNumber"' : ''}>${detail}</strong></div>`;
export const placeName = (name: string) => text(name ? name.charAt(0).toUpperCase() + name.slice(1) : 'None');
export const progress = (n: number, goal: number, label: string) =>
  `<progress aria-label="${text(label)}" value="${Math.min(n, goal)}" max="${goal}">${n} / ${goal}</progress>`;
// Keep the target ID in a member prompt. Two commanders in the same Union can share a callsign.
type Prompt = string | readonly [before: string, member: string, after: string];
interface Options {
  label?: string;
  disabled?: boolean;
  selected?: boolean;
  css?: string;
  note?: string;
  hint?: string;
  /** The rest of its attributes, such as the ink of a tile. */
  more?: string;
}
const firstSigil: Sigil = { base: 5, mark: 11, tint: 1, pattern: 3, accent: 0, metal: 2, frame: 3 };
export class Desk {
  view!: UnionView;
  place: UnionPlace = 'social';
  crew: Passenger[] = [];
  docked = false;
  tab: Tab = 'Invites';
  name = '';
  tag = '';
  query = '';
  inspectedMember = '';
  pledge = '';
  sigil: Sigil = firstSigil;
  layer = 0;
  code = '';
  past: Sigil[] = [];
  future: Sigil[] = [];
  private registered = '';
  private original = firstSigil;
  get modified() {
    return sigilKey(this.sigil) !== sigilKey(this.original);
  }
  // A changing roster, a different page or a delayed receipt must not replace
  // the editor's local selections. Reset always targets the latest published mark.
  followCharter() {
    const current = this.view.union;
    const tag = current?.tag ?? '';
    const latest = current?.sigil ?? firstSigil;
    const changed = this.registered !== tag;
    if (changed || (!this.modified && sigilKey(this.original) !== sigilKey(latest))) {
      this.sigil = latest;
      this.past = [];
      this.future = [];
      if (changed) {
        this.layer = 0;
        this.code = '';
        this.name = this.tag = '';
      }
    }
    this.original = latest;
    this.registered = tag;
  }
  revise(sigil: Sigil = this.original) {
    if (sigilKey(sigil) === sigilKey(this.sigil)) return;
    if (this.past.length >= 64) this.past.shift();
    this.past.push(this.sigil);
    this.sigil = sigil;
    this.future = [];
  }
  undo(redo = false) {
    const next = (redo ? this.future : this.past).pop();
    if (!next) return;
    (redo ? this.past : this.future).push(this.sigil);
    this.sigil = next;
  }
  slot: Item = 'insignia';
  /** Whether the card shows the commander's own `slot`, not the Unionmaster's. */
  held = false;
  page = 0;
  filter = 'All';
  log = false;
  paint = 0;
  light = 0;
  spatial = true;
  plan: RoomPlan | undefined;
  arranging = false;
  placing: Prop = 'sofa';
  moving = 0;
  x = -1;
  z = -1;
  turn = 0;
  dirty = false;
  keys: (() => void)[] = [];
  busy = false;
  notice = '';
  failed = false;
  confirm: { message: Prompt; action: UnionAction } | undefined;
  run: (action: UnionAction) => void = () => {};
  get foreman() {
    return this.view.me.rank !== 'Member';
  }
  get counter() {
    return this.place === 'vendor';
  }
  get aboard() {
    return !!this.view.me.aboard && this.view.me.aboard === this.view.me.tag;
  }
  get passage() {
    return this.counter || this.docked || !!this.view.me.aboard;
  }
  get tabs(): Tab[] {
    if (this.place === 'equipment') return ['Equipment'];
    const { union, me } = this.view;
    if (!union) {
      const tabs: Tab[] = ['Invites', 'Directory', 'Charter'];
      if (Object.values(me.owned).some((count) => count > 0)) tabs.push('Equipment');
      return tabs;
    }
    return [
      'Orders',
      'Members',
      ...(me.rank === 'Member' ? ['Invites' as const] : []),
      ...(this.foreman ? ['Recruit' as const] : []),
      'Directory',
      'Frigate',
      ...(union.ship && this.aboard ? ['Build' as const] : []),
      ...(this.counter ? ['Market' as const] : []),
      'Equipment',
      'Archive',
      ...(this.foreman ? ['Charter' as const] : []),
    ];
  }
  select(tab: Tab) {
    this.plan = undefined;
    this.arranging = false;
    this.tab = tab;
    this.confirm = undefined;
    this.page = 0;
    this.query = '';
    this.inspectedMember = '';
    this.filter = 'All';
    this.held = false;
    this.notice = '';
    const ship = this.view.union?.ship;
    if (ship && !this.dirty) {
      this.paint = ship.paint;
      this.light = ship.light;
    }
    this.followCharter();
  }
  button(content: string, fire: () => void, options: Options = {}) {
    const { label, disabled, selected, css, note, hint, more } = options;
    return `<button type="button" data-act="${this.keys.push(fire) - 1}" class="${css ?? ''}"${label ? ` aria-label="${text(label)}"` : ''}${note ? ` data-stock="${text(note)}"` : ''}${hint ? ` title="${text(hint)}"` : ''}${disabled ? ' disabled' : ''}${selected !== undefined ? ` aria-pressed="${selected}"` : ''}${more ? ' ' + more : ''}>${content}</button>`;
  }
  link(tab: Tab, label: string = tab) {
    return this.button(label, () => this.select(tab));
  }
  send(action: UnionAction, message?: Prompt) {
    if (this.busy) return;
    if (message) this.confirm = { action, message };
    else {
      this.confirm = undefined;
      this.busy = true;
      this.notice = '';
      this.run(action);
    }
  }
  action(label: string, action: UnionAction, message?: Prompt, disabled = false, css = '') {
    return this.button(label, () => this.send(action, message), { disabled: disabled || this.busy, css });
  }
  colors(label: string, value: number, change: (n: number) => void) {
    return `<fieldset><legend>${label}</legend><div class="uhSwatches">${tints.map((color, index) => this.button(`<i style="background:${color}"></i>`, () => change(index), { label: label + ' ' + enamels[index], selected: value === index })).join('')}</div></fieldset>`;
  }
  who(id: string) {
    const person = this.view.people.find((entry) => entry.id === id);
    if (!person) return 'Former member';
    const name = text(person.name) + (person.tag ? ` <em>[${text(person.tag)}]</em>` : '');
    return person.ai ? pilotName(name) : name;
  }
  confirmationText(message: Prompt) {
    if (typeof message === 'string') return text(message);
    const [before, member, after] = message;
    return text(before) + this.who(member) + text(after);
  }
  search(what: string) {
    return `<input data-model="query" type="search" autocomplete="off" aria-label="Find ${what}" value="${text(this.query)}" placeholder="Find ${what}" size="${what.length + 5}">`;
  }
  list<T>(entries: T[], draw: (row: T) => string, empty: string) {
    if (!entries.length) return `<p>${empty}</p>`;
    const limit = 10;
    const pages = Math.ceil(entries.length / limit);
    this.page = Math.max(0, Math.min(this.page, pages - 1));
    const first = this.page * limit;
    return `${pages > 1 ? `<div class="uhActions">${this.button('Previous', () => this.page--, { disabled: this.page === 0 })}<small>Page ${reading(this.page + 1 + ' / ' + pages)} · ${reading(entries.length)} results</small>${this.button('Next', () => this.page++, { disabled: this.page === pages - 1 })}</div>` : ''}${entries
      .slice(first, first + limit)
      .map(draw)
      .join('')}`;
  }
}
