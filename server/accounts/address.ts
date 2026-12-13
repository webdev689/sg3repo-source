/** The keys a request's address is counted by: each by the block of addresses one holder is given. */

/** The address a request came from, as Cloudflare names it. Without it (only ever outside Cloudflare) every request
 *  shares one count. */
export function addressOf(request: Request): string {
  return request.headers.get('CF-Connecting-IP') ?? 'nowhere';
}

/** An address's key for its limits: an IPv4 address whole, an IPv6 address by its /64, as one network holds a whole
 *  /64. */
export function addressKey(address: string): string {
  return ipv6Prefix(address, 4);
}

/** The key new guests are counted by: an IPv6 address by its /48, the block one tunnel or one customer is given, so
 *  many networks of one holder make as many guests as one does. */
export function networkKey(address: string): string {
  return ipv6Prefix(address, 3);
}

/** An IPv4 address whole, and an IPv6 address that maps one (`::ffff:a.b.c.d`) as the IPv4 address it maps; any other
 *  IPv6 address by its first `groups` groups of 16 bits, `::` spelled out first. */
function ipv6Prefix(address: string, groups: number): string {
  if (!address.includes(':')) return address;
  const mapped = mappedIpv4(address);
  if (mapped !== null) return mapped;
  const [head = '', tail = ''] = address.split('::');
  const front = head ? head.split(':') : [];
  const back = tail ? tail.split(':') : [];
  const whole = address.includes('::')
    ? [...front, ...Array<string>(8 - front.length - back.length).fill('0'), ...back]
    : front;
  const kept = whole.slice(0, groups).map((group) => group.toLowerCase().replace(/^0+(?=.)/, ''));
  return `${kept.join(':')}::/${groups * 16}`;
}

/** The IPv4 address an IPv6 address maps, read from the URL standard's one spelling of it, or null. */
function mappedIpv4(address: string): string | null {
  const host = `http://[${address}]`;
  if (!URL.canParse(host)) return null;
  const halves = /^\[::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})\]$/.exec(new URL(host).hostname);
  if (!halves) return null;
  const [high, low] = [Number.parseInt(halves[1] ?? '', 16), Number.parseInt(halves[2] ?? '', 16)];
  return [high >> 8, high & 255, low >> 8, low & 255].join('.');
}
