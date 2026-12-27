// ordnance.cjs [gun ...] : draws the ordnance weapons for the mission, at the ready, braced or down the ladder, turning
// and reloading, in a hand of skin and one of steel, and writes them to out/ordnance/<gun>.json. A pixel is not a
// colour but what it is: its stuff and tone, how far along a gauge it lies, and how the muzzle's fire lights it, so
// that the mission can empty a glass, spend a round or heat a nozzle. ordnance.py packs them, for
// ../stargrim/derive_ordnance.py.
const { chromium } = require('playwright'),
  fs = require('fs');
const ROOT = __dirname,
  OUT = ROOT + '/out/ordnance';

// In the page.
async function draw(id) {
  const W = WORKBENCH,
    tones = document.querySelectorAll('#hands > *'),
    [COPY, SKIN] = [Object.keys(GUNS).indexOf(id), 11],
    { HOT, RUBBER, BRASS, GAUGE } = { HOT: 6, RUBBER: 4, BRASS: 8, GAUGE: 10 },
    clamp = (v) => Math.max(0, Math.min(1, v)),
    frames = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  Object.assign(W.fit, { gun: COPY, sight: 0, barrel: 0, grip: 0, mag: 0, frame: 0, colour: 0, design: 0 });
  // How far along its glass, its barrel or its ring of rounds a point of the gun's own axes lies. The Flamethrower has
  // two glasses: the lower half of a gauge is the one on its shoulder, and the upper the tank's.
  const STEP = Math.PI / 3,
    along = {
      gatling: () => 0,
      flamethrower: (k, [x, y, z]) =>
        k === GAUGE
          ? Math.hypot(x + 0.031, y - 0.0245) < 0.0075 && z < 0.16
            ? clamp((z - 0.01) / 0.14) * 0.49
            : 0.51 + clamp((z - 0.158) / 0.072) * 0.49
          : k === HOT
            ? (z - 0.47) / 0.12
            : k === RUBBER && z > 0.25 && Math.hypot(x, y) < 0.0225
              ? (z - 0.2) / 0.4
              : 0,
      lobber(k, [x, y, z], pull) {
        if (k === HOT) return (z - 0.6) / 0.036;
        const [u, v] = [x + 0.002, y + 0.04],
          l = Math.hypot(u, v);
        // Its two glasses: the drum's hub, which counts the rounds, and the sight's.
        if (k === GAUGE) return l < 0.03 ? 1 : 0;
        if (k !== BRASS || l < 0.0225 || l > 0.054 || Math.abs(z - 0.17) > 0.006) return 0;
        return (((Math.floor((Math.atan2(u, v) + pull * STEP) / STEP + 0.5) + 6) % 6) + 0.5) / 6;
      },
    }[id],
    // What the mission draws on: points of the gun, or of its load, by name.
    marks = {
      gatling: { dial: [-0.001, 0.0295, 0.0101] },
      flamethrower: { dial: [-0.0021, 0.052, 0.0555], pilot: [-0.031, 0.0245, 0.59], seat: [-0.016, -0.064, 0.28] },
      lobber: { glass: [0.006, 0.0379, 0.0881] },
    }[id],
    onLoad = id === 'lobber' ? { hub: [-0.002, -0.04, 0.1624] } : {},
    lip = { gatling: 0.0375, flamethrower: 0.0415, lobber: 0.0346 }[id],
    tip = GUNS[id].tips.Basic;
  // The kit's own compositor, given numbers for colours: a stuff and a tone in place of each.
  const compose = window.stack,
    code = Array.from({ length: 16 }, (_, k) => Array.from({ length: 16 }, (_, s) => [(k << 4) | s, 0, 0]));
  window.stack = (gun, hand, _skin, _coat, ...rest) =>
    compose(gun, hand, code[SKIN], { finish: code, shade: (k, s) => code[k][s] }, ...rest);
  const project = ({ R, T }, p) => {
    const [x, y, z] = R.map((r, i) => r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + T[i]);
    return [CX + (F * x) / z, CY - (F * y) / z, z];
  };
  const tenth = (v) => +v.toFixed(1);
  // One picture: its box and three bytes a pixel, all of them 255 where nothing is; and where its marks are.
  const picture = (l, load, seat, pull = 0) => {
    const w = 192,
      h = l.rows,
      { data } = l.image,
      fire = W.glow(l, 'fire').v,
      out = new Uint8Array(w * h * 3).fill(255);
    let [x0, y0, x1, y1] = [w, h, -1, -1];
    for (let i = 0; i < w * h; i++) {
      if (!data[4 * i + 3]) continue;
      const [x, y, red] = [i % w, (i / w) | 0, data[4 * i]],
        k = red >> 4,
        z = l.body.z[i];
      let gauge = 0;
      if (k !== SKIN && z) {
        const { R, T } = load && load.z[i] === z ? seat : l.at,
          e = [((x + 0.5 - CX) * z) / F - T[0], ((CY - y - 0.5) * z) / F - T[1], z - T[2]];
        gauge = along(
          k,
          [0, 1, 2].map((j) => R[0][j] * e[0] + R[1][j] * e[1] + R[2][j] * e[2]),
          pull,
        );
      }
      // A gauge of nothing is not the foot of one.
      const lies = gauge ? 1 + Math.round(clamp(gauge) * 254) : 0;
      out.set([red, lies, Math.round(Math.min(1, fire[i] * 3.4) * 15)], 3 * i);
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
    }
    const box = [x0, y0, x1 - x0 + 1, y1 - y0 + 1],
      cut = new Uint8Array(box[2] * box[3] * 3);
    for (let y = 0; y < box[3]; y++)
      cut.set(out.subarray(3 * ((y0 + y) * w + x0), 3 * ((y0 + y) * w + x1 + 1)), 3 * y * box[2]);
    let text = '';
    for (let i = 0; i < cut.length; i += 8192) text += String.fromCharCode(...cut.subarray(i, i + 8192));
    const at = (all, stood) =>
        Object.fromEntries(Object.entries(all).map(([n, p]) => [n, project(stood, p).slice(0, 2).map(tenth)])),
      // Down the ladder a shot comes up from behind its block.
      down = id === 'lobber' && !l.at.T[0],
      [mx, my, deep] = down ? [96, 86, 1.12] : project(l.at, [0, 0, tip]);
    return {
      box,
      px: btoa(text),
      port: {
        mouth: [tenth(mx), tenth(my)],
        deep: +deep.toFixed(3),
        rim: down ? 8 : +((F * lip) / deep).toFixed(2),
        roll: +Math.atan2(l.at.R[1][0], l.at.R[0][0]).toFixed(3),
        ...at(marks, l.at),
        ...(seat ? at(onLoad, seat) : {}),
      },
    };
  };
  const made = {};
  let ms, full;
  for (const [hand, tone] of [
    ['skin', 2],
    ['steel', 6],
  ]) {
    tones[tone].click();
    await frames();
    const all = await W.opened(),
      pulled = GUNS[id].moving?.pulled || PULLED,
      part = KIT.mag[0].part,
      into = (made[hand] = {}),
      film = (cell, pull) => {
        const [pose, mag] = cell;
        return picture(
          W.moved(all, cell),
          mag && all.part(part, pose + '-' + mag),
          mag && carried(all.stands[pose], pulled[mag]),
          pull,
        );
      };
    const seated = (l) => picture(l, null, carried(l.at, PULLED.in));
    // The clear run between the ladder's posts, half-way up it.
    const between = (l) => {
      const clear = (step) => {
        let x = 96;
        while (!l.image.data[4 * (62 * 192 + x) + 3]) x += step;
        return x - step;
      };
      return [clear(-1), clear(1)];
    };
    into.ready = seated(W.whole('ready'));
    into.aim = id === 'lobber' ? seated(W.whole('aim')) : film(['brace0', 'in', 'own']);
    if (id === 'lobber') into.aim.port.ladder = between(W.whole('aim'));
    for (const [name, n] of {
      gatling: [
        ['spin', 4],
        ['brace', 4],
      ],
      lobber: [['turn', 6]],
    }[id] || [])
      for (let i = 1; i < n; i++) into[name + i] = film([name + i, 'in', 'own'], i / n);
    const reel = W.reel();
    ms = reel.map((c) => +c[3].toFixed(2));
    // The first picture with the new load in it.
    full = reel.findLastIndex((c) => !c[1]) + 1;
    reel.forEach((c, i) => (into['load' + i] = film([...c])));
  }
  window.stack = compose;
  const hex = (c) => c.map((v) => v.toString(16).padStart(2, '0')).join('');
  return {
    ...{ id, ms, full, made },
    ramp: skinned(0, 0, 'Ordnance').finish.map((r) => r.map(hex).join(' ')),
    hands: SKINS.map((r) => r.match(/.{6}/g).join(' ')),
  };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const names = process.argv.slice(2);
  await Promise.all(
    (names.length ? names : ['gatling', 'flamethrower', 'lobber']).map(async (id) => {
      const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
      page.on('pageerror', (e) => {
        console.error(e.stack);
        process.exitCode = 1;
      });
      await page.goto('file://' + ROOT + '/page/index.html', { waitUntil: 'commit' });
      await page.waitForFunction(() => window.WORKBENCH, null, { timeout: 60000 });
      const drawn = await page.evaluate(draw, id);
      fs.writeFileSync(OUT + '/' + id + '.json', JSON.stringify(drawn));
      console.log(id, Object.keys(drawn.made.skin).length, 'pictures a hand,', drawn.ms.length, 'of the reload');
    }),
  );
  await browser.close();
})();
