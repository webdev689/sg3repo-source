// One page of lines and one draft per audience. Never echo a send before the server accepts it.
import {
  AI_TAG,
  CHAT_CHANNELS as channels,
  cleanLine,
  speakerOf,
  type ChatChannel,
  type ChatFeed,
  type ChatLine,
} from '../../../shared/chat.ts';
import { isPilotId } from '../platform/pilotGlyph.ts';
import type { ChatAnswer, ChatAsk, ChatState } from '../platform/chat.ts';

// A legacy prefix can still be present on local lines. Strip it only for a verified pilot.
export function chatName({ name, pilot }: ChatLine) {
  return isPilotId(pilot) && name.startsWith(AI_TAG) ? name.slice(AI_TAG.length) : name;
}

export { channels };
export const channelNames = { court: 'Sol Court', orbit: 'Orbit', company: 'Company' } as const;
export function channelReason(state: ChatState | null, channel: ChatChannel): string {
  if (!state?.here) return 'Chat is unavailable here.';
  if (!state.self) return 'Choose a username in Settings to chat.';
  if (channel === 'company') return state.company ? '' : 'Join a Company to use this channel.';
  if (state.here === channel) return '';
  return channel === 'court' ? 'Visit Sol Court to chat here.' : 'Board your vessel to use Orbit.';
}

export class ChatRoom {
  feed: ChatFeed | null = null;
  pending: ChatAsk | null = null;
  draft = '';
  message = '';
  readError = '';
  readonly unseen = new Set<string>();
  get unread() {
    return this.unseen.size;
  }
  get busy() {
    const ask = this.pending;
    return !!(ask?.text || ask?.localAir !== undefined || ask?.block || ask?.id);
  }
}

export class ChatBook {
  private serial = 0;
  private expired = false;
  private readonly post: (choice: ChatAsk) => void;
  state: ChatState | null = null;
  channel: ChatChannel = 'court';
  readonly rooms = { court: new ChatRoom(), orbit: new ChatRoom(), company: new ChatRoom() };
  /** By who they are, each with the name their lines have. */
  readonly muted = new Map<string, string>();

  constructor(post: (choice: ChatAsk) => void) {
    this.post = post;
  }

  get room() {
    return this.rooms[this.channel];
  }

  changed(next: ChatState) {
    const was = this.state;
    this.state = next;
    const switched = was?.self !== next.self || was.session !== next.session;
    const moved = switched || was?.here !== next.here || was.location !== next.location;
    const left = this.channel === 'company' && !!was?.company && !next.company;
    if (switched) this.muted.clear();
    if (moved) this.close();
    else if (next.company !== was?.company) this.rooms.company = new ChatRoom();
    if (moved || left) this.channel = next.here === 'mission' ? 'company' : (next.here ?? 'court');
    this.prune();
    // Never retarget an open private conversation to a public room.
    return moved || left;
  }

  private prune() {
    for (const key of channels) {
      const room = this.rooms[key];
      if (!room.feed) continue;
      const shown = room.feed.lines.filter(
        (line) => !this.state?.blocked.includes(speakerOf(line)) && (!line.pilot || this.state?.radio !== false),
      );
      const lines = shown.filter((line) => !line.source || shown.some((origin) => origin.id === line.source));
      if (lines.length !== room.feed.lines.length) room.feed = { ...room.feed, lines };
      for (const id of room.unseen)
        if (!lines.some((line) => line.id === id && this.visible(line, room))) room.unseen.delete(id);
    }
  }

  private silenced(line: ChatLine) {
    const speaker = speakerOf(line);
    return this.muted.has(speaker) || !!this.state?.blocked.includes(speaker);
  }

  visible(line: ChatLine, room = this.room) {
    if (this.silenced(line)) return false;
    if (line.pilot && this.state?.radio === false) return false;
    if (!line.source) return true;
    const source = room.feed?.lines.find((origin) => origin.id === line.source);
    return !!source && !this.silenced(source);
  }

  close() {
    this.expired = false;
    // Recheck access before showing any history again. No draft can outlive its audience.
    for (const key of channels) this.rooms[key] = new ChatRoom();
  }

  read() {
    if (this.expired) return;
    for (const channel of channels) {
      const room = this.rooms[channel];
      if (channelReason(this.state, channel) || room.pending) continue;
      room.pending = { kind: 'chat', channel, ask: ++this.serial };
      this.post(room.pending);
    }
  }

