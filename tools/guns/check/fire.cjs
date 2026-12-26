// fire.cjs : a shot's own rules, for every gun, barrel and sight. Nothing of it lies on the crosshair; a silencer and
// reduced motion show no flame; aimed, brass and the port's fire keep past the sight, never in its glass; no two
// shots are alike; and the page's button leaves the pictures as they were.
const { chromium } = require('playwright'),
  serve = require('../serve.cjs'),
  cues = require('node:fs').existsSync(require('node:path').join(__dirname, '../page/range/art/cues.bin'));
(async () => {
  const { address, server } = await serve(require('path').join(__dirname, '../page')),
    b = await chromium.launch({
      executablePath: process.env.CHROMIUM || undefined,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
  let bad = 0;
  const models = [
    'm16',
    'test',
    'barrage',
    'longwatch',
    'breacher',
    'marshal',
    'furrow',
    'thresher',
    'solstice',
    'sickle',
    'equinox',
  ];
  for (const g of models) {
    if (process.argv.length > 2 && !process.argv.slice(2).includes(g)) continue;
    const c = await b.newContext({ viewport: { width: 1000, height: 800 } }),
      p = await c.newPage();
    p.on('pageerror', (e) => {
      bad = 1;
      console.log('ERR', e.stack.slice(0, 300));
    });
    await p.addInitScript((g) => (localStorage.rifle2 = JSON.stringify({ v: 9, model: g })), g);
    await p.goto(address + 'index.html');
    await p.waitForFunction((id) => window.WORKBENCH?.model() === id, g);
    const r = await p.evaluate(() => {
      const { fired, fit } = WORKBENCH,
        initial = { ...fit },
        say = [],
        S = shoot.SIDE,
        W = 192 + 2 * S,
        pistol = WORKBENCH.model() === 'marshal' || WORKBENCH.model() === 'equinox';
      let n = 0,
        ms = 0,
        most = 0;
      const flame = (d, i) =>
        WORKBENCH.foundry() === 'Saturnian'
          ? d[i + 3] > 200 && d[i + 1] > 190 && d[i + 1] - d[i] > 75 && d[i + 1] > d[i + 2]
          : d[i + 3] > 200 && d[i] > 200 && d[i] - d[i + 2] > 120 && d[i + 1] < 130;
      for (fit.barrel = 0; fit.barrel < 3; fit.barrel++)
        for (fit.sight = 0; fit.sight < (pistol ? 1 : WORKBENCH.model() === 'solstice' ? 4 : 3); fit.sight++)
          for (const aim of [0, 1]) {
            const v = fired(aim),
              wrist = pistol && WORKBENCH.recoilProfile(),
              name = [KIT.barrel[fit.barrel].name, KIT.sight[fit.sight].name, aim ? 'aimed' : 'ready'].join(', '),
              seen = new Set();
            for (const calm of [v.calm, true])
              for (let seed = 0; seed < 9; seed++)
                for (const age of [0.004, 0.02, 0.04, 0.06, 0.09, 0.14, 0.25, 0.5]) {
                  const shots = [4, 3, 2, 1, 0].map((i) => ({ age: age + i * 0.1, seed: seed * 7 + 4 - i })),
                    t = performance.now(),
                    pose = wrist && seed % 2 ? jolt(age * 1000, 1, wrist) : null,
                    kick = pose ? (aim ? pose.drop : pose.kick) : [0, 0],
                    d = shoot(shots, { ...v, calm, kick }).data,
                    took = performance.now() - t;
                  n++;
                  ms += took;
                  most = Math.max(most, took);
                  let burns = 0,
                    mark = 0,
                    inside = 0;
                  for (let y = 0; y < 108; y++)
                    for (let x = 0; x < 192; x++) {
                      const i = (y * W + x + S) * 4;
                      if (!d[i + 3]) continue;
                      if (flame(d, i)) burns++;
                      if (Math.hypot(x + 0.5 - 96, y + 0.5 - (aim ? WORKBENCH.mark : CY)) < 3) mark++;
                      if (aim && x <= v.rim[y] && d[i] === 207 && d[i + 1] === 151 && d[i + 2] === 67) inside++;
                    }
                  if (mark) say.push(name + ': ' + mark + ' on the crosshair at ' + age);
                  if (burns && (calm || fit.barrel === 1))
                    say.push(name + ': a flame at ' + age + (calm ? ' with reduced motion' : ' from a silencer'));
                  if (inside) say.push(name + ': brass in the glass at ' + age);
                  if (!calm && age === 0.004) {
                    seen.add(d.reduce((hash, byte) => Math.imul(hash ^ byte, 16777619), 2166136261));
                    if (!burns && fit.barrel !== 1 && !aim) say.push(name + ': no flame');
                  }
                }
            if (fit.barrel !== 1 && seen.size < 4) say.push(name + ': its shots look alike');
          }
      Object.assign(fit, initial);
      return { say: [...new Set(say)].slice(0, 12), n, ms: (ms / n).toFixed(2), most: most.toFixed(1) };
    });
    await p.reload();
    await p.waitForFunction((id) => window.WORKBENCH?.model() === id, g);
    await p.evaluate(async (cues) => {
      await new Promise(requestAnimationFrame);
      // A cold handgun can take longer to draw than the kick itself.
      // Observe every frame from the first sound until both pictures reset.
      const look = () => ['ready', 'aim'].map((n) => document.getElementById(n).toDataURL()).join(),
        was = look(),
        play = AudioBufferSourceNode.prototype.start;
      let heard = !cues || WORKBENCH.model() === 'test',
        moved = false;
      AudioBufferSourceNode.prototype.start = function (...args) {
        play.apply(this, args);
        heard = true;
      };
      window.shotCheck = new Promise((done) => {
        const timer = setTimeout(() => {
          done(!heard ? 'no shot heard' : moved ? 'the pictures do not come back' : 'the button fires nothing');
        }, 15000);
        requestAnimationFrame(function watch() {
          if (heard && look() !== was) moved = true;
          else if (moved) {
            clearTimeout(timer);
            return done();
          }
          requestAnimationFrame(watch);
        });
      });
    }, cues);
    await p.click('#fire');
    const issue = await p.evaluate(() => window.shotCheck);
    if (issue) r.say.push(issue);
    if (r.say.length) bad = 1;
    console.log(g, r.n, 'pictures,', r.ms, 'ms each, most', r.most, '|', r.say.join(' ; ') || 'every rule holds');
    await c.close();
  }
  await b.close();
  server.close();
  process.exitCode = bad;
})();
