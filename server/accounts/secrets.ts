/** Session tokens, tickets and passwords as the accounts keep them: what the database holds is never what a browser
 *  or a room holds. */

/** PBKDF2's iterations for a password kept today: the most Cloudflare Workers derive, as they refuse more. */
export const ITERATIONS = 100_000;
const SCHEME = 'pbkdf2-sha256';
const SALT_BYTES = 16;
const KEY_BITS = 256;

const hex = (bytes: Uint8Array): string => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
const base64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));
const unbase64 = (text: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

/** A fresh secret of 256 bits, as 64 lowercase hex digits: a session's token or a ticket. */
export function randomToken(): string {
  return hex(crypto.getRandomValues(new Uint8Array(32)));
}

/** What the database keeps of a token or a ticket: its SHA-256 as hex. A fast hash is enough for 256 random bits, and
 *  a copy of the database signs no one in. */
export async function hashOf(token: string): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))));
}

async function derive(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, KEY_BITS);
  return new Uint8Array(bits);
}

/** A password as it is kept: its scheme, its iterations, a random salt and the key they derive. */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  return `${SCHEME}$${ITERATIONS}$${base64(salt)}$${base64(await derive(password, salt, ITERATIONS))}`;
}

/** A kept password's parts, or null for one in any other scheme or past what a Worker derives. */
function partsOf(kept: string): { iterations: number; salt: string; key: string } | null {
  const [scheme, counted, salt, key, ...rest] = kept.split('$');
  const iterations = Number(counted);
  const fits = scheme === SCHEME && Number.isInteger(iterations) && iterations >= 1 && iterations <= ITERATIONS;
  return fits && salt && key && rest.length === 0 ? { iterations, salt, key } : null;
}

/** Whether a password is the one kept, compared in a time that does not depend on where they differ. */
export async function passwordMatches(password: string, kept: string): Promise<boolean> {
  const parts = partsOf(kept);
  if (!parts) return false;
  const [mine, theirs] = [await derive(password, unbase64(parts.salt), parts.iterations), unbase64(parts.key)];
  let differ = mine.length ^ theirs.length;
  for (let index = 0; index < mine.length; index++) differ |= (mine[index] ?? 0) ^ (theirs[index] ?? 0);
  return differ === 0;
}

/** Whether a kept password was derived with fewer iterations than one kept today, so it is kept again. */
export function keptWeaker(kept: string): boolean {
  return (partsOf(kept)?.iterations ?? ITERATIONS) < ITERATIONS;
}

/** A password kept for no one, checked for a name no account holds, so that sign-in takes as long as one with a wrong
 *  password and tells no one which names exist. */
export const NO_ONES_PASSWORD = `${SCHEME}$${ITERATIONS}$${'A'.repeat(22)}==$${'A'.repeat(43)}=`;
