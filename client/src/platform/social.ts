import type { Watch } from '../../../shared/commanders.ts';
import type { Board, CommanderDisplay, PublicService } from '../../../shared/rooms/departures.ts';
import type { Paint } from './inspection.ts';
// A social roster contains account holders. A field soldier, NPC, spectator
// camera or the save's currently selected recruit is never a player identity.
export type SocialAction =
  | 'watch'
  | ('request' | 'invite' | 'join' | 'post' | 'interest' | 'retract' | 'inspect')
  /** Takes or turns down the player's invitation to their Company. */
  | ('accept' | 'decline')
  /** Ends a friendship, or a request either way. */
  | 'unfriend'
  /** Leaves the Company, and what its leader does with a member. */
  | ('leave' | 'remove' | 'lead')
  | ('block' | 'unblock');
export type SocialPlace = 'mission' | 'space' | 'orbit';
export type SocialGroup = 'game' | 'friends' | 'union';

/** The current account roster excludes the viewer. Callsigns can repeat or change with a commander slot. */
export type CompanyMembers = readonly { readonly name: string }[] | undefined;
export function inCompany(members: CompanyMembers, account: string | null | undefined): boolean {
  return !!account && !!members?.some((member) => member.name === account);
}

export interface SocialPlayer {
  readonly tag?: string;
  readonly service?: PublicService;
  readonly id: string;
  readonly name: string;
  readonly glyph?: number;
  readonly title?: string;
  /** A vessel label in Orbit is never an earned title, even when the names match. */
  readonly vessel?: string;
  readonly level?: number;
  /** True while this commander has paused or opened their inventory. */
  readonly busy?: boolean;
  readonly online: boolean;
  /** This player's activity. Cleared for an offline account. */
  readonly location?: string;
  /** The recipient's current join policy. An omitted policy never permits a join. */
  readonly join?: 'public' | 'friends' | 'private' | 'full';
  readonly company?: boolean;
  readonly invited?: boolean;
  readonly requested?: boolean;
  /** They asked to be friends, or invite the player to their Company, and wait for an answer. */
  readonly asking?: boolean;
  readonly inviting?: boolean;
  readonly blocked?: boolean;
  /** They play with no account named, so nothing can be asked of them. */
  readonly guest?: boolean;
  /** False for one in the Friends column who is no friend: one waiting for an answer, blocked, or in the Company. */
  readonly friend?: boolean;
  readonly canInvite?: boolean;
  readonly canRequest?: boolean;
}
export interface CourtSocial {
  /** Separately identified AI. Never counted as account holders or Company members. */
  readonly watch?: Watch;
  readonly pilotDisplays?: Readonly<Record<string, CommanderDisplay>>;
  /** Locally assigned pilot IDs after room capacity, blocks and transfers, before camera culling. */
  readonly localPilots?: readonly string[];
  readonly inspectId?: string;
  readonly departures?: Board | null;
  readonly postedBy?: string;
}
export interface SocialSnapshot extends CourtSocial {
  readonly selfId: string;
  readonly place: SocialPlace;
  readonly location: string;
  /** Whether the player's own account is named, as it must be to have friends; absent until the accounts say. */
  readonly account?: 'named' | 'guest';
  /** The player leads their Company. */
  readonly leads?: boolean;
  /** Actual account IDs scoped to this instance. The host can include the local player. */
  readonly game: readonly SocialPlayer[];
  readonly friends: readonly SocialPlayer[];
  /** Absent until a Union membership service is attached. */
  readonly union?: readonly SocialPlayer[];
}
export type SocialResult = { ok: true } | { ok: false; reason?: string };
export interface SocialHost {
  readonly paint?: Paint;
  /** Read the signed-in account's current snapshot. */
  snapshot(): SocialSnapshot;
  /** Recheck identity, membership, join policy and space on the host before acting. */
  act?(action: SocialAction, id: string): SocialResult | Promise<SocialResult>;
  subscribe?(update: () => void): () => void;
}

export interface SocialView extends CourtSocial {
  selfId: string;
  place: SocialPlace;
  location: string;
  account?: 'named' | 'guest';
  leads?: boolean;
  game: SocialPlayer[];
  friends: SocialPlayer[];
  union?: SocialPlayer[];
}

const label = (value: unknown) =>
  typeof value === 'string'
    ? value
        .normalize('NFC')
        .replace(/[\p{Cc}\p{Bidi_Control}]/gu, '')
        .trim()
        .slice(0, 80)
    : '';
function members(raw: readonly SocialPlayer[], group: SocialGroup, self: string) {
  const players = new Map<string, SocialPlayer>();
  if (!Array.isArray(raw)) return [];
  for (const item of raw as readonly SocialPlayer[]) {
    if (
      !item ||
      typeof item.id !== 'string' ||
      !item.id.trim() ||
      item.id.length > 160 ||
      /[\p{Cc}\p{Bidi_Control}]/u.test(item.id) ||
      !label(item.name) ||
      players.has(item.id)
    )
      continue;
    if ('kind' in item && item.kind === 'AI') continue;
    const own = item.id === self;
    if (group === 'friends' && own) continue;
    const online = item.online === true;
    if (group === 'game' && !online) continue;
    players.set(item.id, {
      ...item,
      name: label(item.name),
      online,
      title: label(item.title),
      ...(item.vessel !== undefined && { vessel: label(item.vessel) }),
      location: online ? label(item.location) : '',
    });
  }
  // Keep You pinned and preserve room order within each part of Game. Elsewhere requests follow the Company.
  const rank = ({ id, asking, inviting, company, friend }: SocialPlayer) => {
    if (group === 'game') return id === self ? -1 : company ? 0 : 1;
    return company ? 0 : inviting ? 1 : asking ? 2 : friend === false ? 4 : 3;
  };
  return [...players.values()].sort((a, b) => rank(a) - rank(b) || Number(b.online) - Number(a.online));
}

