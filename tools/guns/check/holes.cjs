// holes.cjs : the ready picture of each fit, on both kinds of hand: no background seen through the hand (daylight
// inside a sight, which no part of the hand touches, is the gun's own), and the arm runs off the screen's edge. Every
// picture of the reload is whole at the screen's edge too: the gun and arm run off it, not stop above it.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  let bad = 0,
    n = 0;
  await Promise.all(
    (process.argv[2] ? [+process.argv[2]] : [0, 1, 2, 3])
      .flatMap((g) => [
        [g, 3],
        [g, 6],
      ])
      .map(async ([gun, skin]) => {
        const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
        p.on('pageerror', (e) => {
          bad = 1;
          console.log('ERR', e.message);
        });
        await p.addInitScript(
          (o) => {
            localStorage.rifle2 = JSON.stringify(o);
          },
          { v: 9, near: false, skin, ground: 1, fit: { gun } },
        );
        await p.goto('file://' + __dirname + '/../page/index.html');
        await p.waitForTimeout(400);
        const out = await p.evaluate(async () => {
          const W = WORKBENCH,
            H = 108,
            X = 192,
            L = [],
            press = (k, i) => document.querySelectorAll('#fit-' + k + ' button')[i].click(),
            solid = (d, x, y) => d[(y * X + x) * 4 + 3] > 0;
          const holes = (d, { hand, body }) => {
            const out = new Uint8Array(X * H),
              s = [];
            for (let x = 0; x < X; x++) s.push([x, 0], [x, H - 1]);
            for (let y = 0; y < H; y++) s.push([0, y], [X - 1, y]);
            while (s.length) {
              const [x, y] = s.pop();
              if (x < 0 || y < 0 || x >= X || y >= H || out[y * X + x] || solid(d, x, y)) continue;
              out[y * X + x] = 1;
              s.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
            }
            let n = 0;
            for (let y = 0; y < H; y++)
              for (let x = 0; x < 130; x++)
                if (!solid(d, x, y) && !out[y * X + x]) {
                  const q = [[x, y]];
                  let size = 0,
                    touch = 0;
                  out[y * X + x] = 1;
                  while (q.length) {
                    const [a, b] = q.pop();
                    size++;
                    for (const [u, v] of [
                      [a + 1, b],
                      [a - 1, b],
                      [a, b + 1],
                      [a, b - 1],
                    ]) {
                      const i = v * X + u;
                      if (solid(d, u, v)) {
                        if (hand.z[i] > 0 && (!body.z[i] || hand.z[i] < body.z[i])) touch++;
                      } else if (!out[i]) {
                        out[i] = 1;
                        q.push([u, v]);
                      }
                    }
                  }
                  if (touch) n += size;
                }
            return n;
          };
          for (const grip of [0, 1, 2])
            for (const sight of [0, 1, 2]) {
              press('grip', grip);
              press('sight', sight);
              const l = W.whole('ready'),
                d = l.image.data;
              let lo = 0,
                arm = 0;
              while (lo < X && !solid(d, lo, H - 1)) lo++;
              while (solid(d, lo + arm, H - 1)) arm++;
              L.push([`grip ${grip} sight ${sight}`, holes(d, l), arm < 8 ? 1 : 0]);
            }
          press('grip', 0);
          press('sight', 0);
          const all = await W.opened();
          const f = W.reel();
          f.forEach((c, i) => {
            const d = W.moved(all, c).image.data;
            let foot = 0;
            for (let x = 0; x < X; x++) foot += solid(d, x, H - 1);
            L.push(['move ' + i, 0, foot < 8 ? 1 : 0]);
          });
          return L;
        });
        for (const [w, h, g] of out) {
          n++;
          if (h || g) {
            bad = 1;
            console.log('gun', gun, 'skin', skin, w, '| seen through', h, '| open at the edge', g);
          }
        }
      }),
  );
  await b.close();
  console.log(n, 'pictures looked at,', bad ? 'SOME WRONG' : 'none with a hole');
  process.exitCode = bad;
})();
