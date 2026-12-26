// Inspect the real workbench muzzle positions and the pixels that remain
// visible after the fitted weapon and its sights cover the discharge.
const { chromium } = require('playwright');
const serve = require('../serve.cjs');
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const { server, address } = await serve(require('node:path').join(__dirname, '../page'));
  try {
    const inspect = async (weapon) => {
      const { model, fit, whole, fired, muzzle, sill, recoilProfile } = WORKBENCH;
      const initial = { ...fit };
      const check = (condition, failure) => {
        if (!condition) throw Error(failure + ' ' + JSON.stringify(fit));
      };
      check(model() === weapon, 'Missing ' + weapon);
      const lmg = weapon === 'thresher',
        sniper = weapon === 'solstice',
        shotgun = weapon === 'sickle',
        pistol = weapon === 'equinox';
      const steps = pistol && (await WORKBENCH.opened());
      const shot = (ms) => [{ age: ms / 1000, seed: 4 }];
      const sprite = (ms, options = {}, pixelsFor = shoot[weapon + 'Pixels']) => {
        const pixels = new Map();
        pixelsFor(shot(ms), { x: -2, y: 1, ...options }, (x, y, ...rgba) => {
          const key = x + ',' + y;
          check(Number.isInteger(x) && Number.isInteger(y) && !pixels.has(key), 'Invalid sprite grid');
          check(Math.hypot(x + 2, y - 1) < 24, 'Stray light in side view');
          pixels.set(key, rgba);
        });
        return JSON.stringify([...pixels]);
      };
      check(sprite(0) !== '[]' && sprite(0) !== sprite(0, { dx: 0 }), 'Static actor projection');
      check(sprite(0) !== sprite(0, { barrel: 2 }), 'Missing brake vents');
      check(sprite(0, { calm: true }) === '[]' && sprite(0, { barrel: 1 }) === '[]', 'Hot quiet shot');
      check(sprite(0) === sprite(19.999) && sprite(20) === sprite(39.999), 'Unstable pulse');
      check(sprite(0) !== sprite(20) && sprite(40) !== '[]' && sprite(100) === '[]', 'Incorrect timing');
      const prepare = () =>
        WORKBENCH.prepareShot(
          4,
          [0, 1].map(() => document.createElement('canvas')),
          false,
        );
      if (sniper || shotgun || pistol) {
        check(sprite(0) !== sprite(0, {}, shoot.furrowPixels), 'Carbine signature on ' + weapon);
        check(sprite(0) !== sprite(0, {}, shoot.thresherPixels), 'Heavy signature on ' + weapon);
        if (pistol) {
          check(sprite(0) !== sprite(0, {}, shoot.sicklePixels), 'Shotgun signature on handgun');
          check(sprite(0) !== sprite(0, { quickdraw: true }), 'Missing Quickdraw pulse');
          check(!WORKBENCH.legal('sight', 1) && !WORKBENCH.legal('grip', 1), 'Unexpected handgun attachment');
          check(WORKBENCH.mark === 62 && sill() === 72, 'Wrong handgun sight height');
        } else if (shotgun) {
          check(sprite(0) !== sprite(0, {}, shoot.solsticePixels), 'Sniper signature on shotgun');
          const spread = (concussion) => {
            let reach = 0;
            shoot.sicklePixels(shot(0), { x: 0, y: 0, concussion }, (_, y) => {
              reach = Math.max(reach, Math.abs(y + 0.5));
            });
            return reach;
          };
          check(spread(true) > spread(false), 'Missing Concussion fan');
        } else {
          check(sprite(0) !== sprite(0, { powered: false }), 'Missing Tempered discharge');
          check(WORKBENCH.legal('sight', 3), 'Missing long sight');
        }
        fit.sight = sniper ? 3 : 0;
        const exposures = [];
        for (const [frame, rpm] of (pistol ? [100, 150] : sniper ? [60, 96] : [78, 150]).entries()) {
          fit.frame = frame;
          if (pistol) fit.mag = frame;
          const plan = prepare();
          check(plan.count === 1 && plan.spacing === 60 / rpm, 'Incorrect single-shot timing');
          if (pistol) check(fired(0).quickdraw === !!frame, 'Wrong handgun frame');
          else if (sniper) check(fired(0).powered === !frame, 'Wrong sniper frame');
          else check(fired(0).concussion === !!frame, 'Wrong shotgun frame');
          // Each shot reuses the same storage. Retain the sight exposure
          // to catch a disconnected frame selector in the live compositor.
          exposures.push(shoot(shot(0), fired(1)).data.slice());
        }
        check(
          exposures[0].some((v, i) => v !== exposures[1][i]),
          'Same aimed pulse for both frames',
        );
      }
      if (lmg) {
        check(sprite(0) !== sprite(0, {}, shoot.furrowPixels), 'Carbine signature on heavy gun');
        check(sprite(0) !== sprite(0, { impact: true }), 'Missing Impact flare');
        for (const [frame, count, interval] of [
          [0, 3, 250],
          [1, 8, 80],
        ]) {
          fit.frame = frame;
          const plan = prepare();
          check(plan.count === count && plan.spacing * 1000 === interval, 'Incorrect volley');
          check(fired(0).impact === !frame, 'Wrong discharge for frame');
          // Each live shot holds its first picture for 20 ms and squeezes
          // the remaining recoil sequence into the rest of the interval.
          const at = (ms) => plan.draw(ms / 1000);
          check(at(18).phase === 0 && at(20).phase === 20, 'Wrong initial recoil hold');
          check(at((interval + 20) / 2).phase === 170, 'Kick clock out of step with the range');
          check(at(interval).n === 1 && at(interval).phase === 0, 'Recoil did not restart');
          check(at(count * interval + 1).phase === 320, 'Recoil did not settle');
        }
      }

      let pictures = 0;
      for (fit.frame = 0; fit.frame < 2; fit.frame++) {
        if (pistol) fit.mag = fit.frame;
        for (fit.sight = 0; fit.sight < (pistol ? 1 : sniper ? 4 : 3); fit.sight++)
          for (fit.barrel = 0; fit.barrel < 3; fit.barrel++)
            for (const aim of [0, 1]) {
              const view = fired(aim);
              const gun = whole(aim ? 'aim' : 'ready').image.data;
              const [mx, my] = aim ? [96, sill()] : muzzle();
              check(view.kind === 'Saturnian', 'Incorrect foundry');
              check(view.id === weapon && Number.isFinite(my), 'Missing discharge mount');
              for (const mode of ['loose', 'calm'])
                check(!shoot(shot(0), { ...view, [mode]: true }).data.some(Boolean), 'Flash in ' + mode);
              const profile = recoilProfile();
              for (const ease of pistol ? [1] : [1, KIT.grip[1].kick])
                for (const ms of [0, 20, 40, 60, 80, 100, 250]) {
                  const age = lmg ? WORKBENCH.shotPhase(ms, fit.frame ? 80 : 250) : ms;
                  const kick = jolt(age, ease, profile)[aim ? 'drop' : 'kick'];
                  const [dx, dy] = kick;
                  const cel = pistol ? carmineCel(ms) : 0;
                  // The handgun draws a new picture at each wrist angle.
                  // Test visibility against that exposure, including both hands.
                  const jump = pistol && !aim && ms < 40 && 'jump' + CARMINE_JUMP[cel];
                  const wrist = jump && WORKBENCH.moved(steps, [jump, 'in', 'own']).image.data;
                  const [tx, ty] = jump ? seen(steps.stands[jump], [0, 0, view.tip]) : [mx + dx, my + dy];
                  const { width, data } = shoot(shot(ms), { ...view, kick });
                  let count = 0,
                    visible = 0,
                    atTip = 0,
                    core = 0;
                  for (let i = 3; i < data.length; i += 4) {
                    if (!data[i]) continue;
                    const x = ((i >> 2) % width) - shoot.SIDE - dx;
                    const y = Math.floor((i >> 2) / width) - dy;
                    // Released flecks stay at the old muzzle while the wrists lift.
                    const released = pistol && ms >= 40;
                    check(
                      Math.hypot(x + 0.5 - mx + (released ? dx : 0), y + 0.5 - my + (released ? dy : 0)) < 24,
                      'Stray shot',
                    );
                    if (aim && pistol) {
                      const arc = profile.arcs[1][cel];
                      check(Math.hypot(x + dx + 0.5 - arc.x, y + dy + 0.5 - arc.y) > 5, 'Flash on moving handgun mark');
                      check(Math.hypot(x + dx + 0.5 - 96, y + dy + 0.5 - WORKBENCH.mark) > 5, 'Flash on point of aim');
                    } else if (aim) {
                      // The optic's lower edge is curved. Read the aperture at this column.
                      let edge = my;
                      if (fit.sight) {
                        while (edge > CY && gun[4 * (x + edge * 192) + 3] === 255) edge--;
                      }
                      check(y >= edge - 5, 'Flash above lower sight edge');
                      check(Math.hypot(x + 0.5 - 96, y + 0.5 - 54) > 5, 'Flash over moving reticle');
                      if (fit.sight >= 2) check(Math.abs(x + 0.5 - 96) >= 7, 'Light over range marks');
                      if (sniper) {
                        const opposite = i + 4 * (191 - 2 * x);
                        check(data[opposite] === data[i] && data[opposite - 3] === data[i - 3], 'Uneven rail release');
                      }
                    }
                    check(data[i - 2] >= data[i - 3] && data[i - 2] >= data[i - 1], 'Unexpected casing or flame');
                    if (data[i - 3] === 255) {
                      core++;
                      if (Math.hypot(x + dx + 0.5 - tx, y + dy + 0.5 - ty) <= 1) atTip++;
                    }
                    const [sx, sy] =
                      pistol && aim
                        ? profile.inverse(profile, cel, [x + dx, y + dy], true)
                        : wrist
                          ? [x + dx, y + dy]
                          : [x, y];
                    if ((wrist || gun)[4 * (sx + sy * 192) + 3] < 255) visible++;
                    count++;
                  }
                  if (fit.barrel === 1 || ms >= 100 || (aim && ms >= 40)) check(count === 0, 'Lingering discharge');
                  else if (ms >= 40) check(count <= 2, 'Too many sparks');
                  else {
                    check(visible > 0 && count < 100, 'Hidden or oversize flash');
                    if (ms === 0) check(core > 0, 'Missing hot core');
                    if (shotgun && !aim && ms === 0) check(atTip > 0, 'Flash misses the upper emitter');
                    if (pistol && !aim && ms === 0) check(atTip > 0, 'Flash misses the handgun emitter');
                  }
                  pictures++;
                }
            }
      }
      Object.assign(fit, initial);
      return pictures;
    };
    for (const name of ['furrow', 'thresher', 'solstice', 'sickle', 'equinox']) {
      if (process.argv.length > 2 && !process.argv.slice(2).includes(name)) continue;
      const page = await browser.newPage();
      await page.addInitScript((model) => (localStorage.rifle2 = JSON.stringify({ v: 10, model })), name);
      await page.goto(address + 'index.html');
      const report = await page.evaluate(inspect, name);
      console.log(name, report, 'discharge exposures and soldier sprite checks passed');
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
})();
