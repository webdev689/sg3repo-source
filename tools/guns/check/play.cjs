// play.cjs : the page as it is served: the play area loads, takes each part, and plays with keys, mouse and touch
const { chromium } = require('playwright'),
  serve = require('../serve.cjs');
(async () => {
  const dpr = Number(process.env.RANGE_DPR || 1),
    { address, server } = await serve(require('path').join(__dirname, '../page')),
    b = await chromium.launch({
      executablePath: process.env.CHROMIUM,
      args: [
        '--disable-accelerated-2d-canvas',
        '--disable-gpu-watchdog',
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist',
        ...(dpr < 1 ? ['--num-raster-threads=1'] : []),
      ],
    });
  let bad = 0;
  // Keep desktop and touch coverage independent of the hidden test model
  // and of script registration order. The last column is the shot's sample count.
  const cases = [
    [1280, 900, 'd', 'm16', 8184],
    [390, 844, 'm', 'm16', 8184],
    [844, 390, 'l', 'barrage', 10056],
    [1100, 800, 's', 'longwatch', 15144],
    [1280, 900, 'furrow', 'furrow', 6000],
    [1280, 900, 'thresher', 'thresher', 7152],
    [1280, 900, 'solstice', 'solstice', 11808],
    [1280, 900, 'sickle', 'sickle', 14304],
    [1280, 900, 'equinox', 'equinox', 17040],
    [1280, 900, 'breacher', 'breacher', 12552],
    [1280, 900, 'marshal', 'marshal', 14640],
    [1280, 900, 'horizon', 'horizon', 6168],
    [1280, 900, 'firmament', 'firmament', 7512],
    [1280, 900, 'oracle', 'oracle', 11232],
    [1280, 900, 'undertow', 'undertow', 17040],
    [1280, 900, 'warden', 'warden', 10440],
    [1280, 900, 'claret', 'claret', 17280],
    [1280, 900, 'sanguine', 'sanguine', 17280],
    [1280, 900, 'rouge', 'rouge', 29280],
    [1280, 900, 'insurgent', 'insurgent', 14880],
    [1280, 900, 'carmine', 'carmine', 17040],
  ].filter((q) => !process.argv[2] || process.argv.slice(2).includes(q[2]));
  async function inspect([w, h, n, model, shot]) {
    console.log('Range', n, model);
    const touch = n === 'm' || n === 'l',
      // A low DPR can reduce the world pass on CPU-only builders without
      // changing layout or the native 192 x 108 gun overlay.
      c = await b.newContext({
        viewport: { width: w, height: h },
        hasTouch: touch,
        isMobile: touch,
        deviceScaleFactor: dpr,
      }),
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
    await p.addInitScript((g) => {
      localStorage.rifle2 = JSON.stringify({ v: 10, model: g });
      window.heard = [];
      const play = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...a) {
        heard.push(this.buffer?.length);
        return play.apply(this, a);
      };
    }, model);
    await p.goto(address + 'index.html');
    await p.waitForTimeout(400);
    if ((await p.evaluate(() => WORKBENCH.model())) !== model) throw Error('Wrong selection: ' + model);
    const early = await p.evaluate(() => !!window.StargrimRange);
    // Release the temporary inventory drawings before the room allocates
    // its WebGL resources on a software builder.
    if (dpr < 1) await p.requestGC();
    await p.evaluate(() => document.getElementById('range').scrollIntoView({ block: 'center' }));
    await p.waitForFunction(
      () =>
        !document.getElementById('stats').hidden ||
        /could not|needs the local/i.test(document.getElementById('wait')?.textContent || ''),
      null,
      { timeout: 90000 },
    );
    if (early) say.push('Loaded before scrolling to the range');
    if (await p.locator('#stats').isHidden()) throw Error(n + ' ' + (await p.textContent('#wait')) + ' ' + say);
    const stats = () => p.textContent('#stats'),
      out = [await stats()];
    console.log(n, 'loaded', out[0]);
    const standard = model === 'horizon' ? 0 : ['m16', 'barrage', 'longwatch'].indexOf(model);
    const own = (a, b, c) => [a, b, c][standard];
    const choices =
      standard >= 0
        ? [
            ['grip', 1, '75% recoil'],
            ['grip', 2, own('22.5 m range', '25 m range', '112.5 m range')],
            ['mag', 1, own('48 rounds', '64 rounds', '6 rounds')],
            ['mag', 2, own('1.125 s', '1.8 s', '1.125 s')],
            ['sight', 1, own('36 rounds', '48 rounds', '4 rounds')],
            ['sight', 2, own('36 rounds', '48 rounds', '4 rounds')],
          ]
        : {
            equinox: [
              [
                ['frame', 1, '9 rounds'],
                ['barrel', 2, '150 rounds a minute'],
              ],
              [
                ['frame', 0, '6 rounds'],
                ['barrel', 0, '100 rounds a minute'],
              ],
            ],
            sickle: [
              [
                ['sight', 1, '100 damage'],
                ['grip', 1, '75% recoil'],
                ['mag', 1, '8 rounds'],
              ],
              [
                ['frame', 1, '150 rounds a minute'],
                ['sight', 2, '12 rounds'],
                ['grip', 2, '15 m range'],
              ],
              [
                ['mag', 2, '1.35 s'],
                ['sight', 0, '60 damage'],
              ],
              [
                ['frame', 0, '1.125 s'],
                ['grip', 0, '34 m range'],
              ],
            ],
            solstice: [
              ['mag', 1, '6 rounds'],
              ['grip', 1, '75% recoil'],
              ['mag', 2, '1.125 s'],
              ['sight', 1, '120 damage'],
              ['frame', 1, '96 rounds a minute'],
              ['grip', 2, '68.75 m range'],
              ['mag', 1, '15 rounds'],
              ['sight', 0, '75 damage'],
              ['sight', 2, '15 rounds'],
              ['mag', 0, '2 s'],
              ['frame', 0, '60 rounds a minute'],
              ['sight', 3, '112.5 m range'],
            ],
            thresher: [
              ['mag', 1, '64 rounds'],
              ['grip', 1, '75% recoil'],
              ['mag', 2, '1.8 s'],
              ['sight', 1, '48 rounds'],
              ['frame', 0, '24 rounds'],
              ['grip', 2, '50 m range'],
              ['sight', 2, '240 rounds a minute'],
              ['mag', 0, '1.8 s'],
              ['frame', 1, '750 rounds a minute'],
              ['sight', 0, '48 rounds'],
            ],
            furrow: [
              ['mag', 1, '48 rounds'],
              ['grip', 1, '75% recoil'],
              ['mag', 2, '1.125 s'],
              ['sight', 1, '36 rounds'],
              ['sight', 2, '36 rounds'],
              ['frame', 1, '24 rounds'],
              ['grip', 2, '43.75 m range'],
              ['mag', 0, '1.52 s'],
              ['sight', 0, '350 rounds a minute'],
            ],
            breacher: [
              ['mag', 1, '8 rounds'],
              ['mag', 2, '1.125 s'],
              ['frame', 1, '8 rounds'],
            ],
            marshal: [['frame', 1, '9 rounds']],
            firmament: [
              ['grip', 1, '75% recoil'],
              ['grip', 2, '50 m range'],
              ['mag', 1, '32 rounds'],
              ['mag', 2, '1.35 s'],
              ['sight', 1, '240 rounds a minute'],
              ['frame', 1, '750 rounds a minute'],
              ['sight', 2, '1.8 s'],
              ['mag', 1, '64 rounds'],
              ['mag', 0, '48 rounds'],
            ],
            undertow: [
              ['barrel', 1, '6 rounds'],
              ['barrel', 2, '1.8 s'],
              ['frame', 1, '9 rounds'],
              ['barrel', 0, '1.5 s'],
            ],
            oracle: [
              ['grip', 1, '75% recoil'],
              ['grip', 0, '90 m range'],
              ['mag', 1, '6 rounds'],
              ['mag', 2, '1.125 s'],
              ['sight', 0, '60 rounds a minute'],
              ['sight', 1, '120 damage'],
              ['frame', 1, '96 rounds a minute'],
              ['sight', 2, '1.5 s'],
              ['mag', 1, '15 rounds'],
              ['mag', 0, '10 rounds'],
              ['sight', 3, '2 s'],
            ],
            warden: [
              ['grip', 1, '75% recoil'],
              ['grip', 2, '42.5 m range'],
              ['mag', 1, '8 rounds'],
              ['mag', 2, '1.125 s'],
              ['sight', 1, '78 rounds a minute'],
              ['frame', 1, '150 rounds a minute'],
              ['sight', 2, '1.35 s'],
              ['mag', 1, '12 rounds'],
              ['mag', 0, '8 rounds'],
            ],
            claret: [['frame', 1, '24 shots before venting']],
            sanguine: [['frame', 0, '24 shots before venting']],
            rouge: [['sight', 3, '4 shots before venting']],
            insurgent: [['frame', 1, '8 shots before venting']],
            carmine: [['frame', 1, '9 shots before venting']],
          }[model];
    if (
      model === 'sickle' &&
      out[0] !== '5 rounds, 1.5 s reload, 78 rounds a minute, 100 damage, 34 m range, 100% recoil'
    )
      say.push('Wrong initial Rifled frame: ' + out[0]);
    if (
      model === 'equinox' &&
      out[0] !== '6 rounds, 1.8 s reload, 100 rounds a minute, 75 damage, 31 m range, 100% recoil'
    )
      say.push('Wrong initial High caliber frame: ' + out[0]);
    // The workbench debounces a burst of clicks into one loadout. Verify
    // every slot and its expected stat after the room applies the change.
    for (const choice of choices) {
      const batch = Array.isArray(choice[0]) ? choice : [choice];
      await p.evaluate((steps) => {
        for (const [k, i] of steps) {
          const button = document.querySelector('#fit-' + k).children[i];
          if (!button.offsetHeight || button.disabled) throw Error('Unavailable option ' + k + ' ' + i);
          button.click();
          if (WORKBENCH.fit[k] !== i) throw Error('Wrong option ' + k + ' ' + i);
        }
      }, batch);
      await p
        .waitForFunction(
          (steps) => {
            const { dataset } = document.getElementById('range');
            const { model, fit, variant } = WORKBENCH;
            const sight = ['rouge', 'solstice'].includes(model()) ? [0, 1, 1, 2][fit.sight] : fit.sight;
            const fields = document.getElementById('stats').textContent.split(', ');
            return (
              dataset.variant === String(variant()) &&
              dataset.sight === String(sight) &&
              steps.every(([k, i, w]) => fit[k] === i && (fields.includes(w) || fields.includes(w + ' reload')))
            );
          },
          batch,
          { timeout: 90000 },
        )
        .catch(async () => {
          throw Error(model + ' ' + JSON.stringify(batch) + '. Got ' + (await stats()) + ' ' + say.join(', '));
        });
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
      if (arm[0] < 116 || (model === 'm16' && arm[2] > arm[1] - 6)) say.push('THE ARM IS CUT OFF ' + arm);
      // The outgoing loadout owns a full set of hand and lighting canvases.
      if (dpr < 1 && (out.length - 1) % 3 === 0) await p.requestGC();
    }
    const box = await p.evaluate(() => {
      const r = document.getElementById('range').getBoundingClientRect();
      return [r.width | 0, r.height | 0, document.documentElement.scrollWidth > innerWidth];
    });
    console.log(n, 'fitted', out.at(-1));
    await p.locator('.sr-cover button').click();
    const weapon = await p.getAttribute('#range', 'data-weapon');
    if (weapon?.toLowerCase() !== (model === 'm16' ? 'sentry' : model))
      say.push('Wrong weapon in the range: ' + weapon);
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
    await p.waitForFunction((length) => heard.includes(length), shot, { timeout: 5000 }).catch(() => {});
    await p.keyboard.up('j');
    if (model === 'equinox') await p.waitForFunction(() => heard.includes(3840));
    const heard = await p.evaluate(() => heard);
    if (!heard.includes(shot)) say.push('ITS SHOT IS NOT HEARD, but ' + [...new Set(heard)]);
    out.push('gun drawn ' + there + '%, shot heard ' + heard.filter((l) => l === shot).length + ' times');
    // Down a sniper's scope, and only there, the world is out of focus round the glass.
    if (model === 'longwatch' || model === 'solstice') {
      const radius = () =>
          p.evaluate(() => {
            const range = document.getElementById('range');
            const mask = range.querySelector('.sr-blur');
            if (!mask || mask.hidden) return null;
            const css = getComputedStyle(mask);
            if (
              !css.backdropFilter.includes('blur(') ||
              !css.maskImage.includes('radial-gradient(') ||
              !mask.clientHeight
            )
              return 'missing blur';
            return range.dataset.scopeRadius;
          }),
        // A software renderer can take longer than the entire aim transition
        // to present one frame. Advance through the room's capped time steps.
        advance = (ms) =>
          p.evaluate(async (left) => {
            let last = await new Promise(requestAnimationFrame);
            while (left > 0) {
              const now = await new Promise(requestAnimationFrame);
              left -= Math.min(140, Math.max(0, now - last));
              last = now;
            }
          }, ms),
        aim = async () => {
          await p.keyboard.down('k');
          await advance(700);
          const s = await radius();
          await p.keyboard.up('k');
          await advance(420);
          return [s, await radius()];
        };
      // The last equipped slot is the Penumbra on Solstice, the prism on Longwatch.
      // Switching to slot zero puts Solstice on irons and Longwatch on its integral scope.
      const fitted = await aim();
      await p.evaluate(() => document.querySelector('#fit-sight').children[0].click());
      await p.waitForFunction(() => document.getElementById('range').dataset.sight === '0');
      const base = await aim();
      const [scoped, open] = model === 'solstice' ? [fitted, base] : [base, fitted];
      const want = model === 'solstice' ? '38' : '50';
      if (open.some((v) => v !== null) || scoped[0] !== want || scoped[1] !== null)
        say.push('THE BLUR IS WRONG: ' + JSON.stringify({ open, scoped }));
      out.push('scope radius ' + scoped[0] + ' px');
    }
    if (!touch) {
      // The game advances at most 140 ms per animation frame. Measure the
      // simulated duration even on a machine using a software WebGL renderer.
      const film = (duration) =>
        p.evaluate(async (ms) => {
          const o = [...document.querySelectorAll('#range canvas')][1],
            c = document.createElement('canvas');
          c.width = 192;
          c.height = 108;
          const x = c.getContext('2d', { willReadFrequently: true }),
            seen = new Set();
          let last = performance.now();
          while (ms > 0) {
            const now = await new Promise(requestAnimationFrame);
            ms -= Math.min(140, Math.max(0, now - last));
            last = now;
            x.clearRect(0, 0, 192, 108);
            x.imageSmoothingEnabled = false;
            x.drawImage(o, 0, 0, 192, 108);
            const d = x.getImageData(60, 20, 120, 80).data;
            let h = 0;
            for (let i = 0; i < d.length; i += 16) h = (h * 31 + d[i] + d[i + 3]) % 1e9;
            seen.add(h);
          }
          return seen.size;
        }, duration);
      await p.keyboard.down('j');
      await p.waitForTimeout(400);
      await p.keyboard.up('j');
      await p.waitForTimeout(500);
      // Cover the last exposure, including Warden's closing action, before testing the run.
      const reloadMs = await p.evaluate(() => WORKBENCH.reel().reduce((total, frame) => total + frame[3], 0));
      await p.keyboard.press('r');
      // Sickle and Equinox queue the recharge until their cooldown finishes.
      const queued = { equinox: 2400, sickle: 2000 }[model] ?? 1600;
      const r = await film(Math.max(queued, reloadMs + 200));
      if (r < 4) say.push('THE RELOAD SHOWS ' + r + ' PICTURES');
      await p.keyboard.down('Shift');
      await p.keyboard.down('w');
      const q = await film(700);
      await p.keyboard.up('w');
      await p.keyboard.up('Shift');
      if (q < 2) say.push('THE RUN SHOWS ' + q + ' PICTURES');
      out.push('reload ' + r + ' pictures, run ' + q);
    }
    await p.screenshot({ scale: 'css', path: __dirname + '/../out/play-' + n + '-cover.png' });
    if (say.length || box[2]) bad = 1;
    console.log(n, 'loaded before it was reached:', early, '| box', box.join(' '), '|', say.join(' ; ') || 'no errors');
    if (!touch) console.log(out.join('\n'));
    await c.close();
  }
  try {
    if (!cases.length) throw Error('No matching range check');
    // One active WebGL range at a time keeps the frame count meaningful.
    for (const entry of cases) await inspect(entry);
  } finally {
    await b.close();
    server.close();
  }
  process.exitCode = bad;
})();
