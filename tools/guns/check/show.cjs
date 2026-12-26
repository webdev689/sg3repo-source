// show.cjs gun ['{"sight":1,"grip":0,"mag":2}'] : what the eye judges, as two pictures in out/show/. `looks` has the
// gun with each sight, grip and magazine in turn, at the ready and aimed, and its inventory picture; `reload` has every
// picture of its reload, in order, with the parts named.
const { chromium } = require('playwright'),
  fs = require('fs'),
  path = require('path'),
  OUT = path.join(__dirname, '../out/show'),
  PAGE = 'file://' + path.join(__dirname, '../page/index.html');
const [name = 'm16', parts = '{}'] = process.argv.slice(2),
  chosen = { sight: 0, grip: 0, mag: 0, ...JSON.parse(parts) };

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  // The page with these parts on the gun, and what `take` brings back from it.
  const visit = async (fit, take) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' }),
      page = await context.newPage();
    page.on('pageerror', (e) => console.log('ERR', e.message));
    await page.goto(PAGE);
    const gun = await page.evaluate((n) => Object.keys(GUNS).indexOf(n), name);
    if (gun < 0) throw Error(name + ' is not built: node build.cjs ' + name);
    await page.evaluate((o) => (localStorage.rifle2 = JSON.stringify(o)), { v: 9, near: false, fit: { gun, ...fit } });
    await page.reload();
    await page.waitForTimeout(400);
    const got = await page.evaluate(take);
    await context.close();
    return got;
  };
  const sheet = async (file, pictures, wide) => {
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
    await page.setContent(
      `<body style="margin:0;background:#15131d;color:#fff;font:14px sans-serif;display:grid;gap:4px;grid-template-columns:repeat(${wide},1fr)">` +
        pictures
          .map(([label, url]) => `<div>${label}<img src="${url}" style="image-rendering:pixelated;width:100%"></div>`)
          .join('') +
        '<style>img{display:block;background:#4a5058}</style>',
    );
    await page.screenshot({ path: path.join(OUT, `${name}-${file}.png`), fullPage: true });
    console.log(`out/show/${name}-${file}.png`, pictures.length, 'pictures');
  };
  fs.mkdirSync(OUT, { recursive: true });

  const looks = Object.entries(
    await visit(chosen, () =>
      Object.fromEntries(
        ['sight', 'barrel', 'grip', 'mag', 'frame'].map((slot) => [
          slot,
          Array.from(WORKBENCH.$('fit-' + slot).children, (_, i) => i).filter((i) => WORKBENCH.legal(slot, i)),
        ]),
      ),
    ),
  ).flatMap(([slot, picks]) => picks.map((pick) => ({ slot, pick })));
  const reload = await visit(chosen, async () => {
    const all = await WORKBENCH.opened(),
      canvas = document.createElement('canvas');
    return WORKBENCH.reel().map((stand, i) => {
      const { image } = WORKBENCH.moved(all, stand);
      Object.assign(canvas, { width: image.width, height: image.height });
      canvas.getContext('2d').putImageData(image, 0, 0);
      return [`${i} ${stand[0]}`, canvas.toDataURL()];
    });
  });
  const rows = [];
  for (const { slot, pick } of looks)
    rows.push(
      await visit({ ...chosen, [slot]: pick }, () =>
        ['ready', 'aim', 'sprite'].map((id) => document.getElementById(id).toDataURL()),
      ).then((urls) => urls.map((url, i) => [`${slot} ${pick}, ${['ready', 'aimed', 'inventory'][i]}`, url])),
    );
  await sheet('looks', rows.flat(), 3);
  await sheet('reload', reload, 5);
  await browser.close();
})();
