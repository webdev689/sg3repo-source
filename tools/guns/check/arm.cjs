// arm.cjs [pagedir] [gun] : in the ready view and every picture of the reload, with each magazine and hold, in skin
// and in steel, an arm goes on off the bottom of the picture. None ends in sight, none runs into a side, where a wide
// screen would show it cut. Another magazine or hold is looked at only in the pictures it changes
const { chromium } = require('playwright'),
  fs = require('fs'),
  dir = fs.realpathSync(process.argv[2] || __dirname + '/../page');
(async () => {
  const b = await chromium.launch({
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    }),
    jobs = [],
    bad = [];
  let seen = 0;
  for (const skin of [3, 6])
    for (const gun of process.argv[3] ? [+process.argv[3]] : [0, 1, 2, 3])
      for (const [mag, grip] of [
        [0, 0],
        [1, 0],
        [2, 0],
        [0, 1],
      ])
        jobs.push({ skin, fit: { gun, mag, grip } });
  const run = async () => {
    for (let j; (j = jobs.shift());) {
      const c = await b.newContext({ reducedMotion: 'reduce' }),
        p = await c.newPage();
      p.on('pageerror', (e) => bad.push(JSON.stringify(j) + ' ' + e.message));
      await p.addInitScript((j) => (localStorage.rifle2 = JSON.stringify({ v: 9, near: false, ...j })), j);
      await p.goto('file://' + dir + '/index.html');
      await p.waitForTimeout(300);
      const r = await p.evaluate(async ({ mag, grip }) => {
        const W = WORKBENCH,
          S = await W.opened(),
          o = [],
          w = 192,
          new_ = mag ? /mag|push|away/ : grip ? /own|back|away/ : /./;
        for (const [n, c] of [['ready'], ...W.reel().map((c, i) => [i, c])]) {
          if (c ? !new_.test(JSON.stringify(c[2] ?? 'none')) : mag) continue;
          const l = c ? W.moved(S, c) : W.whole('ready'),
            { hand, body, rows } = l,
            N = w * rows,
            done = new Uint8Array(N),
            say = [];
          if (!hand) {
            o.push([n, say]);
            continue;
          }
          const shows = (i) => hand.z[i] > 0 && (!body.z[i] || hand.z[i] < body.z[i]);
          let side = 0;
          for (let y = 0; y < rows; y++) side += shows(y * w) + shows(y * w + w - 1);
          if (side) say.push('runs into the side, ' + side + ' pixels');
          for (let i = 0; i < N; i++)
            if (hand.z[i] > 0 && !done[i]) {
              const h = [i];
              done[i] = 1;
              let foot = 0;
              for (let k = 0; k < h.length; k++) {
                const j = h[k],
                  x = j % w;
                foot += j >= N - w;
                for (const q of [x ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w])
                  if (q >= 0 && q < N && hand.z[q] > 0 && !done[q]) {
                    done[q] = 1;
                    h.push(q);
                  }
              }
              if (h.length > 150 && foot < 8) say.push('ends in sight at row ' + Math.floor(Math.max(...h) / w));
            }
          o.push([n, say]);
        }
        return o;
      }, j.fit);
      seen += r.length;
      for (const [n, s] of r)
        for (const t of s)
          bad.push(`gun ${j.fit.gun} mag ${j.fit.mag} grip ${j.fit.grip} skin ${j.skin} picture ${n}: ${t}`);
      await c.close();
    }
  };
  await Promise.all([1, 2, 3, 4].map(run));
  await b.close();
  bad.slice(0, 40).forEach((l) => console.log(l));
  console.log(seen, 'pictures,', bad.length, 'with an arm cut off');
  process.exitCode = bad.length || !seen ? 1 : 0;
})();
