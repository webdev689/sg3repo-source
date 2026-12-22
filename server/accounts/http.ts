/** What every answer of the web API shares: JSON never cached, what the game's page may send and read of it, and a
 *  request's body read within its cap. */

/** The most a request's body may hold, in bytes: a username and a password, or a room's name, are far less. */
export const BODY_MOST = 2048;

export const HEADERS: Readonly<Record<string, string>> = {
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  // The browser asks once a day, not before each request, whether this page may ask at all.
  'Access-Control-Max-Age': '86400',
  // Not a header a page on another origin may read unless it is named here.
  'Access-Control-Expose-Headers': 'Retry-After',
  'Cache-Control': 'no-store',
};

export const json = (body: unknown, status = 200, headers: Readonly<Record<string, string>> = {}): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...HEADERS, 'Content-Type': 'application/json', ...headers },
  });

/** An account as its player sees it: its id, its username (null until it takes one), and whether Discord is linked. */
export const shown = (asked: {
  readonly account: string;
  readonly username: string | null;
  readonly discord: boolean;
}) => ({ id: asked.account, username: asked.username, discord: asked.discord });

/** A refusal, in words for the player: what blocks, and what to do. */
export const refused = (status: number, why: string, headers: Readonly<Record<string, string>> = {}): Response =>
  json({ error: why }, status, headers);

/** A request's body as text, read only up to `most` bytes however it is sent: null past that, or if it never came
 *  whole. Its length as declared is checked first, and the bytes are counted as they come, since a declared length
 *  can be absent. */
async function textOf(request: Request, most: number): Promise<string | null> {
  if (Number(request.headers.get('Content-Length') ?? 0) > most) return null;
  const reader: ReadableStreamDefaultReader<Uint8Array> | undefined = request.body?.getReader();
  if (!reader) return '';
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      size += chunk.value.byteLength;
      if (size > most) {
        await reader.cancel();
        return null;
      }
      parts.push(chunk.value);
    }
  } catch {
    return null;
  }
  const whole = new Uint8Array(size);
  parts.reduce((offset, part) => (whole.set(part, offset), offset + part.byteLength), 0);
  return new TextDecoder().decode(whole);
}

/** A request's body as a JSON object, read only up to `BODY_MOST` bytes; null if it is longer, or no object. */
export async function bodyOf(request: Request): Promise<Readonly<Record<string, unknown>> | null> {
  const text = await textOf(request, BODY_MOST);
  if (text === null) return null;
  try {
    const read: unknown = JSON.parse(text);
    return typeof read === 'object' && read !== null && !Array.isArray(read) ? (read as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** The strings a body holds under each of `fields`, or null unless it holds all of them as strings. */
export async function stringsOf<Field extends string>(
  request: Request,
  fields: readonly Field[],
): Promise<Readonly<Record<Field, string>> | null> {
  const body = await bodyOf(request);
  const found: Partial<Record<Field, string>> = {};
  for (const field of fields) {
    const value = body?.[field];
    if (typeof value !== 'string') return null;
    found[field] = value;
  }
  return found as Record<Field, string>;
}
