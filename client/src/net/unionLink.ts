import { sigilKey } from '../platform/unionSigil.ts';
import { updateUniforms } from '../platform/unionWear.ts';
import { uniform } from '../../../shared/union/uniform.ts';
import type { Foundry } from '../../../shared/armory.ts';
import type { Invitation, UnionAction, UnionView, Sigil } from '../../../shared/union/types.ts';
import type { Choice, MenuSaid } from '../platform/messages.ts';
import type {
  UnionDraft,
  UnionRecord,
  UnionSaid,
  HullPortrait,
  Passenger,
  UnionPlace,
  UnionRequest,
  UnionPosition,
} from '../platform/union.ts';
import { knownTags, unionTag, updateUnionTags } from '../platform/unionTags.ts';
import type { AccountLink } from './accounts.ts';

// Kept locally for the current crossing only. A room reconnect tears down its
// scene even while the accounts service still has the commander aboard.
interface Gaze {
  yaw: number;
  pitch: number;
  seat?: number;
}
export type DeckRecall = UnionPosition & Gaze;

type Accounts = Pick<AccountLink, 'unions' | 'revision'>;
const kitOf = ({ me, union }: UnionView) => JSON.stringify(uniform(me, union?.sigil));
const disconnected = 'Reconnect to the accounts service to reach the Unionmaster.';

/** What an order comes to that is given with no page open, at a frigate's galaxy map. */
const charted: Partial<Record<UnionAction['type'], string>> = {
  jump: 'Frigate in orbit.',
  home: 'Home port set.',
  rally: 'Rally sent.',
};

/** What an order rests on, but for the wallet, which the register checks itself. The register has one revision for
 *  everyone in the game, so a page is told only the one at which this last changed: news of other Unions then neither
 *  closes a question nor turns its answer back. */
const footing = ({ me, union, visiting }: UnionView) => JSON.stringify([{ ...me, credits: 0 }, union, visiting]);

/** One in-flight request, shared by all stations. An action confirmed during a poll
 * retains the revision shown when confirmed. It cannot silently spend against a newer state. */
export class UnionLink {
  private accounts: Accounts | null = null;
  private menus: (said: MenuSaid) => void = () => {};
  private refresh: (slot: number) => void = () => {};
  private slot: number | null = null;
  private generation = 0;
  private account = -1;
  private revision = -1;
  private since = -1;
  private ground = '';
  private pending: UnionRequest | undefined;
  private departure: { request: UnionRequest; tag: string } | undefined;
  private busy = false;
  private due = 0;
  private moved = 0;
  private here: UnionPosition | undefined;
  private gaze: Gaze | undefined;
  private sent: UnionPosition | undefined;
  private actors: Record<string, UnionPosition> = {};
  private view: UnionView | undefined;
  private place: UnionPlace | null = null;
  private lastTags = '';
  private offers: Invitation[] = [];
  private crew: Passenger[] = [];
  private docked = false;
  portrait: ((foundry: Foundry, sigil: Sigil) => HullPortrait) | undefined;
  uniform: ((sigil: Sigil) => ImageData | undefined) | undefined;
  private known = '';
  private coat = '';
  private summary = '';
  private earnings: { id: string; total: number } | undefined;
  private model() {
    const union = this.view?.union;
    const pictures: Pick<UnionSaid, 'uniform' | 'model'> = {};
    if (!this.place || !union) return pictures;
    const key = union.foundry + '/' + sigilKey(union.sigil);
    if (this.portrait && this.known !== key) {
      pictures.model = this.portrait(union.foundry, union.sigil);
      this.known = key;
    }
    if (key !== this.coat) {
      const uniform = this.uniform?.(union.sigil);
      if (uniform) {
        pictures.uniform = uniform;
        this.coat = key;
      }
    }
    return pictures;
  }
  private profile(slot: number, { me, union }: UnionView) {
    const record: UnionRecord = {
      slot,
      foundry: me.foundry,
      tag: me.tag,
      writs: me.writs,
      owned: !!me.owned.insignia,
      equipped: me.equipped.includes('insignia'),
      outfit: me.equipped.includes('outfit'),
      ...(union && { sigil: union.sigil }),
    };
    const signature = JSON.stringify(record);
    if (signature === this.summary) return;
    this.summary = signature;
    return record;
  }
  private resume = false;
  private retry = false;
  draft: UnionDraft | undefined;
  tag = unionTag;

