// One local listener per deployment. A commander speaks only when spoken to: a request, an order, and how it ended.
// Each answer tells only what the snapshot shows of its speaker.
export interface AirPeer {
  id: string;
  name: string;
  gap: number;
  style?: string | undefined;
  health?: number;
  firing?: boolean;
  helping?: boolean;
  holding?: boolean;
  advancing?: boolean;
  muted?: boolean;
  human?: boolean;
  away?: boolean;
  hit?: string | undefined;
}
export interface AirFrame {
  time: number;
  peers: readonly AirPeer[];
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
export interface AirLine {
  id: string;
  name: string;
  text: string;
  topic: string;
  time: number;
  replyTo?: string;
}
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
  return '';
}

export class CommandAir {
  quiet = false;
  private clock = -1;
  private last: AirLine | null = null;
  private orders: { id: string; request: AirOrder; time: number } | null = null;
  private pending: { request: AirAction; target: string; until: number; last: AirLine | null } | null = null;
  private turn = 0;
  private volume: number[] = [];
  private next = 0;
  private mutedUntil = 0;
  /** An answer waits for the end of a caption. */
  holdUntil(time: number) {
    this.mutedUntil = time;
  }
  reset(keepRate = false) {
    this.clock = -1;
    this.last = this.orders = this.pending = null;
    this.mutedUntil = this.turn = 0;
    if (!keepRate) {
      this.volume = [];
      this.next = 0;
    }
  }

  step(frame: AirFrame, request?: AirRequest): AirLine | undefined {
    if (!frame || !measure(frame.time, 1e9) || !Array.isArray(frame.peers)) return;
    const now = frame.time;
    if (now < this.clock || (this.clock >= 0 && now - this.clock > 30)) this.reset();
    if (request === 'quiet' || request === 'resume') {
      this.quiet = request === 'quiet';
      this.reset(true);
      return;
    }
    if (this.quiet || now === this.clock) return;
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
    this.volume = this.volume.filter((t) => now - t < 20);
    if (frame.occupied || now < this.mutedUntil || now < this.next || this.volume.length >= 7) return;
    const send = (peer: AirPeer, topic: string, text: string, replyTo?: string): AirLine => {
      const out = { id: peer.id, name: peer.name, text, topic, time: now, ...(replyTo !== undefined && { replyTo }) };
      this.turn++;
      this.last = out;
      this.next = now + 1.5;
      this.volume.push(now);
      return out;
    };
    const act = this.pending;
    if (act) {
      const pilot = member(act.target)!;
      const req = act.request;
      this.pending = null;
      if (req === 'report') return send(pilot, 'report', condition(pilot));
      if (req === 'cancel') return send(pilot, 'cancel', 'Understood. I’ll stop calling that one.');
      const prior = act.last && now - act.last.time <= 12 ? act.last : null;
      const owner = prior && member(prior.id);
      if (req === 'why') {
        if (!owner) return send(pilot, 'clarify', 'Which call?');
        return send(owner, 'reason', condition(owner), prior.id);
      }
      if (req === 'copy') return owner ? send(owner, 'copy', 'Good. You heard me.', prior.id) : undefined;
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
    if (this.orders && now - (this.last?.time ?? -100) >= 2) {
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
    return;
  }
}
