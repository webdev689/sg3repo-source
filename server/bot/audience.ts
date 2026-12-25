// Who may see a channel, for a module that shows one channel's words in another: they go only where everyone who
// reads them could already read them.

import type { BotContext } from './kit.ts';
import { PERMISSION, type ServerOfAccess, basePermissions, bitsOf } from './law/access.ts';
import { type Settings, recordOf, textOf } from './law/settings.ts';

const THREAD = Object.freeze({ NEWS: 10, PUBLIC: 11, PRIVATE: 12 });

/** What a channel says of each role and member. */
const overwritesOf = ({ permission_overwrites: said }: Settings) => (Array.isArray(said) ? said : []).map(recordOf);

/** Whether a member with these roles alone sees a channel, by what it says of each role (`said`). */
function sees(server: ServerOfAccess, said: readonly Settings[], roles: readonly string[]): boolean {
  let held = basePermissions(server, { user_id: '', roles });
  if (held === PERMISSION.ALL) return true;
  for (const ids of [[server.id], roles]) {
    const named = said.filter((over) => ids.includes(textOf(over.id)));
    for (const over of named) held &= ~bitsOf(over.deny);
    for (const over of named) held |= bitsOf(over.allow);
  }
  return (held & PERMISSION.VIEW_CHANNEL) !== 0n;
}

/**
 * Whether everyone who sees the channel `shownIn` may see the one the words are from, `from`: a thread is as open as
 * its channel, and a private thread to its own members alone. What a channel says of one member is left out. A channel
 * Discord cannot read is taken as closed.
 */
export async function openToReadersOf(
  context: BotContext,
  guildId: string,
  shownIn: string,
  from: string,
): Promise<boolean> {
  const snapshot = await context.snapshot(guildId);
  if (!snapshot) return false;
  const channelOf = async (id: string) => {
    const read = await context.rest.get(`/channels/${id}`);
    return read.ok ? recordOf(read.json) : null;
  };
  let source = await channelOf(from);
  if (source?.type === THREAD.PRIVATE) return false;
  if (source?.type === THREAD.PUBLIC || source?.type === THREAD.NEWS)
    source = await channelOf(textOf(source.parent_id ?? ''));
  const shown = source && (await channelOf(shownIn));
  if (!source || !shown) return false;
  const server = { id: guildId, owner_id: snapshot.ownerId, roles: snapshot.roles };
  const roles = server.roles.map(({ id }) => id).filter((id) => id !== guildId);
  const [there, here] = [overwritesOf(source), overwritesOf(shown)];
  // One role can open `shownIn` to a member whom another shuts out of `from`, so each role is tried alone and beside
  // each one `from` shuts out. No more than two are needed: one that lets in to the first, one shut out of the second.
  const shut = there
    .filter(({ deny }) => (bitsOf(deny) & PERMISSION.VIEW_CHANNEL) !== 0n)
    .map(({ id }) => textOf(id))
    .filter((id) => roles.includes(id));
  return [[], ...roles.map((id) => [id])].every((one) =>
    [one, ...shut.map((id) => [...one, id])].every((held) => sees(server, there, held) || !sees(server, here, held)),
  );
}
