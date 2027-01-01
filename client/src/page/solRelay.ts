import { recruitFile } from '../../../shared/crew/recruitSave.ts';
import { memorialPages } from '../platform/memorial.ts';
import type { Menus } from './menu.ts';
import type { Choice, Paused } from '../platform/messages.ts';
import { soloRoster } from '../platform/social.ts';
import type { PanelCue } from './panelSound.ts';
import { wireSocial } from './menuForms.ts';
import { socialPanel, socialDialog } from './socialPanel.ts';
import type { SocialDesk } from './socialDesk.ts';
import { type CrewBook, crewSaid } from './crewBook.ts';
import { courtArchive } from './courtArchive.ts';
import { openMailbox, watchMailbox } from './mailbox.ts';
import { inbox, remembrance, type InboxState, type Voice } from './relayReader.ts';
import { relayFace } from './relayFace.ts';
import { relayStyle } from './relayStyle.ts';
import { openDesk } from './envoyScreen.ts';
import { cardPad } from './inspect.ts';
import { arrive } from './pageMotion.ts';

interface Link {
  panel: HTMLElement;
  run: Paused;
  book: CrewBook;
  social: SocialDesk;
  storage: Parameters<typeof courtArchive>[2];
  sound: (cue: PanelCue) => void;
  voice: Voice;
  choose: (choice: Choice) => void;
}

