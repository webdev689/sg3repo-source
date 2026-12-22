// Faction roles: each linked member holds the role of their commander's faction, and no other faction's.
// A member gets theirs on joining, and a sweep every ten minutes keeps every member in step, a bounded number of
// changes at a time so Discord's limits hold. A role the setting does not name is never touched, and while the
// accounts cannot answer nothing changes, so no member loses a role for the accounts being away.

import { PLEDGES_MOST } from '../../accounts/linked.ts';
import { type Settings, recordOf, textOf } from '../law/settings.ts';
import { type BotContext, errorWords } from '../kit.ts';
import { type RestResult, UNKNOWN } from '../rest.ts';
import type { ServerModule } from './module.ts';
import { serversWith } from './stats.ts';

/** The minute of each ten when the faction roles are swept. */
export const FACTIONS_MINUTE = 5;
/** The most roles one sweep gives or takes in a server; the rest wait for the next sweep. */
export const FACTION_CHANGES_A_SWEEP = 50;

/** A role to give a member, or to take from them. */
interface Change {
  readonly role: string;
  readonly give: boolean;
}

/** The role each faction's members hold, by its foundry; a faction with no role set is left out. */
function factionRoles(config: Settings): Map<string, string> {
  const entries = Array.isArray(config.factions) ? config.factions.map(recordOf) : [];
  return new Map(entries.filter((entry) => entry.role).map((entry) => [textOf(entry.faction), textOf(entry.role)]));
}

/** What brings a member's roles in step with their faction: its role if they lack it, every other's they hold. */
function changesFor(roles: Map<string, string>, faction: string | null | undefined, held: readonly string[]): Change[] {
  const wanted = faction ? roles.get(faction) : undefined;
  const changes: Change[] = wanted && !held.includes(wanted) ? [{ role: wanted, give: true }] : [];
  for (const role of new Set(roles.values()))
    if (role !== wanted && held.includes(role)) changes.push({ role, give: false });
  return changes;
}

/** The faction each of these members is pledged to (absent when linked to none); null when the accounts cannot say. */
async function pledgesOf(context: BotContext, userIds: string[]): Promise<Record<string, string | null> | null> {
  const accounts = context.vars.ACCOUNTS;
  if (!accounts) {
    context.log('[bot] game: no accounts are bound, so no faction role changes');
    return null;
  }
  return accounts.pledges(userIds).catch((error: unknown) => {
    context.log(`[bot] game: the accounts did not answer: ${errorWords(error)}`);
    return null;
  });
}

function change(context: BotContext, guildId: string, userId: string, each: Change): Promise<RestResult> {
  const path = `/guilds/${guildId}/members/${userId}/roles/${each.role}`;
  const reason = { reason: 'Faction role' };
  return each.give ? context.rest.put(path, undefined, reason) : context.rest.del(path, reason);
}

const events: ServerModule['events'] = {
  async GUILD_MEMBER_ADD(context, data, config) {
    const user = recordOf(data.user);
    const roles = factionRoles(config);
    // Discord refuses roles to a member still pending its rules screening; the sweep gives theirs once they pass
    if (!roles.size || user.bot || data.pending || !user.id) return;
    const userId = textOf(user.id);
    const pledges = await pledgesOf(context, [userId]);
    if (!pledges) return;
    for (const each of changesFor(roles, pledges[userId], [])) {
      const done = await change(context, textOf(data.guild_id), userId, each);
      if (!done.ok) context.log(`[bot] game: Discord did not give faction role ${each.role}: ${done.message}`);
    }
  },
};

/** Bring one server's members in step with their factions, a page of Discord's member list at a time. */
async function sweep(context: BotContext, guildId: string, roles: Map<string, string>): Promise<void> {
  const refused = new Set<string>();
  let left = FACTION_CHANGES_A_SWEEP;
  let after = '0';
  while (left > 0) {
    // a page of members is one ask of the accounts
    const page = await context.rest.get(`/guilds/${guildId}/members`, { query: { limit: PLEDGES_MOST, after } });
    if (!page.ok) {
      context.log(`[bot] game: Discord did not list the members for the faction roles: ${page.message}`);
      return;
    }
    const members = (Array.isArray(page.json) ? page.json : []).map(recordOf);
    const people = members.filter((member) => !recordOf(member.user).bot && !member.pending);
    const pledges = await pledgesOf(
      context,
      people.map((member) => textOf(recordOf(member.user).id)),
    );
    if (!pledges) return;
    for (const member of people) {
      const userId = textOf(recordOf(member.user).id);
      const held = Array.isArray(member.roles) ? member.roles.map(textOf) : [];
      for (const each of changesFor(roles, pledges[userId], held)) {
        if (left <= 0) return;
        if (refused.has(each.role)) continue;
        left -= 1;
        const done = await change(context, guildId, userId, each);
        if (done.ok) continue;
        if (done.down) return;
        // a role refused, or deleted since the setting named it, fails for every member: it is passed over for the
        // rest of the sweep so the changes left reach the other factions; a member who left fails alone
        if (done.status !== 403 && done.code !== UNKNOWN.ROLE) continue;
        refused.add(each.role);
        context.log(`[bot] game: Discord refused to give or take faction role ${each.role}: ${done.message}`);
      }
    }
    if (members.length < PLEDGES_MOST) return;
    after = textOf(recordOf(members.at(-1)?.user).id);
  }
}

async function minute(context: BotContext): Promise<void> {
  if (new Date(context.now()).getUTCMinutes() % 10 !== FACTIONS_MINUTE) return;
  for (const guildId of await serversWith(context, 'game')) {
    const config = (await context.config(guildId, 'game'))?.config;
    const roles = config ? factionRoles(config) : new Map<string, string>();
    if (roles.size) await sweep(context, guildId, roles);
  }
}

/** The faction roles' part of the game module: a joiner's role, and the sweep on the clock. */
export const factionRoleKeeping: Pick<ServerModule, 'events' | 'minute'> = { events, minute };
