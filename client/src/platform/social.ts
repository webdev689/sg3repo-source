// A social roster contains account holders. A field soldier, NPC, spectator
// camera or the save's currently selected recruit is never a player identity.
export type SocialAction = 'request' | 'invite' | 'join';
export type SocialPlace = 'mission' | 'space' | 'orbit';
export type SocialGroup = 'game' | 'friends' | 'union';
export interface SocialPlayer {
  readonly id: string;
  readonly name: string;
  readonly glyph?: number;
  readonly title?: string;
  readonly level?: number;
  readonly online: boolean;
  /** This player's activity. Cleared for an offline account. */
  readonly location?: string;
  /** The recipient's current join policy. An omitted policy never permits a join. */
  readonly join?: 'public' | 'friends' | 'private' | 'full';
  readonly company?: boolean;
  readonly invited?: boolean;
  readonly requested?: boolean;
  readonly canInvite?: boolean;
  readonly canRequest?: boolean;
}
export interface SocialSnapshot {
  readonly selfId: string;
  readonly place: SocialPlace;
  readonly location: string;
  /** Actual account IDs scoped to this instance. The host can include the local player. */
  readonly game: readonly SocialPlayer[];
  readonly friends: readonly SocialPlayer[];
  /** Absent until a Union membership service is attached. */
  readonly union?: readonly SocialPlayer[];
}
export type SocialResult = { ok: true } | { ok: false; reason?: string };
export interface SocialHost {
  /** Read the signed-in account's current snapshot. */
  snapshot(): SocialSnapshot;
  /** Recheck identity, membership, join policy and space on the host before acting. */
  act?(action: SocialAction, id: string): SocialResult | Promise<SocialResult>;
  subscribe?(update: () => void): () => void;
}

export interface SocialView {
  selfId: string;
  place: SocialPlace;
  location: string;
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
      location: online ? label(item.location) : '',
    });
  }
  return [...players.values()].sort((a, b) =>
    group === 'game' ? Number(b.id === self) - Number(a.id === self) : Number(b.online) - Number(a.online),
  );
}

export function socialView(source: SocialSnapshot): SocialView {
  const { selfId, place } = source;
  return {
    selfId,
    place,
    location: label(source.location),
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

// A visible button is not authority. Run this again from a fresh snapshot at
// activation. The host must also enforce the recipient's policy before moving anyone.
export function socialOptions(data: SocialView, id: string, connected: boolean) {
  const player = playerById(data, id);
  const same = data.game.some((member) => member.id === id);
  const friend = data.friends.some((member) => member.id === id);
  const shared = [...data.game, ...data.friends, ...(data.union ?? [])].filter((member) => member.id === id);
  const unavailable =
    !player || !id || !data.selfId || id === data.selfId
      ? 'Unavailable'
      : shared.some((member) => !member.online)
        ? 'Offline'
        : !connected
          ? 'Unavailable'
          : '';
  const request = friend
    ? 'Already friends'
    : shared.some((member) => member.requested === true)
      ? 'Request sent'
      : unavailable || (shared.some((member) => member.canRequest === false) ? 'Requests closed' : '');
  const invite = shared.some((member) => member.company === true)
    ? 'In your Company'
    : shared.some((member) => member.invited === true)
      ? 'Invite sent'
      : unavailable || (shared.some((member) => member.canInvite === false) ? 'Unavailable' : '');
  const join =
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
