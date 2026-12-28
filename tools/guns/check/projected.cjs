// Stock pistol sights are light only. Check the real composite, including the clear row below the light.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    const p = await browser.newPage({ offline: true, reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.addInitScript(() => {
      window.IntersectionObserver = class {
        observe() {}
      };
    });
    await p.goto(pathToFileURL(process.argv[2] || path.join(__dirname, '../page/index.html')).href);
    await p.waitForFunction(() => !!window.WORKBENCH);
    const count = await p.evaluate(() => {
      const W = WORKBENCH,
        choose = (key, n) => W.$('fit-' + key).children[n].click();
      const check = (ok, message) => {
        if (!ok) throw Error(W.model() + ' ' + JSON.stringify(W.fit) + ' ' + message);
      };
      let n = 0;
      for (const [model, size] of Object.entries({ marshal: 8, carmine: 27, undertow: 31, equinox: 26 })) {
        choose('gun', Object.keys(GUNS).indexOf(model));
        for (const frame of [0, 1]) {
          choose('frame', frame);
          choose('sight', 0);
          check(W.$('slotname').textContent === 'Projected sight', 'stock label');
          for (const barrel of [0, 1, 2]) {
            choose('barrel', barrel);
            const { projection, body, image } = W.whole('aim');
            check(W.fit.barrel === barrel && W.fit.frame === frame, 'wrong variant');
            check(new Set(projection).size === size && projection.includes(62 * 192 + 96), 'missing mark');
            check(
              projection.every((i) => !body.z[i] && image.data[4 * i + 3] === 255),
              'obscured mark',
            );
            const first = Math.floor(body.z.findIndex((z) => z > 0) / 192);
            check(first > Math.floor(Math.max(...projection) / 192) + 1, 'no gap above slide at row ' + first);
            check(!W.whole('ready').projection, 'light outside ADS');
            n++;
          }
          for (const slot of [1, 2]) {
            choose('sight', slot);
            check(W.fit.sight === slot && !W.whole('aim').projection, 'double reticle');
          }
        }
      }
      choose('gun', Object.keys(GUNS).indexOf('oracle'));
      choose('sight', 3);
      const outline = W.$('outline');
      check(outline.value === 'dark', 'default outline changed');
      const renders = ['dark', 'soft', 'off'].map((mode) => {
        outline.value = mode;
        return W.whole('ready').image.data;
      });
      for (const [i, j] of [
        [0, 1],
        [1, 2],
        [0, 2],
      ]) {
        check(
          renders[i].some((v, k) => v !== renders[j][k]),
          'no outline change',
        );
        check(
          renders[i].every((v, k) => k % 4 !== 3 || v === renders[j][k]),
          'lost silhouette',
        );
      }
      return n;
    });
    assert.equal(count, 24);
    assert.deepEqual(errors, []);
    console.log('24 stock pistol fits, 16 fitted optics and three outline modes passed');
  } finally {
    await browser.close();
  }
})();
