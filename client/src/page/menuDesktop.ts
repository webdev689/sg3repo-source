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

/** Text as HTML reads it: an adapter's name is the driver's words, never markup. */
const plain = (text: string) =>
  text.replace(/[&<>"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[character] ?? '');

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
  const said = [drawingWords(graphics), held, restartWords(graphics), updateWords(update)].filter((words) => words);
  const presses =
    (update.state === 'manual' ? '<button class="subtle" id="appDownload">Download</button>' : '') +
    (graphics.restart !== null || update.state === 'ready'
      ? '<button class="subtle" id="appRestart">Restart now</button>'
      : '');
  return (
    '<h3>App</h3>' +
    api +
    said.map((words) => `<p>${plain(words)}</p>`).join('') +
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
