// adjust.cjs : what the owner meets while moving the hand, on every gun, both grips and both kinds of hand. Every
// slider must move the picture over its whole travel, in small steps, keep the hand in sight, never paint a block
// under the arm (its measure is the largest square of paint, down to the picture's own bottom, below the screen's); a
// drag must carry the hand the way the pointer goes.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({
      executablePath: process.env.CHROMIUM,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    }),
    L = [];
  let bad = 0;
  const jobs = [],
    url = 'file://' + __dirname + '/../' + (process.env.PAGE || 'page') + '/index.html',
    page = await b.newPage({ reducedMotion: 'reduce' });
  await page.goto(url);
  const guns = await page.evaluate(() =>
    // An ordnance weapon takes no grip, so it has the one hold.
    Object.entries(GUNS).map(([name, g]) => ({
      name,
      pistol: !!g.pistol,
      one: !!g.pistol || maker(name) === 'Ordnance',
    })),
  );
  await page.close();
  for (const gun of process.argv[2] ? [+process.argv[2]] : guns.keys())
    for (const grip of guns[gun].one ? [0] : [0, 1]) for (const skin of [3, 6]) jobs.push([gun, grip, skin]);
  const one = async ([gun, grip, skin]) => {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }),
      { name, pistol } = guns[gun],
      who = name.padEnd(11) + (grip ? 'long ' : 'guard') + (skin === 6 ? ' bionic' : ' human ');
    p.on('pageerror', (e) => {
      bad = 1;
      L.push('ERR ' + e.message);
    });
    await p.addInitScript(
      (o) => {
        localStorage.rifle2 = JSON.stringify(o);
      },
      { v: 9, near: false, skin, ground: 1, fit: { gun, grip } },
    );
    await p.goto(url);
    await p.evaluate(
      ({ gun, grip, name }) => {
        const W = WORKBENCH;
        if (W.model() !== name) W.$('fit-gun').children[gun].click();
        if (W.model() !== name || W.fit.grip !== grip) throw new Error('Wrong hold on ' + name);
      },
      { gun, grip, name },
    );
    const say = (ok, ...t) => {
      if (!ok) bad = 1;
      L.push(who + ' ' + t.join(' ') + (ok ? '' : '   <-- WRONG'));
    };
    if (pistol) {
      // A handgun has both hands on it, each with sliders of its own. Every one shows in a view and comes back.
      const moved = await p.evaluate(() => {
        const { $, whole } = WORKBENCH,
          snap = () => ['ready', 'aim'].map((view) => whole(view).image.data.join()).join();
        return [0, 1].flatMap((side) => {
          $('side').children[side].click();
          const home = snap();
          return [...$('bars').querySelectorAll('input')].map((bar) => {
            const was = bar.value,
              set = (value) => {
                bar.value = value;
                bar.dispatchEvent(new Event('input'));
                return snap();
              };
            const shows = [bar.min, bar.max].some((end) => set(end) !== home);
            return [['right', 'left'][side] + ' ' + bar.id, shows, set(was) === home];
          });
        });
      });
      say(moved.length > 15, moved.length, 'sliders');
      for (const [bar, shows, back] of moved) say(shows && back, bar, 'shows', shows, 'comes back', back);
      await p.close();
      return;
    }
    const r = await p.evaluate(() => {
      const N = 192 * 116,
        old = stack;
      let hand = 0,
        block = 0,
        last,
        mid;
      stack = (gun, h, ...r) => {
        const d = old(gun, h, ...r);
        let sx = 0,
          sy = 0;
        const q = new Uint8Array(N);
        hand = block = 0;
        for (let x = 0; x < 192; x++) {
          for (let y = 0; y < 116; y++) {
            const i = y * 192 + x,
              mine = h.z[i] > 0 && (!gun.z[i] || h.z[i] < gun.z[i]);
            if (mine && y < 108) {
              hand++;
              sx += x;
              sy += y;
            }
            q[i] =
              d[i * 4 + 3] && !mine && !gun.z[i] ? 1 + (x && y ? Math.min(q[i - 1], q[i - 192], q[i - 193]) : 0) : 0;
            block = Math.max(block, q[i]);
          }
        }
        mid = [sx / hand, sy / hand];
        last = d;
        return d;
      };
      const out = {};
      for (const k of ['along', 'round', 'twist', 'off', 'fingers', 'arm']) {
        const e = document.getElementById(k),
          home = e.value,
          lo = +e.min,
          hi = +e.max;
        let was = null,
          still = 0,
          least = 1e9,
          most = 0,
          run = 0,
          at = null,
          leap = 0;
        for (let i = 0; i <= 24; i++) {
          e.value = Math.round(lo + ((hi - lo) * i) / 24);
          e.dispatchEvent(new Event('input'));
          WORKBENCH.whole('ready');
          let c = 0;
          if (was)
            for (let q = 0; q < N * 4; q++)
              if (last[q] !== was[q]) {
                c = 1;
                break;
              }
          if (was && !c) still = Math.max(still, ++run);
          else run = 0;
          if (at) leap = Math.max(leap, Math.hypot(mid[0] - at[0], mid[1] - at[1]));
          at = mid;
          was = last;
          least = Math.min(least, hand);
          most = Math.max(most, block);
        }
        e.value = home;
        e.dispatchEvent(new Event('input'));
        out[k] = [lo, hi, still, least, most, leap];
      }
      stack = old;
      return out;
    });
    for (const k in r) {
      const [lo, hi, still, least, most, leap] = r[k],
        arm = k === 'arm';
      say(
        (arm || still < 4) && least >= (name === 'm16' ? 60 : 30) && most <= (name === 'm16' ? 4 : 5) && leap <= 6,
        k.padEnd(8),
        `${lo}..${hi}`.padEnd(10),
        'idle steps',
        still,
        '| least hand',
        least,
        '| block',
        most,
        '| biggest leap',
        leap.toFixed(1),
      );
    }
    await p.evaluate((g) => {
      for (const [k, v] of g
        ? [
            ['along', -10],
            ['round', 55],
          ]
        : [
            ['along', 15],
            ['round', 15],
          ]) {
        const e = document.getElementById(k);
        // A short handguard can start ahead of the M16's drag position. Leave travel in both directions.
        e.value = v > +e.min && v < +e.max ? v : Math.round((+e.min + +e.max) / 2);
        e.dispatchEvent(new Event('input'));
      }
    }, grip);
    const box = await p.locator('#ready').boundingBox(),
      val = () => p.evaluate(() => ['along', 'round'].map((k) => +document.getElementById(k).value)),
      cx = box.x + box.width * 0.45,
      cy = box.y + box.height * 0.8,
      cell = box.width / 192;
    for (const [n, dx, dy] of [
      ['up', 0, -3],
      ['down', 0, 3],
      ['left', -3, 0],
      ['right', 3, 0],
    ]) {
      const a = await val();
      await p.mouse.move(cx, cy);
      await p.mouse.down();
      for (let i = 1; i <= 6; i++) await p.mouse.move(cx + (dx * cell * i) / 6, cy + (dy * cell * i) / 6);
      const z = await val();
      await p.mouse.move(cx, cy);
      await p.mouse.up();
      const d = [z[0] - a[0], z[1] - a[1]],
        w =
          n === 'up'
            ? d[0] > 0 && !d[1]
            : n === 'down'
              ? d[0] < 0 && !d[1]
              : n === 'left'
                ? d[1] < 0 && !d[0]
                : d[1] > 0 && !d[0];
      say(w, 'drag', n.padEnd(6), 'along', d[0], 'round', d[1]);
    }
    await p.close();
  };
  await Promise.all(
    [0, 1, 2, 3].map(async () => {
      for (let j; (j = jobs.shift());) await one(j);
    }),
  );
  await b.close();
  const all = L.sort();
  console.log(
    process.argv[3]
      ? all.join('\n')
      : all
          .filter((l) => /WRONG|ERR/.test(l))
          .concat(
            `${all.length} readings of the hand's controls, ${all.filter((l) => /WRONG|ERR/.test(l)).length} wrong`,
          )
          .join('\n'),
  );
  process.exitCode = bad;
})();
