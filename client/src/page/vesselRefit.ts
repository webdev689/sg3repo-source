// The modules page of the vessel's registry: each module with the ordnance it opens ranks for and its price. The one
// chosen shows on the hull, and the gold button buys it.
import type { Menu } from '../platform/messages.ts';
import { hasModule, MODULE_ALLOY, modules } from '../platform/vesselModules.ts';
import type { Menus } from './menu.ts';

export type Orbit = NonNullable<Extract<Menu, { kind: 'commission' }>['orbit']>;

export const refitPage =
  '<div id="refit" hidden><div class="fieldhead">Alloy<b id="alloyHeld"></b></div>' +
  '<div class="set" role="group" aria-labelledby="dialogTitle">' +
  modules
    .map(
      ({ name, opens }, index) =>
        `<button type="button" class="module" id="module${index}"><b>${name}</b><span>Ranks for ${opens}</span>` +
        `<em id="modulePrice${index}"></em></button>`,
    )
    .join('') +
  '</div><p class="note" id="refitNote" role="status"></p><div class="row">' +
  '<button type="button" id="leave">Close</button>' +
  '<button type="button" class="primary" id="upgrade"></button></div></div>';

/** Wires the page over a vessel in `orbit`. `preview` shows the hull with those modules, one bit each. */
export function openRefit(menus: Menus, orbit: Orbit, preview: (fitted: number) => void): void {
  let { modules: fitted, alloy } = orbit;
  let picked = Math.max(
    0,
    modules.findIndex((_module, index) => !hasModule(fitted, index)),
  );
  const show = () => {
    const [owned, short] = [hasModule(fitted, picked), MODULE_ALLOY - alloy];
    menus.part('alloyHeld').textContent = String(alloy);
    for (const index of modules.keys()) {
      menus.part('module' + index).setAttribute('aria-pressed', String(index === picked));
      menus.part('modulePrice' + index).textContent = hasModule(fitted, index) ? 'Upgraded' : `${MODULE_ALLOY} Alloy`;
    }
    menus.part('refitNote').textContent =
      !owned && short > 0
        ? `You need ${short} more Alloy. Missions pay it.`
        : 'Higher ordnance ranks come in a later update.';
    const buy = menus.part<HTMLButtonElement>('upgrade');
    buy.textContent = owned ? 'Upgraded' : 'Upgrade ' + modules[picked]!.name.toLowerCase();
    buy.disabled = owned || short > 0;
  };
  const turn = (open: boolean) => {
    menus.part('registry').hidden = open;
    menus.part('refit').hidden = !open;
    menus.part('dialogTitle').textContent = open ? 'Modules' : 'Your vessel';
    menus.part('turnPage').textContent = open ? 'Registry' : 'Modules';
    preview(open ? fitted | (1 << picked) : fitted);
  };
  let open = false;
  menus.click('turnPage', () => turn((open = !open)));
  for (const index of modules.keys())
    menus.click('module' + index, () => {
      picked = index;
      show();
      preview(fitted | (1 << index));
    });
  menus.click('upgrade', () => {
    menus.choose({ kind: 'module', module: picked });
    fitted |= 1 << picked;
    alloy -= MODULE_ALLOY;
    show();
    // The button that bought it is off now, so a pad's focus stays on the module.
    menus.part('module' + picked).focus();
  });
  menus.click('leave', () => menus.choose({ kind: 'resume' }));
  show();
}
