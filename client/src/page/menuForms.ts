import { turnPages } from './pageMotion.ts';
import type { EvidenceBook } from './evidenceBook.ts';
import { evidenceContents } from './evidenceCard.ts';
import { bindingDialog, inspect, showInspection } from './inspect.ts';
import { reading, fill, presetHint, keyGrid } from './settingsPanel.ts';
import { soloRoster } from '../platform/social.ts';
import {
  socialActions,
  socialGroups,
  playerById,
  socialMore,
  socialOptions,
  type SocialSnapshot,
  type SocialAction,
  type SocialHost,
} from '../platform/social.ts';
import { handleNotice, newNotice } from './departureBoard.ts';
import { contactById, watchOrder, watchRequests } from './watchPanel.ts';
import { actionWords, equippedRoster, groupHeading, groupList, playerDetails } from './socialPanel.ts';

import type { TitleList } from './titleBand.ts';
import { wireTitles } from './titlesCard.ts';
import { bannerIds, bannerChoice, design, fabric, liveLabel, type BannerBook } from './commanderBanner.ts';
import { options, style } from '../../../shared/crew/look.ts';
import { pieceNote } from './commanderWardrobe.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import type { Readings } from './starfarerCard.ts';
import { drawStarfarer, drawCommanderFace } from './starfarerArt.ts';
import { pauseControls } from './menuPauseText.ts';
import {
  isKeyPreset,
  isOrdnanceMode,
  bindingKeys,
  bindingRows,
  ordnanceHint,
  selectedPreset,
} from '../platform/keyBindings.ts';
import type { Look, Paused, Prefs, ToGame } from '../platform/messages.ts';
import type { Piece } from '../platform/wardrobe.ts';

/** A portrait whose art failed to load stays blank: the game plays on, and the page reports no fault for it. */
const blank = () => undefined;

/** Update the visible banner and the snapshot used when the crew or a dialog redraws this menu. */
export function refreshReturn(panel: ParentNode, paused: Paused | null, value: string | null) {
  if (!paused?.shared || paused.alone) return paused;
  const banner = panel.querySelector('[data-live]');
  if (banner) {
    banner.toggleAttribute('data-return', !!value);
    banner.textContent = liveLabel(value);
  }
  return { ...paused, returnIn: value };
}

export { choose, openCreate, openHistory } from './registryForm.ts';

function wireBanners(root: HTMLElement, book?: BannerBook) {
  const keys = root.querySelectorAll<HTMLButtonElement>('[data-glyph]');
  for (const btn of keys)
    btn.onclick = () => {
      const id = Number(btn.dataset['glyph']);
      if (!book?.equip || !bannerIds(book.earned).has(id) || bannerChoice(book) === id) return;
      book.equip(id);
      const active = bannerChoice(book);
      for (const panel of root.querySelectorAll('header .pFabric, .ccSample .pFabric'))
        panel.outerHTML = fabric(active);
      root.querySelector('#ccSelected')!.textContent = design(active).name;
      for (const key of keys) key.setAttribute('aria-pressed', String(Number(key.dataset['glyph']) === active));
    };
}

/** Clothes the player picks on the ID: to wear, or only to see on the figure (`trying`). */
type Dress = (outfit: number, headset: number, trying: boolean) => void;

/** The ID's outfit and headwear, each opening its own rack. */
function wireSlots(root: HTMLElement, changed: () => void) {
  const slots = root.querySelectorAll<HTMLButtonElement>('[data-slot]');
  for (const slot of slots)
    slot.onclick = () => {
      for (const other of slots) other.setAttribute('aria-pressed', String(other === slot));
      for (const rack of root.querySelectorAll<HTMLElement>('[data-rack]'))
        rack.inert = rack.dataset['rack'] !== slot.dataset['slot'];
      changed();
    };
}

/** The outfits and headwear: one they have is worn, and one they do not is only tried on, until another is picked or
 *  the ID closes. Returns what puts the figure back in what is worn. */
