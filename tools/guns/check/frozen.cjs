// frozen.cjs [keep] : every ready, aimed and inventory picture of the M16 and of Barrage against the ones kept in
// frozen.json. A change nobody asked for shows here; `keep` writes them anew, once the owner has said yes to a
// change. PAGE=folder looks at another copy of the page. A design that moves stands at its first step, as for a
// player who asks for less motion.
const { chromium } = require('playwright'),
  fs = require('fs'),
  K = __dirname + '/frozen.json';
(async () => {
  const b = await chromium.launch({
      executablePath: process.env.CHROMIUM || undefined,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    }),
    now = {};
  await Promise.all(
    [3, 6].map(async (skin) => {
      const p = await b.newPage({ reducedMotion: 'reduce' });
      p.on('pageerror', (e) => {
        console.log('ERR', e.message);
        process.exitCode = 1;
      });
      await p.addInitScript((s) => (localStorage.rifle2 = JSON.stringify({ v: 9, skin: s, near: false })), skin);
      await p.goto('file://' + __dirname + '/../' + (process.env.PAGE || 'page') + '/index.html');
      await p.waitForTimeout(400);
      // Keep the approved painted icons under test alongside the first-person
      // frames. The live, model-derived replacements are checked by model-inventory.
      for (const id of ['m16', 'barrage']) await p.addScriptTag({ path: __dirname + '/../guns/' + id + '/icon.js' });
      Object.assign(
        now,
        await p.evaluate((skin) => {
          const O = {},
            click = (k, i) => document.querySelectorAll('#fit-' + k + ' button')[i].click(),
            sum = (d) => {
              let a = 5381,
                b = 52711;
              for (let i = 0; i < d.length; i++) {
                a = ((a * 33) ^ d[i]) >>> 0;
                b = (b * 31 + d[i]) >>> 0;
              }
              return a.toString(36) + b.toString(36);
            },
            S = {
              sight: 3,
              barrel: 3,
              grip: 3,
              mag: 3,
              colour: document.querySelectorAll('#fit-colour button').length,
              design: document.querySelectorAll('#fit-design button').length,
            },
            rest = { sight: 0, barrel: 0, grip: 0, mag: 0, colour: 0, design: 0 };
          const L = [rest];
          for (const k in S) for (let i = 1; i < S[k]; i++) L.push({ ...rest, [k]: i });
          L.push(
            { ...rest, sight: 1, barrel: 1 },
            { ...rest, sight: 1, barrel: 2 },
            { ...rest, sight: 2, barrel: 1, grip: 1, mag: 1 },
            { ...rest, sight: 1, colour: 4 },
            { ...rest, sight: 2, colour: 2, design: 1 },
          );
          for (const [g, of] of [
            [0, ''],
            [2, 'Barrage '],
          ]) {
            click('gun', g);
            for (const f of L) {
              for (const k in f) click(k, f[k]);
              const n =
                Object.entries(f)
                  .filter((q) => q[1])
                  .map((q) => q.join(' '))
                  .join(', ') || 'plain';
              O[of + skin + ' ready ' + n] = sum(WORKBENCH.whole('ready').image.data);
              if (skin === 3) {
                O[of + 'aim ' + n] = sum(WORKBENCH.whole('aim').image.data);
                for (const small of [0, 1])
                  O[of + (small ? 'small icon ' : 'icon ') + n] = sum(
                    drawIcon(skinned(f.colour, f.design), f, g ? GUNS.barrage : GUNS.m16, 0, small),
                  );
              }
            }
          }
          return O;
        }, skin),
      );
    }),
  );
  await b.close();
  if (process.argv[2] === 'keep') {
    fs.writeFileSync(K, JSON.stringify(now, null, 1));
    return console.log(Object.keys(now).length, 'pictures kept');
  }
  const was = JSON.parse(fs.readFileSync(K)),
    off = Object.keys({ ...was, ...now }).filter((k) => was[k] !== now[k]);
  console.log(
    Object.keys(now).length,
    'pictures of the M16 and Barrage,',
    off.length,
    'not as approved',
    off.join(' | '),
  );
  if (off.length) process.exitCode = 1;
})();
