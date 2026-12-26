// page.cjs : the page at desktop and phone sizes. Every control is seen with the gun, nothing runs off sideways,
// every choice changes the pictures, a hold is kept over a reload, and no error is raised. The play area stays shut:
// it has its own check, check/play.cjs, and would draw the whole gun anew at every choice.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  let bad = 0;
  await Promise.all(
    [
      [1440, 900, 'd'],
      [390, 844, 'm'],
      [390, 664, 's'],
      [844, 390, 'l'],
    ].map(async ([w, h, n]) => {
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
      await p.goto('file://' + __dirname + '/../page/index.html');
      await p.waitForTimeout(600);
      await p.screenshot({ path: __dirname + '/../out/page-' + n + '.png', fullPage: true });
      if (n !== 'l') {
        const r = await p.evaluate(() =>
          [...document.querySelectorAll('#bars input,#hand button,#slots button')]
            .map((e) => {
              e.scrollIntoView({ block: 'end' });
              const a = document.getElementById('ready').getBoundingClientRect(),
                q = e.getBoundingClientRect();
              return [
                e.id || e.textContent,
                a.top >= -1 && a.bottom <= innerHeight && q.top >= a.bottom - 1 && q.bottom <= innerHeight + 1,
              ];
            })
            .filter((q) => !q[1])
            .map((q) => q[0]),
        );
        if (r.length) no('not seen together with the gun:', r.join(', '));
      }
      if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) no('scrolls sideways');
      const small = await p.evaluate(() =>
        [...document.querySelectorAll('button')]
          .filter((b) => b.offsetHeight && (b.offsetHeight < 44 || b.offsetWidth < 44))
          .map((b) => b.textContent),
      );
      if (small.length) no('small buttons', small.join());
      if (n === 's' || n === 'l') {
        await p.evaluate(() => {
          window.scrollTo(0, 0);
        });
        await p.screenshot({ path: __dirname + '/../out/page-' + n + '0.png' });
        return;
      }
      const ink = () =>
          p.evaluate(() =>
            ['ready', 'aim', 'sprite']
              .map((i) => {
                const c = document.getElementById(i),
                  d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
                let m = 0;
                for (let q = 0; q < d.length; q += 4)
                  if (d[q + 3]) m = (m * 31 + d[q] * 7 + d[q + 1] * 3 + d[q + 2]) % 1e9;
                return m;
              })
              .join(' '),
          ),
        seen = new Set();
      for (const g of [0, 1, 2, 3]) {
        await p.locator('#fit-gun button').nth(g).click();
        await p.waitForTimeout(150);
        seen.add(await ink());
        for (const k of ['sight', 'barrel', 'grip', 'mag', 'colour', 'design']) {
          const c = await p.locator('#fit-' + k + ' button').count();
          for (let i = 1; i < c; i++) {
            await p
              .locator('#fit-' + k + ' button')
              .nth(i)
              .click();
            await p.waitForTimeout(90);
            const t = await ink();
            if (seen.has(t)) no('gun', g, k, i, 'changed nothing');
            seen.add(t);
          }
          await p
            .locator('#fit-' + k + ' button')
            .nth(0)
            .click();
        }
      }
      await p.locator('#fit-gun button').nth(0).click();
      const read = () =>
          p.evaluate(() =>
            ['along', 'round', 'twist', 'off', 'fingers', 'arm'].map((k) => document.getElementById(k).value).join(' '),
          ),
        start = await read();
      if (start !== '-43 35 25 -22 93 5') no('starts at', start);
      await p.click('#fit-grip button:nth-child(2)');
      const long = await read();
      if (long !== '-7 19 25 -16 100 8') no('long starts at', long);
      await p.fill('#round', '40');
      await p.click('#copy');
      await p.waitForTimeout(150);
      const said = await p.textContent('#said');
      await p.reload();
      await p.waitForTimeout(500);
      const kept = await read();
      if (kept !== '-7 40 25 -16 100 8') no('did not keep', kept);
      await p.click('#fit-grip button:nth-child(1)');
      if ((await read()) !== start) no('the first grip moved');
      await p.waitForTimeout(250); // the page draws a change on its next frame
      for (const id of ['reload']) {
        const was = await ink();
        await p.click('#' + id);
        let most = new Set([was]);
        for (let i = 0; i < 100 && most.size < 3; i++) {
          await p.waitForTimeout(120);
          most.add(await ink());
        }
        if (most.size < 3) no(id, 'did not play');
        let rest = 0;
        for (let i = 0; i < 40 && !rest; i++) {
          await p.waitForTimeout(200);
          rest = (await ink()) === was;
        }
        if (!rest) no(id, 'did not come back to rest');
      }
      console.log(n, seen.size, 'pictures | says', said.slice(0, 90));
    }),
  );
  await b.close();
  process.exitCode = bad;
  console.log(bad ? 'PAGE WRONG' : 'page right');
})();