  select(channel: ChatChannel) {
    if (channelReason(this.state, channel)) return false;
    this.channel = channel;
    this.room.unseen.clear();
    return true;
  }

  send() {
    const text = cleanLine(this.room.draft.trim().replace(/^\/\//, '/'));
    if (!text) {
      this.room.message = 'Enter a single line of plain text.';
      return;
    }
    this.act({ text });
  }

  moderate(id: string, action: 'mute' | 'block' | 'report') {
    const line = this.room.feed?.lines.find((item) => item.id === id);
    if (!line || speakerOf(line) === this.state?.self || !this.visible(line)) return;
    if (action === 'mute') {
      this.muted.set(speakerOf(line), chatName(line));
      if (line.pilot) this.airMute(line.pilot, true);
      this.prune();
      this.room.message = 'Muted for this session.';
      return;
    }
    this.act(action === 'block' ? { block: line.name, ...(line.pilot && { pilot: line.pilot }) } : { id });
  }

  radio(verb: string) {
    if (this.channel !== 'company' || this.state?.here !== 'mission') {
      this.room.message = 'Radio requires an active Company mission.';
      return;
    }
    this.act({ localAir: verb });
  }

  airMute(pilot: string, muted: boolean) {
    const session = this.state?.session;
    if (session === undefined) return;
    this.post({ kind: 'chat', ask: 0, channel: this.channel, airMute: { pilot, muted, session } });
  }

  private act(action: { localAir: string } | { text: string } | { id: string } | { block: string; pilot?: string }) {
    const { room, channel } = this;
    if (room.busy || !room.feed || channelReason(this.state, channel)) return;
    // A write supersedes a read in flight, so a delayed poll cannot remove a sent message.
    room.pending = { kind: 'chat', ask: ++this.serial, channel, scope: room.feed.scope, ...action };
    room.message = '';
    this.post(room.pending);
  }

  private expire(message: string) {
    this.close();
    this.expired = true;
    this.muted.clear();
    for (const key of channels) this.rooms[key].readError = message;
  }

  heard({ ask, answer, reset, expired }: ChatAnswer) {
    const channel = channels.find((key) => this.rooms[key].pending?.ask === ask);
    if (!channel) return;
    const room = this.rooms[channel];
    const sent = room.pending!;
    room.pending = null;
    if (typeof answer === 'string') {
      if (expired) return this.expire(answer);
      if (reset) this.rooms[channel] = new ChatRoom();
      if (sent.text || sent.localAir !== undefined || sent.block || sent.id) this.rooms[channel].message = answer;
      else this.rooms[channel].readError = answer;
    } else if (answer === true) {
      if (sent.block && this.state)
        this.state = {
          ...this.state,
          blocked: [...this.state.blocked, speakerOf({ name: sent.block, pilot: sent.pilot })],
        };
      if (sent.id && room.feed)
        room.feed = { ...room.feed, lines: room.feed.lines.filter((line) => line.id !== sent.id) };
      room.message = sent.block ? 'Blocked. Manage blocks in Social.' : 'Message reported.';
    } else if (answer.self !== this.state?.self) {
      this.expire('Account changed. Reopen chat.');
    } else if (channel === 'orbit' && (!answer.planet || answer.planet !== this.state.location)) {
      // The vessel heartbeat may still name the previous planet just after warp.
      this.rooms[channel] = new ChatRoom();
      this.rooms[channel].readError = 'Waiting for your vessel to enter orbit…';
    } else if (room.feed && answer.scope !== room.feed.scope) {
      const next = (this.rooms[channel] = new ChatRoom());
      if (!sent.scope) next.feed = answer;
      next.message = 'Channel changed. Your old draft was cleared.';
    } else {
      const previous = room.feed;
      room.feed = answer;
      if (previous && channel !== this.channel) {
        const seen = new Set(previous.lines.map((line) => line.id));
        for (const line of answer.lines)
          if (!seen.has(line.id) && speakerOf(line) !== answer.self && this.visible(line, room))
            room.unseen.add(line.id);
      }
      room.readError = '';
      if (sent.text) {
        room.draft = '';
        room.message = '';
      }
    }
    this.prune();
  }
}
