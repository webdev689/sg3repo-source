// rigid.cjs : plays, aims and fires with each sight, keeping frames for rigid.py, which says whether the sight and
// the gun under it move as one
const { chromium } = require('playwright'),
  serve = require('../serve.cjs'),
  fs = require('fs');
(async () => {
  const { address, server } = await serve(require('path').join(__dirname, '../page')),
    b = await chromium.launch({
      executablePath: process.env.CHROMIUM || undefined,
      args: [
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist',
        '--disable-accelerated-2d-canvas',
        '--disable-gpu-watchdog',
      ],
    });
  // An interrupted run must not compare a new iron with an older gun's
  // glass. Publish native reference pixels only after each full sequence.
  for (const sight of [0, 1, 2]) fs.rmSync(__dirname + '/../out/rg-' + sight + '.json', { force: true });
  for (const sight of [0, 1, 2]) {
    const c = await b.newContext({
        viewport: { width: 960, height: 640 },
        deviceScaleFactor: Number(process.env.RANGE_DPR || 1),
      }),
      p = await c.newPage();
    p.on('pageerror', (e) => console.log('ERR', e.message));
    await p.addInitScript(
      (f) => {
        localStorage.rifle2 = JSON.stringify({
          v: 9,
          near: false,
          skin: 3,
          ground: 1,
          model: f.model,
          fit: { sight: f.sight, grip: 0, mag: 1, colour: 0, design: 0 },
        });
      },
      { sight, model: process.argv[2] || 'm16' },
    );
    await p.goto(address + 'index.html');
    await p.waitForTimeout(300);
    if ((await p.evaluate(() => WORKBENCH.model())) !== (process.argv[2] || 'm16')) throw Error('Wrong weapon');
    await p.evaluate(() => document.getElementById('range').scrollIntoView({ block: 'start' }));
    await p.waitForSelector('.sr-cover button', { timeout: 90000 });
    await p.locator('.sr-cover button').click();
    await p.waitForTimeout(900);
    // Capture the live HUD at its native pixel grid each frame. Browser
    // screenshots can skip a whole kick when the room renders in software.
    await p.keyboard.down('k');
    await p.waitForTimeout(1200);
    await p.keyboard.down('j');
    const samples = await p.evaluate(async () => {
      const hud = document.querySelectorAll('#range canvas')[1];
      const c = document.createElement('canvas');
      c.width = 192;
      c.height = 108;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.imageSmoothingEnabled = false;
      const frames = [];
      for (let i = 0; i < 13; i++) {
        await new Promise(requestAnimationFrame);
        const w = (hud.height * 16) / 9;
        ctx.clearRect(0, 0, 192, 108);
        ctx.drawImage(hud, (hud.width - w) / 2, 0, w, hud.height, 0, 0, 192, 108);
        frames.push(c.toDataURL().split(',')[1]);
      }
      return frames;
    });
    samples.forEach((data, i) =>
      fs.writeFileSync(`${__dirname}/../out/rg-${sight}-${i}.png`, Buffer.from(data, 'base64')),
    );
    fs.writeFileSync(
      `${__dirname}/../out/rg-${sight}.json`,
      JSON.stringify(await p.evaluate(() => Array.from(WORKBENCH.whole('aim').image.data.subarray(0, 192 * 108 * 4)))),
    );
    await c.close();
  }
  await b.close();
  server.close();
})();
