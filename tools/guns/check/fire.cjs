// fire.cjs : a shot's own rules, for every gun, barrel and sight. Nothing of it lies on the crosshair; a silencer and
// reduced motion show no flame; aimed, brass and the port's fire keep past the sight, never in its glass; no two
// shots are alike; and the page's button leaves the pictures as they were.
const { chromium } = require('playwright'),
  { existsSync, readdirSync } = require('node:fs'),
  path = require('node:path'),
  serve = require('../serve.cjs'),
  cues = existsSync(path.join(__dirname, '../page/range/art/cues.bin'));
(async () => {
  const { address, server } = await serve(path.join(__dirname, '../page')),
    b = await chromium.launch({
      executablePath: process.env.CHROMIUM || undefined,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
  let bad = 0;
  // Every gun but the ordnance weapons, whose shot is not on this page, and both frames of one that burns another way
  // on each. Saturnian's are in saturnian-fire.cjs.
  const heavy = ['gatling', 'flamethrower', 'lobber'];
  const both = ['firmament', 'oracle', 'warden', 'undertow', 'insurgent', 'carmine'];
  const cases = readdirSync(path.join(__dirname, '../guns'))
    .filter((name) => !heavy.includes(name))
    .flatMap((name) =>
      both.includes(name)
        ? [
            [name, 0],
            [name, 1],
          ]
        : [[name]],
    );
  for (const [g, frame] of cases) {
    if (process.argv.length > 2 && !process.argv.slice(2).includes(g)) continue;
    const c = await b.newContext({ viewport: { width: 1000, height: 800 } }),
      p = await c.newPage();
    p.on('pageerror', (e) => {
      bad = 1;
      console.log('ERR', e.stack.slice(0, 300));
    });
    await p.addInitScript(
      ([model, frame]) => {
        // The firing range has its own coverage in play.cjs. Keep its
        // independent renderer out of the frame and compositing checks.
        window.IntersectionObserver = class {
          observe() {}
        };
        localStorage.rifle2 = JSON.stringify({ v: 10, model, fit: { frame } });
      },
      [g, frame],
    );
    await p.goto(address + 'index.html');
    await p.waitForFunction((id) => window.WORKBENCH?.model() === id, g);
    const [model, rapid, concussion, tempered, quickdraw] = await p.evaluate(() => {
      const v = WORKBENCH.fired(0);
      return [WORKBENCH.model(), v.aggressive, v.concussion, v.tempered, v.quickdraw];
    });
    if (
      model !== g ||
      (g === 'firmament' && rapid !== !!frame) ||
      (['warden', 'insurgent'].includes(g) && concussion !== !!frame) ||
      (g === 'oracle' && tempered !== !!frame) ||
      (['undertow', 'carmine'].includes(g) && quickdraw !== !!frame)
    )
      throw new Error('Wrong firing profile for ' + g);
    const r = await p.evaluate(() => {
      const { fired, fit } = WORKBENCH,
        initial = { ...fit },
        say = [],
        id = WORKBENCH.model(),
        { pistol } = GUNS[id],
        sights = KIT.sight.filter((_, i) => WORKBENCH.legal('sight', i)).length,
        step = ['firmament', 'oracle', 'warden', 'undertow'].includes(id)
          ? 60 / ARMORY.types[WORKBENCH.variant()].rpm
          : 0.1,
        S = shoot.SIDE,
        W = 192 + 2 * S;
      let n = 0,
        ms = 0,
        most = 0;
      // At peak upward travel the receiver must still cross the bottom
      // of the actual 192 × 108 canvas, with irons or any glass sight.
      if (WORKBENCH.foundry() === 'Jovian') {
        if (
          id === 'undertow' &&
          (WORKBENCH.mark !== 62 || WORKBENCH.sill() !== 72 || !WORKBENCH.glow(WORKBENCH.whole('ready'), 'fire').blue)
        )
          say.push('lost hologram, bore or blue muzzle lighting');
        for (fit.sight = 0; fit.sight < sights; fit.sight++) {
          const canvases = [document.createElement('canvas'), document.createElement('canvas')];
          const volley = WORKBENCH.prepareShot(417, canvases, false);
          if (['warden', 'oracle', 'undertow'].includes(id) && volley.count !== 1) say.push('expected a single shot');
          volley.draw(id === 'oracle' ? 0.065 : 0.055);
          const row = canvases[1].getContext('2d').getImageData(0, 107, 192, 1).data;
          if (!row.some((v, i) => i % 4 === 3 && v === 255)) say.push('ADS cut off below ' + KIT.sight[fit.sight].name);
        }
      }
      const flame = (d, i) =>
        id === 'oracle' || id === 'undertow'
          ? d[i + 3] === 255 && d[i] === 74 && d[i + 1] === 168 && d[i + 2] === 255
          : WORKBENCH.foundry() === 'Saturnian'
            ? d[i + 3] > 200 && d[i + 1] > 190 && d[i + 1] - d[i] > 75 && d[i + 1] > d[i + 2]
            : d[i + 3] > 200 && d[i] > 200 && d[i] - d[i + 2] > 120 && d[i + 1] < 130;
      for (fit.barrel = 0; fit.barrel < 3; fit.barrel++)
        for (fit.sight = 0; fit.sight < sights; fit.sight++)
          for (const aim of [0, 1]) {
            const v = fired(aim),
              profile = WORKBENCH.recoilProfile(),
              name = [KIT.barrel[fit.barrel].name, KIT.sight[fit.sight].name, aim ? 'aimed' : 'ready'].join(', '),
              seen = new Set();
            for (const calm of [v.calm, true])
              for (let seed = 0; seed < 9; seed++)
                for (const age of [0.004, 0.02, 0.04, 0.06, 0.09, 0.14, 0.25, 0.5]) {
                  const shots = [4, 3, 2, 1, 0].map((i) => ({ age: age + i * step, seed: seed * 7 + 4 - i })),
                    t = performance.now(),
                    pose =
                      (v.kind === 'Jovian' || v.kind === 'Crimson' || pistol) && seed % 2
                        ? jolt(id === 'equinox' ? age * 1000 : pressureTime(age), 1, profile)
                        : null,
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
      // A local pack may hold the sounds of some guns only.
      let heard = !cues || !(await window.armoryCue?.(WORKBENCH.variant(), 'fire', WORKBENCH.model())),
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
    const name = frame === undefined ? g : g + ' ' + frame;
    console.log(name, r.n, 'pictures,', r.ms, 'ms each, most', r.most, '|', r.say.join(' ; ') || 'every rule holds');
    await c.close();
  }
  await b.close();
  server.close();
  process.exitCode = bad;
})();
