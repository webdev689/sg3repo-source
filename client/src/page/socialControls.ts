import type { CommanderDisplay } from '../../../shared/rooms/departures.ts';
import type { Paint } from '../platform/inspection.ts';
import { inspected } from './inspectionView.ts';
import { inspect } from './inspect.ts';
import type { BannerBook } from './commanderBanner.ts';
import type { TitleList } from './titleBand.ts';
import {
  soloRoster,
  canInspect,
  canReadService,
  companySeat,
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
  let inspecting = false;
  let requested = '';
  let displayed = '';
  const pictures = profilePictures(host?.paint);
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
  function clearProfile() {
    pictures.clear();
    inspection++;
    inspecting = false;
    message = '';
    const cancel = requested;
    requested = '';
    if (cancel) void ask('inspect', '');
  }
  dialog.addEventListener('close', () => {
    if (!disposed && !dialog.open) clearProfile();
  });
  const restoreWatch = (surface: HTMLElement, key: string) =>
    Array.from(surface.querySelectorAll<HTMLButtonElement>('button[data-watch]:enabled'))
      .find((btn) => btn.dataset['watch'] === key)
      ?.focus({ preventScroll: true });
  const updateCard = () => {
    const profile = panelFocus()?.hasAttribute('data-profile');
    const prior = panelFocus()?.dataset['socialAction'];
    const watch = panelFocus()?.dataset['watch'];
    const turn = panelFocus()?.dataset.turn;
    const display = inspecting ? inspected(current, selected, connected()) : undefined;
    const contents = playerDetails(
      current,
      selected,
      connected(),
      pending.get(selected) ?? null,
      message,
      joining(),
      inspecting,
      display,
    );
    if (contents === displayed) return pictures.show(box, selected, display);
    displayed = contents;
    box.innerHTML = contents;
    pictures.show(box, selected, display);
    if (dialog.open && turn)
      box.querySelector<HTMLButtonElement>('button[data-turn="' + turn + '"]')?.focus({ preventScroll: true });
    if (dialog.open && profile)
      (box.querySelector<HTMLButtonElement>('button[data-profile]') ?? close).focus({ preventScroll: true });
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
    if (inspecting) {
      const contact = contactById(current, selected);
      if (
        requested
          ? !canReadService(current, requested)
          : contact
            ? contact.bond === 'blocked'
            : !canInspect(current, selected)
      )
        clearProfile();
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
    if (
      !id ||
      (id === current.selfId && !companySeat(current)) ||
      (!playerById(current, id) && !contactById(current, id))
    ) {
      refresh();
      return;
    }
    group = button.closest<HTMLElement>('[data-group]')!.dataset['group']!;
    clearProfile();
    selected = id;
    updateCard();
    dialog.showModal();
    dialog.scrollTop = 0;
    close.focus({ preventScroll: true });
  });
  // Opening the action list never fetches a record. A direct Inspect in
  // the Court already made that choice, and follows this same handler.
  box.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-profile]');
    if (!button || disposed || !dialog.open || button.disabled || page.hidden) return;
    const id = selected;
    current = read();
    if (id !== selected || pending.has(id)) return refresh();
    if (inspecting) clearProfile();
    else {
      inspecting = true;
      message = '';
      if (connected() && canReadService(current, id)) {
        const card = ++inspection;
        requested = id;
        message = 'Reading service record…';
        void ask('inspect', id).then((reason) => {
          if (disposed || !dialog.open || selected !== id || card !== inspection) return;
          message = reason ?? '';
          refresh();
        });
      }
    }
    updateCard();
    dialog.scrollTop = 0;
    (box.querySelector<HTMLButtonElement>('button[data-profile]') ?? close).focus({ preventScroll: true });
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
    if (
      disposed ||
      !dialog.open ||
      inspecting ||
      pending.has(selected) ||
      (action === 'join' && joining()) ||
      !host?.act
    )
      return;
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
      if (disposed || page.hidden || dialog.open) return;
      find(inspectId, 'game')?.click();
      if (selected === inspectId) box.querySelector<HTMLButtonElement>('button[data-profile]')?.click();
    });
  refresh();
  return {
    refresh,
    dispose: () => {
      clearProfile();
      disposed = true;
      unsubscribe?.();
    },
  };
}

/** Cache only the current card. The roster can redraw during a render, and a different
 * account can select the same callsign before the original worker reply gets back. */
export function profilePictures(paint?: Paint) {
  let key = '';
  let surface: HTMLElement | undefined;
  let cancel: (() => void) | undefined;
  function clear() {
    cancel?.();
    cancel = undefined;
    key = '';
    surface = undefined;
  }
  function show(root: HTMLElement, id: string, profile?: CommanderDisplay) {
    const target = profile && root.querySelector<HTMLElement>('.soShowcase');
    if (!target || !profile) return clear();
    const next = JSON.stringify([id, profile, target.querySelector('.soAllegiance')?.textContent]);
    if (surface && key === next) {
      if (target !== surface) target.replaceWith(surface);
      return;
    }
    clear();
    surface = target;
    key = next;
    const actor = target.querySelector<HTMLCanvasElement>('[data-actor]');
    const ship = target.querySelector<HTMLCanvasElement>('[data-vessel]');
    const status = (canvas: HTMLCanvasElement, ready: boolean) => {
      const label = canvas.closest('.soStage')!.querySelector('span')!;
      if (!ready) label.textContent = 'Unavailable';
      label.hidden = ready;
      canvas.hidden = !ready;
    };
    const render = (sheet?: ImageData, vessel?: ImageBitmap) => {
      if (target !== surface || next !== key) return;
      if (actor) {
        const ctx = sheet && actor.getContext('2d');
        status(actor, !!ctx);
        if (sheet && ctx) {
          let facing = 0;
          const turn = (step: number) => {
            facing = (facing + step + 8) % 8;
            ctx.putImageData(sheet, -48 * facing, 0, 48 * facing, 0, 48, 64);
          };
          turn(0);
          for (const button of target.querySelectorAll<HTMLButtonElement>('button[data-turn]')) {
            button.disabled = false;
            button.onclick = () => turn(Number(button.dataset.turn));
          }
        }
      }
      if (ship) {
        const ctx = vessel && ship.getContext('2d');
        status(ship, !!ctx);
        if (ctx && vessel) ctx.drawImage(vessel, 0, 0);
      }
    };
    if (!paint || (!actor && !ship)) return render();
    // A change to dye or hairstyle can leave the surrounding text identical.
    for (const canvas of [actor, ship]) {
      if (!canvas) continue;
      canvas.hidden = true;
      const label = canvas.closest('.soStage')!.querySelector('span')!;
      label.textContent = 'Loading…';
      label.hidden = false;
    }
    for (const button of target.querySelectorAll<HTMLButtonElement>('button[data-turn]')) button.disabled = true;
    cancel = paint(profile, (picture) => render(picture.actor, picture.vessel));
  }
  return { show, clear };
}
