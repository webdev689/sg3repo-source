// Inspect the real workbench muzzle positions and the pixels that remain
// visible after the fitted weapon and its sights cover the discharge.
const { chromium } = require('playwright');
const serve = require('../serve.cjs');
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const { server, address } = await serve(require('node:path').join(__dirname, '../page'));
  try {
    const inspect = (weapon) => {
      const { model, fit, whole, fired, muzzle, sill, recoilProfile } = WORKBENCH;
      const check = (condition, failure) => {
        if (!condition) throw Error(failure + ' ' + JSON.stringify(fit));
      };
      check(model() === weapon, 'Missing ' + weapon);
      const lmg = weapon === 'thresher';
      const shot = (ms) => [{ age: ms / 1000, seed: 4 }];
      const sprite = (ms, options = {}, pixelsFor = lmg ? shoot.thresherPixels : shoot.furrowPixels) => {
        const pixels = new Map();
        pixelsFor(shot(ms), { x: -2, y: 1, ...options }, (x, y, ...rgba) => {
          const key = x + ',' + y;
          check(Number.isInteger(x) && Number.isInteger(y) && !pixels.has(key), 'Invalid sprite grid');
          check(Math.hypot(x + 2, y - 1) < 24, 'Stray light in side view');
          pixels.set(key, rgba);
        });
        return JSON.stringify([...pixels]);
      };
      check(sprite(0) !== '[]' && sprite(0) !== sprite(0, { dx: 0 }), 'Static actor projection');
      check(sprite(0) !== sprite(0, { barrel: 2 }), 'Missing brake vents');
      check(sprite(0, { calm: true }) === '[]' && sprite(0, { barrel: 1 }) === '[]', 'Hot quiet shot');
      check(sprite(0) === sprite(19.999) && sprite(20) === sprite(39.999), 'Unstable pulse');
      check(sprite(0) !== sprite(20) && sprite(40) !== '[]' && sprite(100) === '[]', 'Incorrect timing');
      if (lmg) {
        check(sprite(0) !== sprite(0, {}, shoot.furrowPixels), 'Carbine signature on heavy gun');
        check(sprite(0) !== sprite(0, { impact: true }), 'Missing Impact flare');
        for (const [frame, count, interval] of [
          [0, 3, 250],
          [1, 8, 80],
        ]) {
          fit.frame = frame;
          const plan = WORKBENCH.prepareShot(
            4,
            [0, 1].map(() => document.createElement('canvas')),
            false,
          );
          check(plan.count === count && plan.spacing * 1000 === interval, 'Incorrect volley');
          check(fired(0).impact === !frame, 'Wrong discharge for frame');
          // Each live shot holds its first picture for 20 ms and squeezes
          // the remaining recoil sequence into the rest of the interval.
          const at = (ms) => plan.draw(ms / 1000);
          check(at(18).phase === 0 && at(20).phase === 20, 'Wrong initial recoil hold');
          check(at((interval + 20) / 2).phase === 170, 'Kick clock out of step with the range');
          check(at(interval).n === 1 && at(interval).phase === 0, 'Recoil did not restart');
          check(at(count * interval + 1).phase === 320, 'Recoil did not settle');
        }
      }

      let pictures = 0;
      for (fit.frame = 0; fit.frame < 2; fit.frame++)
        for (fit.sight = 0; fit.sight < 3; fit.sight++)
          for (fit.barrel = 0; fit.barrel < 3; fit.barrel++)
            for (const aim of [0, 1]) {
              const view = fired(aim);
              const gun = whole(aim ? 'aim' : 'ready').image.data;
              const [mx, my] = aim ? [96, sill()] : muzzle();
              check(view.kind === 'Saturnian', 'Incorrect foundry');
              for (const mode of ['loose', 'calm'])
                check(!shoot(shot(0), { ...view, [mode]: true }).data.some(Boolean), 'Flash in ' + mode);
              for (const ease of [1, KIT.grip[1].kick])
                for (const ms of [0, 20, 40, 60, 80, 100, 250]) {
                  const profile = recoilProfile();
                  const age = lmg ? WORKBENCH.shotPhase(ms, fit.frame ? 80 : 250) : ms;
                  const kick = jolt(age, ease, profile)[aim ? 'drop' : 'kick'];
                  const [dx, dy] = kick;
                  const { width, data } = shoot(shot(ms), { ...view, kick });
                  let count = 0,
                    visible = 0,
                    core = 0;
                  for (let i = 3; i < data.length; i += 4) {
                    if (!data[i]) continue;
                    const x = ((i >> 2) % width) - shoot.SIDE - dx;
                    const y = Math.floor((i >> 2) / width) - dy;
                    check(Math.hypot(x + 0.5 - mx, y + 0.5 - my) < 24, 'Stray shot');
                    if (aim) {
                      // The optic's lower edge is curved. Read the aperture at this column.
                      let edge = my;
                      if (fit.sight) {
                        while (edge > CY && gun[4 * (x + edge * 192) + 3] === 255) edge--;
                      }
                      check(y >= edge - 5, 'Flash above lower sight edge');
                      check(Math.hypot(x + 0.5 - 96, y + 0.5 - 54) > 5, 'Flash over moving reticle');
                      if (fit.sight === 2) check(Math.abs(x + 0.5 - 96) >= 7, 'Light over range marks');
                    }
                    check(data[i - 2] >= data[i - 3] && data[i - 2] >= data[i - 1], 'Unexpected casing or flame');
                    if (data[i - 3] === 255) core++;
                    if (gun[4 * (x + y * 192) + 3] < 255) visible++;
                    count++;
                  }
                  if (fit.barrel === 1 || ms >= 100 || (aim && ms >= 40)) check(count === 0, 'Lingering discharge');
                  else if (ms >= 40) check(count <= 2, 'Too many sparks');
                  else {
                    check(visible > 0 && count < 100, 'Hidden or oversize flash');
                    if (ms === 0) check(core > 0, 'Missing hot core');
                  }
                  pictures++;
                }
            }
      return pictures;
    };
    for (const name of ['furrow', 'thresher']) {
      const page = await browser.newPage();
      await page.addInitScript((model) => (localStorage.rifle2 = JSON.stringify({ v: 10, model })), name);
      await page.goto(address + 'index.html');
      const report = await page.evaluate(inspect, name);
      console.log(name, report, 'discharge exposures and soldier sprite checks passed');
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
})();
