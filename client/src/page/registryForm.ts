// A vessel's name and paint, asked in one form: as it is first commissioned, and again on the large screen aboard it.
import { liveryCode, liveryOf, splitLivery } from '../platform/liveries.ts';
import type { Menu } from '../platform/messages.ts';
import { hullLettering, NAME_LIMIT, nextVessel, vesselError } from '../platform/vesselName.ts';
import type { Menus } from './menu.ts';
import { choose } from './menuForms.ts';
import * as forms from './menuText.ts';

/** Works a vessel's registry form, in the open panel: `tried` hears its name and paint each time they change, and
 *  `entered` a name that passes. Always offer a first name and alternatives for players using a pad without a
 *  keyboard. Answers what to call before the form goes, for `tried` to hear the last letters typed. */
export function wireRegistry(
  menus: Menus,
  now: { readonly name: string; readonly livery: number },
  tried: (vessel: string, livery: number) => void,
  entered: (name: string, livery: number) => void,
): () => void {
  const input = menus.part<HTMLInputElement>('hullName');
  const registry = menus.part<HTMLFormElement>('registry');
  const { color, pattern } = splitLivery(now.livery);
  const config = { livery: color, pattern };
  const code = () => liveryCode(config.livery, config.pattern);
  let pending: ReturnType<typeof setTimeout> | undefined;
  const tell = () => {
    clearTimeout(pending);
    pending = undefined;
    if (input.isConnected) tried(hullLettering(input.value), code());
  };
  const tint = () => {
    const { paint, stripe } = liveryOf(code());
    registry.style.setProperty('--hull', paint);
    registry.style.setProperty('--trim', stripe);
  };
  choose(menus, 'livery', forms.paintNames, config, tint, tell);
  choose(menus, 'pattern', forms.patternNames, config, () => undefined, tell);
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
    entered(name, code());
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
    (vessel, livery) => menus.choose({ kind: 'livery', livery, vessel }),
    (name, livery) => menus.choose({ kind: 'commission', name, livery }),
  );
}
