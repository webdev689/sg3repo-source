// The player's friends and Company in the pause menu's Social tab: laid over who is in the same place, kept fresh
// while the menu is open, and what the tab asks of them done. News of an invitation or a request waits until the
// player can answer it, then is shown once.
import type { SocialLink, Ties } from '../net/socialLink.ts';
import type { Choice, MenuSaid, Paused } from '../platform/messages.ts';
import type { SocialRequest } from '../platform/playerNews.ts';
import { canReadService, inCompany, type SocialPlayer, type SocialSnapshot, soloRoster } from '../platform/social.ts';
import { accountsFailed } from './accountDesk.ts';
import { pilotDisplays } from './pilotTraffic.ts';

/** `place` with the player's `ties` over it: those there marked with theirs, and the Friends column filled, first by
 *  the Company, then requests. A friend in the city can be joined where the player may go there (`visits`). */
export function withTies(place: SocialSnapshot, ties: Ties | null, visits: boolean, showBoard = true): SocialSnapshot {
  if (!ties) return place;
  const pilots = ties.watch && { watch: ties.watch, pilotDisplays: pilotDisplays(ties.watch) };
  if (ties.username === null) return { ...place, account: 'guest', ...pilots };
  const { company, friends, asking, asked, invites, invited, blocked } = ties;
  const known = new Map([...(company?.members ?? []), ...friends].map((friend) => [friend.name, friend]));
  const tie = (name: string) => ({
    asking: asking.includes(name),
    requested: asked.includes(name),
    inviting: invites.includes(name),
    invited: invited.includes(name),
    company: inCompany(company?.members, name),
    blocked: blocked.includes(name),
  });
  const here = new Set(place.game.map(({ id }) => id));
  const row = (name: string): SocialPlayer => {
    const [id, friend] = [`@${name}`, known.get(name)];
    const city = friend?.city ?? null;
    return {
      ...{ id, name, ...tie(name) },
      ...(friend?.tag && { tag: friend.tag }),
      // The place says who is in it at once, the accounts within half a minute.
      online: here.has(id) || !!friend?.online,
      location: here.has(id) ? place.location : city ? 'Sol Court' : '',
      friend: friends.some((each) => each.name === name),
      ...(city === 'full' ? { join: 'full' } : city && visits && { join: 'public' }),
    };
  };
  const city = place.place === 'space' || (place.place === 'orbit' && ties.board !== undefined);
  const board = city && ties.board;
  const present = (name: string) => here.has('@' + name) && !blocked.includes(name);
  const departures = board
    ? {
        ...board,
        notices: board.notices.filter((row) => row.name === ties.username || present(row.name)),
        volunteers: board.volunteers.filter(present),
      }
    : null;
  const names = new Set([...invites, ...asking, ...known.keys(), ...asked, ...blocked]);
  return {
    ...place,
    account: 'named',
    ...pilots,
    ...(city && showBoard && { departures, postedBy: ties.username }),
    leads: company?.leader === ties.username,
    game: place.game.map((player) => {
      if (player.id[0] !== '@') return player;
      const name = player.id.slice(1);
      return {
        ...player,
        ...tie(name),
        ...(board && ties.inspected?.name === name && present(name) && { service: ties.inspected }),
      };
    }),
    friends: [...names].map(row),
  };
}

const requestWords = {
  volunteer: 'is interested in your Company',
  company: 'invites you to their Company',
  friend: 'wants to be friends',
  deploy: 'invites you to deploy',
};

/** Keep a friend request separate from a Company invitation from the same player. */
function waitingOf(ties: Ties | null) {
  const waiting = new Map<string, SocialRequest>();
  if (!ties?.username) return waiting;
  const add = (action: SocialRequest['action'], name: string, pilot?: string) => {
    waiting.set(`${action}:${pilot ? 'ai:' + pilot : name}`, { action, name, ...(pilot && { pilot }) });
  };
  for (const name of ties.board?.volunteers ?? []) if (!ties.blocked.includes(name)) add('volunteer', name);
  for (const name of ties.invites) if (!ties.blocked.includes(name)) add('company', name);
  for (const name of ties.asking) if (!ties.blocked.includes(name)) add('friend', name);
  if (ties.watch?.invites)
    for (const pilot of ties.watch.contacts) {
      if (pilot.muted || pilot.bond === 'blocked') continue;
      if (pilot.invited) add('deploy', pilot.name, pilot.id);
      else if (pilot.bond === 'request') add('friend', pilot.name, pilot.id);
    }
  return waiting;
}

export interface FriendsOut {
  menus(said: MenuSaid): void;
  /** Whether the player can go to a friend's city from where they are. */
  canVisit(): boolean;
  /** Goes to the city the friend `name` is in. */
  visit(name: string): void;
}

export class FriendsDesk {
  private readonly link: SocialLink;
  private readonly out: FriendsOut;
  /** Who is in the place the menu was opened in, and the ties last laid over them. */
  private place: SocialSnapshot | null = null;
  private last = '';
  private displays: SocialSnapshot['pilotDisplays'];
  private ties: Ties | null = null;
  private waiting = new Map<string, SocialRequest>();
  private readonly news = new Map<string, SocialRequest>();
  private readonly announced = new Set<string>();
  private open = false;
  private finder = false;
  private inspecting = '';