function wireWardrobe(root: HTMLElement, look: Look, dress?: Dress) {
  const worn = style(look);
  const tiles = root.querySelectorAll<HTMLButtonElement>('[data-wear]');
  const pieceOf = ({ dataset }: HTMLElement) =>
    ({ piece: dataset['wear'] === 'outfit' ? 'outfit' : 'headset', id: Number(dataset['piece']) }) as const;
  const faces = () => {
    const drawn = { ...look, outfit: worn.outfit, headset: worn.headset };
    for (const target of root.querySelectorAll<HTMLCanvasElement>('[data-command-face]'))
      drawCommanderFace(target, drawn).catch(blank);
    for (const tile of tiles) {
      const { piece, id } = pieceOf(tile);
      drawCommanderFace(tile.querySelector('canvas')!, { ...drawn, [piece]: id }).catch(blank);
    }
  };
  const show = (shown: Readonly<Record<Piece, number>>) => {
    for (const tile of tiles) {
      const { piece, id } = pieceOf(tile);
      tile.setAttribute('aria-pressed', String(shown[piece] === id));
      tile.toggleAttribute('data-worn', worn[piece] === id);
      if (shown[piece] !== id) continue;
      root.querySelector(`[data-note="${piece}"]`)!.innerHTML = pieceNote(piece, id, worn[piece] === id);
      root.querySelector(`[data-value="${piece}"]`)!.textContent = options[piece][worn[piece]]!;
    }
  };
  let trying = false;
  const undress = () => {
    if (!trying) return;
    trying = false;
    show(worn);
    dress?.(worn.outfit, worn.headset, true);
  };
  for (const tile of tiles)
    tile.onclick = () => {
      const { piece, id } = pieceOf(tile);
      if (worn[piece] === id) return undress();
      trying = 'locked' in tile.dataset;
      if (!trying) worn[piece] = id;
      const shown = { ...worn, [piece]: id };
      show(shown);
      dress?.(shown.outfit, shown.headset, trying);
      if (!trying) faces();
    };
  faces();
  root.querySelector('#ccCard')?.addEventListener('close', undress);
  return undress;
}

export function wireCommander(
  root: HTMLElement,
  look?: Look,
  book?: BannerBook,
  titles?: TitleList,
  dress?: Dress,
  archive?: EvidenceBook,
) {
  wireBanners(root, book);
  wireSlots(root, look ? wireWardrobe(root, look, dress) : blank);
  if (titles && root.querySelector('#tiCard')) wireTitles(root, titles);
  if (root.querySelector('#fundOpen')) inspect(root, '#fund');
  if (root.querySelector('#ccOpen')) inspect(root, '#cc', '.ccProfile .pHead');
  if (root.querySelector('#ccLogOpen')) inspect(root, '#ccLog', '.ccLatest');
  if (archive && root.querySelector('#evOpen')) wireEvidence(root, archive);
}

