// mission.cjs gun ... : draws each named gun for the mission, every sight in the hand, aimed, firing and reloading, in
// seven skins, and writes the tiles to out/mission/<gun>.json. mission.py makes the mission's table of them.
const { chromium } = require('playwright'),
  fs = require('fs');
const ROOT = __dirname,
  OUT = ROOT + '/out/mission';
// The charge strip along the back of a Jovian gun, in metres of the gun's own axes. It empties as the gun fires, from
// the back forward, the way its reload fills it.
const GAUGE = {
  horizon: [0.03, -0.036],
  firmament: [0.027, -0.033],
  oracle: [0.032, -0.04],
  warden: [-1, 0.05],
  undertow: [0, 0.13],
};

// In the page. A tile is a picture cropped to what it shows, kept once however many clips use it.
async function draw([id, sight, strip]) {
  const W = WORKBENCH,
    tones = document.querySelectorAll('#hands > *');
  const frames = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  Object.assign(W.fit, {
    gun: Object.keys(GUNS).indexOf(id),
    sight: 0,
    barrel: 0,
    grip: 0,
    mag: 0,
    frame: 0,
    colour: 0,
    design: 0,
  });
  tones[0].click();
  if (!W.legal('sight', sight)) return null;
  W.fit.sight = sight;
  const TW = 192,
    TH = 116,
    tiles = [],
    seen = new Map();
  const tile = (px, x0 = 0) => {
    const w = px.width,
      h = Math.min(px.height, 136),
      d = px.data;
    let l = w,
      t = h,
      r = -1,
      b = -1;
    for (let y = 0; y < h; y++)
      for (let x = Math.max(0, x0); x < Math.min(w, x0 + TW); x++)
        if (d[4 * (y * w + x) + 3]) {
          if (x < l) l = x;
          if (x > r) r = x;
          if (y < t) t = y;
          if (y > b) b = y;
        }
    if (r < 0) return null;
    const c = new Uint8Array(4 * (r - l + 1) * (b - t + 1));
    for (let y = t, i = 0; y <= b; y++, i += 4 * (r - l + 1))
      c.set(d.subarray(4 * (y * w + l), 4 * (y * w + r + 1)), i);
    let s = '';
    for (let i = 0; i < c.length; i += 8192) s += String.fromCharCode(...c.subarray(i, i + 8192));
    const key = r - l + 1 + 'x' + (b - t + 1) + btoa(s);
    if (!seen.has(key)) {
      seen.set(key, tiles.length);
      tiles.push([r - l + 1, b - t + 1, btoa(s)]);
    }
    return [seen.get(key), l - x0, t];
  };
  // Seven pictures that differ only by the arm: what all of them share, what each has of its own, and what of the
  // shared one `lens` marks: a glass sight, which a skin leaves in the finish it came with.
  const split = (all, lens) => {
    const n = all[0].data.length / 4,
      words = all.map((p) => new Uint32Array(p.data.buffer, p.data.byteOffset, n)),
      common = new ImageData(all[0].width, all[0].height),
      base = new Uint32Array(common.data.buffer);
    const own = all.map(() => new ImageData(all[0].width, all[0].height)),
      into = own.map((p) => new Uint32Array(p.data.buffer));
    for (let i = 0; i < n; i++) {
      const v = words[0][i];
      if (words.every((w) => w[i] === v)) base[i] = v;
      else words.forEach((w, k) => (into[k][i] = w[i]));
    }
    const optic = new ImageData(common.width, common.height),
      kept = new Uint32Array(optic.data.buffer);
    // A sight leaves the gun's own layer: drawn in both, its clear glass would count twice.
    new Uint32Array(lens.data.buffer).forEach((mark, i) => mark && ([kept[i], base[i]] = [base[i], 0]));
    return [tile(common), own.map((p) => tile(p)), tile(optic)];
  };
  const canvas = document.createElement('canvas');
  canvas.width = TW;
  canvas.height = TH;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const composed = (paint) => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, TW, TH);
    paint(g);
    return g.getImageData(0, 0, TW, TH);
  };
  const cv = (q) => {
    const c = document.createElement('canvas');
    c.width = q.width;
    c.height = q.height;
    c.getContext('2d').putImageData(q, 0, 0);
    return c;
  };
  // The profile, its clock and its marks, before any tone is chosen.
  await W.opened();
  const profile = await W.warmRecoil(),
    wrist = profile.draw,
    ms = [...profile.ms];
  const starts = ms.map((_, i) => ms.slice(0, i).reduce((a, b) => a + b, 0));
  const reels = [0, 1].map((f) => {
    W.fit.frame = f;
    return W.reel().map((c) => [...c]);
  });
  // A handgun's frame brings its own reservoir or cylinder, so its poses are drawn for each.
  const poses = new Map();
  const names = reels.map((cells, f) =>
    cells.map((c) => {
      const k = JSON.stringify([wrist ? f : 0, c[0], c[1], c[2], c[4]]);
      if (!poses.has(k)) poses.set(k, [wrist ? f : 0, c]);
      return k;
    }),
  );
  // Each frame has a kick of its own, on one clock.
  W.fit.frame = 1;
  const second = wrist ? profile : W.recoilProfile();
  if (second.ms.some((n, i) => n !== ms[i])) throw Error(id + "'s two frames kick on different clocks");
  W.fit.frame = 0;
  await frames();
  // The strip's pixels that no hand covers, as a picture whose red is how full the gun must be to light each one, and
  // the colour of each once it is out.
  const gauge = (l) => {
    const { body, hand, at, image, coat } = l,
      w = image.width,
      found = [];
    for (let i = 0; i < w * image.height; i++) {
      const z = body.z[i];
      if (!z || body.own[i] || body.k[i] !== 3 || !image.data[4 * i + 3] || (hand && hand.z[i] && hand.z[i] < z))
        continue;
      const x = i % w,
        y = (i / w) | 0,
        q = z / F,
        e = [(x + 0.5 - CX) * q - at.T[0], (CY + (at.offset || 0) - y - 0.5) * q - at.T[1], z - at.T[2]],
        g = [0, 1, 2].map((j) => at.R[0][j] * e[0] + at.R[1][j] * e[1] + at.R[2][j] * e[2]);
      if (g[1] > strip[0] && g[2] < strip[1]) found.push([i, g[2], coat.shade(1, 5, g, x, y, 0)]);
    }
    const front = Math.max(...found.map((f) => f[1])),
      back = Math.min(...found.map((f) => f[1]));
    const map = new ImageData(w, image.height);
    for (const [i, z, c] of found) {
      const full = Math.max(1, Math.round((100 * (front - z)) / (front - back || 1)));
      dark.set(full, (c[0] << 16) | (c[1] << 8) | c[2]);
      map.data.set([full, 0, 0, 255], 4 * i);
    }
    return cv(map);
  };
  const fluids = [[], []],
    dark = new Map(),
    none = cv(new ImageData(1, 1));
  const level = ({ data }) => {
    const out = new Map();
    for (let i = 0; i < data.length / 4; i++) if (data[4 * i + 3]) out.set(i, [data[4 * i], dark.get(data[4 * i])]);
    return out;
  };
  // The pixels of a sight that keeps its own finish, painted, and all else clear.
  const lensOf = ({ body, image }) => {
    const map = new ImageData(image.width, image.height),
      paint = new Uint32Array(map.data.buffer);
    paint.forEach((_, i) => body.z[i] && body.own[i] && (paint[i] = 0xffffffff));
    return cv(map);
  };
  const lenses = { poses: new Map() };
  const pictures = {
    held: [],
    aimed: [],
    fire: ms.map(() => []),
    aim: ms.map(() => []),
    poses: new Map([...poses.keys()].map((k) => [k, []])),
  };
  for (let tone = 0; tone < 7; tone++) {
    tones[tone].click();
    W.fit.sight = sight;
    const at = await W.opened(),
      kick = await W.warmRecoil();
    for (const [name, clip, rest] of [
      ['ready', 'fire', 'held'],
      ['aim', 'aim', 'aimed'],
    ]) {
      const l = W.whole(name),
        aim = +(name === 'aim'),
        gun = cv(l.image),
        lit = cv(W.glow(l, 'fire'));
      pictures[rest].push(composed((c) => c.drawImage(gun, 0, 0)));
      if (!tone) {
        const lens = lensOf(l),
          still = composed((c) => c.drawImage(lens, 0, 0));
        lenses[rest] = still;
        lenses[clip] = starts.map(() => still);
        if (wrist) {
          const turned = carmineProfile(stand(GUNS[id].ready), GUNS[id].tips.Basic, (n) => [
            lensOf(W.moved(at, ['jump' + n, 'in', 'own'])),
            none,
          ]);
          lenses[clip] = starts.map((_, i) => composed((c) => turned.draw(c, turned, i, lens, none, 0, !!aim)));
        }
      }
      if (strip) {
        const map = gauge(l),
          cels = [level(composed((c) => c.drawImage(map, 0, 0)))];
        if (wrist) {
          // From the hip each exposure is a pose of its own. Aimed, the resting picture is turned.
          const strips = carmineProfile(stand(GUNS[id].ready), GUNS[id].tips.Basic, (n) => [
            gauge(W.moved(at, ['jump' + n, 'in', 'own'])),
            none,
          ]);
          starts.forEach((_, i) => cels.push(level(composed((c) => strips.draw(c, strips, i, map, none, 0, !!aim)))));
        }
        // Only what every arm leaves in sight.
        fluids[aim] = tone ? fluids[aim].map((was, i) => new Map([...was].filter(([at]) => cels[i].has(at)))) : cels;
      }
      starts.forEach((from, i) => {
        const light = Math.max(0, 1 - from / 74);
        if (wrist) pictures[clip][i].push(composed((c) => wrist(c, kick, i, gun, lit, light, !!aim)));
        else if (light)
          pictures[clip][i].push(
            composed((c) => {
              c.drawImage(gun, 0, 0);
              c.globalAlpha = light;
              c.drawImage(lit, 0, 0);
            }),
          );
      });
    }
    for (const [k, [f, c]] of poses) {
      W.fit.frame = f;
      const l = W.moved(f ? await W.opened() : at, c);
      pictures.poses.get(k).push(composed((x) => x.drawImage(cv(l.image), 0, 0)));
      if (!tone)
        lenses.poses.set(
          k,
          composed((x) => x.drawImage(lensOf(l), 0, 0)),
        );
    }
    W.fit.frame = 0;
    await new Promise((r) => setTimeout(r));
  }
  tones[0].click();
  W.fit.sight = sight;
  // The burst burns behind the gun, three of them in turn. A handgun turns as it kicks, and its burst with it.
  const SEEDS = [11, 23, 37];
  const views = [0, 1].map((aim) => W.fired(aim));
  const offset = (i, aim, of = profile) =>
    wrist
      ? of.socket(of, i, aim ? CARMINE_BORE : of.tip, !!aim)
      : aim
        ? jolt(starts[i], 1, of).drop
        : jolt(starts[i], 1, of).kick;
  const bursts = [0, 1].map((aim) =>
    SEEDS.map((seed) =>
      starts.map((from, i) => {
        const kick = offset(i, aim);
        const px = shoot([{ age: from / 1000, seed }], { ...views[aim], kick });
        return tile(new ImageData(new Uint8ClampedArray(px.data), px.width, px.height), shoot.SIDE);
      }),
    ),
  );
  const [held, heldArms, heldOptic] = split(pictures.held, lenses.held),
    [aimed, aimedArms, aimedOptic] = split(pictures.aimed, lenses.aimed);
  const clip = (name) => {
    const cells = [],
      optic = [],
      arms = Array.from({ length: 7 }, () => []);
    pictures[name].forEach((p, i) => {
      if (!p.length) {
        cells.push(null);
        optic.push(null);
        arms.forEach((a) => a.push(null));
        return;
      }
      const [c, own, lens] = split(p, lenses[name][i]);
      cells.push(c);
      optic.push(lens);
      own.forEach((t, k) => arms[k].push(t));
    });
    return { cells, arms, optic };
  };
  const fire = clip('fire'),
    aim = clip('aim');
  const drawn = new Map([...pictures.poses].map(([k, p]) => [k, split(p, lenses.poses.get(k))]));
  const order = [...drawn.keys()];
  const scope = W.scope();
  return {
    id,
    sight,
    tiles,
    ms,
    wrist: !!wrist,
    held,
    aimed,
    fire: fire.cells,
    aim: aim.cells,
    kicks: [profile, second].map((of) => [0, 1].map((a) => starts.map((_, i) => offset(i, a, of)))),
    bursts,
    reloads: names.map((n, f) => ({ ms: reels[f].map((c) => c[3]), cells: n.map((k) => order.indexOf(k)) })),
    poses: order.map((k) => drawn.get(k)[0]),
    arms: Array.from({ length: 7 }, (_, t) => ({
      held: heldArms[t],
      aimed: aimedArms[t],
      fire: fire.arms[t],
      aim: aim.arms[t],
      poses: order.map((k) => drawn.get(k)[1][t]),
    })),
    optic: heldOptic && {
      held: heldOptic,
      aimed: aimedOptic,
      fire: fire.optic,
      aim: aim.optic,
      poses: order.map((k) => drawn.get(k)[2]),
    },
    fluid: strip && fluids.map((side) => side.map((map) => [...map].flatMap(([at, [full, dark]]) => [at, full, dark]))),
    port: W.muzzle(),
    sill: W.sill(),
    mark: W.mark,
    zoom: (scope || KIT.sight[sight]).zoom || 1,
    glass: scope ? scope.glass : null,
  };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  page.on('pageerror', (e) => {
    console.error(e.stack);
    process.exitCode = 1;
  });
  await page.addInitScript(() => {
    window.IntersectionObserver = class {
      observe() {}
      disconnect() {}
    };
  });
  await page.goto('file://' + ROOT + '/page/index.html', { waitUntil: 'commit' });
  await page.waitForFunction(() => window.WORKBENCH, null, { timeout: 60000 });
  for (const id of process.argv.slice(2)) {
    const views = [];
    for (let sight = 0; sight < 4; sight++) {
      const v = await page.evaluate(draw, [id, sight, GAUGE[id]]);
      if (v) views.push(v);
    }
    fs.writeFileSync(OUT + '/' + id + '.json', JSON.stringify(views));
    console.log(id, views.length, 'sights', views.map((v) => v.tiles.length).join('/'), 'tiles');
  }
  await browser.close();
})();
