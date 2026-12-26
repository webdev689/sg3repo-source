// Exercise the optional R5 panel in the actual standalone build, including offline on a phone.
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
  const file = pathToFileURL(process.argv[2]).href;
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage({
      offline: true,
      isMobile: true,
      hasTouch: true,
      viewport: { width: 390, height: 844 },
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    await page.goto(file);
    await page.selectOption('#picker', { label: 'Furrow · Saturnian' });
    await page.locator('#soldier summary').tap();
    const actor = page.locator('#actor');
    await actor.waitFor({ state: 'visible' });
    const poses = page.locator('#actor-poses button');
    assert.deepEqual(await poses.allTextContents(), ['Ready', 'Aim', 'Fire', 'Recharge', 'Walk', 'Sprint']);
    const sets = new Set();
    for (const name of ['Furrow', 'Thresher', 'Solstice', 'Sickle', 'Equinox']) {
      await page.selectOption('#picker', { label: name + ' · Saturnian' });
      assert.equal(await page.textContent('#field-fit'), name);
      const shots = await page.evaluate(() => {
        const get = (id) => document.getElementById(id);
        const canvas = get('actor'),
          ctx = canvas.getContext('2d');
        if (canvas.width !== 96 || canvas.height !== 80) throw Error('Wrong soldier size');
        return Array.from(get('actor-poses').children, (button) => {
          button.click();
          const views = [];
          for (let i = 0; i < 8; i++) {
            const dir = (i + 2) % 8;
            if (!get('actor-view').textContent.endsWith(dir + 1 + '/8')) throw Error('Wrong direction');
            const bytes = ctx.getImageData(0, 0, 96, 80).data;
            let n = 0,
              hash = 0;
            for (const px of new Uint32Array(bytes.buffer)) {
              if (px >>> 24) n++;
              hash = (Math.imul(hash, 31) + px) >>> 0;
            }
            if (n < 100 || n === 96 * 80) throw Error('Missing soldier in ' + button.textContent + ' ' + dir);
            views.push(hash);
            get('actor-next').click();
          }
          return views;
        });
      });
      for (const row of shots) assert.equal(new Set(row).size, 8, name + ' repeated direction');
      assert.equal(new Set(shots.map((row) => row.join())).size, 6, name + ' repeated action');
      sets.add(shots.flat().join());
    }
    assert.equal(sets.size, 5);
    // The left profile exposes the cylinder just before it indexes.
    await poses.getByText('Recharge', { exact: true }).tap();
    for (let i = 0; i < 4; i++) await page.locator('#actor-prev').tap();
    const frame = () => actor.evaluate((c) => c.toDataURL());
    const basic = await frame();
    await page.locator('#fit-frame button').nth(1).tap();
    const quick = await frame();
    assert.notEqual(quick, basic, 'Quickdraw cylinder');
    await page.locator('#hands button').last().tap();
    assert.notEqual(await frame(), quick, 'Bionic hand');
    for (const [width, height] of [
      [390, 844],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height });
      assert(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            [...document.querySelectorAll('#soldier button')].every((b) => b.offsetWidth >= 44 && b.offsetHeight >= 44),
        ),
        'Phone controls',
      );
    }
    const [pause, still, resumed] = await page.evaluate(async () => {
      const step = document.getElementById('actor-step'),
        play = document.getElementById('actor-play');
      const next = () => new Promise(requestAnimationFrame);
      play.click();
      do await next();
      while (+step.value < 240 && play.textContent === 'Pause');
      play.click();
      const at = +step.value;
      await next();
      const held = +step.value;
      play.click();
      await next();
      await next();
      return [at, held, +step.value];
    });
    assert(pause > 0 && pause === still && resumed > pause, 'Recharge playback must continue after pause');
    assert.deepEqual(errors, []);
    console.log('240 offline soldier views, both cylinders, hand swap, phone controls and playback passed');
  } finally {
    await browser.close();
  }
})();
