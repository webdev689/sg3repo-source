// The play area: the game's own rules and handling (range/), with the gun as the page has it. It loads when it is
// reached.
{
  const { CALM, step, $, whole, moved, glow, opened, reel, fit, muzzle, fired, sill, scope, variant } = WORKBENCH,
    OLD = Symbol('a newer gun is wanted'),
    ABSENT = 'range.js did not load',
    box = $('range'),
    wait = $('wait');
  const paint = (q) => {
    const c = document.createElement('canvas');
    c.width = q.width;
    c.height = q.height;
    c.getContext('2d', { willReadFrequently: true }).putImageData(q, 0, 0);
    return c;
  };
  // The gun in every picture the play area shows: ready, aimed, and its reload, each as the room's lamps light it
  // too, and the first two as its own fire does. It makes way for the page after every few. What moves on one is
  // drawn again by the play area as it shows it, ten times a second (`live`).
  async function gun(old) {
    const dark = (l) => ({ ...l, lens: 0 }),
      [held, a] = ['ready', 'aim'].map(whole),
      r = dark(held),
      live = new Map(),
      beams = new Map(),
      all = await opened(),
      made = new Map();
    const picture = (l, q = l.image) => {
      const now = (n) => {
        enliven(l, n);
        if (q !== l.image) relight(l, q);
      };
      if (l.log || l.lens) now(step());
      const c = paint(q);
      if (!CALM && (l.log || l.lens))
        live.set(c, (n) => {
          now(n);
          c.getContext('2d').putImageData(q, 0, 0);
        });
      return c;
    };
    // The laser's light goes with a picture, not in it (`beams`).
    const shine = (l, c) => {
      if (l.lens) {
        const g = paint(ray(l, step()));
        beams.set(c, g);
        if (!CALM) live.set(g, (n) => g.getContext('2d').putImageData(ray(l, n), 0, 0));
      }
      return c;
    };
    const pair = (l) => {
        const d = dark(l);
        return [shine(l, picture(d)), picture(d, glow(l, 'lamp'))];
      },
      fire = [r, a].map((l) => picture(l, glow(l, 'fire'))),
      [ready, aim] = [held, a].map(pair);
    const film = async (c) => {
      const k = c.slice(0, 3).join();
      if (!made.has(k)) {
        if (made.size % 3 === 2) await new Promise((n) => setTimeout(n));
        if (old()) throw OLD;
        made.set(k, pair(moved(all, c)));
      }
      return made.get(k);
    };
    const reload = [],
      views = [0, 1].map(fired);
    for (const c of reel()) {
      const [p, l] = await film(c);
      reload.push([p, c[3], l]);
    }
    return {
      ready: ready[0],
      aim: aim[0],
      fire: { ready: fire[0], aim: fire[1] },
      lamp: { ready: ready[1], aim: aim[1] },
      reload,
      live,
      beams,
      jolt: JOLT,
      shot: (shots, aim, kick) => shoot(shots, { ...views[+aim], kick }),
      side: shoot.SIDE,
      quiet: KIT.barrel[fit.barrel].quiet,
      muzzle: { ready: muzzle(), aim: [96, sill()] },
      mark: 54,
      zoom: (scope() || KIT.sight[fit.sight]).zoom || 1,
      glass: scope()?.glass,
    };
  }
  const loadout = () => ({ variant: variant(), sight: fit.sight, grip: fit.grip, mag: fit.mag });
  const onStats = (s) => {
    $('stats').hidden = false;
    $('stats').textContent =
      `${s.mag} rounds, ${s.reload} s reload, ${s.rpm} rounds a minute, ${s.damage} damage, ${s.range} m range, ${Math.round(s.recoil * 100)}% recoil`;
  };
  async function load() {
    wait.textContent = 'Loading the play area…';
    try {
      await new Promise((ok, no) => {
        const s = document.createElement('script');
        s.src = 'range/range.js';
        s.onload = ok;
        s.onerror = () => no(Error(ABSENT));
        document.head.append(s);
      });
      let fitted = '',
        range,
        due = 0,
        turn = 0;
      // A drag of a slider changes the gun many times a second: the play area takes it once it rests.
      const take = async () => {
        const mine = ++turn,
          want = JSON.stringify(loadout());
        try {
          const next = await gun(() => mine !== turn);
          if (mine !== turn || !range) return;
          range.setGun(next);
          if (want !== fitted) {
            fitted = want;
            range.setLoadout(JSON.parse(want));
          }
        } catch (e) {
          if (e !== OLD) throw e;
        }
      };
      addEventListener('gun', () => {
        clearTimeout(due);
        due = setTimeout(take, 200);
      });
      fitted = JSON.stringify(loadout());
      range = await StargrimRange.mount(box, {
        base: 'range/',
        gun: await gun(() => 0),
        loadout: JSON.parse(fitted),
        onStats,
      });
      wait.remove();
      if (turn) take(); // it was changed while this loaded
    } catch (e) {
      console.error(e);
      wait.textContent =
        e.message === ABSENT
          ? 'The play area is not in this copy of the page. Everything else works.'
          : 'The play area could not start in this browser. The rest of the page still works.';
    }
  }
  new IntersectionObserver(
    (seen, watch) => {
      if (seen.some((s) => s.isIntersecting)) {
        watch.disconnect();
        load();
      }
    },
    { rootMargin: '300px' },
  ).observe(box);
}
