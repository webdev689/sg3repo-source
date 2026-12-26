// Makes the website's pictures lighter in the folder a deploy has staged it in. The first picture every visitor
// fetches becomes a WebP of the same pixels, and the page names that one. Each picture the press kit lists gets a
// thumbnail of its own, and the list names it, so opening the kit no longer fetches the files themselves. The files a
// visitor saves stay as ChatGPT's pack brings them.
//
//     node tools/site/pictures.ts <the staged website>
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

/** The page's first picture, as the pack brings it. */
export const FIRST = 'Crimson-Flight.png';
/** Where the thumbnails go: under the pictures' folder, whose files a browser keeps. */
export const THUMBNAILS = 'images/thumbnails';
/** A thumbnail's most width and height: the press kit's box for one, on a screen of three pixels to one. */
export const BOX = { width: 219, height: 132 } as const;

/** The press kit's list: each file by its name, its path, its length and the picture shown for it. */
export interface PressFiles {
  readonly groups: Readonly<Record<string, readonly (readonly [string, string, number, string])[]>>;
}

/** Writes the first picture's WebP into the website at `site`, and names it in the page, and in the gallery as the
 *  picture its tile shows: what the gallery saves stays the PNG. Answers its path. */
async function lightenFirst(site: string): Promise<string> {
  const name = FIRST.replace('.png', '.webp');
  await sharp(join(site, 'art', FIRST))
    .webp({ lossless: true, effort: 6 })
    .toFile(join(site, 'art', name));
  const page = join(site, 'index.html');
  writeFileSync(page, readFileSync(page, 'utf8').replaceAll(FIRST, name));
  const gallery = join(site, 'gameplay.js');
  const shown = `'art/${FIRST}'`;
  writeFileSync(gallery, readFileSync(gallery, 'utf8').replace(`${shown}]`, `${shown}, 'art/${name}']`));
  return `art/${name}`;
}

/** Writes a thumbnail for each picture the press kit at `site` shows, and names it in the list. */
async function lightenPressKit(site: string): Promise<void> {
  mkdirSync(join(site, THUMBNAILS), { recursive: true });
  const list = join(site, 'files.json');
  const files = JSON.parse(readFileSync(list, 'utf8')) as PressFiles;
  const groups: Record<string, PressFiles['groups'][string]> = {};
  for (const [group, rows] of Object.entries(files.groups))
    groups[group] = await Promise.all(
      rows.map(async ([name, path, bytes, shown]) => {
        if (shown.endsWith('.svg')) return [name, path, bytes, shown] as const;
        const thumbnail = `${THUMBNAILS}/${shown.replaceAll('/', '-')}.webp`;
        await sharp(join(site, shown))
          .resize({ ...BOX, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 85 })
          .toFile(join(site, thumbnail));
        return [name, path, bytes, thumbnail] as const;
      }),
    );
  writeFileSync(list, JSON.stringify({ ...files, groups }));
}

if (import.meta.main) {
  const [site] = process.argv.slice(2);
  if (site === undefined) {
    process.stderr.write('usage: node tools/site/pictures.ts <the staged website>\n');
    process.exitCode = 2;
  } else {
    const first = await lightenFirst(site);
    await lightenPressKit(site);
    const size = (path: string) => statSync(join(site, path)).size;
    process.stdout.write(`the first picture: ${size(`art/${FIRST}`)} bytes, now ${size(first)}\n`);
  }
}
