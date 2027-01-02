import { turnPages } from './pageMotion.ts';
import type { EvidenceBook } from './evidenceBook.ts';
import { evidenceContents } from './evidenceCard.ts';
import { bindingDialog, inspect, showInspection } from './inspect.ts';
import { reading, fill, presetHint, keyGrid } from './settingsPanel.ts';
export { wireSocial } from './socialControls.ts';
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
      if (!trying) faces();
      dress?.(shown.outfit, shown.headset, trying);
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