export function socialView(source: SocialSnapshot): SocialView {
  const { selfId, place } = source;
  return {
    selfId,
    place,
    location: label(source.location),
    ...(source.watch && { watch: source.watch }),
    ...(source.pilotDisplays && { pilotDisplays: source.pilotDisplays }),
    ...(source.localPilots && { localPilots: source.localPilots }),
    ...(source.place !== 'mission' && source.departures !== undefined && { departures: source.departures }),
    ...(source.postedBy && { postedBy: source.postedBy }),
    ...(source.account && { account: source.account }),
    leads: source.leads === true,
    game: members(source.game, 'game', selfId),
    friends: members(source.friends, 'friends', selfId),
    ...(source.union !== undefined && { union: members(source.union, 'union', selfId) }),
  };
}

export function soloRoster(name: string, place: SocialPlace, location: string): SocialSnapshot {
  return { selfId: 'self', place, location, game: name ? [{ id: 'self', name, online: true }] : [], friends: [] };
}
export const socialGroups = ['game', 'friends', 'union'] as const;
export const socialActions = ['request', 'invite', 'join'] as const;
export const playerById = (data: SocialView, id: string) =>
  data.game.find((member) => member.id === id) ??
  data.friends.find((member) => member.id === id) ??
  data.union?.find((member) => member.id === id);

const friendOf = (data: SocialView, id: string) =>
  data.friends.some((member) => member.id === id && member.friend !== false);

/** Company seating is independent of Union affiliation. Neither a nearby
 * commander nor an offer to fly counts as an attached pilot. */
export function companySeat(data: SocialView) {
  return (
    data.account === 'named' &&
    !!(
      data.leads ||
      data.friends.some((member) => member.company) ||
      data.game.some((member) => member.company) ||
      data.watch?.hosted ||
      data.watch?.party.length
    )
  );
}
export function canInspect(data: SocialSnapshot, id: string) {
  const rows = [...data.game, ...data.friends, ...(data.union ?? [])].filter((member) => member.id === id);
  return !!id && id !== data.selfId && rows.length > 0 && !rows.some((member) => member.blocked || member.guest);
}
export function canReadService(data: SocialSnapshot, id: string) {
  return (
    data.account === 'named' &&
    data.place !== 'mission' &&
    id.startsWith('@') &&
    canInspect(data, id) &&
    data.game.some((member) => member.id === id && member.online)
  );
}

/** What else may be asked of a player, past the three every player's details show: only what applies to them. */
export function socialMore(data: SocialView, id: string): SocialAction[] {
  const player = playerById(data, id);
  if (!player || data.account !== 'named' || player.guest) return [];
  if (id === data.selfId) {
    if (!companySeat(data)) return [];
    if (data.watch?.deployed && !data.friends.some((member) => member.company)) return [];
    return ['leave'];
  }
  const { inviting, company, asking, requested, blocked } = player;
  return [
    ...(inviting ? (['decline'] as const) : []),
    ...(company && data.leads ? (['lead', 'remove'] as const) : []),
    ...(asking || requested || friendOf(data, id) ? (['unfriend'] as const) : []),
    blocked ? 'unblock' : 'block',
  ];
}

// A visible button is not authority. Run this again from a fresh snapshot at
// activation. The host must also enforce the recipient's policy before moving anyone.
export function socialOptions(data: SocialView, id: string, connected: boolean) {
  const player = playerById(data, id);
  const same = data.game.some((member) => member.id === id);
  const friend = friendOf(data, id);
  const shared = [...data.game, ...data.friends, ...(data.union ?? [])].filter((member) => member.id === id);
  const unavailable =
    !player || !id || !data.selfId || id === data.selfId
      ? 'Unavailable'
      : shared.some((member) => !member.online)
        ? 'Offline'
        : !connected
          ? 'Unavailable'
          : '';
  const [guest, blocked] = [shared.some((member) => member.guest), shared.some((member) => member.blocked)];
  const closed = guest ? 'No account yet' : blocked ? 'Blocked' : '';
  // One who waits for an answer can be given it whether or not they are still online.
  const waits = (what: 'asking' | 'inviting') => connected && shared.some((member) => member[what]);
  const request = friend
    ? 'Already friends'
    : shared.some((member) => member.requested === true)
      ? 'Request sent'
      : closed ||
        (waits('asking') ? '' : unavailable) ||
        (shared.some((member) => member.canRequest === false) ? 'Requests closed' : '');
  const invite = shared.some((member) => member.company === true)
    ? 'In your Company'
    : closed ||
      (waits('inviting')
        ? ''
        : shared.some((member) => member.invited === true)
          ? 'Invite sent'
          : unavailable ||
            (data.friends.some((member) => member.company) && !data.leads
              ? 'Leader only'
              : data.departures && !data.departures.canPost
                ? 'Company full'
                : shared.some((member) => member.canInvite === false)
                  ? 'Unavailable'
                  : ''));
  const join =
    closed ||
    unavailable ||
    (same
      ? 'In your game'
      : shared.some((member) => member.join === 'full')
        ? 'Game full'
        : shared.some((member) => member.join === 'private')
          ? 'Invite only'
          : shared.some((member) => member.join === 'friends') && !friend
            ? 'Friends only'
            : player?.join === 'public' || player?.join === 'friends'
              ? ''
              : 'Unavailable');
  return { request, invite, join };
}