export function wireEvidence(root: HTMLElement, archive: EvidenceBook) {
  const card = inspect(root, '#ev');
  const body = card.querySelector<HTMLElement>('.evBody')!;
  const choosePage = (action: string) => {
    archive.turn(action);
    body.innerHTML = evidenceContents(archive);
    const selected = action.startsWith('entry-');
    const focus = selected ? 'browse' : action;
    const button = body.querySelector<HTMLButtonElement>('[data-ev="' + focus + '"]:enabled');
    const current = body.querySelector<HTMLButtonElement>('[aria-current="true"]');
    if (selected || action === 'browse') card.scrollTop = 0;
    if (action === 'browse' && current) {
      const list = current.closest<HTMLElement>('.evIndex')!;
      current.focus({ preventScroll: true });
      list.scrollTop = current.offsetTop - (list.clientHeight - current.clientHeight) / 2;
      return;
    }
    button?.focus({ preventScroll: true });
  };
  body.onclick = (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('[data-ev]');
    const action = button?.dataset['ev'];
    if (action && !button?.disabled) choosePage(action);
  };
  card.addEventListener('keydown', (event) => {
    if (archive.browsing || archive.list.length < 2 || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    if (!event.repeat) choosePage(event.key === 'ArrowLeft' ? 'previous' : 'next');
  });
}

export function wireWeapon(root: HTMLElement) {
  const primary = root.querySelector<HTMLButtonElement>('#sfGunOpen');
  const secondary = root.querySelector<HTMLButtonElement>('#sfSecondaryOpen');
  if (!primary || !secondary) return inspect(root, '#sfGun');
  let origin = primary;
  const dialog = inspect(root, '#sfGun', undefined, () => origin);
  for (const opener of [primary, secondary])
    opener.onclick = () => {
      origin = opener;
      for (const section of dialog.querySelectorAll<HTMLElement>('.sfIssued'))
        section.hidden = section.hasAttribute('data-secondary') !== (opener === secondary);
      showInspection(dialog);
    };
  return dialog;
}

export function wireStarfarer(root: HTMLElement, person: Starfarer, run: Readings) {
  for (const canvas of root.querySelectorAll<HTMLCanvasElement>('[data-star]'))
    drawStarfarer(canvas, person, canvas.dataset['star'] === 'body' ? 'body' : 'portrait', run).catch(blank);
  return inspect(root, '#sf', '.sfProfile .pDock,.sfProfile .pHead');
}

/** Keep the track, spoken value and readout together, including pad changes. */
export function updateSetting(control: HTMLInputElement) {
  if (control.type !== 'range' || control.dataset['unit'] === undefined) return;
  const amount = reading(control.valueAsNumber, control.dataset['unit']);
  control.style.setProperty('--fill', fill(control.valueAsNumber, Number(control.min), Number(control.max)));
  control.setAttribute('aria-valuetext', amount);
  control.parentElement!.querySelector('output')!.textContent = amount;
}
export function wireSettings(section: HTMLElement) {
  const buttons = Array.from(section.querySelectorAll<HTMLButtonElement>('button[data-category]'));
  const pages = Array.from(section.querySelectorAll<HTMLElement>('[data-settings]'));
  const show = (active: HTMLButtonElement, animate = true) => {
    const category = active.dataset['category']!;
    section.dataset['category'] = category;
    for (const button of buttons) button.setAttribute('aria-pressed', String(button === active));
    const activePage = pages.find((panel) => panel.dataset['settings'] === category);
    if (activePage) turnPages(pages, activePage, animate);
  };
  for (const button of buttons) button.onclick = () => show(button);
  if (buttons.length)
    show(buttons.find((btn) => btn.dataset['category'] === section.dataset['category']) ?? buttons[0]!, false);
  for (const slider of section.querySelectorAll<HTMLInputElement>('input[type=range]'))
    slider.addEventListener('input', () => updateSetting(slider));
}

/** Says under the settings whether this browser `keeps` them. */
export function noteSettings(panel: HTMLElement, keeps: boolean) {
  const note = panel.querySelector('.stFoot [role="status"]')?.lastChild;
  if (note) note.textContent = keeps ? 'Saved on this device.' : 'This session only: device storage is unavailable.';
}

// An open card follows a specific account across roster refreshes, never an
// index. The original button may have moved by the time the dialog closes.
export function wireSocial(
  root: HTMLElement,
  host: SocialHost | undefined,
  fallback: SocialSnapshot,
  banner?: BannerBook,
  titles?: TitleList,
) {
  const page = root.querySelector<HTMLElement>('#pauseView2')!;
  const box = root.querySelector<HTMLElement>('#soBody')!;
  const finder = root.id === 'rlMount';
  const tab = root.querySelector<HTMLButtonElement>(finder ? '#rlBack' : '#pauseTab2')!;
  let selected = '',
    group = '',
    message = '',
    disposed = false;
  let binding: string | undefined;
  let owner: string | undefined;
  const pending = new Map<string, SocialAction>();
  const draft = newNotice();
  let inspection = 0;
  let displayed = '';
  const rendered = new Map<string, string>();
  const joining = () => [...pending.values()].includes('join');
  /** Something can be asked of others: the game is online, and the player's account is named. */
  const connected = () => !!host?.act && current.account === 'named';
  let current = read();
  const form = page.querySelector<HTMLFormElement>('.soAdd')!;
  const field = form.querySelector<HTMLInputElement>('input')!;
  const added = form.querySelector<HTMLElement>('[role=status]')!;
  // Not `:focus-within`, which the menu does not match while a card is open over it.
  const panelFocus = () => root.querySelector<HTMLElement>(':focus');
  function read() {
    try {
      const entry = host?.snapshot() ?? fallback;
      // A new sign-in cannot inherit another account's open card.
      if (
        !entry.selfId ||
        (binding && binding !== entry.selfId) ||
        (owner && entry.postedBy && owner !== entry.postedBy)
      )
        throw new Error('Owner changed');
      owner ??= entry.postedBy;
      const view = equippedRoster(finder ? { departures: null, ...entry } : entry, banner, titles);
      binding = entry.selfId;
      return view;
    } catch {
      selected = '';
      return equippedRoster(soloRoster('', fallback.place, fallback.location), banner, titles);
    }
  }
  const find = (id: string, column: string) =>
    Array.from(page.querySelectorAll<HTMLButtonElement>('button[data-player]')).find(
      (btn) => btn.dataset['player'] === id && btn.closest<HTMLElement>('[data-group]')?.dataset['group'] === column,
    );
  const dialog = inspect(root, '#so', undefined, () => find(selected, group) ?? tab);
  const close = root.querySelector<HTMLButtonElement>('#soClose')!;
  dialog.addEventListener('close', () => {
    if (
      !disposed &&
      !dialog.open &&
      (current.place === 'space' || (current.place === 'orbit' && !!current.departures)) &&
      selected.startsWith('@') &&
      connected()
    )
      void ask('inspect', '');
  });
  const restoreWatch = (surface: HTMLElement, key: string) =>
    Array.from(surface.querySelectorAll<HTMLButtonElement>('button[data-watch]:enabled'))
      .find((btn) => btn.dataset['watch'] === key)
      ?.focus({ preventScroll: true });
  const updateCard = () => {
    const prior = panelFocus()?.dataset['socialAction'];
    const watch = panelFocus()?.dataset['watch'];
    const contents = playerDetails(current, selected, connected(), pending.get(selected) ?? null, message, joining());
    if (contents === displayed) return;
    displayed = contents;
    box.innerHTML = contents;
    if (dialog.open && watch) restoreWatch(box, watch);
    if (dialog.open && prior) {
      const same = Array.from(box.querySelectorAll<HTMLButtonElement>('button:enabled')).find(
        (btn) => btn.dataset['socialAction'] === prior,
      );
      (same ?? close).focus({ preventScroll: true });
    }
  };
  /** The same control of the notices once the list is drawn again, or the tab where it is gone. */
  const focusNotice = ({ notice, target }: DOMStringMap) => {
    const next = Array.from(page.querySelectorAll<HTMLButtonElement>('button[data-notice]:enabled')).find(
      ({ dataset }) => dataset['notice'] === notice && dataset['target'] === target,
    );
    (next ?? tab).focus({ preventScroll: true });
  };
  const refresh = () => {
    if (disposed) return;
    const active = read();
    const waits =
      active.friends.filter((person) => person.asking || person.inviting).length +
      (active.departures?.volunteers.length ?? 0) +
      watchRequests(active);
    if (!finder) {
      tab.toggleAttribute('data-waits', waits > 0);
      tab.setAttribute('aria-label', waits ? `Social, ${waits} waiting for your answer` : 'Social');
    }
    if (page.hidden) return;
    const prior = panelFocus(),
      focusId = prior?.dataset['player'];
    const column = prior?.closest<HTMLElement>('[data-group]')?.dataset['group'];
    current = active;
    form.hidden = !connected();
    for (const key of socialGroups) {
      const section = page.querySelector<HTMLElement>('[data-group="' + key + '"]')!;
      const list = section.querySelector<HTMLElement>('.soList')!;
      const scroll = list.scrollTop;
      section.querySelector<HTMLElement>('.soHeading')!.innerHTML = groupHeading(current, key, finder);
      const contents = groupList(current, key, draft);
      if (rendered.get(key) !== contents) {
        list.innerHTML = contents;
        rendered.set(key, contents);
      }
      list.scrollTop = scroll;
    }
    if (dialog.open && !selected) dialog.close();
    else if (dialog.open) updateCard();
    else if (prior?.dataset['watch']) restoreWatch(page, prior.dataset['watch']);
    else if (prior?.dataset['notice'] && !draft.pending) focusNotice(prior.dataset);
    else if (focusId && column) (find(focusId, column) ?? tab).focus({ preventScroll: true });
  };
  page.addEventListener('click', (event) => {
    const control = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-notice]');
    if (control && !page.hidden && !dialog.open && !disposed && connected() && !control.disabled) {
      const fresh = read();
      if (
        !host?.act ||
        fresh.account !== 'named' ||
        !fresh.departures ||
        groupList(fresh, 'union', draft) !== rendered.get('union')
      ) {
        refresh();
        return;
      }
      const notice = control.dataset['notice']!;
      const id = control.dataset['target'] ?? '';
      // Its buttons are off while it is asked, which drops the focus: it goes back unless the player has moved it.
      void handleNotice(draft, notice, id, ask, refresh, fresh.departures.hardest).then(() => {
        if (!disposed && !page.hidden && !panelFocus()) focusNotice(control.dataset);
      });
      return;
    }
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-player]');
    if (!button || page.hidden || dialog.open || disposed) return;
    const id = button.dataset['player']!;
    current = read();
    if (!id || id === current.selfId || (!playerById(current, id) && !contactById(current, id))) {
      refresh();
      return;
    }
    group = button.closest<HTMLElement>('[data-group]')!.dataset['group']!;
    selected = id;
    message = '';
    updateCard();
    dialog.showModal();
    dialog.scrollTop = 0;
    close.focus({ preventScroll: true });
    const player = playerById(current, id);
    if (
      (current.place === 'space' || (current.place === 'orbit' && !!current.departures)) &&
      id.startsWith('@') &&
      connected() &&
      player &&
      !player.blocked &&
      current.game.includes(player)
    ) {
      const card = ++inspection;
      message = 'Reading service record…';
      updateCard();
      void ask('inspect', id).then((reason) => {
        if (disposed || !dialog.open || selected !== id || card !== inspection) return;
        current = read();
        message = reason ?? (playerById(current, id)?.service ? '' : 'No public record available.');
        updateCard();
      });
    }
  });
  /** Null once done, else why not, in words. */
  const ask = async (action: SocialAction, id: string): Promise<string | null> => {
    try {
      const result = await host!.act!(action, id);
      return result.ok ? null : result.reason || 'Unable to complete this action.';
    } catch {
      return 'Connection lost. Please try again.';
    }
  };
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = field.value.trim();
    const send = form.querySelector('button')!;
    if (!name || send.disabled) return;
    send.disabled = true;
    added.textContent = '';
    void ask('request', `@${name}`).then((why) => {
      send.disabled = false;
      const friend = read().friends.find((person) => person.name.toLowerCase() === name.toLowerCase());
      added.textContent = why ?? (friend?.friend ? `${friend.name} is your friend now.` : 'Friend request sent.');
      if (why === null) field.value = '';
    });
  });
  const perform = async (action: SocialAction) => {
    if (disposed || !dialog.open || pending.has(selected) || (action === 'join' && joining()) || !host?.act) return;
    const id = selected;
    current = read();
    const main = action === 'accept' ? 'invite' : socialActions.find((each) => each === action);
    if (
      id !== selected ||
      !connected() ||
      (main === 'invite' && !!playerById(current, id)?.inviting !== (action === 'accept')) ||
      (main ? socialOptions(current, id, true)[main] : !socialMore(current, id).includes(action))
    ) {
      message = '';
      refresh();
      return;
    }
    inspection++;
    pending.set(id, action);
    message = '';
    updateCard();
    const [, done] = actionWords(playerById(current, id), action);
    const why = await ask(action, id);
    if (disposed) return;
    pending.delete(id);
    if (selected === id) message = why ?? done;
    refresh();
    // One declined or removed may be on no list any more, and has nothing left to show.
    const gone = why === null && !playerById(current, id);
    if (((why === null && action === 'join') || gone) && selected === id && dialog.open) {
      selected = group = '';
      dialog.close();
      page.scrollTop = 0;
      page.querySelector<HTMLElement>('[data-group="game"] .soList')!.scrollTop = 0;
    }
  };
  box.addEventListener('click', (event) => {
    const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-social-action]');
    // Only `playerDetails` writes these.
    if (btn && !btn.disabled) void perform(btn.dataset['socialAction'] as SocialAction);
  });
  const command = async (event: MouseEvent) => {
    const control = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-watch]');
    if (!control || control.disabled || disposed || page.hidden || !host?.act) return;
    const modal = dialog.open;
    if (!(modal ? box : page).contains(control)) return;
    const id = modal ? selected : '';
    const verb = control.dataset['watch']!;
    const order = watchOrder(read(), id, verb);
    if (!order || pending.has(id)) return;
    pending.set(id, 'watch');
    if (modal) {
      message = '';
      updateCard();
    } else control.disabled = true;
    const why = await ask('watch', order);
    if (disposed) return;
    pending.delete(id);
    if (modal && selected === id) message = why ?? '';
    refresh();
    if (!modal) {
      control.disabled = false;
      const status = page.querySelector<HTMLElement>('[data-watch-status]');
      if (status) status.textContent = why ?? 'Updated.';
    }
    if (modal === dialog.open && (!modal || selected === id) && !panelFocus()) restoreWatch(modal ? box : page, verb);
  };
  page.addEventListener('click', (event) => void command(event));
  box.addEventListener('click', (event) => void command(event));
  const unsubscribe = host?.subscribe?.(refresh);
  const { inspectId } = fallback;
  if (inspectId)
    queueMicrotask(() => {
      if (!disposed && !page.hidden && !dialog.open) find(inspectId, 'game')?.click();
    });
  refresh();
  return {
    refresh,
    dispose: () => {
      disposed = true;
      unsubscribe?.();
    },
  };
}

