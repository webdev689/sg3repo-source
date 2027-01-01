// Gives each picture of the website's press library a thumbnail of its own, in the folder a deploy has staged the
// website in, and names it in the staged list, so that opening the library does not fetch the files themselves. The
// files a visitor saves stay as ChatGPT's packs bring them.
// Stages the field guide’s procedural Shrikes alongside the pack’s sprite sheets.
//
//     node tools/site/pictures.ts <the staged website>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { stageShrikes } from './shrikes.ts';

/** Where the thumbnails go: under the pictures' folder, whose files a browser keeps. */
export const THUMBNAILS = 'images/thumbnails';
/** A thumbnail's most width and height: the press library's box for one, on a screen of three pixels to one. */
export const BOX = { width: 219, height: 132 } as const;

/** The press library's list: each file by its name, its path, its length and the picture shown for it. */
export interface PressFiles {
  readonly groups: Readonly<Record<string, readonly (readonly [string, string, number, string])[]>>;
}

/** Writes a thumbnail for each picture the press library at `site` shows, and names it in the list. Answers how many
 *  files the list has. */
async function lightenPressKit(site: string): Promise<number> {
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
  return Object.values(groups).flat().length;
}

if (import.meta.main) {
  const [site] = process.argv.slice(2);
  if (site === undefined) {
    process.stderr.write('usage: node tools/site/pictures.ts <the staged website>\n');
    process.exitCode = 2;
  } else {
    await stageShrikes(site);
    process.stdout.write(`the press library: ${await lightenPressKit(site)} files with a small picture each\n`);
  }
}
