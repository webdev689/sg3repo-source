import { memorialPages } from '../platform/memorial.ts';
import type { BlurbLine } from '../platform/messages.ts';
import type { CourtArchive } from '../platform/courtPulse.ts';
import { plainText as text } from './starfarerCard.ts';
import { seal } from './relayFace.ts';
import type { openMailbox } from './mailbox.ts';

export type Voice = (line: BlurbLine | null) => void;

function empty(icon: number, title: string, description = '') {
  return `<div class="rlEmpty">${seal(icon)}<h3>${title}</h3><p>${description}</p></div>`;
}
export type MailFilter = 'all' | 'conquest' | 'delivery';
export interface InboxState {
  chosen: string;
  filter: MailFilter;
  /** Why the accounts could not be read, or nothing. */
  failed: string;
}
/** The archive, and whether its crew is still being read. */
export type Shelves = CourtArchive & { readonly reading?: boolean };
const filters = [
  ['all', 'All'],
  ['conquest', 'Conquest'],
  ['delivery', 'Deliveries'],
] as const;
function stamp(time: number) {
  return new Date(time).toISOString().slice(0, 16).replace('T', ' ');
}

export function inbox(body: HTMLElement, box: ReturnType<typeof openMailbox>, online: boolean, state: InboxState) {
  const { messages, missing } = box;
  if (!messages.length) {
    state.chosen = '';
    state.filter = 'all';
    body.innerHTML =
      missing || state.failed
        ? empty(3, 'Mailbox unavailable', missing ? 'Check browser storage to read your mail.' : text(state.failed))
        : empty(
            3,
            'No messages',
            online
              ? 'Conquest reports and deliveries from Vestige Studios will appear here.'
              : 'Connect online to receive Conquest reports and developer deliveries.',
          );
    return;
  }
  const filterRow = filters
    .map(
      ([kind, label]) =>
        `<button type="button" data-filter="${kind}" class="rlControl" aria-pressed="${kind === state.filter}">${label}<span>${messages.filter((memo) => kind === 'all' || memo.kind === kind).length}</span></button>`,
    )
    .join('');
  body.innerHTML = `<div class="rlMail"><div class="rlFilters" role="group" aria-label="Filter messages">${filterRow}</div>
  <div class="rlReader"><div class="rlList" aria-label="Messages"></div><article class="rlDetails" aria-live="polite" tabindex="0"></article></div></div>`;
  const details = body.querySelector<HTMLElement>('article')!;
  const list = body.querySelector<HTMLElement>('.rlList')!;
  const controls = body.querySelectorAll<HTMLButtonElement>('[data-filter]');
  const show = (id: string, pressed = false) => {
    const message = messages.find((item) => item.id === id && (state.filter === 'all' || item.kind === state.filter));
    details.scrollTop = 0;
    if (!message) {
      state.chosen = '';
      details.removeAttribute('data-kind');
      const unseen = messages.filter(
        (item) => !item.read && (state.filter === 'all' || item.kind === state.filter),
      ).length;
      details.innerHTML = empty(
        3,
        unseen ? unseen + (unseen === 1 ? ' unread message' : ' unread messages') : 'Mailbox',
        'Select a message to read it.',
      );
      return;
    }
    const { sender, subject, body: copy, at: sent, read, kind } = message;
    state.chosen = id;
    const saved = read || (pressed && box.read(id));
    details.dataset['kind'] = kind;
    details.innerHTML = `<div class="rlDispatch"><span>${kind === 'delivery' ? 'Developer delivery' : 'Galactic Conquest'}</span><time>${stamp(sent)} UTC</time></div>
      <h3>${text(subject)}</h3><span class="rlMeta">${text(sender)}</span><p>${text(copy)}</p>${saved || !pressed ? '' : '<small>Read status could not be saved.</small>'}`;
    for (const node of list.querySelectorAll<HTMLElement>('[data-letter]')) {
      const active = node.dataset['letter'] === id;
      node.setAttribute('aria-pressed', String(active));
      if (active && saved) {
        node.removeAttribute('data-new');
        node.querySelector('.rlNew')?.remove();
      }
    }
  };
  function draw() {
    const shown = messages.filter((item) => state.filter === 'all' || item.kind === state.filter);
    for (const button of controls)
      button.setAttribute('aria-pressed', String(button.dataset['filter'] === state.filter));
    list.innerHTML = shown
      .map(
        ({ kind, subject, read, id, at: sent }) =>
          `<button type="button" data-kind="${kind}" data-letter="${text(id)}" aria-pressed="${state.chosen === id}"${read ? '' : ' data-new'}>
     <small>${read ? '' : '<span class="rlNew">New</span>'}${kind === 'delivery' ? 'Delivery' : 'Conquest'}<time>${stamp(sent).slice(5, 10)}</time></small><b>${text(subject)}</b></button>`,
      )
      .join('');
    list.scrollTop = 0;
    if (!shown.length) {
      state.chosen = '';
      details.removeAttribute('data-kind');
      details.innerHTML = empty(
        3,
        state.filter === 'delivery' ? 'No deliveries' : 'No Conquest reports',
        'Choose All to return to the full mailbox.',
      );
      return;
    }
    for (const node of list.querySelectorAll<HTMLButtonElement>('[data-letter]'))
      node.onclick = () => show(node.dataset['letter']!, true);
    show(state.chosen);
  }
  controls.forEach(
    (button) =>
      (button.onclick = () => {
        const filter = filters.find(([kind]) => kind === button.dataset['filter']);
        if (filter && filter[0] !== state.filter) {
          state.filter = filter[0];
          draw();
        }
      }),
  );
  draw();
}

