// play.cjs : the page as it is served: the play area loads, takes each part, and plays with keys, mouse and touch
const { chromium } = require('playwright'),
  serve = require('../serve.cjs');
(async () => {
  const { address, server } = await serve(require('path').join(__dirname, '../page')),
    b = await chromium.launch({
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    });
  let bad = 0;
  await Promise.all(
    [
      [1280, 900, 'd'],
      [390, 844, 'm'],
      [844, 390, 'l'],
      [1100, 800, 's'],
    ]
      .filter((q) => !process.argv[2] || q[2] === process.argv[2])
      .map(async ([w, h, n]) => {
        const touch = /[ml]/.test(n),
          c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch }),
          p = await c.newPage(),
          say = [];
        p.on('pageerror', (e) => say.push('ERR ' + e.message));
        p.on(
          'console',
          (m) =>
            m.type() === 'error' &&
            !/fonts.googleapis|ERR_FAILED|ERR_BLOCKED|style-src/.test(m.text()) &&
            say.push('LOG ' + m.text().slice(0, 160)),
        );
        p.on('response', (r) => r.status() >= 400 && !r.url().includes('favicon') && say.push('GONE ' + r.url()));
        const gun = { m: 1, l: 2, d: 0, s: 3 }[n],
          own = (a, b, c) => [a, a, b, c][gun];
        await p.addInitScript((g) => {
          localStorage.rifle2 = JSON.stringify({ v: 9, fit: { gun: g } });
          window.heard = [];
          const play = AudioBufferSourceNode.prototype.start;
          AudioBufferSourceNode.prototype.start = function (...a) {
            heard.push(this.buffer?.length);
            return play.apply(this, a);
          };
        }, gun);
        await p.goto(address + 'index.html');
        await p.waitForTimeout(400);
        const early = await p.evaluate(() => !!window.StargrimRange);
        await p.evaluate(() => document.getElementById('range').scrollIntoView({ block: 'center' }));
        await p
          .waitForFunction(
            () =>
              !document.getElementById('stats').hidden ||
              /could not/.test(document.getElementById('wait')?.textContent || ''),
            null,
            { timeout: 20000 },
          )
          .catch(() => say.push('NEVER LOADED: ' + n));
        const stats = () => p.textContent('#stats'),
          out = [await stats()];
        for (const [k, i, want] of [
          ['grip', 1, ' 75% recoil'],
          ['grip', 2, own('22.5 m range', '25 m range', '112.5 m range')],
          ['mag', 1, own('48 rounds', '64 rounds', '6 rounds')],
          ['mag', 2, own('1.125 s', '1.8 s', '1.125 s')],
          ['sight', 1, own('36 rounds', '48 rounds', '4 rounds')],
          ['sight', 2, own('36 rounds', '48 rounds', '4 rounds')],
        ]) {
          await p.evaluate(([k, i]) => document.querySelector('#fit-' + k).children[i].click(), [k, i]);
          await p
            .waitForFunction((w) => document.getElementById('stats').textContent.includes(w), want, { timeout: 9000 })
            .catch(() => say.push(k + ' ' + i + ' does not give ' + want));
          out.push(await stats());
          // Below the screen's edge the arm keeps its slope, so a lifted gun never shows it cut off.
          const arm = await p.evaluate(() => {
            const q = WORKBENCH.whole('ready').image,
              left = (y) => {
                for (let x = 0; x < 192; x++) if (q.data[(y * 192 + x) * 4 + 3]) return x;
                return 192;
              };
            return [q.height, left(107), left(q.height - 1)];
          });
          if (arm[0] < 116 || (!gun && arm[2] > arm[1] - 6)) say.push('THE ARM IS CUT OFF ' + arm);
        }
        const box = await p.evaluate(() => {
          const r = document.getElementById('range').getBoundingClientRect();
          return [r.width | 0, r.height | 0, document.documentElement.scrollWidth > innerWidth];
        });
        await p.locator('.sr-cover button').click();
        await p.waitForTimeout(700);
        // The gun picked is the gun in the hands, and it is heard: its shot's take is told by its length. The picture
        // is as high as the screen, in its middle.
        const there = await p.evaluate(async () => {
          const o = [...document.querySelectorAll('#range canvas')][1],
            q = WORKBENCH.whole('ready').image.data,
            c = document.createElement('canvas');
          c.width = 192;
          c.height = 108;
          const x = c.getContext('2d', { willReadFrequently: true });
          x.imageSmoothingEnabled = false;
          let best = 0;
          for (let k = 0; k < 6; k++) {
            await new Promise(requestAnimationFrame);
            x.clearRect(0, 0, 192, 108);
            const w = (o.height * 16) / 9;
            x.drawImage(o, (o.width - w) / 2, 0, w, o.height, 0, 0, 192, 108);
            const d = x.getImageData(0, 0, 192, 108).data,
              l = Math.max(0, (1 - o.width / w) * 96);
            let all = 0,
              on = 0;
            for (let i = 3; i < d.length; i += 4) {
              const c = (i >> 2) % 192;
              if (q[i] && c >= l && c < 192 - l) {
                all++;
                on += d[i] > 200;
              }
            }
            best = Math.max(best, on / all);
          }
          return Math.round(best * 100);
        });
        if (there < 80) say.push('THE GUN IS NOT DRAWN: ' + there + '% of it');
        await p.keyboard.down('j');
        await p.waitForTimeout(900);
        await p.keyboard.up('j');
        const shot = own(8184, 10056, 15144),
          heard = await p.evaluate(() => heard);
        if (!heard.includes(shot)) say.push('ITS SHOT IS NOT HEARD, but ' + [...new Set(heard)]);
        out.push('gun drawn ' + there + '%, shot heard ' + heard.filter((l) => l === shot).length + ' times');
        // Down a sniper's scope, and only there, the world is out of focus round the glass.
        if (gun === 3) {
          const soft = () =>
              p.evaluate(() => {
                const e = document.querySelector('.sr-blur');
                return !e.hidden && /blur/.test(getComputedStyle(e).backdropFilter);
              }),
            aim = async () => {
              await p.keyboard.down('k');
              await p.waitForTimeout(1100);
              const s = await soft();
              await p.keyboard.up('k');
              await p.waitForTimeout(700);
              return [s, await soft()].join();
            };
          const other = await aim();
          await p.evaluate(() => document.querySelector('#fit-sight').children[0].click());
          await p.waitForTimeout(2500);
          const own = await aim();
          if (other !== 'false,false' || own !== 'true,false') say.push('THE BLUR IS WRONG: ' + other + ' / ' + own);
          out.push('blur ' + own);
        }
        if (!touch) {
          // This machine draws a few pictures a second, so these only say that the moves play; film.cjs keeps every
          // picture to look at.
          const film = (ms, keys) =>
            p.evaluate(
              async ([ms, keys]) => {
                const o = [...document.querySelectorAll('#range canvas')][1],
                  c = document.createElement('canvas');
                c.width = 192;
                c.height = 108;
                const x = c.getContext('2d', { willReadFrequently: true }),
                  seen = new Set(),
                  t0 = performance.now();
                for (const k of keys) dispatchEvent(new KeyboardEvent('keydown', { code: k, key: k, bubbles: true }));
                while (performance.now() - t0 < ms) {
                  await new Promise(requestAnimationFrame);
                  x.clearRect(0, 0, 192, 108);
                  x.imageSmoothingEnabled = false;
                  x.drawImage(o, 0, 0, 192, 108);
                  const d = x.getImageData(60, 20, 120, 80).data;
                  let h = 0;
                  for (let i = 0; i < d.length; i += 16) h = (h * 31 + d[i] + d[i + 3]) % 1e9;
                  seen.add(h);
                }
                for (const k of keys) dispatchEvent(new KeyboardEvent('keyup', { code: k, key: k, bubbles: true }));
                return seen.size;
              },
              [ms, keys],
            );
          await p.keyboard.down('j');
          await p.waitForTimeout(400);
          await p.keyboard.up('j');
          await p.waitForTimeout(500);
          await p.keyboard.press('r');
          const r = await film(1600, []);
          if (r < 4) say.push('THE RELOAD SHOWS ' + r + ' PICTURES');
          await p.keyboard.down('Shift');
          await p.keyboard.down('w');
          const q = await film(700, []);
          await p.keyboard.up('w');
          await p.keyboard.up('Shift');
          if (q < 2) say.push('THE RUN SHOWS ' + q + ' PICTURES');
          out.push('reload ' + r + ' pictures, run ' + q);
        }
        await p.screenshot({ path: __dirname + '/../out/play-' + n + '-cover.png' });
        if (say.length || box[2]) bad = 1;
        console.log(
          n,
          'loaded before it was reached:',
          early,
          '| box',
          box.join(' '),
          '|',
          say.join(' ; ') || 'no errors',
        );
        if (!touch) console.log(out.join('\n'));
        await c.close();
      }),
  );
  await b.close();
  server.close();
  process.exitCode = bad;
})();
