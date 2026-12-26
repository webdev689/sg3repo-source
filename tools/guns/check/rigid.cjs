// rigid.cjs : plays, aims and fires with each sight, keeping frames for rigid.py, which says whether the sight and
// the gun under it move as one
const { chromium } = require('playwright'),
  serve = require('../serve.cjs'),
  fs = require('fs');
(async () => {
  const model = process.argv[2] || 'm16',
    solstice = model === 'solstice',
    pistol = ['equinox', 'marshal', 'carmine'].includes(model),
    controlled = pistol || solstice || model === 'sickle',
    dpr = Number(process.env.RANGE_DPR || 1),
    sights = pistol ? [0] : solstice ? [0, 1, 2, 3] : [0, 1, 2],
    run = { model },
    out = __dirname + '/../out/';
  // Only a completed run publishes its model. Never read a scope from
  // an earlier run if loading or capturing a sight fails.
  fs.rmSync(out + 'rg-run.json', { force: true });
  for (const sight of [0, 1, 2, 3]) fs.rmSync(out + 'rg-' + sight + '.json', { force: true });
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
        ...(dpr < 1 ? ['--num-raster-threads=1'] : []),
      ],
    });
  async function capture(sight) {
    const c = await b.newContext({
        viewport: { width: 960, height: 640 },
        deviceScaleFactor: dpr,
      }),
      p = await c.newPage();
    p.on('pageerror', (e) => console.log('ERR', e.message));
    if (controlled) await p.clock.install();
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
      { sight, model },
    );
    await p.goto(address + 'index.html');
    await p.waitForTimeout(300);
    if ((await p.evaluate(() => WORKBENCH.model())) !== model) throw Error('Wrong weapon');
    if (dpr < 1) await p.requestGC();
    await p.evaluate(() => document.getElementById('range').scrollIntoView({ block: 'start' }));
    await p.waitForSelector('.sr-cover button', { timeout: 90000 });
    await p.locator('.sr-cover button').click();
    await p.waitForTimeout(900);
    if (controlled) {
      const slot = await p.evaluate(() => WORKBENCH.fit.sight);
      const mounted = solstice ? [0, 1, 1, 2][sight] : sight;
      if (slot !== sight || (await p.getAttribute('#range', 'data-sight')) !== String(mounted))
        throw Error('Wrong ' + model + ' sight ' + sight);
    }
    // Capture the live HUD at its native pixel grid each frame. Browser
    // screenshots can skip a whole kick when the room renders in software.
    await p.keyboard.down('k');
    await p.waitForTimeout(1200);
    if (pistol) run.arcs = await p.evaluate(() => WORKBENCH.recoilProfile().arcs[1]);
    await p.evaluate(() => {
      const hud = document.querySelectorAll('#range canvas')[1];
      const c = document.createElement('canvas');
      c.width = 192;
      c.height = 108;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.imageSmoothingEnabled = false;
      window.captureAim = () => {
        // The HUD is twice the room's size. Round in room pixels before
        // doubling so a handgun's raised sight stays on the native grid.
        const mark = WORKBENCH.mark,
          scale = Math.ceil(hud.height / 2 / (108 - mark)),
          x = 2 * Math.round(hud.width / 4) - 96 * scale,
          y = 2 * Math.round(hud.height / 4) - mark * scale;
        ctx.clearRect(0, 0, 192, 108);
        ctx.drawImage(hud, x, y, 192 * scale, 108 * scale, 0, 0, 192, 108);
        return c.toDataURL().split(',')[1];
      };
    });
    const samples = [];
    // A single kick can pass between two software-rendered frames.
    // Keep the real key, mission and HUD, advancing only the browser clock.
    if (controlled) {
      const timer = setTimeout(() => c.close({ reason: model + ' recoil capture timed out' }), 90000);
      try {
        await p.clock.pauseAt(new Date((await p.evaluate(() => Date.now())) + 3000));
        await p.clock.runFor(128);
        await p.keyboard.down('j');
        for (let i = 0; i < 13; i++) {
          await p.clock.runFor(16);
          samples.push(await p.evaluate(() => window.captureAim()));
        }
      } finally {
        clearTimeout(timer);
      }
    } else {
      await p.keyboard.down('j');
      samples.push(
        ...(await p.evaluate(async () => {
          const frames = [];
          for (let i = 0; i < 13; i++) {
            await new Promise(requestAnimationFrame);
            frames.push(window.captureAim());
          }
          return frames;
        })),
      );
    }
    samples.forEach((data, i) => fs.writeFileSync(`${out}rg-${sight}-${i}.png`, Buffer.from(data, 'base64')));
    fs.writeFileSync(
      `${out}rg-${sight}.json`,
      JSON.stringify(await p.evaluate(() => Array.from(WORKBENCH.whole('aim').image.data.subarray(0, 192 * 108 * 4)))),
    );
    await c.close();
  }
  try {
    for (const sight of sights) await capture(sight);
    fs.writeFileSync(out + 'rg-run.json', JSON.stringify(run));
  } finally {
    await b.close();
    server.close();
  }
})();
