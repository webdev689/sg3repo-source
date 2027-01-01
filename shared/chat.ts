import { validPilot } from './commanders.ts';

/** A channel chooses the kind of audience. The accounts identify the exact audience and sender. */
export const CHAT_CHANNELS = ['court', 'orbit', 'company'] as const;
export type ChatChannel = (typeof CHAT_CHANNELS)[number];
export const CHAT_LENGTH = 240;
export const CHAT_LINES = 40;

export interface ChatLine {
  readonly id: string;
  readonly name: string;
  readonly tag?: string;
  readonly text: string;
  readonly at: number;
  /** Which AI commander spoke, if one did: their callsign may be a player's too. */
  readonly pilot?: string;
  /** For a direct AI reply, the earlier human message in this same feed. */
  readonly source?: string;
}

export interface ChatFeed {
  readonly self: string;
  /** An Orbit feed carries the planet the server verified at the player's last heartbeat. */
  readonly planet?: string;
  /** Echo this on a send or report so a draft cannot silently change destinations. */
  readonly scope: string;
  readonly lines: readonly ChatLine[];
}

/** Who spoke, as mutes and blocks know them. No username has a colon, so an AI commander's id never is one. */
export const speakerOf = ({ name, pilot }: { name: string; pilot?: string | undefined }) =>
  pilot ? 'ai:' + pilot : name;

/** One visible line at both ends, following No Shores' rules on spacing, joiners and stacked marks.
 *  Refuse overlong text and broken pairs, so no message is silently cut short. */
export function cleanLine(text: string): string | null {
  if (text.length > CHAT_LENGTH || /[\p{Cs}\p{Cf}\p{Cc}]/u.test(text.replace(/[\t\n\r\u200d]/gu, ''))) return null;
  const shown = text
    .normalize('NFC')
    .replace(/(\p{M}{2})\p{M}+/gu, '$1')
    .replace(/\s+/gu, ' ')
    .trim();
  return /^[\s\p{M}\u200d\u115f\u1160\u3164\uffa0\u2800]*$/u.test(shown) || shown.length > CHAT_LENGTH ? null : shown;
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** shortcut: a page opened before the label went reads no AI commander's line without it. Drop it from both ends once
 *  no such page is left open. */
export const AI_TAG = '[AI] ';

const username = (name: unknown): name is string => typeof name === 'string' && /^[a-z][a-z0-9_]{2,19}$/i.test(name);

/** Read plain text only, dropping any unexpected fields at the thread boundary. */
export function readChatFeed(value: unknown): ChatFeed | null {
  if (!record(value)) return null;
  const { self, scope, lines, planet } = value;
  if (planet !== undefined && (typeof planet !== 'string' || !planet || planet.length > 100)) return null;
  if (!username(self) || typeof scope !== 'string' || !/^[a-f0-9]{64}$/.test(scope)) return null;
  if (!Array.isArray(lines) || lines.length > CHAT_LINES) return null;
  const read: ChatLine[] = [];
  const seen = new Set<string>();
  const human = new Set<string>();
  for (const row of lines) {
    if (!record(row)) return null;
    const { id, text, at, tag } = row;
    if (typeof id !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)) return null;
    const pilot = row['pilot'];
    const source = row['source'];
    if (seen.has(id) || typeof row['name'] !== 'string') return null;
    const name = pilot === undefined ? row['name'] : row['name'].replace(AI_TAG, '');
    if (pilot === undefined) {
      if (!username(name) || source !== undefined) return null;
      human.add(id);
    } else {
      if (!validPilot(pilot) || !/^[a-zA-Z0-9_]{2,20}$/.test(name)) return null;
      if (source !== undefined && (typeof source !== 'string' || !human.has(source))) return null;
    }
    seen.add(id);
    if (typeof text !== 'string' || cleanLine(text) !== text || typeof at !== 'number' || !Number.isSafeInteger(at))
      return null;
    if (at < (read.at(-1)?.at ?? 0) || at > 8_640_000_000_000_000) return null;
    read.push({
      id,
      name,
      text,
      at,
      ...(typeof tag === 'string' && /^[A-Z]{4}$/.test(tag) && { tag }),
      ...(typeof pilot === 'string' && { pilot }),
      ...(typeof source === 'string' && { source }),
    });
  }
  return { self, scope, ...(planet && { planet }), lines: read };
}
