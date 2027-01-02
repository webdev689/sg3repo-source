import { unionScreen } from './unionScreen.ts';
import { clearDeliveries, fileMail } from './mailbox.ts';
import { courtArchive } from './courtArchive.ts';
// The page's side of a game's thread, as its page starts it: the canvas handed over, keys, mouse, pad, sound, the
// pointer's lock and the title film sent to it, and what it says done on the page.
import type { DesktopBridge } from '../platform/desktop.ts';
import type { DiscordCame } from '../platform/accountMessages.ts';
import { newsArea } from '../platform/hubLayout.ts';
import type { ToPage, View } from '../platform/messages.ts';
import { withVolume } from '../platform/preferences.ts';
import { watchCanvas } from './canvasView.ts';
import { fileEvidence } from './evidenceBook.ts';
import { Film } from './film.ts';
import { hearPageFaults, PageHost } from './host.ts';
import { hearInput, PadReader, padsNow } from './input.ts';
import { commanderStorage } from './commanderStorage.ts';
import { syncCrew } from '../../../shared/crew/commanderCrew.ts';
import { briefingScreen } from './briefingScreen.ts';
import { envoyScreen } from './envoyScreen.ts';
import { ChatPanel } from './chatPanel.ts';
import { WatchReader } from './watchReader.ts';
import { Menus } from './menu.ts';
import { paintPlayerNews } from './socialNews.ts';
import { outcomeFront } from './menuOutcome.ts';
import { promotionCards } from './promotionView.ts';
import type { Notice } from './notice.ts';
import { hearPanels } from './menuKeys.ts';
import { perfAsked, PerfReadout } from './perfReadout.ts';
import { PointerLock } from './pointerLock.ts';
import { RELOAD_EVERY_MS, reloadAllowed, reloadAllowedFor } from './reload.ts';
import type { SoundHost } from './sound.ts';

/** Plays the game's thread `game` on `canvas`, saying what stops it with `notice`; `begun` where the opening's title
 *  start was given, `muted` where the player turned the opening's sound off, and `came` as Discord sent the page
 *  back. */