/** Preserve the focused setting, scroll position and all unrelated changes as the keyboard layout changes. */
export function wireBindings(
  section: HTMLElement,
  run: Paused,
  menu: { prefs: Prefs; keep(): void },
  send: (message: ToGame) => void,
) {
  function save(prefs: Prefs) {
    menu.prefs = prefs;
    section.querySelector('#hintkeyPreset')!.textContent = presetHint(selectedPreset(prefs).hint);
    section.querySelector('#hintordnanceMode')!.textContent = ordnanceHint(prefs, prefs.ordnanceMode ?? 'toggle');
    refresh();
    section.querySelector('#controlReference')!.innerHTML = pauseControls(run, prefs);
    send({ kind: 'prefs', prefs });
    menu.keep();
  }
  const grid = section.querySelector<HTMLElement>('#keyRows')!;
  const count = section.querySelector('#keyCount')!;
  const restore = section.querySelector<HTMLButtonElement>('#restoreKeys')!;
  const capture = bindingDialog(
    section,
    () => menu.prefs,
    (customKeys) => save({ ...menu.prefs, customKeys }),
  );
  grid.innerHTML = keyGrid();
  const buttons = bindingRows.map(({ id, name }) => {
    const button = grid.querySelector<HTMLButtonElement>(`[data-bind="${id}"]`)!;
    button.onclick = () => {
      button.focus({ preventScroll: true });
      capture(id);
    };
    return { id, name, button, key: button.querySelector('kbd')! };
  });
  function refresh() {
    const prefs = menu.prefs;
    const defaults = bindingKeys({ keyPreset: selectedPreset(prefs).id });
    const keys = bindingKeys(prefs);
    let changes = 0;
    for (const { id, name, button, key } of buttons) {
      const changed = defaults[id] !== keys[id];
      if (changed) changes++;
      key.textContent = keys[id];
      button.toggleAttribute('data-edited', changed);
      button.setAttribute('aria-label', `${name}, ${keys[id]}` + (changed ? `, default ${defaults[id]}` : ''));
    }
    count.textContent = changes ? `· ${changes} changed` : '';
    restore.setAttribute('aria-disabled', String(!changes));
  }
  refresh();
  for (const select of section.querySelectorAll<HTMLSelectElement>('#stGroup-bindings select')) {
    select.onchange = () => {
      const { id, value } = select;
      if (id === 'keyPreset' && isKeyPreset(value)) save({ ...menu.prefs, keyPreset: value });
      if (id === 'ordnanceMode' && isOrdnanceMode(value)) save({ ...menu.prefs, ordnanceMode: value });
    };
  }
}