  constructor(link: SocialLink, out: FriendsOut) {
    [this.link, this.out] = [link, out];
  }

  /** The pause menu as it opens, its Social tab with the player's friends in it. */
  opens(menu: Paused): Paused {
    if (menu.context === undefined || menu.context === 'intro') return menu;
    this.finder = !!menu.terminal;
    this.inspecting = '';
    const browse = menu.context === 'city' || this.finder;
    this.link.watchCourt(browse);
    if (!browse) this.link.read();
    this.place = menu.social ?? soloRoster(menu.alias, 'mission', 'The Hollow Orbit');
    this.last = '';
    this.announced.clear();
    this.out.menus({ kind: 'news', text: '' });
    return { ...menu, social: this.fresh()! };
  }

  /** Each frame: the open menu is told who is there and whom the player is tied to as either changes, those in the
   *  city as `court` has them. Where one could be opened (`can`), news is shown once. */
  frame(menu: 'open' | 'can' | 'cannot', court: SocialSnapshot | null): void {
    this.open = menu === 'open';
    const here = court ?? this.place;
    if (!this.open || (this.inspecting && !here?.game.some((member) => member.id === this.inspecting)))
      this.inspecting = '';
    const recruiting = this.link.recruiting;
    this.link.watchCourt(
      this.open
        ? this.finder || here?.place === 'space' || (here?.place === 'orbit' && !!this.inspecting)
        : recruiting && !!court && court.place !== 'mission',
      this.open,
    );
    if (this.link.ties !== this.ties) {
      const same = this.ties?.username === this.link.ties?.username;
      this.ties = this.link.ties;
      const now = waitingOf(this.ties);
      let withdrawn = false;
      for (const key of this.waiting.keys()) {
        if (same && now.has(key)) continue;
        this.news.delete(key);
        if (this.announced.delete(key)) withdrawn = true;
      }
      if (withdrawn)
        this.out.menus({
          kind: 'amendNews',
          slot: 'social',
          player: same && now.size ? { kind: 'social', requests: [...now.values()] } : null,
        });
      for (const [key, request] of now) if (!same || !this.waiting.has(key)) this.news.set(key, request);
      this.waiting = now;
      this.last = '';
    }
    if (menu === 'open') {
      this.news.clear();
      if (court) this.place = court;
      const social = this.fresh();
      if (social) this.out.menus({ kind: 'roster', social });
    } else if (menu === 'can' && this.news.size > 0) {
      const requests = [...this.news.values()];
      const first = requests[0]!;
      const said =
        requests.length === 1
          ? `${first.name} ${requestWords[first.action]}`
          : `${requests.length} requests await your answer`;
      this.out.menus({ kind: 'news', text: `${said}: pause and open Social.`, player: { kind: 'social', requests } });
      for (const key of this.news.keys()) this.announced.add(key);
      this.news.clear();
    }
  }

  /** Does what the Social tab asks among `choices`, and answers the rest of them. */
  take(choices: readonly Choice[]): readonly Choice[] {
    return choices.filter((choice) => {
      if (choice.kind === 'social') void this.answer(choice);
      return choice.kind !== 'social';
    });
  }

  private async answer({ ask, action, id }: Extract<Choice, { kind: 'social' }>): Promise<void> {
    const name = action === 'watch' ? id : action === 'leave' ? '' : id.slice(1);
    let refused: string | null = null;
    if (action === 'inspect') {
      const here = this.place && withTies(this.place, this.link.ties, false);
      if (id && (!this.open || !here || !canReadService(here, id))) refused = 'Player is no longer here.';
      this.inspecting = refused ? '' : id;
      // Outside the terminal, subscribe to the orbit copy only while reading the card.
      if (this.inspecting && here?.place === 'orbit' && !this.finder) this.link.watchCourt(true, true, true);
      const result = await this.link.ask('inspect', this.inspecting.slice(1)).catch(accountsFailed);
      refused ??= result;
    } else if (action === 'leave' && (!this.open || id !== this.place?.selfId)) refused = 'Select your own card.';
    else if (action !== 'join') refused = await this.link.ask(action, name).catch(accountsFailed);
    else if (this.out.canVisit()) this.out.visit(name);
    else refused = 'Board your vessel at Raum first.';
    // The tab hears how things stand now before it says the ask is done.
    if (this.open) this.frame('open', null);
    this.out.menus({ kind: 'socialAnswer', ask, refused });
  }

  /** The Social tab's snapshot now, or null while it is as it was last told. */
  private fresh(): SocialSnapshot | null {
    if (!this.place) return null;
    const visits = this.out.canVisit();
    const key = JSON.stringify([this.place, visits]);
    const watch = this.link.ties?.watch;
    const displays = watch && pilotDisplays(watch);
    if (key === this.last && displays === this.displays) return null;
    this.displays = displays;
    this.last = key;
    // The record uses the terminal's attendance check. Keep orbit listings at the terminal.
    return withTies(this.place, this.link.ties, visits, this.place.place !== 'orbit' || this.finder);
  }
}
