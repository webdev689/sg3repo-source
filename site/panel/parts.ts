// A module's tables and acts, drawn from what the module declares. A table loads when opened, pages with the bot's own
// cursor and is read again when an act succeeds; an act's form is drawn from its inputs' shape and shows the bot's
// answer beside it.
import { type Level, atLeast } from '../../server/bot/law/access.ts';
import type { BotModule, ModuleAction, ModuleView } from '../../server/bot/law/modules.ts';
import { textOf } from '../../server/bot/law/settings.ts';
import type { Channel, Role } from './context.ts';
import { answerWords, element } from './dom.ts';
import { bindForm } from './form.ts';
import type { PanelApi } from './panelApi.ts';

interface Rows {
  readonly rows?: ReadonlyArray<Record<string, unknown>>;
  readonly next?: unknown;
  readonly note?: string;
}
interface Lists {
  readonly channels: readonly Channel[];
  readonly roles: readonly Role[];
}

/** A cell's words: a time in seconds as a date, anything else as text. */
function cellText(key: string, value: unknown): string {
  if (key === 'when' && typeof value === 'number' && value > 0) return new Date(value * 1000).toLocaleString();
  return textOf(value);
}

/** One table, loaded when its button is pressed; `refresh` reads it from its start again once it is open. `base` is
 *  the module's API path. */
function viewPart(api: PanelApi, base: string, view: ModuleView): { element: HTMLElement; refresh: () => void } {
  const body = element('tbody');
  const note = element('p', { class: 'small', role: 'status' });
  const heads = view.columns.map((column) => element('th', { scope: 'col' }, [column.label]));
  const table = element('table', {}, [element('thead', {}, [element('tr', {}, heads)]), body]);
  table.hidden = true;
  let next = '';
  /** Moves on every read, so an older answer never lands on a newer one's table. */
  let reads = 0;
  const more = element('button', { type: 'button', class: 'button' }, ['Show']);
  const read = async (from: string): Promise<void> => {
    const mine = ++reads;
    more.disabled = true;
    const answer = await api.call<Rows>('GET', `${base}/v/${view.id}${from ? `?${from}` : ''}`);
    if (mine !== reads) return;
    more.disabled = false;
    if (!answer.ok) {
      note.textContent = answerWords(answer);
      return;
    }
    if (!from) body.replaceChildren();
    for (const row of answer.body.rows ?? []) {
      const cells = view.columns.map((column) => element('td', {}, [cellText(column.key, row[column.key])]));
      body.append(element('tr', {}, cells));
    }
    table.hidden = false;
    next = textOf(answer.body.next);
    note.textContent = answer.body.note ?? (body.children.length ? '' : 'Nothing here yet.');
    more.textContent = next ? 'More' : 'Refresh';
  };
  more.addEventListener('click', () => void read(next));
  return {
    element: element('div', { class: 'part' }, [element('h3', {}, [view.title]), more, table, note]),
    refresh: () => void (table.hidden || read('')),
  };
}

/** One act: its form, its button, and the bot's answer. `done` is called when it succeeds. */
function actionPart(api: PanelApi, base: string, action: ModuleAction, lists: Lists, done: () => void): HTMLElement {
  const starting = Object.fromEntries(
    Object.entries(action.inputs).map(([key, field]) => [key, 'default' in field ? field.default : undefined]),
  );
  const form = bindForm(action.inputs, starting, { ...lists, disabled: false });
  const status = element('p', { class: 'status', role: 'status' });
  const run = element('button', { type: 'button', class: 'button' }, [action.label]);
  run.addEventListener(
    'click',
    () =>
      void (async () => {
        if (action.confirm && !window.confirm(action.confirm)) return;
        run.disabled = true;
        status.textContent = 'Working...';
        const answer = await api.call('POST', `${base}/a/${action.id}`, { input: form.read() });
        run.disabled = false;
        if (!answer.ok && answer.body.error === 'invalid') {
          form.mark(answer.body.errors ?? []);
          status.textContent = 'Some fields need a fix.';
          return;
        }
        form.mark([]);
        status.textContent = answerWords(answer);
        if (answer.ok) done();
      })(),
  );
  return element('div', { class: 'part' }, [
    element('h3', {}, [action.label]),
    form.element,
    element('div', { class: 'acts' }, [run]),
    status,
  ]);
}

/** The tables and acts a person at `level` may use; empty when the module declares none. */
export function moduleParts(
  api: PanelApi,
  guildId: string,
  shape: BotModule,
  level: Level,
  lists: Lists,
): { views: HTMLElement[]; actions: HTMLElement[] } {
  const base = `/v1/panel/g/${guildId}/m/${shape.id}`;
  const views = (shape.views ?? [])
    .filter((view) => atLeast(level, view.level))
    .map((view) => viewPart(api, base, view));
  const refresh = (): void => views.forEach((view) => view.refresh());
  return {
    views: views.map((view) => view.element),
    actions: (shape.actions ?? [])
      .filter((action) => atLeast(level, action.level))
      .map((action) => actionPart(api, base, action, lists, refresh)),
  };
}
