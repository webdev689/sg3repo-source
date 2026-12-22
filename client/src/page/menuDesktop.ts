// Settings' App part, shown only in the desktop app: the graphics API the app draws with (chosen where there is more
// than one, on Windows), the card it draws on, and the app's own version and update. A change of API comes into force
// when the app starts again, and an update downloaded installs as the app closes; each has its press to do it now.
import {
  API_NAMES,
  type DesktopBridge,
  type DesktopInfo,
  GRAPHICS_APIS,
  type GraphicsApi,
} from '../platform/desktop.ts';
// An adapter's name is the driver's words, never markup.
import { plainText as plain } from './starfarerService.ts';

/** What the app draws with, in the player's words: the API and the card, as far as the game has learned them. */
export function drawingWords(graphics: DesktopInfo['graphics']): string {
  const running = GRAPHICS_APIS.find((api) => api !== 'auto' && api === graphics.running.toLowerCase());
  const api = running ? API_NAMES[running] : graphics.launched === 'auto' ? '' : API_NAMES[graphics.launched];
  if (api === '' && graphics.adapter === '') return '';
  if (graphics.adapter === '') return `Drawing with ${api}.`;
  return api === '' ? `Drawing on ${graphics.adapter}.` : `Drawing with ${api} on ${graphics.adapter}.`;
}

/** What starting again brings, in the player's words, or nothing where it changes nothing. */
export function restartWords(graphics: DesktopInfo['graphics']): string {
  if (graphics.restart === null) return '';
  const name = API_NAMES[graphics.restart];
  return graphics.restart === graphics.launched
    ? `Restart to reach ${name} another way.`
    : `Restart to draw with ${name}.`;
}

/** The update in the player's words. */
export function updateWords(update: DesktopInfo['update']): string {
  switch (update.state) {
    case 'none':
      return '';
    case 'downloading':
      return `Downloading version ${update.version}: ${update.percent}%.`;
    case 'ready':
      return `Version ${update.version} installs when you close the app.`;
    case 'manual':
      return `Version ${update.version} is released. Download it to update.`;
  }
}

/** The App part's markup, for `#app` in Settings: empty in a browser. */
export function appPart(info: DesktopInfo | null): string {
  if (!info) return '';
  const { graphics, update } = info;
  const api =
    graphics.choices.length > 1
      ? '<label class="gauge" for="graphicsApi">Graphics API</label><select id="graphicsApi">' +
        graphics.choices
          .map(
            (choice) =>
              `<option value="${choice}"${choice === graphics.chosen ? ' selected' : ''}>${API_NAMES[choice]}</option>`,
          )
          .join('') +
        '</select>'
      : '';
  const held = graphics.held ? `${API_NAMES[graphics.chosen]} could not start on this card. Using another.` : '';
  const said = [drawingWords(graphics), held, restartWords(graphics)].filter((words) => words);
  const updating = updateWords(update);
  const presses =
    (update.state === 'manual' ? '<button class="subtle" id="appDownload">Download</button>' : '') +
    (graphics.restart !== null || update.state === 'ready'
      ? '<button class="subtle" id="appRestart">Restart now</button>'
      : '');
  return (
    '<h3>App</h3>' +
    api +
    said.map((words) => `<p>${plain(words)}</p>`).join('') +
    (updating && `<p id="appUpdate">${plain(updating)}</p>`) +
    `<div class="appVersion"><span>Version ${plain(info.version)}</span>${presses}</div>`
  );
}

/** The App part's controls in `part`, asking `desktop`. */
export function bindApp(part: ParentNode, desktop: DesktopBridge): void {
  const api = part.querySelector<HTMLSelectElement>('#graphicsApi');
  // Picked again, the API held off this card is asked for anew, to be tried again.
  if (api) api.onchange = () => desktop.ask({ ask: 'graphics', api: api.value as GraphicsApi });
  const download = part.querySelector<HTMLButtonElement>('#appDownload');
  if (download) download.onclick = () => desktop.ask({ ask: 'download' });
  const restart = part.querySelector<HTMLButtonElement>('#appRestart');
  if (restart) restart.onclick = () => desktop.ask({ ask: 'restart' });
}

/** Settings' App part on `page`, as the app last told it. */
export class AppPart {
  private readonly page: Document;
  private readonly desktop: DesktopBridge;
  /** The part as last filled, and what it was filled with but for the update's words. */
  private shown: HTMLElement | null = null;
  private markup = '';

  constructor(page: Document, desktop: DesktopBridge) {
    [this.page, this.desktop] = [page, desktop];
    // What the app tells changes as an update downloads or a choice waits on a restart: Settings shows it as it is.
    desktop.onInfo(() => this.fill());
  }

  /** Fills the part, where Settings is open. */
  fill(): void {
    const part = this.page.getElementById('app');
    if (!part) return;
    const info = this.desktop.info();
    const filled = appPart(info);
    const updating = updateWords(info.update);
    const markup = filled.replace(plain(updating), '');
    // Told again with no more changed than the update's words, as each step of a download changes them, the part
    // stands, its focus and an open choice kept; rebuilt, its focus is put back on the control of the same name.
    if (part === this.shown && markup === this.markup) {
      const line = part.querySelector('#appUpdate');
      if (line) line.textContent = updating;
      return;
    }
    const focused = part.contains(this.page.activeElement) ? this.page.activeElement?.id : undefined;
    part.innerHTML = filled;
    [this.shown, this.markup] = [part, markup];
    bindApp(part, this.desktop);
    if (focused) this.page.getElementById(focused)?.focus();
  }
}
