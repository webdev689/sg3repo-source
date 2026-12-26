// laser.cjs : on every gun, the laser runs along the gun's own side, its line to the crosshair within 6 degrees of
// the bore's; and its beam leaves the lens on that line, only fades as it goes, and is gone before three quarters of
// the way.
const { chromium } = require('playwright'),
  serve = require('../serve.cjs');
(async () => {
  const guns = [
    'm16',
    'test',
    'barrage',
    'longwatch',
    'breacher',
    'claret',
    'sanguine',
    'rouge',
    'insurgent',
    'horizon',
    'firmament',
    'warden',
    'oracle',
    'furrow',
    'thresher',
    'solstice',
    'sickle',
  ].filter((id) => !process.argv[2] || process.argv.slice(2).includes(id));
  if (!guns.length) throw Error('No matching laser check');
  const { address, server } = await serve(require('path').join(__dirname, '../page')),
    b = await chromium.launch({
      executablePath: process.env.CHROMIUM || undefined,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
  let bad = 0;
  for (const g of guns) {
    const c = await b.newContext(),
      p = await c.newPage();
    p.on('pageerror', (e) => {
      bad = 1;
      console.log('ERR', e.stack.slice(0, 300));
    });
    await p.addInitScript((g) => (localStorage.rifle2 = JSON.stringify({ v: 9, model: g, fit: { grip: 2 } })), g);
    await p.goto(address + 'index.html');
    await p.waitForTimeout(500);
    const r = await p.evaluate(() => {
      const l = WORKBENCH.whole('ready'),
        f = WORKBENCH.fired(0),
        say = [],
        on = (q) => {
          const e = l.at.R.map((r, i) => V.dot(r, q) + l.at.T[i]);
          return [CX + (F * e[0]) / e[2], CY - (F * e[1]) / e[2]];
        },
        lean = (q) => {
          const [x, y] = on(q);
          return (Math.atan2(x - CX, y - CY) * 180) / Math.PI;
        },
        off = lean(l.lens) - lean([0, 0, f.tip]),
        [lx, ly] = on(l.lens),
        L = Math.hypot(CX - lx, CY - ly),
        u = [(CX - lx) / L, (CY - ly) / L];
      if (Math.abs(off) > 6) say.push('leans ' + off.toFixed(1) + ' degrees off the bore');
      let end = 0;
      for (let n = 0; n < 30; n++) {
        const s = ray({ ...l, body: { z: [] }, hand: null }, n).data,
          sum = [];
        for (let i = 0; i < 192 * l.rows; i++) {
          const a = s[i * 4 + 3];
          if (!a) continue;
          const x = (i % 192) + 0.5 - lx,
            y = ((i / 192) | 0) + 0.5 - ly,
            t = x * u[0] + y * u[1],
            w = Math.abs(x * u[1] - y * u[0]);
          if (w > 3) say.push('light ' + w.toFixed(1) + ' off its line');
          if (t < -3) say.push('light behind the lens');
          end = Math.max(end, t / L);
          const k = Math.max(0, Math.floor(t / 3));
          sum[k] = (sum[k] || 0) + a;
        }
        if (!(sum[0] > 300)) say.push('no light at the lens');
        for (let k = 1; k < sum.length; k++) if (sum[k] > sum[k - 1]) say.push('brighter as it goes');
      }
      if (end > 0.75) say.push('reaches ' + Math.round(end * 100) + '% of the way');
      return { off: off.toFixed(1), end: Math.round(end * 100), say: [...new Set(say)].slice(0, 5) };
    });
    if (r.say.length) bad = 1;
    console.log(
      g,
      'laser',
      r.off,
      'degrees off the bore, its beam',
      r.end + '% of the way |',
      r.say.join(' ; ') || 'every rule holds',
    );
    await c.close();
  }
  await b.close();
  server.close();
  process.exitCode = bad;
})();
