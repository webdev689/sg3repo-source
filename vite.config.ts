import { createReadStream, statSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** The forge's renders, served at `/forge/` to the testground and the testspace: the folder `FORGE_OUT` names, else
 *  the repository's `forge-out/`. Only a file inside it is served, and only pictures and the index. */
function forgeRenders(): Plugin {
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
  };
}

// No cross-origin isolation headers: the threads talk by messages, not shared memory, so nothing needs them.
export default defineConfig({
  root: 'client',
  plugins: [forgeRenders()],
  // The game's thread loads its parts as it needs them, so its workers are modules that can be split.
  worker: { format: 'es' },
  build: { outDir: '../dist', emptyOutDir: true },
});
