import type { Paused } from '../platform/messages.ts';
import { unionName } from '../platform/unionTags.ts';
import type { UnionRecord, UnionChoice } from '../platform/union.ts';
import { drawCommanderFace, factionGlyph } from './starfarerArt.ts';
import { badge } from './unionArt.ts';
import { metric, text } from './unionDesk.ts';

import { activeControl } from './pageMotion.ts';
// A vessel's name and paint, asked in one form: as it is first commissioned, and again on the large screen aboard it,
// which asks for the color and the texture of its inside as well.
import { interiorCode, interiorOf, splitInterior } from '../platform/interiors.ts';
import { liveryCode, liveryOf, splitLivery } from '../platform/liveries.ts';
import type { Menu } from '../platform/messages.ts';
import { hullLettering, NAME_LIMIT, nextVessel, vesselError } from '../platform/vesselName.ts';
import type { Menus } from './menu.ts';
import * as forms from './menuText.ts';

/** What the form asks. */
export interface Registered {
  readonly name: string;
  readonly livery: number;
  readonly interior: number;
}

/** Works a vessel's registry form, in the open panel: `tried` hears all of it each time any of it changes, and whether
 *  that was the vessel's inside, which it asks for only where `now` has one, and `entered` all of it with a name that
 *  passes. Always offer a first name and alternatives for players using a pad without a keyboard. Answers what to call
 *  before the form goes, for `tried` to hear the last letters typed. */
