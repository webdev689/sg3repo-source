// One local listener per deployment. A confirmed hit is not a census. Only actual
// scoped observations may include a count. Unknown observations never imply zero.
export interface AirPeer {
  id: string;
  name: string;
  gap: number;
  style?: string | undefined;
  health?: number;
  sector?: string;
  seen?: number;
  underFire?: boolean;
  firing?: boolean;
  helping?: boolean;
  holding?: boolean;
  advancing?: boolean;
  muted?: boolean;
  human?: boolean;
  away?: boolean;
  hit?: string | undefined;
  marked?: string | undefined;
  wounded?: boolean;
}
export interface AirFrame {
  time: number;
  peers: readonly AirPeer[];
  down?: number;
  escape?: number | undefined;
  mark?: string;
  cold?: boolean;
  occupied?: boolean;
  target?: string | undefined;
}
export const airRequests = [
  'report',
  'why',
  'copy',
  'regroup',
  'cover',
  'push',
  'hold',
  'cancel',
  'quiet',
  'resume',
] as const;
export type AirRequest = (typeof airRequests)[number];
export type AirAction = Exclude<AirRequest, 'quiet' | 'resume'>;
type AirOrder = Extract<AirAction, 'regroup' | 'cover' | 'hold' | 'push'>;
type Details = { count?: number; sector?: string; replyTo?: string };
export interface AirLine extends Details {
  id: string;
  name: string;
  text: string;
  topic: string;
  urgent: boolean;
  time: number;
}
interface Track {
  id: string;
  count: number;
  time: number;
  timeSeen: number;
}
type Observe = AirPeer & { seen: number; sector: string };
type Send = (peer: AirPeer, topic: string, words: string, urgent?: boolean, data?: Details, wait?: number) => AirLine;
const sectors = new Set(
  'north northeast east southeast south southwest west northwest ahead left right rear'.split(' '),
);
const phrases = { cover: 'cover', regroup: 'regroup', push: 'advance', hold: 'hold position' };
const measure = (value: number | undefined, cap: number): value is number =>
  value !== undefined && Number.isFinite(value) && value >= 0 && value <= cap;
const present = (peer: AirPeer) =>
  !!peer &&
  typeof peer.id === 'string' &&
  !!peer.id &&
  peer.id.length <= 32 &&
  /^[A-Za-z0-9_ -]{1,24}$/.test(peer.name) &&
  typeof peer.name === 'string' &&
  !!peer.name.trim() &&
  measure(peer.gap, 38) &&
  (peer.health === undefined || (measure(peer.health, 100) && peer.health > 0)) &&
  !peer.human &&
  !peer.away &&
  !peer.muted;
const observed = (peer: AirPeer): peer is Observe =>
  !!peer.sector && sectors.has(peer.sector) && Number.isInteger(peer.seen) && measure(peer.seen, 999);
const achieved = (peer: AirPeer, order: AirOrder) =>
  order === 'regroup'
    ? peer.gap <= 8
    : order === 'hold'
      ? peer.holding === true
      : order === 'cover'
        ? peer.firing === true
        : order === 'push' && peer.advancing === true;
function choice(peer: AirPeer, turn: number, ...options: string[]) {
  let seed = 17;
  for (const letter of peer.id + '/' + (peer.style || '')) seed = Math.imul(seed, 31) + letter.charCodeAt(0);
  return options[((seed >>> 0) + turn) % options.length]!;
}
function distance(peer: AirPeer) {
  const meters = Math.round(peer.gap);
  return meters === 1 ? 'one meter out' : meters + ' meters out';
}
const reply = (peer: AirPeer, turn: number) => choice(peer, turn, 'Copy. ', 'Heard. ', 'Understood. ', 'All right. ');
function finish(peer: AirPeer, order: AirOrder) {
  if (order === 'regroup') return 'Back in reach. ' + distance(peer) + '.';
  if (order === 'hold') return 'Holding here.';
  if (order === 'cover') return 'Firing now.';
  return 'Moving up.';
}
function condition(peer: AirPeer) {
  if (peer.helping) return 'I’m on a rescue.';
  if ((peer.health ?? 100) <= 30) return 'I’m badly hurt.';
  if (peer.underFire) return 'Taking fire.';
  if (peer.gap > 12) return 'We’re spread out. I’m ' + distance(peer) + '.';
  if (peer.hit && sectors.has(peer.hit)) return 'I landed a hit ' + peer.hit + '.';
  if (peer.firing) return 'I’m firing.';
  if (peer.holding) return 'Holding position.';
  if (peer.advancing) return 'Moving up.';
  return 'I’m ' + distance(peer) + '.';
}
function danger(peer: AirPeer) {
  if (peer.helping) return 'I’m on a rescue.';
  if ((peer.health ?? 100) <= 30) return 'I’m hurt. I need cover.';
  if (peer.underFire && peer.gap > 8) return 'I’m exposed and too far from you.';
  if (observed(peer) && peer.seen >= 5) return 'I count ' + peer.seen + ' ' + peer.sector + '.';
  return '';
}