export function solRelay({ panel, run, book, social, storage, sound, voice, choose }: Link) {
  const localCrew = !run.online,
    alias = run.alias;
  const scope = { kind: 'courtRecords' as const, alias, localCrew, visit: 0 };
  const socialState = {
    departures: null,
    ...(run.social ?? soloRoster(alias, run.context === 'city' ? 'space' : 'orbit', run.vesselName ?? 'Sol Court')),
  };
  social.heard({ kind: 'roster', social: socialState });
  let shop: ReturnType<typeof openDesk> | undefined;
  let closePanel: (() => void) | undefined;
  let reader: ReturnType<typeof remembrance> | undefined;
  const mail: InboxState = { chosen: '', filter: 'all', failed: '' };
  let selected = -1,
    closed = false,
    asking = true;
  panel.classList.add('solRelay');
  panel.innerHTML = '<style>' + relayStyle + '</style><div id="rlMount" style="display:contents"></div>';
  const root = panel.querySelector<HTMLElement>('#rlMount')!;
  const target = () =>
    document.activeElement instanceof HTMLElement && panel.contains(document.activeElement)
      ? document.activeElement
      : null;
  const box = () => openMailbox(storage, alias, localCrew);
  function status(key: string, label: string) {
    const place = root.querySelector('#' + key);
    if (place && place.textContent !== label) place.textContent = label;
  }
  function count() {
    const { messages, missing } = box();
    const n = messages.filter((item) => !item.read).length;
    const unavailable = missing || (mail.failed && !messages.length);
    status('rlCount', unavailable ? 'Unavailable' : n ? n + ' unread' : messages.length ? 'All read' : 'No messages');
    root.querySelector('#rlCount')?.toggleAttribute('data-new', n > 0);
  }
  function parties() {
    if (selected !== -1 || closed) return;
    const posts = social.snapshot().departures?.notices;
    status(
      'rlStock0',
      !posts
        ? run.online
          ? 'Company roster'
          : 'Offline'
        : posts.length
          ? posts.length + (posts.length === 1 ? ' listing' : ' listings')
          : 'No listings',
    );
  }
  const leaveRoster = social.subscribe(parties);
  const shelves = () => ({ ...courtArchive(scope, book, storage), reading: asking && !crewSaid(book.open) });
  function ask() {
    const answered = (failed: string) => {
      if (!asking && failed === mail.failed) return;
      asking = false;
      mail.failed = failed;
      refresh();
    };
    book.ask().then(
      () => answered(''),
      (error: Error) => answered(error.message),
    );
  }
  function archiveStats() {
    if (selected !== -1 || closed) return;
    let balance = '';
    try {
      const crew = recruitFile(book.open, alias).crew;
      if (crew) balance = (crew.shards ?? 0).toLocaleString('en-US') + ' Shards';
    } catch {
      /* Crew information is still loading. */
    }
    status('rlStock1', balance || 'Shard Atelier');
    const archive = courtArchive(scope, book, storage);
    const size = memorialPages(archive).reduce((total, rows) => total + rows.length, 0);
    status('rlStock2', size ? size + (size === 1 ? ' record' : ' records') : 'Archive');
  }
  function refresh() {
    if (closed) return;
    if (selected === -1) return count();
    if (selected === 2) reader?.refresh(shelves());
    if (selected !== 3) return;
    const focus = target();
    const id = focus?.dataset['letter'];
    const filter = focus?.dataset['filter'];
    const body = root.querySelector<HTMLElement>('.rlBody')!;
    const top = body.querySelector('.rlList')?.scrollTop ?? 0;
    const detail = body.querySelector('.rlDetails')?.scrollTop ?? 0;
    const chosen = mail.chosen;
    inbox(body, box(), !!run.online, mail);
    const list = body.querySelector('.rlList'),
      article = body.querySelector('article');
    if (list) list.scrollTop = top;
    if (article && chosen === mail.chosen) article.scrollTop = detail;
    const restore = id
      ? Array.from(body.querySelectorAll<HTMLButtonElement>('[data-letter]')).find(
          (node) => node.dataset['letter'] === id,
        )
      : filter
        ? Array.from(body.querySelectorAll<HTMLButtonElement>('[data-filter]')).find(
            (node) => node.dataset['filter'] === filter,
          )
        : focus?.matches('article')
          ? article
          : null;
    if (id || filter || focus?.matches('article'))
      (restore ?? root.querySelector<HTMLElement>('#rlBack'))?.focus({ preventScroll: true });
  }
  const unwatch = watchMailbox(storage, alias, localCrew, refresh);
  function back() {
    const dialog = panel.querySelector<HTMLDialogElement>('dialog[open]');
    if (dialog) return dialog.close();
    if (selected < 0) return choose({ kind: 'resume' });
    show(-1);
  }
  function show(page: number) {
    if (closed) return;
    const before = selected;
    closePanel?.();
    closePanel = undefined;
    reader = undefined;
    shop?.dispose();
    shop = undefined;
    root.inert = false;
    selected = page;
    if (page === 1) {
      root.inert = true;
      root.innerHTML = '';
      const data = {
        index: 0,
        commander: alias,
        localCrew,
        steady: panel.ownerDocument.body.hasAttribute('data-steady'),
        name: 'Shard Atelier',
        lines: [],
        market: { id: 'atelier' as const, outfits: run.terminal!.outfits, worn: run.commanderLook?.outfit ?? 0 },
      };
      shop = openDesk(
        data,
        (choice) => {
          if (choice.kind === 'envoy') {
            if (choice.action === 'leave') back();
          } else choose(choice);
        },
        sound,
        book,
        () => {},
        true,
      );
      return;
    }
    root.innerHTML = relayFace(run, page);
    const body = root.querySelector<HTMLElement>('.rlBody')!;
    const exit = root.querySelector<HTMLButtonElement>('#rlBack')!;
    exit.onclick = back;
    let focus: HTMLElement | undefined;
    if (page === -1) {
      root.querySelectorAll<HTMLButtonElement>('[data-key]').forEach((button, i) => {
        button.onclick = () => show(i);
        if (i === (before < 0 && run.terminal?.reviewShop ? 1 : Math.max(0, before))) focus = button;
      });
      count();
      parties();
      archiveStats();
    } else if (page === 0) {
      body.innerHTML = '<div id="pauseView2">' + socialPanel() + '</div>' + socialDialog();
      // Keep the finder first in pointer, tab and controller order.
      const list = body.querySelector('#pauseView2')!;
      list.prepend(list.querySelector('[data-group=union]')!);
      const roster = wireSocial(root, social, socialState);
      roster.refresh();
      closePanel = () => roster.dispose();
      focus = body.querySelector<HTMLElement>('[data-group=union] button:enabled') ?? exit;
    } else if (page === 2) {
      reader = remembrance(body, shelves(), voice);
      closePanel = () => reader?.dispose();
    } else {
      refresh();
      ask();
    }
    arrive(root.querySelector<HTMLElement>('#pause')!);
    (focus ?? body.querySelector<HTMLElement>('button:enabled') ?? exit).focus({ preventScroll: true });
  }
  const stopBook = book.watch(() => {
    if (closed) return;
    if (selected === 2) reader?.refresh(shelves());
    else if (selected === -1) archiveStats();
  });
  ask();
  show(-1);
  const move = (delta: number, linear = false) => {
    const focus = target();
    const card = panel.querySelector('dialog[open]');
    if (
      selected < 0 &&
      !linear &&
      focus?.hasAttribute('data-key') &&
      !(delta === -2 && Number(focus.dataset['key']) < 2)
    ) {
      const i = Number(focus.dataset['key']);
      root.querySelector<HTMLElement>('[data-key="' + (i ^ (Math.abs(delta) === 2 ? 2 : 1)) + '"]')?.focus();
      return;
    }
    const nodes = Array.from(
      (card ?? root).querySelectorAll<HTMLElement>('button:enabled,input:enabled,article[tabindex="0"]'),
    ).filter((item) => item.offsetWidth > 0 && item.tabIndex >= 0);
    const index = focus ? nodes.indexOf(focus) : -1;
    const place = nodes[(index + Math.sign(delta) + nodes.length) % nodes.length];
    place?.focus({ preventScroll: true });
    place?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  function scroll(up: boolean) {
    const focus = target();
    const area =
      focus?.closest<HTMLElement>('.rlList,.soList') ?? root.querySelector<HTMLElement>('.rlDetails, .soList');
    const board = root.querySelector<HTMLElement>('#pauseView2');
    const viewport = board && board.scrollHeight > board.clientHeight + 1 ? board : area;
    if (viewport) viewport.scrollTop += (up ? -1 : 1) * viewport.clientHeight * 0.78;
  }
  return {
    key(event: KeyboardEvent) {
      if (shop || event.defaultPrevented) return;
      const key = event.key;
      if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
      const editing = target()?.matches('input,textarea');
      if (editing && key !== 'Escape' && key !== 'Tab') return;
      if ((key === 'Enter' || key === ' ') && target()?.matches('article')) return;
      if (key === 'Escape' || key === 'Backspace') {
        if (!event.repeat) back();
      } else if (key === 'Tab') move(event.shiftKey ? -1 : 1, true);
      else if (key.startsWith('Arrow'))
        move(({ ArrowUp: -2, ArrowDown: 2, ArrowLeft: -1, ArrowRight: 1 } as Record<string, number>)[key] ?? 1);
      else if (key === 'PageDown' || key === 'PageUp') scroll(key === 'PageUp');
      else if (selected < 0 && /^[1-4]$/.test(key)) {
        if (!event.repeat) show(Number(key) - 1);
      } else if (!event.repeat || !['Enter', ' '].includes(key)) return;
      event.preventDefault();
    },
    pad(tap: (i: number) => boolean) {
      panel.setAttribute('data-pad', '');
      if (shop) return shop.pad(tap);
      const modal = panel.querySelector<HTMLDialogElement>('dialog[open]');
      if (modal) return cardPad(modal, tap);
      if (tap(1) || tap(9)) back();
      else if (tap(0)) target()?.click();
      else if (tap(4) || tap(5)) scroll(tap(4));
      else if (tap(12) || tap(13)) move(tap(12) ? -2 : 2);
      else if (tap(14) || tap(15)) move(tap(14) ? -1 : 1);
    },
    dispose() {
      closed = true;
      stopBook();
      unwatch();
      leaveRoster();
      closePanel?.();
      shop?.dispose();
      panel.classList.remove('solRelay');
    },
  };
}

/** Read the visitor’s shelf. The vessel in the background may belong to another player. */
export function terminalOf(
  host: Pick<Menus, 'panel' | 'crewBook' | 'commanderShelf' | 'choose' | 'terminalAudio'>,
  run: Paused,
  social: SocialDesk,
) {
  return solRelay({
    panel: host.panel,
    run,
    book: host.crewBook({ ...run, localCrew: !run.online }),
    storage: host.commanderShelf(),
    social,
    choose: (choice) => host.choose(choice),
    ...host.terminalAudio,
  });
}