export function wireRegistry(
  menus: Menus,
  now: Omit<Registered, 'interior'> & Partial<Registered>,
  tried: (registry: Registered, inside: boolean) => void,
  entered: (registry: Registered) => void,
): () => void {
  const input = menus.part<HTMLInputElement>('hullName');
  const registry = menus.part<HTMLFormElement>('registry');
  menus.unionNames?.();
  const { color, pattern } = splitLivery(now.livery);
  const room = splitInterior(now.interior);
  const config = { livery: color, pattern, interior: room.color, finish: room.finish };
  const code = () => liveryCode(config.livery, config.pattern);
  const registered = (name: string): Registered => ({
    ...{ name, livery: code() },
    interior: interiorCode(config.interior, config.finish),
  });
  let pending: ReturnType<typeof setTimeout> | undefined;
  const tell = (inside = false) => {
    clearTimeout(pending);
    pending = undefined;
    if (activeControl(input)) tried(registered(hullLettering(input.value)), inside);
  };
  const tint = () => {
    const { paint, stripe } = liveryOf(code());
    registry.style.setProperty('--hull', paint);
    registry.style.setProperty('--trim', stripe);
  };
  choose(menus, 'livery', forms.paintNames, config, tint, () => tell());
  choose(
    menus,
    'pattern',
    forms.patternNames,
    config,
    () => undefined,
    () => tell(),
  );
  if (now.interior !== undefined) {
    const coat = () => registry.style.setProperty('--room', interiorOf(config.interior).steel);
    choose(menus, 'interior', forms.interiorNames, config, coat, () => tell(true));
    choose(
      ...([menus, 'finish', forms.finishNames, config] as const),
      () => undefined,
      () => tell(true),
    );
  }
  const update = () => {
    menus.part('counter').textContent = input.value.length + ' / ' + NAME_LIMIT;
    menus.part('err').textContent = '';
    input.removeAttribute('aria-invalid');
  };
  input.value = now.name;
  update();
  tell();
  input.oninput = () => {
    update();
    clearTimeout(pending);
    pending = setTimeout(tell, 150);
  };
  menus.click('suggest', () => {
    input.value = nextVessel(input.value);
    update();
    tell();
  });
  registry.onsubmit = (event) => {
    event.preventDefault();
    const name = hullLettering(input.value);
    const error = vesselError(name);
    if (error) {
      menus.part('err').textContent = error;
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    clearTimeout(pending);
    entered(registered(name));
  };
  return () => {
    if (pending !== undefined) tell();
  };
}

export function openCommission(menus: Menus, menu: Extract<Menu, { kind: 'commission' }>): void {
  menus.panel.innerHTML = forms.commissionCard(menu.recruit);
  wireRegistry(
    menus,
    menu,
    ({ name: vessel, livery }) => menus.choose({ kind: 'livery', livery, vessel }),
    ({ name, livery }) => menus.choose({ kind: 'commission', name, livery }),
  );
}

/** One selector's control: its arrows and swatches move `config[key]` through `list`; `shown` shows what it chose,
 *  each time, and `changed` tells the game, each time the player changes it. The update it does, to call again. */
export function choose(
  menus: Menus,
  key: string,
  list: readonly string[],
  config: Record<string, number>,
  shown: () => void,
  changed: () => void,
): (told?: boolean) => void {
  const picks = forms.picksOf(key);
  const update = (told = true) => {
    const chosen = config[key] ?? 0;
    menus.part('v' + key).textContent = list[chosen] ?? '';
    if (picks)
      for (let j = 0; j < picks.length; j++)
        menus.part('pick-' + key + j).setAttribute('aria-pressed', String(j === chosen));
    shown();
    if (told) changed();
  };
  for (const step of [-1, 1])
    menus.click((step === 1 ? 'r' : 'l') + key, () => {
      config[key] = ((config[key] ?? 0) + step + list.length) % list.length;
      update();
    });
  if (picks)
    for (let j = 0; j < picks.length; j++)
      menus.click('pick-' + key + j, () => {
        config[key] = j;
        update();
      });
  update(false);
  return update;
}

export function openCreate(menus: Menus, menu: Extract<Menu, { kind: 'create' }>): void {
  menus.panel.innerHTML = forms.createCard(menu.options, menu.vesselName);
  menus.part('callsign').textContent = menu.alias;
  const look: Record<string, number> = { ...menu.look };
  const original = { ...look };
  let facing = 0;
  const rotate = (direction: -1 | 0 | 1) => {
    const views = ['Front', 'Front R', 'Right', 'Rear R', 'Rear', 'Rear L', 'Left', 'Front L'];
    facing = direction === 0 ? 0 : (facing + direction + views.length) % views.length;
    menus.part('heading').textContent = views[facing]!;
    menus.choose({ kind: 'turnCommander', direction });
  };
  menus.click('turnLeft', () => rotate(-1));
  menus.click('turnRight', () => rotate(1));
  const told = () => menus.choose({ kind: 'look', look: { ...look } });
  const redraw = forms
    .features(menu.options)
    .map(([key, list]) => choose(menus, key, list, look, () => menus.drawPortrait(), told));
  menus.click('undoLook', () => {
    Object.assign(look, original);
    rotate(0);
    for (const update of redraw) update(false);
    told();
  });
  menus.click('go', () => menus.choose({ kind: 'confirmLook' }));
  menus.drawPortrait();
}

/** Only legacy profiles still receive a weapon through the field record. */
export function openHistory(menus: Menus, menu: Extract<Menu, { kind: 'history' }>): void {
  menus.panel.innerHTML = forms.historyCard(menu.vesselName);
  menus.part('callsign').textContent = menu.alias;
  const history: Record<string, number> = { origin: menu.origin, path: menu.path };
  const showMemory = () => {
    const path = history['path'] ?? 0;
    menus.part('memory').textContent = forms.memoryOf({ origin: history['origin'] ?? 0, path });
    if (!menu.issue) return;
    const gun = menu.issue[path];
    menus.part('issued').textContent = gun?.name ?? 'Random issue';
    const glyph = menus.part('starterIcon');
    glyph.hidden = !gun;
    if (gun) glyph.style.setProperty('--gun', String(gun.icon));
  };
  const told = () => menus.choose({ kind: 'history', origin: history['origin'] ?? 0, path: history['path'] ?? 0 });
  choose(menus, 'origin', forms.originList, history, showMemory, told);
  choose(menus, 'path', forms.historyList, history, showMemory, told);
  menus.click('editLook', () => menus.choose({ kind: 'editLook' }));
  menus.click('go', () => menus.choose({ kind: 'confirmHistory' }));
  menus.drawPortrait();
}

/** Patch only these slots. The player may be in the middle of renaming a vessel
 * or trying on their regular wardrobe when the registry replies. */
function showProfile(panel: HTMLElement, record: UnionRecord | null, pledge?: string) {
  const faction = record?.foundry ?? pledge;
  const mark = record?.sigil ? badge(record.sigil) : '';
  const foundry = panel.querySelector<HTMLElement>('[data-hull-foundry]');
  if (foundry) foundry.innerHTML = faction ? factionGlyph(faction) + text(faction) : 'Foundry · No pledge';
  const slot = panel.querySelector<HTMLButtonElement>('#unionGear');
  if (slot) {
    slot.disabled = !record?.owned || !record.sigil;
    slot.innerHTML =
      record?.equipped && record.sigil
        ? mark + ' [' + text(record.tag) + ']'
        : 'Union · ' + (record?.owned && record.sigil ? 'Equip' : 'Empty');
    slot.title = !record?.sigil
      ? 'Join a Union to display its insignia'
      : !record.owned
        ? 'Purchase a Vessel Insignia from the Unionmaster'
        : 'Change Union equipment';
  }
  for (const wallet of panel.querySelectorAll<HTMLElement>('[data-writs]')) {
    wallet.hidden = !record;
    wallet.innerHTML = record ? mark + ' Writs <b>' + metric(record.writs) + '</b>' : '';
  }
  const outfit = panel.querySelector<HTMLButtonElement>('[data-union-outfit]');
  if (outfit) {
    outfit.hidden = !record?.sigil;
    outfit.innerHTML = record?.outfit ? mark + ' Union outfit on' : 'Union equipment';
  }
}

// Scope private balances to this page's menu and the authenticated slot.
const profiles = new WeakMap<HTMLElement, UnionRecord>();
export function unionFields(panel: HTMLElement, slot: number, run: Paused | null, update?: UnionRecord | null) {
  if (update === null) profiles.delete(panel);
  else if (update) profiles.set(panel, update);
  const record = profiles.get(panel);
  const own = record && record.slot === slot && !run?.anonymous ? record : null;
  showProfile(panel, own, run?.pledge);
  if (run)
    for (const label of panel.querySelectorAll('[data-alias]'))
      label.textContent = run.anonymous ? 'Commander' : unionName(run.alias, own?.tag);
  // The portrait beside the figure wears the coat the figure does.
  const coat = own?.outfit ? own.sigil : undefined;
  if (run?.commanderLook)
    for (const face of panel.querySelectorAll<HTMLCanvasElement>('[data-command-face]'))
      drawCommanderFace(face, run.commanderLook, coat).catch(() => undefined);
}

export function unionChoice(target: Element): UnionChoice | undefined {
  if (target.closest('#unionGear,[data-union-outfit]')) return { kind: 'union', action: 'equipment' };
  if (target.closest('#unionOpen')) return { kind: 'union', action: 'social' };
  return undefined;
}
