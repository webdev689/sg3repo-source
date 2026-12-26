// rigid.cjs : plays, aims and fires with each sight, keeping frames for rigid.py, which says whether the sight and
// the gun under it move as one
const { chromium } = require('playwright'),
  serve = require('../serve.cjs'),
  fs = require('fs');
(async () => {
  const { address, server } = await serve(require('path').join(__dirname, '../page')),
    b = await chromium.launch({
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    });
  await Promise.all(
    [0, 1, 2].map(async (sight) => {
      const c = await b.newContext({ viewport: { width: 960, height: 640 } }),
        p = await c.newPage();
      p.on('pageerror', (e) => console.log('ERR', e.message));
      await p.addInitScript((f) => {
        localStorage.rifle2 = JSON.stringify({
          v: 9,
          near: false,
          skin: 3,
          ground: 1,
          fit: { sight: f, grip: 0, mag: 1, colour: 0, design: 0 },
        });
      }, sight);
      await p.goto(address + 'index.html');
      await p.waitForTimeout(300);
      await p.evaluate(() => document.getElementById('range').scrollIntoView({ block: 'start' }));
      await p.waitForSelector('.sr-cover button', { timeout: 25000 });
      await p.locator('.sr-cover button').click();
      await p.waitForTimeout(900);
      const box = await p.locator('#range canvas').first().boundingBox(),
        name = (i) => `${__dirname}/../out/rg-${sight}-${i}.png`;
      await p.keyboard.down('k');
      await p.waitForTimeout(1200);
      await p.screenshot({ path: name(0), clip: box });
      await p.keyboard.down('j');
      for (let i = 1; i < 13; i++) await p.screenshot({ path: name(i), clip: box });
      fs.writeFileSync(
        `${__dirname}/../out/rg-${sight}.json`,
        JSON.stringify(await p.evaluate(() => Array.from(WORKBENCH.whole('aim').image.data))),
      );
      await c.close();
    }),
  );
  await b.close();
  server.close();
})();
