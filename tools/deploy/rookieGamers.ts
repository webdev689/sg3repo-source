// The hosted build is staged file by file. Publication and review happen separately in the developer dashboard.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const site = 'https://rookiegamers.com';
const games = '/api/dev/games';
type Call = (url: string, options: RequestInit) => Response | Promise<Response>;

interface Listing {
  slug: string;
  title: string;
  kind: string;
  version?: string;
  status?: string;
}

/** Accept only the browser bundle. Read all files before touching the destination, with the entry page last. */
export function bundle(folder: string) {
  const files = new Map<string, Buffer>();
  for (const item of readdirSync(folder, { withFileTypes: true })) {
    if (item.name === 'assets' && item.isDirectory()) continue;
    if (item.name !== 'index.html' || !item.isFile()) throw new Error('Unexpected file in the portal build.');
  }
  for (const item of readdirSync(join(folder, 'assets'), { withFileTypes: true })) {
    if (!item.isFile() || !/^[a-zA-Z0-9_-]+\.(js|wasm)$/.test(item.name)) throw new Error('Unexpected portal asset.');
    const path = 'assets/' + item.name;
    const data = readFileSync(join(folder, path));
    if (!data.length) throw new Error('Empty portal asset.');
    files.set(path, data);
  }
  const page = readFileSync(join(folder, 'index.html'));
  const html = page.toString();
  const entry = /src="\.\/(assets\/index-[\w-]+\.js)"/.exec(html)?.[1];
  if (
    !entry ||
    !files.has(entry) ||
    !html.includes('name="viewport"') ||
    !html.includes('src="https://rookiegamers.com/sdk/v1.js"') ||
    !/href="https:\/\/stargrim-art\.[a-z0-9-]+\.workers\.dev"/.test(html)
  )
    throw new Error('Expected the relative RookieGamers entry, viewport, SDK and Stargrim art.');
  for (const name of ['gameWorker', 'musicWorker', 'speechWorker', 'roomWorker', 'room', 'mission']) {
    const ext = name.endsWith('Worker') ? '.js' : '.wasm';
    if (![...files.keys()].some((file) => file.startsWith('assets/' + name + '-') && file.endsWith(ext)))
      throw new Error('Missing ' + name + ' in the portal build.');
  }
  files.set('index.html', page);
  return files;
}

/** Upload the immutable release as a separate hosted build. Never switch a linked game or edit a live version. */
export async function upload(folder: string, slug: string, version: string, key: string, call: Call = fetch) {
  if (!key.trim()) throw new Error('Set ROOKIEGAMERS_API_KEY in GitHub Actions secrets.');
  if (!/^[a-z0-9-]{1,32}$/.test(slug) || !/^\d+\.\d+\.\d+$/.test(version))
    throw new Error('Invalid RookieGamers slug or release version.');
  const files = bundle(folder);
  // Never echo a response body, follow a redirect with a key, or treat a validation failure as success.
  async function request(method: string, path: string, body?: Buffer | string) {
    const response = await call(site + path, {
      method,
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + key, ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}) },
      body: body ?? null,
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) throw new Error(method + ' ' + path + ' failed with HTTP ' + response.status);
    if (response.status === 204 && method === 'PUT') return {};
    const result = (await response.json()) as { games?: Listing[]; game?: Listing; ok?: boolean; error?: unknown };
    if (!result || result.error || result.ok === false) throw new Error('RookieGamers refused ' + method + ' ' + path);
    return result;
  }

  const records = (await request('GET', games)).games;
  if (!Array.isArray(records)) throw new Error('No RookieGamers game list returned.');
  let game = records.find((record) => record.slug === slug);
  if (!game && slug === 'stargrim' && !records.some((record) => record.title?.trim().toLowerCase() === 'stargrim')) {
    const draft = { slug, title: 'Stargrim', kind: 'hosted', tags: ['action', 'shooter'] };
    game = (await request('POST', games, JSON.stringify(draft))).game;
  }
  if (game?.slug !== slug || game.kind !== 'hosted')
    throw new Error('Check ROOKIEGAMERS_SLUG and the hosted Stargrim listing. No files uploaded.');
  if (game.status === 'pending' || game.version === version)
    throw new Error('The game is under review or this version is already active. Check the dashboard.');

  for (const [file, bytes] of files) {
    const path = file.split('/').map(encodeURIComponent).join('/');
    await request('PUT', games + '/' + slug + '/builds/' + version + '/files/' + path, bytes);
  }
  return files.size;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const folder = process.argv[3] || 'dist';
  if (process.argv[2] === 'check') console.log('Validated', bundle(folder).size, 'portal files.');
  else if (process.argv[2] === 'upload') {
    const slug = process.env['ROOKIEGAMERS_SLUG'] || 'stargrim';
    const version = process.env['ROOKIEGAMERS_VERSION'] || '';
    const count = await upload(folder, slug, version, process.env['ROOKIEGAMERS_API_KEY'] || '');
    console.log('Uploaded', count, 'files to', slug, 'version', version, 'for review. Nothing published.');
  } else throw new Error('Choose check or upload.');
}
