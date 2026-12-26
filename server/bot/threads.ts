// Which channel each thread is in. A message in a thread or a forum post names the thread alone, so a setting that
// lists channels asks here for the channel it stands in. Discord names a thread's channel as the thread starts,
// changes or is listed, and a thread never moves; the Gateway object's cache keeps it, since a resumed session lists
// none again. A thread the bot has not heard of counts as itself.

import type { Cache } from './cache.ts';
import { recordOf, textOf } from './law/settings.ts';
import type { EventData } from './modules/module.ts';

/** Keep the threads a Gateway event names, and let go of the ones it says are gone. */
export function keepThreads(cache: Cache | undefined, type: string, data: EventData): void {
  switch (type) {
    case 'GUILD_CREATE':
    case 'THREAD_LIST_SYNC':
    case 'THREAD_CREATE':
    case 'THREAD_UPDATE': {
      const guildId = textOf(data.guild_id ?? data.id);
      const listed: unknown[] = Array.isArray(data.threads) ? data.threads : [data];
      for (const thread of listed.map(recordOf))
        if (thread.id && thread.parent_id) cache?.putThread(textOf(thread.id), guildId, textOf(thread.parent_id));
      break;
    }
    case 'THREAD_DELETE':
    case 'CHANNEL_DELETE':
      cache?.dropThreads(textOf(data.id));
      break;
    default:
  }
}

/** Whether a channel is one of those a setting lists, or a thread in one. */
export function inChannels(kept: { readonly cache?: Cache }, channelId: string, listed: unknown): boolean {
  const ids = Array.isArray(listed) ? listed.map(String) : [];
  if (ids.includes(channelId)) return true;
  const parent = ids.length ? kept.cache?.threadParent(channelId) : null;
  return !!parent && ids.includes(parent);
}
