import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

/** Each rule of `_headers`: the path it holds for, and its headers' lines. */
const RULES = readFileSync(new URL('_headers', import.meta.url), 'utf8')
  .split(/\n(?=\S)/)
  .filter((rule) => rule.startsWith('/'))
  .map((rule) => {
    const [path = '', ...lines] = rule.split('\n');
    return { path, lines: lines.map((line) => line.trim()) };
  });

/** What the rules tell a browser of how long it may keep `address`: every rule that holds for it, in the order of
 *  their paths, where one that begins by taking the header off drops what those before it said. */
const keeps = (address: string) =>
  RULES.filter(({ path }) => (path.endsWith('*') ? address.startsWith(path.slice(0, -1)) : address === path))
    .sort((a, b) => (a.path < b.path ? -1 : 1))
    .reduce<string[]>((said, { lines }) => {
      const own = lines.filter((line) => line.startsWith('Cache-Control: ')).map((line) => line.slice(15));
      return lines.includes('! Cache-Control') ? own : [...said, ...own];
    }, []);

test("a browser keeps the packs' pictures, fonts, film and sound for a day", () => {
  for (const file of [
    ...['/art/Raum-1920x1080.png', '/images/front.jpg', '/fonts/DMMono-Regular.woff2', '/film/stargrim.mp4'],
    ...['/sound/sol.mp3', '/launcher/art/orbit.png', '/launcher/fonts/SpaceGrotesk-Bold.woff2'],
    ...['/launcher/film/stargrim.mp4', '/launcher/sound/sol.mp3'],
  ])
    assert.deepEqual(keeps(file), ['public, max-age=86400'], file);
});

test('what a deploy changes is asked for again each time, and so are the sprites, which their table must match', () => {
  for (const file of [
    ...['/', '/page.js', '/style.css', '/files.json', '/sprites/anim.json', '/sprites/bulwark.png'],
    ...['/launcher/', '/launcher/launcher.js', '/launcher/shell.css', '/play/', '/panel/'],
  ])
    assert.deepEqual(keeps(file), [], file);
  for (const file of ['/launcher/dispatch.json', '/film/planets.json'])
    assert.deepEqual(keeps(file), ['no-cache'], file);
});
