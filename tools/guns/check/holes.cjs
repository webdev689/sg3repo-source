// holes.cjs : the ready picture of each fit, on both kinds of hand: no background seen through the hand (daylight
// inside a sight, which no part of the hand touches, is the gun's own), and the arm runs off the screen's edge. Every
// picture of the reload is whole at the screen's edge too: the gun and arm run off it, not stop above it.
const { chromium } = require('playwright');

// Load one workbench per material and use its actual registration order. In particular the hidden test gun must be
// selected
// after startup, because the workbench restores the M16 for a saved test gun.
async function inspect(dir, index, inspectGun) {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const failures = [];
  let count = 0;
  try {
    // The hand shader keeps a full set of poses in memory. Release each
    // material before opening the next to keep software renderers within budget.
    for (const skin of [3, 6]) {
      const p = await b.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
      p.on('pageerror', (e) => failures.push('skin ' + skin + ' ' + e.message));
      await p.addInitScript((skin) => {
        window.IntersectionObserver = class {
          observe() {}
        };
        localStorage.rifle2 = JSON.stringify({ v: 9, near: false, skin, ground: 1, fit: { gun: 0 } });
      }, skin);
      await p.goto('file://' + dir + '/index.html');
      const names = await p.evaluate(() => Object.keys(GUNS));
      if (index === undefined) {
        for (const id of [
          'm16',
          'test',
          'barrage',
          'longwatch',
          'breacher',
          'marshal',
          'claret',
          'sanguine',
          'rouge',
          'insurgent',
          'carmine',
          'horizon',
          'firmament',
          'warden',
          'oracle',
          'undertow',
          'furrow',
          'thresher',
          'solstice',
          'sickle',
          'equinox',
          'gatling',
          'flamethrower',
          'lobber',
        ])
          if (!names.includes(id)) throw new Error('Missing gun ' + id);
      }
      for (const gun of index === undefined ? names.keys() : [Number(index)]) {
        const name = names[gun];
        if (!name) throw new Error('No gun ' + gun);
        await p.evaluate(
          ({ gun, name, skin }) => {
            const W = WORKBENCH;
            W.$('fit-gun').children[gun].click();
            if (W.model() !== name || W.hand() !== skin) throw new Error('Wrong gun or hand: ' + name);
          },
          { gun, name, skin },
        );
        const result = await p.evaluate(inspectGun);
        if (!result.length) throw new Error('No pictures of ' + name);
        count += result.length;
        for (const [frame, messages] of result)
          for (const message of messages) failures.push(name + ' skin ' + skin + ' ' + frame + ' ' + message);
      }
      await p.close();
    }
  } finally {
    await b.close();
  }
  failures.slice(0, 40).forEach((line) => console.log(line));
  console.log(count, 'pictures,', failures.length, 'problems');
  if (failures.length || !count) process.exitCode = 1;
}

module.exports = { inspect };

if (require.main === module)
  inspect(__dirname + '/../page', process.argv[2], async () => {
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

    for (const grip of KIT.grip.keys())
      for (const sight of KIT.sight.keys()) {
        if (!W.legal('grip', grip) || !W.legal('sight', sight)) continue;
        press('grip', grip);
        press('sight', sight);
        const l = W.whole('ready'),
          d = l.image.data;
        let lo = 0,
          arm = 0;
        while (lo < X && !solid(d, lo, H - 1)) lo++;
        while (solid(d, lo + arm, H - 1)) arm++;
        const say = [],
          seen = holes(d, l);
        if (seen) say.push('seen through ' + seen);
        if (arm < 8) say.push('open at the edge');
        L.push([`grip ${grip} sight ${sight}`, say]);
      }
    press('grip', 0);
    press('sight', 0);
    const all = await W.opened();
    for (const frame of [0, 1]) {
      press('frame', frame);
      W.reel().forEach((c, i) => {
        const d = W.moved(all, c).image.data;
        let foot = 0;
        for (let x = 0; x < X; x++) foot += solid(d, x, H - 1);
        L.push([`frame ${frame} move ${i}`, foot < 8 ? ['open at the edge'] : []]);
      });
    }
    return L;
  });
