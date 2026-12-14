import { cpSync, createReadStream, statSync, writeFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** The forge's renders, served at `/forge/` to the testground and the testspace: the folder `FORGE_OUT` names, else
 *  the repository's `forge-out/`. Only a file inside it is served, and only pictures and the index. Built for the
 *  testspace's own site (`site`), the ship's renders are copied beside the page, and the site's root sends to it. */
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
      const ships = resolve(root, 'ships');
      // A site without the ship would fly an empty sky: refuse it rather than publish it.
      if (!statSync(resolve(ships, 'ships.json'), { throwIfNoEntry: false })?.isFile())
        throw new Error(`No ship renders in ${ships}: run python -I tools/forge/shiprender.py`);
      const kept = (file: string) => statSync(file).isDirectory() || file.slice(file.lastIndexOf('.')) in types;
      cpSync(ships, resolve(options.dir, 'forge/ships'), { recursive: true, filter: kept });
      writeFileSync(resolve(options.dir, '_redirects'), '/ /testspace/ 302\n');
    },
  };
}

// No cross-origin isolation headers: the threads talk by messages, not shared memory, so nothing needs them.
// `--mode testspace` builds the testspace alone, with the ship's renders, into a site of its own.
export default defineConfig(({ mode }) => ({
  root: 'client',
  plugins: [forgeRenders(mode === 'testspace')],
  // The game's thread loads its parts as it needs them, so its workers are modules that can be split.
  worker: { format: 'es' },
  build:
    mode === 'testspace'
      ? {
          outDir: '../target/testspace',
          emptyOutDir: true,
          rollupOptions: { input: resolve(import.meta.dirname, 'client/testspace/index.html') },
        }
      : { outDir: '../dist', emptyOutDir: true },
}));