const tabs = ['Fallen', 'Crew rolls', 'Recordings'];
const titles = ['No names on this watch', 'No crew rolls recovered', 'No recordings recovered'];
export function remembrance(body: HTMLElement, archive: Shelves, voice: Voice) {
  let volumes = memorialPages(archive);
  let tab = 0,
    index = 0,
    timer = 0;
  body.innerHTML = `<div class="rlBook"><div class="rlRibbon">${tabs.map((name, i) => `<button class="rlControl" data-shelf="${i}">${name} · ${volumes[i]!.length}</button>`).join('')}</div>
 <article class="rlDetails" aria-live="polite" tabindex="0"></article>
 <div class="rlRibbon"><button class="rlControl" id="rlPrev">Previous</button><span></span><button class="rlControl" id="rlNext">Next</button><button class="rlControl" id="rlPlay"></button></div></div>`;
  const details = body.querySelector<HTMLElement>('article')!;
  const [prev, next, play] = ['rlPrev', 'rlNext', 'rlPlay'].map((id) =>
    body.querySelector<HTMLButtonElement>('#' + id)!,
  ) as [HTMLButtonElement, HTMLButtonElement, HTMLButtonElement];
  const count = body.querySelector<HTMLElement>('.rlRibbon span')!;
  const shelves = body.querySelectorAll<HTMLButtonElement>('[data-shelf]');
  let playing = false;
  const stop = () => {
    if (playing) voice(null);
    playing = false;
    clearTimeout(timer);
    details.removeAttribute('data-honor');
  };
  function show(line?: BlurbLine) {
    details.dataset['shelfView'] = String(tab);
    const volume = volumes[tab]!,
      page = volume[index];
    shelves.forEach((node, i) => node.setAttribute('aria-pressed', String(tab === i)));
    prev.disabled = next.disabled = volume.length < 2;
    count.textContent = (volume.length ? index + 1 : 0) + ' / ' + volume.length;
    play.textContent = tab === 2 ? (line ? 'Stop' : 'Play recording') : 'Pay respects';
    play.disabled = tab === 2 ? !page?.lines : !page && tab !== 0;
    details.toggleAttribute('data-playing', !!line);
    details.scrollTop = 0;
    const unavailable = tab ? archive.missingEvidence : archive.missingCrew;
    const position = line
      ? (page?.lines?.findIndex((part) => part.speaker === line.speaker && part.text === line.text) ?? -1)
      : -1;
    const track = page?.lines
      ?.map((part, i) => `<i data-elapsed="${i <= position}" style="flex-grow:${part.duration}"></i>`)
      .join('');
    const mark =
      tab === 0
        ? `<div class="rlMonument" aria-hidden="true">${seal(2)}</div>`
        : tab === 1
          ? '<div class="rlLedger" aria-hidden="true"></div>'
          : `<div class="rlTrack" aria-hidden="true">${track ?? ''}</div>`;
    details.innerHTML = page
      ? `${mark}<span class="rlMeta">${text(page.subtitle)}</span><h3>${text(line?.speaker ?? page.title)}</h3><p>${text(line?.text ?? page.detail)}</p><small>${text(page.note)}</small>`
      : unavailable
        ? tab === 0 && archive.reading
          ? empty(2, 'Loading records…')
          : empty(2, 'Records unavailable', 'The archive could not be read.')
        : empty(
            2,
            titles[tab]!,
            tab ? 'Recover a crew roll or a recording on an Expedition.' : 'For those who never made it home.',
          );
  }
  function move(delta: number) {
    stop();
    const n = volumes[tab]!.length;
    index = n ? (index + n + delta) % n : 0;
    show();
  }
  shelves.forEach(
    (node, i) =>
      (node.onclick = () => {
        if (i === tab) return;
        tab = i;
        index = 0;
        move(0);
      }),
  );
  prev.onclick = () => move(-1);
  next.onclick = () => move(1);
  play.onclick = () => {
    if (playing) {
      stop();
      show();
      return;
    }
    if (details.hasAttribute('data-honor')) return;
    stop();
    const lines = volumes[tab]![index]?.lines;
    if (!lines) {
      details.setAttribute('data-honor', '');
      play.textContent = 'In remembrance';
      timer = window.setTimeout(() => {
        stop();
        show();
      }, 1440);
      return;
    }
    const step = (n: number) => {
      const line = lines[n];
      if (!line) {
        stop();
        show();
        return;
      }
      playing = true;
      show(line);
      voice(line);
      timer = window.setTimeout(() => step(n + 1), line.duration * 1000);
    };
    step(0);
  };
  const hide = () => {
    if (document.hidden) {
      stop();
      show();
    }
  };
  document.addEventListener('visibilitychange', hide);
  show();
  return {
    refresh(nextArchive: Shelves) {
      // A wallet or roster refresh should never rewind an unchanged recording.
      const updated = memorialPages(nextArchive);
      const current = volumes[tab]![index];
      const before = archive;
      const signature = JSON.stringify(current);
      archive = nextArchive;
      volumes = updated;
      const match = current ? volumes[tab]!.findIndex((entry) => JSON.stringify(entry) === signature) : -1;
      index = Math.max(0, match);
      shelves.forEach((node, i) => (node.textContent = tabs[i] + ' · ' + volumes[i]!.length));
      if (match >= 0) {
        prev.disabled = next.disabled = volumes[tab]!.length < 2;
        count.textContent = index + 1 + ' / ' + volumes[tab]!.length;
        return;
      }
      if (
        !current &&
        !volumes[tab]!.length &&
        before.missingCrew === archive.missingCrew &&
        before.reading === archive.reading &&
        before.missingEvidence === archive.missingEvidence
      ) {
        return;
      }
      stop();
      show();
    },
    dispose() {
      stop();
      document.removeEventListener('visibilitychange', hide);
    },
  };
}
