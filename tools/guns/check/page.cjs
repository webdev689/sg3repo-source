// Workbench at desktop and phone sizes. Keep the range shut while testing
// individual fittings, as check/play.cjs covers its own full reload build.
const { chromium } = require('playwright'),
  serve = require('../serve.cjs');
const models = {
  Saturnian: ['furrow', 'thresher', 'solstice', 'sickle', 'equinox'],
  Dorset: ['m16', 'barrage', 'longwatch', 'breacher', 'marshal'],
  Jovian: ['horizon', 'firmament', 'warden', 'oracle', 'undertow'],
  Crimson: ['claret', 'sanguine', 'rouge', 'insurgent', 'carmine'],
};
(async () => {
  // Served, as a browser lets no page opened from disk fetch its sounds.
  const { address, server } = await serve(require('path').join(__dirname, '../page'));
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: [
      '--disable-accelerated-2d-canvas',
      '--disable-gpu-watchdog',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
    ],
  });
  let bad = 0;
  async function inspect([w, h, n]) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    await p.addInitScript(() => {
      window.IntersectionObserver = class {
        observe() {}
      };
    });
    const no = (...t) => {
      bad = 1;
      console.log(n, ...t);
    };
    p.on('pageerror', (e) => no('ERR', e.message));
    p.on('requestfailed', (r) => /fonts/.test(r.url()) || no('missing', r.url()));
    const draw = () => p.evaluate(() => new Promise(requestAnimationFrame));
    const open = async () => {
      await p.waitForFunction(() => window.WORKBENCH);
      await p.evaluate(() => document.fonts.ready);
      await draw();
      if (await p.locator('#no').isVisible()) no('WebGL hand unavailable');
      const fixed = await p.evaluate(() => !!GUNS[WORKBENCH.model()].pistol);
      if ((await p.locator('#bars').isVisible()) === fixed) no('wrong hand controls');
    };
    await p.goto(address + 'index.html');
    await open();
    await p.screenshot({ path: __dirname + '/../out/page-' + n + '.png', fullPage: true });
    const issues = await p.evaluate(() => {
      const small = [...document.querySelectorAll('button,select')]
        .filter((b) => b.offsetHeight && (b.offsetHeight < 44 || b.offsetWidth < 44))
        .map((b) => b.id || b.textContent);
      const obscured = [...document.querySelectorAll('#bars input,#fine button,#slots button')]
        .filter((e) => e.offsetHeight)
        .filter((e) => {
          e.scrollIntoView({ block: 'end' });
          const a = document.getElementById('views').getBoundingClientRect(),
            q = e.getBoundingClientRect();
          return a.top < -1 || a.bottom > innerHeight + 1 || q.top < a.bottom - 1 || q.bottom > innerHeight + 1;
        })
        .map((e) => e.id || e.textContent);
      window.scrollTo(0, 0);
      return { small, obscured, overflow: document.documentElement.scrollWidth > innerWidth };
    });
    if (issues.overflow) no('scrolls sideways');
    if (issues.small.length) no('small buttons', issues.small);
    if (issues.obscured.length) no('not seen together with the gun:', issues.obscured);
    if (n === 's' || n === 'l') {
      await p.screenshot({ path: __dirname + '/../out/page-' + n + '0.png' });
      return p.close();
    }
    const ink = () =>
      p.evaluate(() =>
        ['ready', 'aim', 'sprite', 'small']
          .map((i) => {
            const c = document.getElementById(i),
              d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
            let m = 0;
            for (let q = 0; q < d.length; q += 4) if (d[q + 3]) m = (m * 31 + d[q] * 7 + d[q + 1] * 3 + d[q + 2]) % 1e9;
            return m;
          })
          .join(' '),
      );
    const names = await p.evaluate(() => Object.keys(GUNS));
    const pick = async (maker, model) => {
      const i = names.indexOf(model);
      if (i < 0) throw Error('Missing model ' + model);
      if (n === 'm') await p.selectOption('#picker', String(i));
      else {
        if ((await p.inputValue('#make')) !== maker) await p.selectOption('#make', maker);
        await p.locator('#fit-gun button').nth(i).click();
      }
      const actual = await p.evaluate(() => [WORKBENCH.model(), WORKBENCH.foundry()].join());
      if (actual !== [model, maker].join()) no('wrong selection', actual, model);
    };
    // The fitting panes scroll beneath a sticky preview. Keep real clicks
    // below the preview, and sample after the scheduled redraw.
    const click = async (locator) => {
      await locator.evaluate((e) => e.scrollIntoView({ block: 'end' }));
      await locator.click();
      await draw();
    };
    const fit = (k, i) => click(p.locator('#fit-' + k + ' button').nth(i));
    const seen = new Set();
    for (const [maker, guns] of Object.entries(models))
      for (const model of guns) {
        console.log('Workbench', n, model);
        await pick(maker, model);
        await click(p.locator('#factory'));
        if (maker === 'Jovian') {
          const labels = await p.evaluate(() =>
            ['#maglabel', '#fit-mag button', '#fit-sight button:nth-child(2)', '#fit-sight button:nth-child(3)']
              .map((selector) => document.querySelector(selector).textContent)
              .join('|'),
          );
          if (labels !== 'Reservoir|Basic|Tide red dot|Sounder 2×') no(model, 'wrong Jovian fittings', labels);
        }
        if (['rouge', 'oracle', 'solstice'].includes(model)) await fit('sight', 0);
        const start = await ink();
        if (seen.has(start)) no('same default pictures', model);
        seen.add(start);
        const cylinder = ['marshal', 'undertow', 'equinox'].includes(model);
        const sidearm = cylinder || model === 'carmine';
        const slots = {
          ...(cylinder && { frame: 2 }),
          sight: sidearm ? 1 : ['rouge', 'oracle', 'solstice'].includes(model) ? 4 : 3,
          barrel: 3,
          grip: sidearm ? 0 : 3,
          mag: sidearm || maker === 'Crimson' ? 0 : 3,
          colour: 7,
          design: 6,
        };
        for (const [k, count] of Object.entries(slots)) {
          const buttons = p.locator('#fit-' + k + ' button:visible');
          if ((await buttons.count()) !== count) throw Error(model + ' wrong choices in ' + k);
          const broken = await buttons.evaluateAll(
            async (items, [model, k]) => {
              const ids = ATTACHMENTS.byGun[model][k === 'frame' ? 'mag' : k];
              if (!ids) return [];
              const bad = [];
              for (const [i, item] of items.entries()) {
                const image = item.querySelector('img'),
                  src = ATTACHMENTS.icons[ids[i]];
                if (image) await image.decode();
                if (src !== image?.src || (image && image.naturalWidth !== 64)) bad.push(i);
              }
              return bad;
            },
            [model, k],
          );
          if (broken.length) no(model, k, 'bad attachment pictures', broken);
          for (let i = 1; i < count; i++) {
            await fit(k, i);
            if (k === 'frame' && (await p.evaluate(() => WORKBENCH.fit.mag)) !== i) no('wrong cylinder', model);
            const t = await ink();
            if (seen.has(t)) no(model, k, i, 'changed nothing');
            seen.add(t);
          }
          if (count > 1) await fit(k, 0);
        }
        if ((await ink()) !== start) no('factory pictures not restored', model);
      }
    await pick('Dorset', 'm16');
    const read = () =>
      p.evaluate(() =>
        ['along', 'round', 'twist', 'off', 'fingers', 'arm'].map((k) => document.getElementById(k).value).join(' '),
      );
    const start = await read();
    if (start !== '-43 35 25 -22 93 5') no('starts at', start);
    await fit('grip', 1);
    const long = await read();
    if (long !== '-7 19 25 -16 100 8') no('long starts at', long);
    await p.fill('#round', '40');
    await click(p.locator('#copy'));
    const said = await p.textContent('#said');
    if (!said.includes('40°')) no('bad copied grip', said);
    await p.reload();
    await open();
    const kept = await read();
    if (kept !== '-7 40 25 -16 100 8') no('did not keep', kept);
    await fit('grip', 0);
    if ((await read()) !== start) no('the first grip moved');
    for (const id of ['fire', 'reload']) {
      const was = await ink();
      await click(p.locator('#' + id));
      const most = new Set([was]);
      for (let i = 0; i < 200 && most.size < 3; i++) {
        await p.waitForTimeout(100);
        most.add(await ink());
      }
      if (most.size < 3) no(id, 'did not play');
      let rest = false;
      for (let i = 0; i < 40 && !rest; i++) {
        await p.waitForTimeout(200);
        rest = (await ink()) === was;
      }
      if (!rest) no(id, 'did not come back to rest');
    }
    console.log(n, seen.size, 'pictures | says', said.slice(0, 90));
    await p.close();
  }
  try {
    const cases = [
      [1440, 900, 'd'],
      [390, 844, 'm'],
      [390, 664, 's'],
      [844, 390, 'l'],
    ].filter((q) => !process.argv[2] || process.argv.slice(2).includes(q[2]));
    if (!cases.length) throw Error('No matching workbench check');
    for (const entry of cases) await inspect(entry);
  } finally {
    await b.close();
    server.close();
  }
  process.exitCode = bad;
  console.log(bad ? 'PAGE WRONG' : 'page right');
})();
