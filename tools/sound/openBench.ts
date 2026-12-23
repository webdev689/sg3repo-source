// Opens the sound bench (bench.ts) in headless Chromium, over the dev server, which serves the art from the staged
// builds.
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { createServer } from 'vite';

/** What the bench is driven with of Playwright, which the machine has and the game does not depend on. */
interface Route {
  fulfill(reply: { contentType: string; body: string }): Promise<void>;
}
export interface Page {
  on(event: 'pageerror', heard: (error: Error) => void): void;
  route(url: string, answer: (route: Route) => Promise<void>): Promise<void>;
  goto(url: string): Promise<unknown>;
  waitForFunction(expression: string, argument?: unknown, options?: { timeout: number }): Promise<unknown>;
  evaluate<T>(expression: string): Promise<T>;
}
interface Playwright {
  chromium: { launch(): Promise<{ newPage(): Promise<Page>; close(): Promise<void> }> };
}

const ROOT = join(import.meta.dirname, '../..');

export async function openBench(): Promise<{ page: Page; close: () => Promise<void> }> {
  const server = await createServer({ configFile: join(ROOT, 'vite.config.ts'), logLevel: 'warn' });
  await server.listen();
  const base = server.resolvedUrls?.local[0];
  if (!base) throw Error('the dev server gave no address');
  const { chromium } = createRequire(import.meta.url)('playwright') as Playwright;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('pageerror', (error) => console.error(error));
  const bench = `${base}sound-bench/`;
  await page.route(bench, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<script type="module" src="/@fs${ROOT}/tools/sound/bench.ts"></script>`,
    }),
  );
  await page.goto(bench);
  await page.waitForFunction('globalThis.bench', undefined, { timeout: 60_000 });
  return {
    page,
    close: async () => {
      await browser.close();
      await server.close();
    },
  };
}
