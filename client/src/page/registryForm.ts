import { activeControl } from './pageMotion.ts';
// A vessel's name and paint, asked in one form: as it is first commissioned, and again on the large screen aboard it,
// which asks for the color and the texture of its inside as well.
import { interiorCode, interiorOf, splitInterior } from '../platform/interiors.ts';
import { liveryCode, liveryOf, splitLivery } from '../platform/liveries.ts';
import type { Menu } from '../platform/messages.ts';
import { hullLettering, NAME_LIMIT, nextVessel, vesselError } from '../platform/vesselName.ts';
import type { Menus } from './menu.ts';
import { choose } from './menuForms.ts';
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
