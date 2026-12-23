// The game's own loaders and styles ask for art by its address. The one-file page answers from what the build put in
// it.
const kinds: Record<string, string> = { png: 'image/png', json: 'application/json' };
export const bytesOf = (data: string) => Uint8Array.from(atob(data), (byte) => byte.charCodeAt(0));

/** Answers the page's requests out of `art`, and gives what turns the addresses in a style or a picture into its files.
 * Nothing leaves the page: what it does not hold is refused, and draws blank. */
export function serve(art: Readonly<Record<string, string>>): (text: string) => string {
  const files = new Map(
    Object.entries(art).map(([at, data]) => {
      const file = new Blob([bytesOf(data)], { type: kinds[at.split('.').at(-1)!] ?? '' });
      return [at, { file, url: URL.createObjectURL(file) }] as const;
    }),
  );
  window.fetch = (from) => {
    const held = typeof from === 'string' ? files.get(from) : undefined;
    return held ? Promise.resolve(new Response(held.file)) : Promise.reject(new TypeError('The page has no such file'));
  };
  return (text) => text.replace(/\/art\/[0-9a-f]{64}\.\w+/g, (at) => files.get(at)?.url ?? 'data:,');
}
