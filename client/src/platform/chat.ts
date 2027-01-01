import type { ChatChannel, ChatFeed } from '../../../shared/chat.ts';

/** The place is a hint for the controls. Only the accounts can name a channel's audience. */
export interface ChatState {
  readonly kind: 'chatState';
  readonly here: 'court' | 'orbit' | 'mission' | null;
  /** How far down the page the button may start, in its pixels, where something is drawn over it. */
  readonly below?: number;
  readonly location: string;
  readonly self: string;
  readonly session?: number;
  readonly company: boolean;
  readonly radio?: boolean;
  readonly deployedRadio?: boolean;
  /** Who is not heard, as `speakerOf` names them. */
  readonly blocked: readonly string[];
}

export interface ChatAsk {
  readonly kind: 'chat';
  readonly ask: number;
  readonly channel: ChatChannel;
  readonly scope?: string;
  readonly localAir?: string;
  readonly airMute?: { pilot: string; muted: boolean; session: number };
  readonly text?: string;
  readonly id?: string;
  readonly block?: string;
  readonly pilot?: string;
}

export interface ChatAnswer {
  readonly kind: 'chatAnswer';
  readonly ask: number;
  /** A feed after reading or sending, confirmation after blocking or reporting, or the refusal. */
  readonly answer: ChatFeed | true | string;
  readonly reset?: boolean;
  /** An invalid session revokes every channel, even if only one read failed. */
  readonly expired?: boolean;
}
