// Patch notes: the game's, in a server, as each update comes. Each minute the file the deploy writes beside the
// launcher is read, and the notes merged since the server's last post go to its patch notes channel, one card a pull
// request, the notes' role mentioned once. A server's first post covers the day before it, so turning it on never
// floods a channel with the past; a minute the site or Discord does not answer is tried again the next.

import { PATCH_NOTES_URL, type PatchNote, notesAfter, notesOf } from '../../../shared/patchNoteFile.ts';
import { COLOURS, escapeText } from '../law/message.ts';
import { textOf } from '../law/settings.ts';
import { type BotContext, errorWords, postOnce } from '../kit.ts';
import { type Fetch, USER_AGENT } from '../rest.ts';
import type { ServerModule } from './module.ts';
import { serversWith } from './stats.ts';

const NOTES_TIMEOUT_MS = 8_000;
const DAY_MS = 86_400_000;
/** Discord's most cards in one message, and the most characters across them. */
const CARDS_MOST = 10;
const CARD_CHARACTERS_MOST = 6000;

/** One note as a card: its title, and its lines as a list, each shown as written. */
export function noteCard(note: PatchNote) {
  return {
    color: COLOURS.ice,
    title: note.title,
    description: note.lines.map((line) => `- ${escapeText(line)}`).join('\n'),
    timestamp: note.merged,
  };
}
type Card = ReturnType<typeof noteCard>;

/** The cards in as few messages as Discord takes, in order. */
export function messagesOf(cards: readonly Card[]): Card[][] {
  const messages: Card[][] = [];
  let characters = 0;
  for (const card of cards) {
    const size = card.title.length + card.description.length;
    const last = messages.at(-1);
    if (!last || last.length >= CARDS_MOST || characters + size > CARD_CHARACTERS_MOST) {
      messages.push([card]);
      characters = size;
    } else {
      last.push(card);
      characters += size;
    }
  }
  return messages;
}

async function readNotes(fetchNotes: Fetch): Promise<PatchNote[] | null> {
  const signal = AbortSignal.timeout(NOTES_TIMEOUT_MS);
  const answer = await fetchNotes(PATCH_NOTES_URL, { headers: { 'user-agent': USER_AGENT }, signal });
  return answer.ok ? notesOf(await answer.json()) : null;
}

/** Where a server's notes stand: the newest merge it was told of, and when it last posted. */
interface Posted {
  readonly through: string;
  readonly at: number;
}

/** Posts one server's notes merged since its last post. The row is claimed first, so no run posts them twice, and put
 *  back to the last note posted where Discord does not answer. */
async function postFor(context: BotContext, guildId: string, notes: readonly PatchNote[]) {
  const config = (await context.config(guildId, 'patchnotes'))?.config;
  const channel = textOf(config?.channel ?? '');
  if (!/^\d{5,25}$/.test(channel)) return;
  const posted = await context.database
    .prepare('SELECT through, at FROM patch_notes_posted WHERE guild_id = ?')
    .bind(guildId)
    .first<Posted>();
  let told = posted?.through ?? new Date(context.now() - DAY_MS).toISOString();
  const fresh = notesAfter(notes, told);
  const newest = fresh.at(-1)?.merged;
  if (!newest) return;
  const nowS = Math.floor(context.now() / 1000);
  const claim = posted
    ? context.database
        .prepare('UPDATE patch_notes_posted SET through = ?, at = ? WHERE guild_id = ? AND through = ?')
        .bind(newest, nowS, guildId, posted.through)
    : context.database
        .prepare('INSERT OR IGNORE INTO patch_notes_posted (guild_id, through, at) VALUES (?, ?, ?)')
        .bind(guildId, newest, nowS);
  if ((await claim.run()).meta.changes !== 1) return;
  const role = textOf(config?.role ?? '');
  for (const [index, cards] of messagesOf(fresh.map(noteCard)).entries()) {
    const ping = role && index === 0;
    // Keyed by the notes themselves: one Discord took without answering is not posted, nor its role called, again.
    const key = `patchnotes ${cards[0]?.timestamp} ${cards.at(-1)?.timestamp}`;
    const sent = await postOnce(context.rest, channel, key, {
      ...(ping ? { content: `<@&${role}>` } : {}),
      embeds: cards,
      allowed_mentions: ping ? { roles: [role] } : { parse: [] },
    });
    if (!sent.ok && sent.down) {
      await context.database
        .prepare('UPDATE patch_notes_posted SET through = ? WHERE guild_id = ? AND through = ?')
        .bind(told, guildId, newest)
        .run();
      return;
    }
    told = cards.at(-1)?.timestamp ?? told;
    if (!sent.ok) context.log(`[bot] patchnotes: Discord refused ${guildId}'s patch notes in channel ${channel}`);
  }
}

/** A minute's run: the notes read once, then each server with the module on told of those it has not had. */
async function minuteRun(context: BotContext, fetchNotes: Fetch): Promise<void> {
  const servers = await serversWith(context, 'patchnotes');
  if (!servers.length) return;
  const notes = await readNotes(fetchNotes).catch((error: unknown) => {
    context.log(`[bot] patchnotes: the notes could not be read: ${errorWords(error)}`);
    return null;
  });
  if (!notes) return;
  for (const guildId of servers)
    await postFor(context, guildId, notes).catch((error: unknown) =>
      context.log(`[bot] patchnotes: ${guildId}'s post failed: ${errorWords(error)}`),
    );
}

/** The patch notes module, reading the notes through `fetchNotes`, once a run for every server with it on. */
export function patchNotesWith(fetchNotes: Fetch): ServerModule {
  return { id: 'patchnotes', minute: (context) => minuteRun(context, fetchNotes) };
}

export const patchNotesModule = patchNotesWith((url, init) => fetch(url, init));
