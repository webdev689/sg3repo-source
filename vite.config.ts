import { cpSync, createReadStream, statSync, writeFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const MANIFEST = 'renders.json';

/** The forge's renders, served at `/forge/` to the testground and the testspace: the folder `FORGE_OUT` names, else
 *  the repository's `forge-out/`. Only a file inside it is served, and only pictures and the index. Built for the
 *  site (`site`), the renders are copied beside the pages, and the site's root sends to the testspace; a figure
 *  published to R2 (tools/forge/publish.py) comes as its manifest alone. */
function forgeRenders(site: boolean): Plugin {
  const root = resolve(process.env.FORGE_OUT ?? resolve(import.meta.dirname, 'forge-out'));
  const types: Readonly<Record<string, string>> = { '.png': 'image/png', '.json': 'application/json' };
  return {
    name: 'forge-renders',
    configureServer(server) {
      server.middlewares.use('/forge', (request, response, next) => {
        const path = decodeURIComponent((request.url ?? '/').split('?')[0] ?? '/');
        const file = resolve(root, `.${path}`);
        const type = types[file.slice(file.lastIndexOf('.'))];
        const found = file.startsWith(root + sep) && type && statSync(file, { throwIfNoEntry: false })?.isFile();
        if (!found) {
          response.statusCode = 404;
          response.end();
          return;
        }
        response.setHeader('Content-Type', type);
        response.setHeader('Cache-Control', 'no-cache');
        createReadStream(file).on('error', next).pipe(response);
      });
    },
    writeBundle(options) {
      if (!site || !options.dir) return;
      const published = statSync(resolve(root, MANIFEST), { throwIfNoEntry: false })?.isFile() ?? false;
      // A site without the ship would fly an empty sky, and one without the figure walk an empty field: refuse either.
      for (const [index, draws] of [
        ['ships/ships.json', 'shiprender.py'],
        published ? [MANIFEST, 'publish.py'] : ['looks.json', 'render.py --all'],
      ] as const) {
        if (!statSync(resolve(root, index), { throwIfNoEntry: false })?.isFile())
          throw new Error(`No ${index} in ${root}: run python -I tools/forge/${draws}`);
      }
      const kept = (file: string) => statSync(file).isDirectory() || file.slice(file.lastIndexOf('.')) in types;
      const into = resolve(options.dir, 'forge');
      if (published) {
        cpSync(resolve(root, 'ships'), resolve(into, 'ships'), { recursive: true, filter: kept });
        cpSync(resolve(root, MANIFEST), resolve(into, MANIFEST));
      } else cpSync(root, into, { recursive: true, filter: kept });
      writeFileSync(resolve(options.dir, '_redirects'), '/ /testspace/ 302\n');
    },
  };
}

// No cross-origin isolation headers: the threads talk by messages, not shared memory, so nothing needs them.
// `--mode site` builds the testspace and the testground, with the forge's renders, into a site of their own.
export default defineConfig(({ mode }) => ({
  root: 'client',
  plugins: [forgeRenders(mode === 'site')],
  // The game's thread loads its parts as it needs them, so its workers are modules that can be split.
  worker: { format: 'es' },
  build:
    mode === 'site'
      ? {
          outDir: '../target/site',
          emptyOutDir: true,
          rollupOptions: {
            input: ['testspace', 'testground'].map((page) => resolve(import.meta.dirname, `client/${page}/index.html`)),
          },
        }
      : { outDir: '../dist', emptyOutDir: true },
}));
