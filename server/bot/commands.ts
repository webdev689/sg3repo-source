// What the application holds in Discord, declared in code: every slash command, the bot's own `/panel` and each
// module's, and the bot's own avatar and banner. Each deploy writes the whole command list, so a command added here
// appears there and one removed is gone, and gives the bot its pictures where it has none (`application.ts`).

import { recordOf } from './law/settings.ts';
import type { FetchPicture } from './layout/build.ts';
import { BOT_PROFILE } from './layout/stargrim.ts';
import { REGISTRY, type Registry } from './registry.ts';
import type { Rest, RestResult } from './rest.ts';

const MANAGE_MESSAGES = String(1 << 13);

/** /panel: a private link to the bot's panel for this server. */
export const PANEL_COMMAND = Object.freeze({
  name: 'panel',
  description: "Open the bot's panel for this server",
  type: 1,
  // A door's look, not its lock: the panel itself checks each person's level.
  default_member_permissions: MANAGE_MESSAGES,
  contexts: [0],
});

/** The bot's commands, its own first. */
export const commandsOf = (registry: Registry = REGISTRY): readonly { readonly name: string }[] =>
  Object.freeze([PANEL_COMMAND, ...registry.commands]);

/** Writes the whole list to the application in Discord, in place of the one it had: each deploy of the bot does,
 *  through `application.ts`. */
export const writeCommands = (rest: Rest, applicationId: string, registry: Registry = REGISTRY): Promise<RestResult> =>
  rest.put(`/applications/${applicationId}/commands`, commandsOf(registry));

/**
 * Gives the bot the layout's avatar and banner, each only while it has none: Discord allows a few profile changes an
 * hour, and a picture set by hand in the Developer Portal stays. Answers what it did, in words for the deploy's log.
 */
export async function writeProfile(rest: Rest, picture: FetchPicture): Promise<string> {
  const self = await rest.get('/users/@me');
  if (!self.ok) return `Discord did not show the bot: ${self.message}`;
  const held = recordOf(self.json);
  const change: Record<string, string> = {};
  for (const part of ['avatar', 'banner'] as const) {
    if (held[part]) continue;
    const data = await picture(BOT_PROFILE[part]);
    if (data) change[part] = data;
  }
  const parts = Object.keys(change);
  if (!parts.length) return 'the bot keeps its avatar and banner';
  const answer = await rest.patch('/users/@me', change);
  return answer.ok
    ? `gave the bot its ${parts.join(' and ')}`
    : `Discord refused the ${parts.join(' and ')}: ${answer.message}`;
}
