// Load the optional SG3 range when it scrolls into view. It takes the current workbench loadout.
{
  const { CALM, step, $, whole, moved, glow, opened, reel, fit, muzzle, fired, variant } = WORKBENCH,
    OLD = Symbol('a newer gun is wanted'),
    box = $('range'),
    wait = $('wait');
  // One optical layer sits between the room and the native weapon overlay.
  // The camera supplies the aperture in scene pixels and the draw pass gives
  // the offset in gun pixels. A resize never needs a readback of either canvas.
  let field;
  function optics(glass) {
    let radius = 0,
      x = 0,
      y = 0;
    const align = () => {
      if (!radius || !field) return;
      const scale = radius / glass[0];
      const mask =
        'radial-gradient(circle at ' +
        (50 + (x * scale * 100) / field.clientWidth) +
        '% ' +
        (50 + (y * scale * 100) / field.clientHeight) +
        '%, transparent ' +
        radius +
        'px, #000 ' +
        (radius + scale * 2) +
        'px)';
      if (field.style.maskImage !== mask) field.style.maskImage = mask;
    };
    return {
      glass,
      focus(aperture, height) {
        if (!glass || !aperture) {
          if (field && !field.hidden) {
            field.hidden = true;
            delete box.dataset.scopeRadius;
          }
          radius = 0;
          return;
        }
        if (!field) {
          const canvas = box.querySelector('.sr-view canvas');
          if (!canvas) return;
          field = document.createElement('div');
          field.className = 'sr-blur';
          field.setAttribute('aria-hidden', 'true');
          canvas.after(field);
        }
        if (field.hidden) field.hidden = false;
        const next = (aperture[0] * field.clientHeight) / height;
        if (radius !== next) {
          radius = next;
          box.dataset.scopeRadius = String(glass[0]);
          align();
        }
      },
      offset(delta) {
        if (delta[0] === x && delta[1] === y) return;
        [x, y] = delta;
        align();
      },
    };
  }
  const paint = (q) => {
    const c = document.createElement('canvas');
    c.width = q.width;
    c.height = q.height;
    c.getContext('2d', { willReadFrequently: true }).putImageData(q, 0, 0);
    return c;
  };
  // The gun in every picture the play area shows: ready, aimed, and its reload, each as the room's lamps light it
  // too, and
  // the first two as its own fire does. It makes way for the page after every few.
  // What moves on one is drawn again by the play area as it shows it, ten times a second (`live`).
  async function gun(old) {
    const dark = (l) => ({ ...l, lens: 0 }),
      [held, a] = ['ready', 'aim'].map(whole),
      r = dark(held),
      live = new Map(),
      beams = new Map(),
      all = await opened(),
      made = new Map();
    if (old()) throw OLD;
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
      fire = [r, a].map((l) =>
        CALM &&
        [
          'furrow',
          'thresher',
          'solstice',
          'sickle',
          'equinox',
          'sanguine',
          'claret',
          'rouge',
          'insurgent',
          'carmine',
        ].includes(WORKBENCH.model())
          ? picture(l)
          : picture(l, glow(l, 'fire')),
      ),
      [ready, aim] = [held, a].map(pair);
    const film = async (c) => {
      const k = JSON.stringify([c[0], c[1], c[2], c[4]]);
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
      if (old()) throw OLD;
      const [p, l] = await film(c);
      reload.push([p, c[3], l]);
    }
    const jolt = await WORKBENCH.warmRecoil();
    if (old()) throw OLD;
    return {
      ready: ready[0],
      aim: aim[0],
      fire: { ready: fire[0], aim: fire[1] },
      lamp: { ready: ready[1], aim: aim[1] },
      reload,
      live,
      beams,
      jolt,
      shot: (shots, aim, kick, loose) => shoot(shots, { ...views[+aim], kick, loose }),
      side: shoot.SIDE,
      quiet: KIT.barrel[fit.barrel].quiet,
      muzzle: { ready: muzzle(), aim: [96, WORKBENCH.SILL[fit.sight]] },
      mark: WORKBENCH.mark,
      zoom: (WORKBENCH.scope() || KIT.sight[fit.sight]).zoom || 1,
      ...optics(WORKBENCH.scope()?.glass),
    };
  }
  const loadout = () => ({
    foundry: WORKBENCH.foundry(),
    variant: variant(),
    sight: ['rouge', 'solstice'].includes(WORKBENCH.model()) ? [0, 1, 1, 2][fit.sight] : WORKBENCH.sightOf(),
    grip: fit.grip,
    mag: variant() >= 8 ? 0 : fit.mag,
  });
  const onStats = (s) => {
    $('stats').hidden = false;
    $('stats').textContent =
      `${s.mag} ${s.thermal ? 'shots before venting' : 'rounds'}, ${+s.reload.toFixed(3)} s ${s.thermal ? 'vent' : 'reload'}, ${s.rpm} rounds a minute, ${s.damage} damage, ${s.range} m range, ${Math.round(s.recoil * 100)}% recoil`;
  };
  async function load() {
    wait.textContent = 'Loading the play area…';
    try {
      await new Promise((ok, no) => {
        const s = document.createElement('script');
        if (window.StargrimRange) return ok();
        s.src = 'range/range.js';
        s.onload = ok;
        s.onerror = () => no(Error('range.js did not load'));
        document.head.append(s);
      });
      let range,
        due = 0,
        turn = 0;
      // A drag of a slider changes the gun many times a second: the play area takes it once it rests.
      const take = async () => {
        const mine = turn,
          want = JSON.stringify(loadout());
        if (!range) return;
        try {
          const next = await gun(() => mine !== turn);
          if (mine !== turn || !range) return;
          range.setGun(next, JSON.parse(want));
        } catch (e) {
          if (e !== OLD) {
            console.error(e);
            $('stats').textContent = 'Could not fit this selection.';
          }
        }
      };
      addEventListener('gun', () => {
        turn++;
        clearTimeout(due);
        if (range) due = setTimeout(take, 200);
      });
      for (;;) {
        const mine = turn,
          selection = loadout();
        try {
          const initial = await gun(() => mine !== turn);
          if (mine !== turn) continue;
          range = await StargrimRange.mount(box, { base: 'range/', gun: initial, loadout: selection, onStats });
          wait.remove();
          if (mine !== turn) take();
          break;
        } catch (e) {
          if (e !== OLD) throw e;
        }
      } // it was changed while this loaded
    } catch (e) {
      console.error(e);
      wait.textContent =
        'The firing range needs the local SG3 range pack. You can still inspect, fit, fire and reload each weapon above.';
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