  connect(accounts: Accounts | null, menus: (said: MenuSaid) => void, refresh: (slot: number) => void) {
    this.accounts = accounts;
    this.menus = menus;
    this.refresh = refresh;
    this.reset(null);
  }
  private reset(slot: number | null) {
    this.generation++;
    this.slot = slot;
    this.account = this.accounts?.revision ?? -1;
    this.view = undefined;
    this.earnings = undefined;
    this.crew = [];
    this.revision = this.since = -1;
    this.ground = '';
    this.gaze = this.here = this.sent = this.pending = this.departure = undefined;
    this.actors = {};
    this.busy = false;
    this.moved = this.due = 0;
    this.lastTags = '';
    this.clearInvitations();
    this.known = this.coat = this.summary = '';
    this.retry = false;
    updateUnionTags([]);
    updateUniforms();
    this.draft = undefined;
    this.place = null;
    this.resume = false;
    this.menus({ kind: 'union', place: null, tags: [], record: null });
  }
  private clearInvitations() {
    if (this.offers.length) this.menus({ kind: 'amendNews', slot: 'union', player: null });
    this.offers = [];
  }
  private invitations(view: UnionView) {
    if (this.view && this.view.me.id !== view.me.id) this.clearInvitations();
    // Up to four offers can arrive between polls. Keep an independent snapshot even in the hall,
    // where all of them have already been shown and shouldn't be announced on closing.
    const previous = this.offers;
    this.offers = view.me.invites.map((offer) => ({ ...offer }));
    const matches = (offer: Invitation) => (other: Invitation) =>
      offer.tag === other.tag && offer.from === other.from && offer.day === other.day;
    for (const old of previous)
      if (!this.offers.some(matches(old))) this.menus({ kind: 'amendNews', slot: 'union', player: null, tag: old.tag });
    if (!this.place) for (const offer of this.offers) if (!previous.some(matches(offer))) this.announce(view, offer);
  }
  private announce(view: UnionView, { tag, from }: Invitation) {
    const house = view.directory.find((row) => row.tag === tag);
    const sender = view.people.find((person) => person.id === from);
    this.menus({
      kind: 'news',
      text: `[${tag}] invited you to join. Open Social → Union hall.`,
      player: {
        kind: 'union',
        tag,
        ...(house && { house: house.name, sigil: house.sigil }),
        ...(sender && { by: sender.name, ...(sender.ai && { pilot: sender.id }) }),
      },
    });
  }
  current() {
    return this.view;
  }
  returned() {
    if (this.view?.me.tag) this.due = 0;
  }
  get active() {
    return this.place !== null;
  }
  positions(): Readonly<Record<string, UnionPosition>> {
    return this.actors;
  }
  stand(position: UnionPosition, gaze?: Gaze) {
    this.here = position;
    this.gaze = gaze;
  }
  returning(passenger: string, tag: string): DeckRecall | undefined {
    if (!tag || this.view?.me.id !== passenger || this.view.me.aboard !== tag) return;
    // A reloaded worker has no local camera. Use only the account's own
    // current position confirmed by this deck's presence response.
    const feet = this.here ?? this.actors[passenger];
    return feet ? { ...feet, pitch: 0.03, ...this.gaze } : undefined;
  }
  open(place: UnionPlace) {
    this.place = place;
    this.coat = '';
    this.due = 0;
    this.menus({
      kind: 'union',
      place,
      pending: !!this.pending,
      docked: this.docked,
      revision: this.since,
      starfarers: this.crew,
      ...this.model(),
      ...(this.view && { view: this.view }),
      ...(!this.accounts || this.slot === null ? { refused: disconnected } : {}),
    });
  }
  close() {
    this.draft = undefined;
    this.place = null;
    this.menus({ kind: 'union', place: null });
  }
  /** Sends an order: a page's, or the one given at a frigate's galaxy map with no page open. */
  order(action: UnionAction, shown = this.since) {
    if (!this.view || this.slot === null || this.pending) return;
    const revision = shown === this.since ? this.revision : shown;
    this.pending = { slot: this.slot, action, revision, nonce: crypto.randomUUID() };
  }
  get ordering() {
    return !!this.pending;
  }
  take(choices: readonly Choice[], slot: number | null, now: number, docked = false): readonly Choice[] {
    if (this.slot !== slot || this.account !== (this.accounts?.revision ?? -1)) this.reset(slot);
    this.docked = docked;
    let consumed = false;
    for (const choice of choices) {
      if (choice.kind !== 'union') continue;
      consumed = true;
      const { action } = choice;
      if (action === 'preview') {
        // A draft never leaves the local client or mutates the registered room.
        this.draft =
          this.place && this.view?.me.aboard && this.view.me.aboard === this.view.me.tag ? choice.draft : undefined;
      } else if (action === 'close') this.close();
      else if (action === 'social' || action === 'equipment') this.open(action);
      else if (action === 'read') {
        if (!this.accounts || slot === null) {
          if (this.place) this.open(this.place);
          continue;
        }
        this.retry = true;
        this.due = 0;
      } else if (this.place) this.order(action, choice.revision);
    }
    // The hall can open before the crew's rig has loaded. Its coat follows as soon as it can be drawn.
    if (this.place && !this.coat) {
      const pictures = this.model();
      if (pictures.uniform) this.menus({ kind: 'union', place: this.place, ...pictures });
    }
    if (this.accounts && slot !== null && !this.busy) {
      const here = this.view?.me.aboard ? this.here : undefined;
      const walking =
        here && (!this.sent || here.x !== this.sent.x || here.z !== this.sent.z || here.yaw !== this.sent.yaw);
      if (this.pending || now >= this.due || (walking && now >= this.moved)) {
        const request = this.departure?.request ?? this.pending ?? { slot };
        const action = request.action?.type;
        if (here && action !== 'board' && action !== 'visit' && action !== 'exit') {
          request.position = { ...here };
          this.sent = request.position;
        }
        // With no screen open, a register unchanged since the last read has nothing to send but who stands where.
        if (!request.action && this.view && (now < this.due || (!this.place && !this.retry)))
          request.revision = this.revision;
        this.moved = now + 1000;
        if (this.departure) this.due = now + 8000;
        else if (this.pending || now >= this.due) this.due = now + (this.place || this.view?.me.aboard ? 4000 : 30000);
        void this.ask(this.accounts, request);
      }
    }
    const remaining = consumed ? choices.filter((choice) => choice.kind !== 'union') : choices;
    if (!this.resume) return remaining;
    this.resume = false;
    return [...remaining, { kind: 'resume' }];
  }
  private async ask(accounts: Accounts, request: UnionRequest) {
    const generation = this.generation;
    const valid = () => generation === this.generation && this.account === accounts.revision;
    this.busy = true;
    const recovering = this.departure?.request === request;
    const type: UnionAction['type'] | undefined = recovering ? undefined : request.action?.type;
    let again = false;
    try {
      const answer = await accounts.unions(request);
      if (!valid()) return;
      if ('pulse' in answer) {
        this.actors = answer.positions;
        return;
      }
      const { view, revision } = answer;
      // The local trip has finished. Retry only the exit for the same deck, never
      // a purchase or an edit. The receipt covers a lost acknowledgement.
      if (recovering && answer.refused && this.departure?.tag === view.me.aboard) {
        request.revision = revision;
        return;
      }
      if (recovering) this.departure = undefined;
      const refused = recovering ? null : answer.refused;
      if (this.view?.me.aboard !== view.me.aboard || this.view.me.id !== view.me.id)
        this.gaze = this.here = this.sent = undefined;
      // An officer can change another member's issued kit in the original
      // transaction. Their next passive read will not carry a crew write.
      const redress = this.view?.me.id === view.me.id && kitOf(this.view) !== kitOf(view);
      const changed =
        !this.view ||
        redress ||
        this.retry ||
        revision !== this.revision ||
        view.me.credits !== this.view.me.credits ||
        view.me.aboard !== this.view.me.aboard ||
        JSON.stringify(this.crew) !== JSON.stringify(answer.starfarers ?? []) ||
        view.day !== this.view.day;
      // Compare personal lifetime earnings, not the spendable balance. A
      // concurrent purchase or an already-acknowledged return cannot pay twice.
      const { id, earned } = view.me;
      if (Number.isSafeInteger(earned) && revision >= this.revision) {
        const before = this.earnings?.id === id ? this.earnings.total : earned;
        this.earnings = { id, total: Math.max(earned, before) };
        if (earned > before) this.menus({ kind: 'news', text: `Union tasks complete · +${earned - before} Writs` });
      }
      this.retry = false;
      this.invitations(view);
      this.view = view;
      if (changed || type) updateUniforms(view);
      if (!view.me.aboard || view.me.tag !== view.me.aboard) this.draft = undefined;
      const held = request.revision === this.revision;
      this.revision = revision;
      const ground = footing(view);
      const same = ground === this.ground;
      if (!same) [this.ground, this.since] = [ground, revision];
      this.actors = answer.positions ?? {};
      this.crew = answer.starfarers ?? [];
      if (answer.crew !== undefined || redress) this.refresh(request.slot);
      again = !!type && !!refused && held && same && request.revision !== revision;
      if (again) {
        request.revision = revision;
        return;
      }
      const entries = knownTags(view);
      const signature = JSON.stringify(entries);
      const tags = signature !== this.lastTags ? entries : undefined;
      if (tags) {
        updateUnionTags(tags);
        this.lastTags = signature;
      }
      if (
        !refused &&
        (type === 'board' || type === 'visit' || type === 'exit' || type === 'jump' || type === 'furnish')
      ) {
        this.resume = this.place === 'social';
        this.draft = undefined;
        this.place = null;
      }
      const record = this.profile(request.slot, view);
      if (record || tags || type || (this.place && (changed || refused)))
        this.menus({
          kind: 'union',
          place: this.place,
          ...this.model(),
          ...(this.place && { view, revision: this.since, docked: this.docked, starfarers: this.crew }),
          ...(tags && { tags }),
          ...(record && { record }),
          ...(type && { done: type }),
          ...(refused && { refused }),
        });
      const news = refused ?? (type && charted[type]);
      if (!this.place && news) this.menus({ kind: 'news', text: news });
    } catch (error) {
      if (!valid()) return;
      if (type === 'exit' && this.view?.me.aboard) {
        this.departure = { request, tag: this.view.me.aboard };
        this.view = this.gaze = this.here = this.sent = undefined;
        this.actors = {};
        this.resume = this.place === 'social';
        this.close();
        this.menus({ kind: 'news', text: 'Disembarked offline. The passenger list will update when you reconnect.' });
        return;
      }
      if (!type && this.pending) return;
      this.retry = true;
      const refused = error instanceof Error && error.message ? error.message : disconnected;
      if (this.place)
        this.menus({
          kind: 'union',
          place: this.place,
          refused,
          ...(this.view && { view: this.view }),
          ...(type && { done: type }),
        });
      else if (type) this.menus({ kind: 'news', text: refused });
    } finally {
      if (valid()) {
        this.busy = false;
        if (type && !again) this.pending = undefined;
      }
    }
  }
}
export const unionLink = new UnionLink();