const readable = (frame: AirFrame) => Array.isArray(frame.peers);
export class CommandAir {
  quiet = false;
  private clock = -1;
  private last: AirLine | null = null;
  private orders: { id: string; request: AirOrder; time: number } | null = null;
  private pending: { request: AirAction; target: string; until: number; last: AirLine | null } | null = null;
  private tracks = new Map<string, Track>();
  private delays = new Map<string, number>();
  private down = 0;
  private mark = '';
  private turn = 0;
  private volume: number[] = [];
  private next = 0;
  private mutedUntil = 0;
  /** An urgent call can interrupt a caption. Normal traffic waits for its end. */
  holdUntil(time: number) {
    this.mutedUntil = time;
  }
  reset(keepRate = false) {
    this.clock = -1;
    this.last = null;
    this.orders = null;
    this.pending = null;
    this.tracks.clear();
    this.mutedUntil = 0;
    if (!keepRate) this.delays.clear();
    this.down = 0;
    this.mark = '';
    this.turn = 0;
    if (!keepRate) {
      this.volume = [];
      this.next = 0;
    }
  }

  step(frame: AirFrame, request?: AirRequest): AirLine | undefined {
    if (!frame || !measure(frame.time, 1e9) || !readable(frame)) return;
    const now = frame.time;
    if (frame.cold || now < this.clock || (this.clock >= 0 && now - this.clock > 30)) this.reset();
    if (request === 'quiet' || request === 'resume') {
      this.quiet = request === 'quiet';
      this.reset(true);
      return;
    }
    if (frame.cold || this.quiet || now === this.clock) return;
    this.clock = now;
    const sample: readonly AirPeer[] = frame.peers;
    const shortlist = sample.slice(0, 4);
    const peers = shortlist.filter(
      (speaker) => present(speaker) && shortlist.filter((other) => other?.id === speaker.id).length === 1,
    );
    peers.sort((a, b) => a.gap - b.gap || (a.id < b.id ? -1 : 1));
    const member = (id: string) => peers.find((speaker) => speaker.id === id);
    const nearest = peers[0];
    if (!nearest) {
      this.reset(true);
      return;
    }
    if (this.last && !member(this.last.id)) this.last = null;
    if (this.orders && !member(this.orders.id)) this.orders = null;
    for (const [key, entry] of this.tracks) {
      if (!member(entry.id) || entry.timeSeen + 20 < now) this.tracks.delete(key);
    }
    if (this.pending && (now > this.pending.until || !member(this.pending.target))) this.pending = null;
    if (request === 'cancel') this.orders = this.pending = null;
    const recipient = frame.target ? member(frame.target) : nearest;
    if (
      request &&
      recipient &&
      (Object.hasOwn(phrases, request) || ['report', 'copy', 'why', 'cancel'].includes(request))
    ) {
      this.pending = { request, target: recipient.id, until: now + 5, last: this.last };
    }
    const hurt = peers.find((speaker) => (speaker.health ?? 100) <= 30 && (speaker.underFire || speaker.wounded));
    const count = Number.isInteger(frame.down) && measure(frame.down, 4) ? frame.down : undefined;
    const depart = measure(frame.escape, 10);
    const free = (key: string) => (this.delays.get(key) ?? -1) <= now;
    const critical =
      (depart && free('evac')) ||
      (!!hurt && free('hurt')) ||
      (count !== undefined && count > this.down && free('down'));
    this.volume = this.volume.filter((t) => now - t < 20);
    if (
      frame.occupied ||
      (!critical && now < this.mutedUntil) ||
      now < this.next ||
      this.volume.length >= 7 ||
      (!critical && !this.pending && this.volume.length >= 5)
    )
      return;
    const age = now - (this.last?.time ?? -100);
    const send: Send = (peer, topic, words, urgent = false, data = {}, wait = 0) => {
      const out = { id: peer.id, name: peer.name, text: words, topic, urgent, time: now, ...data };
      this.turn++;
      this.last = out;
      this.next = now + (urgent ? 1.2 : 1.5);
      this.volume.push(now);
      if (wait) this.delays.set(topic, now + wait);
      return out;
    };
    if (depart && free('evac')) {
      return send(nearest, 'evac', 'Extraction. ' + Math.ceil(frame.escape!) + ' seconds left.', true, {}, 12);
    }
    if (count !== undefined && count > this.down && free('down')) {
      this.down = count;
      const medic = peers.find((speaker) => speaker.helping);
      return send(
        medic || nearest,
        'down',
        count + ' down. ' + (medic ? 'I’m on a rescue.' : 'Who can get to them?'),
        true,
        {},
        6,
      );
    }
    if (hurt && free('hurt')) return send(hurt, 'hurt', danger(hurt), true, {}, 16);
    const act = this.pending;
    if (act) {
      const pilot = member(act.target)!;
      const req = act.request;
      this.pending = null;
      if (req === 'report') {
        if (observed(pilot) && pilot.seen) return this.contact(pilot, now, send);
        const sight = observed(pilot) ? ' No visual ' + pilot.sector + '.' : '';
        return send(pilot, 'report', condition(pilot) + sight);
      }
      if (req === 'cancel') return send(pilot, 'cancel', 'Understood. I’ll stop calling that one.');
      if (req === 'why') {
        const prior = act.last;
        if (!prior || now - prior.time > 12 || !member(prior.id)) return send(pilot, 'clarify', 'Which call?');
        const owner = member(prior.id)!;
        const body =
          prior.count !== undefined
            ? 'I saw ' + prior.count + ' ' + prior.sector + ' when I called it.'
            : prior.topic === 'hit' || prior.topic === 'bearing'
              ? 'My round hit ' + prior.sector + ' when I called it.'
              : prior.topic === 'down'
                ? 'Someone was down when I called.'
                : prior.topic === 'evac'
                  ? 'The extraction clock was under eleven seconds.'
                  : condition(owner);
        return send(owner, 'reason', body, false, { replyTo: prior.id });
      }
      if (req === 'copy') {
        if (act.last && now - act.last.time <= 12 && member(act.last.id)) {
          return send(member(act.last.id)!, 'copy', 'Good. You heard me.', false, { replyTo: act.last.id });
        }
        return;
      }
      this.orders = null;
      const objection = req === 'push' && danger(pilot);
      if (objection && !achieved(pilot, req)) {
        return send(pilot, 'challenge', objection + ' Still want to push?');
      }
      const ack = reply(pilot, this.turn);
      if (achieved(pilot, req)) return send(pilot, 'complete', ack + finish(pilot, req));
      this.orders = { id: pilot.id, request: req, time: now };
      return send(pilot, 'readback', ack + 'You want me to ' + phrases[req] + '.');
    }
    if (count !== undefined && count < this.down && age >= 2) {
      this.down = count;
      return send(nearest, 'update', count ? count + ' still down.' : 'No one showing down now.');
    }
    if (this.orders && age >= 2) {
      const { id, request: order, time } = this.orders;
      const pilot = member(id)!;
      if (achieved(pilot, order)) {
        this.orders = null;
        return send(pilot, 'complete', finish(pilot, order));
      }
      if (now - time > 9) {
        this.orders = null;
        return send(pilot, 'unconfirmed', 'Can’t confirm that yet. ' + condition(pilot));
      }
    }
    const available = peers.filter((speaker): speaker is Observe => observed(speaker) && speaker.seen > 0);
    for (const pilot of available) {
      const old = this.tracks.get(pilot.sector);
      if (
        old &&
        now - old.time <= 8 &&
        old.count !== pilot.seen &&
        free('correction') &&
        ((old.id !== pilot.id && pilot.seen > old.count) || (pilot.id === old.id && now - old.time >= 3.5))
      ) {
        return this.contact(pilot, now, send, old);
      }
    }
    if (age < 3.5) return;
    for (const pilot of peers) {
      if (observed(pilot) && pilot.seen === 0 && this.tracks.get(pilot.sector)?.id === pilot.id) {
        this.tracks.delete(pilot.sector);
        return send(pilot, 'lost', 'Lost sight of them ' + pilot.sector + '.');
      }
    }
    for (const pilot of available) {
      const old = this.tracks.get(pilot.sector);
      if (!old || (now - old.time >= 10 && old.count !== pilot.seen)) return this.contact(pilot, now, send);
      old.timeSeen = now;
    }
    const marked = peers.find((speaker) => speaker.marked);
    const mark = marked?.marked ?? frame.mark;
    if (mark === '') this.mark = '';
    if (typeof mark === 'string' && mark.length <= 48 && mark && this.mark !== mark && free('mark')) {
      this.mark = mark;
      return send(
        marked ?? nearest,
        'mark',
        choice(marked ?? nearest, this.turn, 'Got the mark.', 'I see the marker.'),
        false,
        {},
        8,
      );
    }
    const previous = this.last;
    const hit = peers.find((speaker) => speaker.hit && sectors.has(speaker.hit));
    // The second voice must have evidence of its own. A call from another
    // bearing says where that shot landed, never how many enemies are there.
    if (previous && age <= 8 && free('bearing') && previous.topic === 'hit') {
      const witness = peers.find((speaker) => speaker.id !== previous.id && speaker.hit && sectors.has(speaker.hit));
      if (witness?.hit) {
        const response =
          witness.hit === previous.sector ? 'I hit one that way too.' : 'My shot landed ' + witness.hit + '.';
        return send(
          witness,
          'bearing',
          previous.name + ', ' + response,
          false,
          { sector: witness.hit, replyTo: previous.id },
          18,
        );
      }
    }
    if (previous && age <= 8 && free('assist') && ['hurt', 'down'].includes(previous.topic)) {
      const helper = peers.find((speaker) => speaker.id !== previous.id && speaker.helping);
      if (helper)
        return send(helper, 'assist', previous.name + ', I’m on a rescue.', false, { replyTo: previous.id }, 20);
      const cover = peers.find((speaker) => speaker.id !== previous.id && speaker.firing);
      if (cover) return send(cover, 'assist', previous.name + ', I’m firing now.', false, { replyTo: previous.id }, 20);
    }
    if (hit?.hit && free('hit')) {
      const lead = choice(hit, this.turn, 'Confirmed hit ', 'I hit one ', 'Hit confirmed ');
      return send(hit, 'hit', lead + hit.hit + '.', false, { sector: hit.hit }, 15);
    }
    if (peers.some((speaker) => speaker.underFire) && free('fire')) {
      return send(
        peers.find((speaker) => speaker.underFire)!,
        'fire',
        'Taking fire. Can you cover?',
        false,
        {},
        22,
      );
    }
    const gap = peers.find((speaker) => speaker.gap > 14 && !speaker.helping);
    if (gap && free('gap')) return send(gap, 'gap', condition(gap) + ' Should we regroup?', false, {}, 32);
    const prior = this.last;
    if (age >= 5 && age <= 10 && prior && ['contact', 'correction'].includes(prior.topic) && (prior.count ?? 0) >= 4) {
      const other = peers.find((speaker) => speaker.id !== prior.id);
      if (other) {
        const risk = other.style === 'Press' ? 'Can we flank them?' : 'Should we pull back?';
        return send(other, 'proposal', prior.name + ', I heard ' + prior.count + '. ' + risk, false, {
          replyTo: prior.id,
        });
      }
    }
    return;
  }
  private contact(pilot: Observe, now: number, send: Send, old?: Track) {
    const { id, seen: count, sector } = pilot;
    this.tracks.set(sector, { id, count, time: now, timeSeen: now });
    const lead = old
      ? old.id === id
        ? 'Recount. '
        : 'I see more. '
      : choice(pilot, this.turn, 'Contact. ', 'Eyes on. ', '');
    const what = old ? 'I count ' : choice(pilot, this.turn, 'I count ', 'I see ', 'At least ');
    return send(
      pilot,
      old ? 'correction' : 'contact',
      lead + what + count + ' ' + sector + '.',
      count >= 5,
      { count, sector, ...(old && { replyTo: old.id }) },
      old ? 6 : 0,
    );
  }
}

export function createAir() {
  return { CommandAir };
}
