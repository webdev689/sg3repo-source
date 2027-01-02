import { isPilotId, pilotName, pilotWords } from '../platform/pilotGlyph.ts';
import { unionName } from '../platform/unionTags.ts';
import { airRequests } from '../../../shared/commandAir.ts';
import { CHAT_LENGTH, speakerOf, type ChatChannel, type ChatLine } from '../../../shared/chat.ts';
import type { ChatAnswer, ChatAsk, ChatState } from '../platform/chat.ts';
import type { Pad } from '../platform/input.ts';
import { ChatBook, chatName, channelNames, channelReason, channels } from './chatBook.ts';
import { ChatKeys, opensChat } from './chatKeys.ts';
import { ChatPad, type ChatAction } from './chatPad.ts';
import { chatStyle } from './chatStyle.ts';
import { inspectionTitle, plainText } from './starfarerCard.ts';

const icon =
  '<svg viewBox="0 0 22 20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M2 2h18v12H9l-5 4v-4H2zM6 6h10M6 10h7"/></svg>';
const markup = `<button type="button" id="chatOpen" hidden aria-controls="chatCard" aria-keyshortcuts="Y /">${icon}Chat <kbd>Y</kbd></button>
<dialog id="chatCard" aria-labelledby="chatTitle">
 ${inspectionTitle('chat', 'Text chat', icon)}
 <nav aria-label="Channels">${channels.map((key) => `<button type="button" data-channel="${key}"></button>`).join('')}<button id="chatSmallClose" aria-label="Close chat">Close</button></nav>
 <div id="chatLog" role="log" aria-live="polite" tabindex="0"></div>
 <div id="chatTools" hidden></div>
 <footer><span id="chatStatus" role="status"></span><button type="button" id="chatAir" aria-controls="chatTools" hidden>Radio</button><button type="button" id="chatMuted" hidden></button></footer>
 <form autocomplete="off"><input type="text" id="chatLine" aria-label="Message" maxlength="${CHAT_LENGTH}" enterkeyhint="send" autocapitalize="sentences">
 <output for="chatLine"></output><button id="chatSend" type="submit">Send</button></form>
</dialog>`;

const clock = (stamp: number) => {
  const date = new Date(stamp);
  return [date.getHours(), date.getMinutes()].map((value) => String(value).padStart(2, '0')).join(':');
};

// Human chat identities are usernames. Keep the transport name untouched
// for mute, block, report and self comparisons.
function senderName(line: ChatLine) {
  const pilot = isPilotId(line.pilot);
  const label = plainText(unionName(chatName(line), line.tag ?? (pilot ? undefined : '')));
  return { label, html: pilot ? pilotName(label) : label };
}
export function chatRow(line: ChatLine, self: string) {
  const { id, text, at } = line;
  const { label, html } = senderName(line);
  const sender =
    speakerOf(line) === self
      ? `<strong>${html}</strong>`
      : `<button type="button" data-line="${plainText(id)}" aria-label="Actions for ${label}${isPilotId(line.pilot) ? ', ' + pilotWords : ''}">${html}</button>`;
  return `<p><time>${clock(at)}</time><span>${sender} <bdi dir="auto">${plainText(text)}</bdi></span></p>`;
}

export class ChatPanel {
  private readonly book: ChatBook;
  private readonly dialog: HTMLDialogElement;
  private readonly launcher: HTMLButtonElement;
  private readonly field: HTMLInputElement;
  private readonly log: HTMLElement;
  private readonly tools: HTMLElement;
  private readonly changed: (active: boolean, resume: boolean) => void;
  private timer = 0;
  private drawn = '';
  private readonly keys = new ChatKeys();
  private readonly controller = new ChatPad();
  private composing = false;
  private stopped = false;
  private line: string | null = null;