export function play(
  canvas: HTMLCanvasElement,
  notice: Notice,
  game: Worker,
  begun: boolean,
  muted: boolean,
  sound: SoundHost,
  desktop: DesktopBridge | null,
  came: DiscordCame | null = null,
): PageHost {
  const lock = new PointerLock(canvas, document, window);
  let evidenceLost = false;
  let field: View | undefined;
  let guided = false;
  // The walking controls are available only on the unobstructed deck or in Sol Court.
  notice.cover(true);
  let mailLost = false;
  let unwatchCourt: (() => void) | undefined;
  const film = new Film(document, (said, transfer) => host.post({ kind: 'film', film: said }, transfer));
  const pads = new PadReader();
  const hall = unionScreen(
    (choice) => host.post({ kind: 'choice', choice }),
    (cue) => sound.panel(cue),
    (active) => {
      host.chatFocus(active);
      lock.hold(active);
    },
    true,
    (commander, draw) => menus.social.paint(commander, draw),
  );
  const envoy = envoyScreen(
    (choice) => host.post({ kind: 'choice', choice }),
    (cue) => sound.panel(cue),
    (data) => menus.crewBook({ ...data, alias: data.commander }),
  );
  const briefing = briefingScreen(
    (choice) => host.post({ kind: 'choice', choice }),
    (cue) => sound.panel(cue),
    ({ commander: alias, localCrew }) => menus.crewBook({ alias, localCrew }),
  );
  const watch = new WatchReader((answer) => host.post(answer));
  const host: PageHost = new PageHost({
    game,
    canvas: canvas.transferControlToOffscreen(),
    overlay: () => menus.overlay.transferControlToOffscreen(),
    foreground: () => menus.foreground.transferControlToOffscreen(),
    notice: {
      show(line) {
        sound.notice(line, true);
        notice.show(line);
      },
      clear(line) {
        notice.clear(line);
        sound.notice(line, false);
      },
    },
    sound,
    lock,
    commanderKept: (slot) => commanderStorage(() => localStorage, slot)(),
    stopChat: () => chat.stop(),
    stopWatch: () => {
      hall.dispose();
      watch.close();
      clearDeliveries();
      unwatchCourt?.();
      unwatchCourt = undefined;
    },
    menus: {
      heard: (said) => {
        if (said.kind === 'chatState') {
          guided = !!said.below;
          if (field) notice.area(newsArea(field, guided));
          notice.cover(said.here !== 'court' && said.here !== 'orbit');
        }
        if (said.kind === 'chatState' || said.kind === 'chatAnswer') return chat.heard(said);
        if (said.kind === 'readWatch') {
          const { commander, localCrew, slot } = said;
          return watch.read(said, commander ? menus.crewBook({ alias: commander, localCrew }, slot) : null);
        }
        if (
          (said.kind === 'playing' && said.where === 'title') ||
          (said.kind === 'menu' && said.menu?.kind === 'commanders')
        )
          clearDeliveries();
        if (said.kind === 'mail') {
          const lost = !fileMail(() => localStorage, said);
          if (lost && !mailLost) notice.news('Check browser storage to save mail.');
          mailLost = lost;
          return;
        }
        if (said.kind === 'courtRecords') {
          unwatchCourt?.();
          unwatchCourt = undefined;
          if (!said.alias) return;
          const book = menus.crewBook(said);
          const storage = menus.commanderShelf();
          const refresh = () =>
            host.post({
              kind: 'choice',
              choice: {
                kind: 'courtRecords',
                visit: said.visit,
                alias: said.alias,
                archive: courtArchive(said, book, storage),
              },
            });
          unwatchCourt = book.watch(refresh);
          refresh();
          return;
        }
        if (said.kind === 'enlist') {
          const open = commanderStorage(() => localStorage, said.slot);
          const result = menus.crews.progress.local(said.slot, open, said.owner.alias, () =>
            syncCrew(open, said.owner),
          );
          watch.refresh();
          if (result.error) menus.heard({ kind: 'announce', text: result.error });
          return;
        }
        if (said.kind === 'evidence') {
          // Full or blocked storage keeps none of it. The player is told at the first page lost, not at each.
          const lost = !fileEvidence(() => localStorage, said);
          if (lost && !evidenceLost) notice.news('Check browser storage to save evidence.');
          evidenceLost = lost;
          return;
        }
        if (said.kind === 'union') {
          hall.show(said);
          if (said.tags || said.record !== undefined) menus.unionNames(undefined, said.record);
          return;
        }
        if (said.kind === 'envoy') {
          if (!said.data) watch.refresh();
          return envoy.show(said.data);
        }
        if (said.kind === 'briefing') return briefing.show(said.said);
        if (said.kind === 'amendNews') return notice.amend(said.slot, said.player, said.tag);
        if (said.kind === 'news') {
          if (!outcomeFront(menus.panel, said))
            notice.news(said.text, said.player && { data: said.player, paint: paintPlayerNews });
          return;
        }
        const was = menus.route;
        menus.heard(said);
        if (!was && menus.route === 'paused') sound.panel('menu.open');
        else if (!menus.route && (was === 'paused' || was === 'clear')) sound.panel('menu.close');
      },
    },
    film,
    perf: perfAsked(location.search) ? new PerfReadout(document) : null,
    pad: () => {
      const sample = chat.pad(hall.pad(pads.read(padsNow())));
      if (sample !== undefined) for (const screen of [envoy, briefing]) screen.pad(sample);
      return sample;
    },
    reload: () => location.reload(),
    inAMinute: (then) => setTimeout(then, RELOAD_EVERY_MS),
    leave: (to) => location.assign(to),
    reloadAllowed: () => reloadAllowed(() => sessionStorage, Date.now()),
    reloadAllowedFor: (protocol) => reloadAllowedFor(() => sessionStorage, protocol),
    search: location.search,
    begun,
    came,
    desktop,
  });
  // The stage takes the canvas into it, before the canvas is focused, and tells the game the settings it keeps.
  const menus = new Menus(
    document,
    canvas,
    (said, transfer) => {
      if (said.kind === 'foundryFilm') sound.reports.select(said.film);
      host.post(said, transfer);
    },
    (event) => sound.heard(event),
    undefined,
    desktop,
  );
  menus.terminalAudio = {
    sound: (cue) => sound.panel(cue),
    voice: (line) => sound.run([{ kind: 'blurb', line, offset: 0 }]),
  };
  menus.crews.progress.announce = (changes) => notice.promote(promotionCards(changes));
  const chat = new ChatPanel(
    menus.part('stage'),
    (choice) => menus.choose(choice),
    (active, resume) => {
      host.chatFocus(active);
      lock.hold(active);
      if (!active && resume && !menus.route && !document.hidden) canvas.focus({ preventScroll: true });
    },
  );
  // The opening's mute is the game's own, which U and the settings undo.
  if (muted) host.post({ kind: 'prefs', prefs: (menus.prefs = withVolume(menus.prefs, 0)) });
  hearPanels(menus.part('stage'), (cue) => sound.panel(cue));
  // Focus in the canvas, the page's application, has a screen reader pass the player's keys to the game.
  canvas.focus();
  game.addEventListener('message', (event: MessageEvent<ToPage>) => {
    host.heard(event.data);
  });
  game.addEventListener('messageerror', () => host.faulted('a message from the game could not be read'));
  hearPageFaults(window, host);
  hearInput(canvas, host.input, lock, (event) => sound.heard(event));
  const shown = () => {
    if (!document.hidden) watch.refresh();
    host.shown(document.hidden);
  };
  document.addEventListener('visibilitychange', shown);
  // A browser may hide the page on leaving it without a visibility change; one shown from its cache comes back.
  addEventListener('pagehide', () => {
    chat.close(false);
    host.shown(true);
  });
  addEventListener('pageshow', shown);
  shown();
  watchCanvas(canvas, (view) => {
    field = view;
    notice.area(newsArea(view, guided));
    host.resized(view);
  });
  const frame = () => {
    if (!host.frame()) return;
    menus.frame(padsNow(), hall.active);
    film.frame();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return host;
}