  constructor(stage: HTMLElement, post: (choice: ChatAsk) => void, changed: ChatPanel['changed'] = () => {}) {
    this.book = new ChatBook(post);
    this.changed = changed;
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(chatStyle);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    stage.insertAdjacentHTML('beforeend', markup);
    this.dialog = stage.querySelector('#chatCard')!;
    this.launcher = stage.querySelector('#chatOpen')!;
    this.field = this.dialog.querySelector('#chatLine')!;
    this.log = this.dialog.querySelector('#chatLog')!;
    this.tools = this.dialog.querySelector('#chatTools')!;
    this.launcher.onclick = () => this.open();
    this.dialog.querySelector('form')!.onsubmit = (event) => {
      event.preventDefault();
      this.submit();
    };
    this.field.addEventListener('compositionstart', () => {
      this.composing = true;
    });
    this.field.addEventListener('compositionend', () => {
      this.composing = false;
    });
    this.field.oninput = () => {
      if (!this.active || this.field.readOnly) return;
      this.book.room.draft = this.field.value;
      this.book.room.message = '';
      this.render();
    };
    this.dialog.onclick = (event) => {
      const target = (event.target as HTMLElement).closest('button');
      if (!target) return;
      if (target.id === 'chatClose' || target.id === 'chatSmallClose') return this.close();
      if (target.id === 'chatAir') return this.radio();
      if (target.id === 'chatMuted') return this.mutes();
      const { channel, line } = target.dataset;
      if (line) this.actions(line);
      if (channel) this.switch(channel as ChatChannel);
    };
    this.dialog.oncancel = (event) => {
      event.preventDefault();
      if (!this.composing) this.close();
    };
    document.addEventListener('keydown', (event) => this.key(event), true);
    document.addEventListener(
      'keyup',
      (event) => {
        if (this.keys.up(event.code || event.key) || this.active) event.stopPropagation();
      },
      true,
    );
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.close(false);
    });
    window.visualViewport?.addEventListener('resize', this.fit);
    window.visualViewport?.addEventListener('scroll', this.fit);
  }

  get active() {
    return this.dialog.open;
  }

  private readonly fit = () => {
    const view = window.visualViewport;
    if (!view || !this.active) return;
    const lift = window.innerHeight - view.height - view.offsetTop;
    this.dialog.style.setProperty('--lift', Math.max(8, lift + 8) + 'px');
    this.dialog.style.setProperty('--visible', view.height + 'px');
  };

  heard(said: ChatState | ChatAnswer) {
    if (this.stopped) return;
    const before = this.book.room;
    if (said.kind === 'chatState') {
      if (this.book.changed(said)) this.close(false);
      this.launcher.dataset['here'] = said.here ?? '';
      this.launcher.style.setProperty('--below', (said.below ?? 0) + 'px');
      this.launcher.hidden = !said.here || (said.here === 'mission' && !said.company);
    } else this.book.heard(said);
    if (!this.active) return;
    const changed = before !== this.book.room;
    if (changed && this.composing) return this.close(false);
    if (changed) {
      this.keys.capture();
      this.controller.capture();
      if (!this.tools.hidden) this.dismiss();
    }
    this.render(changed);
  }

  open() {
    if (this.launcher.hidden || this.active || document.hidden) return;
    this.keys.capture();
    this.controller.capture();
    this.changed(true, false);
    this.dialog.showModal();
    this.fit();
    this.book.read();
    this.render(true);
    this.field.focus({ preventScroll: true });
    this.timer = window.setInterval(() => this.book.read(), 3000);
  }

  stop() {
    this.stopped = this.launcher.hidden = true;
    this.close(false);
  }

  close(resume = true) {
    if (!this.active) return;
    this.keys.capture();
    this.controller.capture();
    window.clearInterval(this.timer);
    this.dialog.close();
    this.book.close();
    this.changed(false, resume);
    this.composing = false;
    this.line = null;
    delete this.tools.dataset['radio'];
    this.tools.hidden = true;
    this.tools.replaceChildren();
    this.field.value = this.drawn = '';
    this.log.replaceChildren();
  }

  private key(event: KeyboardEvent) {
    if (this.stopped) return;
    const { key = '', target, repeat } = event;
    if (this.keys.down(event.code || key, repeat)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const isComposing = this.composing || event.isComposing || event.keyCode === 229;
    if (!this.active) {
      if (
        this.launcher.hidden ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        repeat ||
        isComposing ||
        (target as HTMLElement | null)?.closest?.('input,textarea,select,[contenteditable],dialog') ||
        !opensChat(key, event.code)
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      this.open();
      if (key === '/' && !this.field.value) {
        this.book.room.draft = '/';
        this.render();
      }
      return;
    }
    event.stopPropagation();
    if (isComposing) return;
    if (key === 'Escape') {
      event.preventDefault();
      if (repeat) return;
      this.back();
    } else if (key === 'Enter' && target === this.field) {
      event.preventDefault();
      if (!repeat) this.submit();
    } else if (
      (event.ctrlKey && key === 'Tab') ||
      (target === this.field && (key === 'ArrowUp' || key === 'ArrowDown'))
    ) {
      event.preventDefault();
      if (key === 'Tab') this.cycle();
      else this.log.scrollBy(0, this.log.clientHeight * (key === 'ArrowUp' ? -1 : 1));
    }
  }

  private back() {
    if (!this.tools.hidden) this.dismiss();
    else this.close();
  }

  pad(sample: Pad | null | undefined) {
    const mode = this.active ? 'active' : this.launcher.hidden ? 'off' : 'ready';
    return this.controller.read(sample, mode, this.control);
  }

  private readonly control = (action: ChatAction) => {
    if (action === 'open') return this.open();
    if (this.composing) return;
    if (action === 'back') return this.back();
    if (action === 'cycle') return this.cycle();
    if (action === 'choose') {
      if (document.activeElement === this.field) this.submit();
      else (document.activeElement as HTMLElement | null)?.click();
      return;
    }
    const choices = [...this.dialog.querySelectorAll<HTMLElement>('input,button:enabled')].filter(
      (node) => node.offsetWidth,
    );
    const index = choices.indexOf(document.activeElement as HTMLElement);
    choices[(index + choices.length + (action === 'previous' ? -1 : 1)) % choices.length]?.focus();
  };

  private cycle() {
    const other = channels.find((key) => key !== this.book.channel && !channelReason(this.book.state, key));
    if (other) this.switch(other);
  }

  private switch(channel: ChatChannel) {
    if (this.composing) return;
    if (!this.book.select(channel)) {
      this.book.room.message = channelReason(this.book.state, channel);
      this.render();
      return;
    }
    this.keys.capture();
    this.dismiss();
    this.render(true);
  }

  private submit() {
    const { room } = this.book;
    if (room.busy || this.composing || !this.active) return;
    const draft = room.draft.trim();
    if (!draft) return this.close();
    if (draft.startsWith('/') && !draft.startsWith('//')) {
      const command = draft.slice(1).toLowerCase();
      if (command === 'air' || command.startsWith('air ')) {
        room.draft = '';
        this.book.radio(command.slice(3).trim());
        this.render();
        this.field.focus();
        return;
      }
      const key = channels.find((item) => item === command);
      if (key && !channelReason(this.book.state, key)) {
        room.draft = '';
        this.switch(key);
        return;
      }
      room.message = key
        ? channelReason(this.book.state, key)
        : 'Use /court, /orbit or /company. Start with // for a literal slash.';
    } else {
      this.book.send();
    }
    this.render();
    this.field.focus();
  }

  private dismiss() {
    this.line = null;
    delete this.tools.dataset['radio'];
    this.tools.hidden = true;
    this.tools.replaceChildren();
    this.field.focus({ preventScroll: true });
  }

  private option(label: string, action: () => void, danger = false) {
    const button = document.createElement('button');
    button.textContent = label;
    if (danger) button.toggleAttribute('data-danger', true);
    button.onclick = action;
    this.tools.append(button);
    return button;
  }

  private actions(id: string) {
    const line = this.book.room.feed?.lines.find((item) => item.id === id);
    if (!line || !this.book.visible(line)) return;
    this.line = id;
    delete this.tools.dataset['radio'];
    this.tools.hidden = false;
    const label = document.createElement('span');
    const { html } = senderName(line);
    label.innerHTML = html;
    this.tools.replaceChildren(label);
    const finish = (action: 'block' | 'mute' | 'report') => {
      this.book.moderate(id, action);
      this.dismiss();
      this.render();
    };
    this.option('Mute', () => finish('mute'));
    for (const action of ['report', 'block'] as const) {
      this.option(action, () => {
        label.innerHTML =
          action === 'report' ? `Report this message from ${html}?` : `Block ${html}? This ends any friendship.`;
        this.tools.replaceChildren(label);
        this.option('Cancel', () => this.dismiss());
        this.option(action, () => finish(action), true);
        this.tools.querySelector('button')!.focus();
      });
    }
    this.option('Cancel', () => this.dismiss());
    this.tools.querySelector('button')!.focus();
  }

  private radio() {
    this.line = null;
    this.tools.dataset['radio'] = '';
    this.tools.hidden = false;
    this.tools.replaceChildren();
    for (const verb of airRequests) {
      const title = verb === 'report' ? 'Status' : verb[0]!.toUpperCase() + verb.slice(1);
      this.option(title, () => {
        this.book.radio(verb);
        this.dismiss();
        this.render();
      });
    }
    this.option('Close', () => this.dismiss());
    this.tools.querySelector('button')!.focus();
  }

  private mutes() {
    this.line = null;
    delete this.tools.dataset['radio'];
    this.tools.hidden = false;
    this.tools.replaceChildren();
    for (const [speaker, name] of this.book.muted) {
      const pilot = speaker.startsWith('ai:') ? speaker.slice(3) : '';
      const button = this.option('Unmute ' + name, () => {
        this.book.muted.delete(speaker);
        if (pilot) this.book.airMute(pilot, false);
        this.book.room.message = 'Unmuted.';
        this.dismiss();
        this.render();
      });
      if (isPilotId(pilot)) button.innerHTML = 'Unmute&ensp;' + pilotName(plainText(name));
    }
    this.option('Cancel', () => this.dismiss());
    this.tools.querySelector('button')!.focus();
  }

  private render(bottom = false) {
    const { room, state, channel, muted } = this.book;
    if (this.line && !room.feed?.lines.some((line) => line.id === this.line && this.book.visible(line))) this.dismiss();
    for (const key of channels) {
      const button = this.dialog.querySelector<HTMLButtonElement>(`[data-channel="${key}"]`)!;
      const unread = this.book.rooms[key].unread;
      button.title = channelReason(state, key);
      button.setAttribute('aria-disabled', String(!!button.title));
      button.setAttribute('aria-pressed', String(key === channel));
      button.textContent = channelNames[key] + (unread ? ' · ' + unread : '');
    }
    const reason = channelReason(state, channel);
    const rows = room.feed?.lines
      .filter((line) => this.book.visible(line))
      .map((line) => chatRow(line, room.feed!.self))
      .join('');
    const html =
      rows ||
      `<div class="chatEmpty">${reason || (room.feed ? 'No messages yet.' : room.readError || room.message ? 'Chat unavailable' : 'Connecting…')}</div>`;
    if (html !== this.drawn || bottom) {
      const focused = this.log.querySelector<HTMLButtonElement>('button:focus')?.dataset['line'];
      const gap = this.log.scrollHeight - this.log.scrollTop - this.log.clientHeight;
      this.log.innerHTML = this.drawn = html;
      if (bottom || gap < 24) this.log.scrollTop = this.log.scrollHeight;
      // A new line must not send a keyboard or pad user back to the first control.
      if (focused) {
        const same = [...this.log.querySelectorAll('button')].find((button) => button.dataset['line'] === focused);
        (same ?? this.field).focus({ preventScroll: true });
      }
    }
    const hint =
      channel === 'company'
        ? 'Company members only'
        : channel === 'orbit'
          ? (state?.location ?? '') + ' orbit'
          : 'Players here in Sol Court';
    this.dialog.querySelector('#chatStatus')!.textContent =
      room.readError || room.message || (room.busy ? 'Sending…' : hint + ' · Select a name for actions');
    const manage = this.dialog.querySelector<HTMLButtonElement>('#chatMuted')!;
    const radio = this.dialog.querySelector<HTMLButtonElement>('#chatAir')!;
    radio.hidden = channel !== 'company' || state?.here !== 'mission' || !state.deployedRadio;
    if (radio.hidden && this.tools.dataset['radio'] !== undefined) this.dismiss();
    radio.disabled = !!reason || room.busy || !room.feed;
    manage.hidden = !muted.size;
    manage.textContent = 'Muted ' + muted.size;
    this.field.placeholder = 'Message ' + channelNames[channel];
    this.field.setAttribute('aria-label', this.field.placeholder);
    if (!this.composing && this.field.value !== room.draft) this.field.value = room.draft;
    this.field.readOnly = !!reason || room.busy || !room.feed;
    this.dialog.querySelector('output')!.textContent = room.draft.length + '/' + CHAT_LENGTH;
    this.dialog.querySelector<HTMLButtonElement>('#chatSend')!.disabled = this.field.readOnly || !room.draft.trim();
  }
}
