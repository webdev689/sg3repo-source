{
  const $ = (i) => document.getElementById(i);
  const BARS = [
    ['along', 'Along the gun', -67, 95, 'mm'],
    ['round', 'Round the gun', -30, 60, '°'],
    ['twist', 'Twist', -25, 25, '°'],
    ['off', 'Off the gun', -22, 25, 'mm'],
    ['fingers', 'Fingers closed', 0, 100, '%'],
    ['arm', 'Forearm', -40, 40, '°'],
  ];
  const SLOTS = { gun: Object.values(GUNS), ...KIT, colour: COLOURS, design: DESIGNS };
  // The step of what moves; it stands still for a person who has asked their machine for less motion.
  let step = 0;
  const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const GROUNDS = [
    ['Dark', '#1c1f26'],
    ['Grey', '#4a5058'],
    ['Bright', '#a9b4bb'],
  ];
  const NAMES = Object.keys(GUNS);
  // Each gun keeps its own holds.
  let holds = Object.fromEntries(NAMES.map((n) => [n, structuredClone(GUNS[n].starts)])),
    skin = 3,
    ground = 1,
    near = true,
    fit = { gun: 0, sight: 0, barrel: 0, grip: 0, mag: 0, colour: 0, design: 0 };
  const gun = () => GUNS[NAMES[fit.gun]],
    held = () => KIT.grip[fit.grip].hold,
    move = () => holds[NAMES[fit.gun]][held()],
    range = ([k, , lo, hi], h = held(), g = gun()) => {
      if (k === 'round') return h === 'long' ? [-70, 180] : [lo, hi];
      if (k !== 'along') return [lo, hi];
      if (h === 'long') return [-30, 10];
      const [a, b] = holdsOf(g).guard.span.map((z) => Math.round((z - GRIP.at[2]) * 1000));
      return [Math.max(lo, a), Math.min(hi, b)];
    }; // no slider runs on past the gun's own handguard
  try {
    const o = JSON.parse(localStorage.rifle2 || '{}'),
      // a page kept without its guns' names holds the M16's alone
      kept = o.holds || (o.v >= 8 && o.moves ? { m16: o.moves } : {});
    for (const n of NAMES)
      for (const h in holds[n])
        for (const b of BARS) {
          const k = b[0],
            [lo, hi] = range(b, h, GUNS[n]),
            v = kept[n]?.[h]?.[k];
          if (Number.isFinite(v)) holds[n][h][k] = Math.max(lo, Math.min(hi, v));
        }
    if (o.skin >= 0 && o.skin < 7) skin = o.skin;
    if (GROUNDS[o.ground]) ground = o.ground;
    near = o.near !== false;
    for (const k in fit) if (SLOTS[k][o.fit?.[k]]) fit[k] = o.fit[k];
  } catch {}
  const keep = () => {
    try {
      localStorage.rifle2 = JSON.stringify({ v: 9, holds, skin, ground, near, fit });
    } catch {}
  };
  // The ready picture goes on below the screen's edge, arm and all: the game lifts it as the gun kicks and as the
  // player walks.
  const TALL = 116,
    N = 192 * TALL;
  const pictures = new Map(),
    pic = (kind, id) => {
      const g = gun(),
        k = g.name + kind + id;
      if (!pictures.has(k)) pictures.set(k, open(g[kind][id], bought(id)));
      return pictures.get(k);
    };
  const ramps = SKINS.map((r) =>
    Array.from({ length: 16 }, (_, i) => [0, 2, 4].map((k) => parseInt(r.slice(i * 6 + k, i * 6 + k + 2), 16))),
  );
  let brush = null;
  try {
    brush = handRenderer(document.createElement('canvas').getContext('webgl2', { antialias: false }), {
      w: 192,
      h: TALL,
      ss: 3,
      cols: 1,
      lines: 1,
    });
  } catch {
    $('no').hidden = false;
  }
  const REST = stand(READY),
    SQUARE = stand().R,
    chosen = () => [...KIT.sight[fit.sight].parts, ...KIT.barrel[fit.barrel].parts, ...KIT.grip[fit.grip].parts];
  // Aimed: the sight and the gun under it, two pictures that make one, for only the gun takes the player's colour;
  // and where the gun stands before the eye behind that sight.
  const sighted = () => {
    const id = KIT.sight[fit.sight].aim;
    return {
      body: join([id + ' gun', id].filter((n) => gun().aims[n]).map((n) => pic('aims', n))),
      at: { R: SQUARE, T: gun().eyes[id].map((v) => -v) },
    };
  };
  // The hand's own hold on the gun, and the one it takes on the magazine, solved once for each change.
  const solved = new Map(),
    grasp = (hold, m) => {
      const k = JSON.stringify([fit.gun, fit.mag, hold, m]);
      if (!solved.has(k)) {
        if (solved.size > 40) solved.clear();
        solved.set(k, regrip(GRIP, GRIP.from, m, ELBOW, holdsOf(gun(), fit.mag)[hold]));
      }
      return solved.get(k);
    };
  const own = () => grasp(held(), { ...move(), fingers: move().fingers / 100 }),
    onMag = () => grasp('mag', gun().clasps?.[fit.mag].move || MAGHOLD);
  // The hand drawn: held at a place of the gun's (or the magazine's) own axes, which stand before the eye as `s`
  // says. A right hand is a
  const inMirror = ({ R, T }) => ({
      R: R.map((r, i) => r.map((v, j) => (!i === !j ? v : -v))),
      T: [-T[0], T[1], T[2]],
    }),
    FROM_RIGHT = LOOKS.map((v, i) => (i === 16 ? -v : v));
  // left one drawn in a mirror, lit from the other side. Each is kept once it is drawn: most changes to a gun leave
  // its hands as they were.
  const drawn = new Map();
  function handAt(g, s, size = 1, right = 0, keep, sag, low) {
    if (!brush) return null;
    const steel = skin === 6 ? 1 : 0,
      key = JSON.stringify([g.pose, g.at, s, size, right, keep, sag, low, steel]);
    if (drawn.has(key)) return drawn.get(key);
    if (drawn.size > 90) drawn.clear();
    if (right) s = inMirror(s);
    const at = V.add(
        s.R.map((r) => V.dot(r, g.at)),
        s.T,
      ),
      u = at[2] / F;
    const o = brush.render(
        handRow(
          g.pose,
          at,
          s.R[0].map((_, j) => s.R.map((r) => r[j])),
          steel,
          { hold: HOLD, f: F, unit: HAND * size, keep, sag, right, low },
        ),
        1,
        [0, 0],
        right ? FROM_RIGHT : LOOKS,
        steel,
      ),
      hand = { v: new Float32Array(N), z: new Float32Array(N), part: new Float32Array(N) };
    for (let i = 0; i < N; i++)
      if (o[i * 4] >= 0) {
        const j = right ? i - (i % 192) + 191 - (i % 192) : i;
        hand.v[j] = o[i * 4];
        hand.part[j] = o[i * 4 + 3];
        hand.z[j] = Math.max(0.05, at[2] - o[i * 4 + 2] * u);
      }
    drawn.set(key, hand);
    return hand;
  }
  // Two hands as one picture: the nearer covers the other.
  function both(a, b) {
    if (!a || !b) return a || b;
    a = { v: a.v.slice(), z: a.z.slice(), part: a.part.slice() };
    for (let i = 0; i < N; i++) if (b.z[i] > 0 && (!a.z[i] || b.z[i] < a.z[i])) for (const k in a) a[k][i] = b[k][i];
    return a;
  }
  function layers(body, hand, at, rows = TALL) {
    const coat = skinned(fit.colour, fit.design),
      log = coat.live && [],
      lens = hand && KIT.grip[fit.grip].lens,
      image = new ImageData(stack(body, hand, ramps[skin], coat, at, 192, rows, step, log), 192, rows);
    return {
      body,
      hand,
      at,
      rows,
      image,
      coat,
      log: log && Float32Array.from(log),
      lens: lens && V.add(lens, gun().mounts.light || gun().mounts.under),
      plain: log || lens ? image.data.slice() : null,
    };
  }
  function whole(name) {
    // Aimed, no hand or arm is drawn.
    if (name === 'aim') {
      const { body, at } = sighted();
      return layers(body, null, at, 108);
    }
    return layers(
      join([...chosen(), KIT.mag[fit.mag].part].map((n) => pic('parts', n))),
      handAt(own(), REST, holdsOf(gun())[held()].size, 0, undefined, 0, 1),
      REST,
    );
  }
  const right = (s) => {
    const g = grasp('trigger', GRASP);
    return handAt(
      { ...g, pose: { ...g.pose, bend: [[24, 14], ...g.pose.bend.slice(1)] } },
      s,
      holdsOf(gun()).trigger.size,
      1,
    );
  };
  // A picture of a move: the gun as it stands in it, its magazine wherever that is, and the hand.
  function moved(all, [pose, mag, place]) {
    const s = all.stands[pose],
      size = holdsOf(gun())[held()].size || 1,
      parts = chosen().map((n) => all.part(n, pose)),
      m = mag && all.part(KIT.mag[fit.mag].part, pose + '-' + mag);
    if (m) parts.push(m);
    // The hand in a picture, before the eye; or on its way, some part of the way from its place in one picture to its
    // place in another.
    const there = ([pose, mag, place]) => {
      if (Array.isArray(place)) return passing(...place.slice(0, 2).map(there), place[2]);
      const s = all.stands[pose];
      if (place === 'own') return eyed(own(), s, { size, keep: 1, low: 1 });
      if (place === 'mag') return eyed(onMag(), carried(s, (gun().moving?.pulled || PULLED)[mag]), { sag: 0.35 });
      const h = PLACES[place](own(), onMag(), gun(), s.pull);
      return h.eye ? eyed(h, EYE, { keep: 1 }) : eyed(h, s, { sag: 1 });
    };
    const h = place && there([pose, mag, place]),
      hand = h && handAt(h, EYE, h.size, 0, 1, h.sag, h.low);
    return { ...layers(join(parts), both(right(s), hand), s) };
  }
  // How a light falls on a picture: `lamp`, from above, or `fire`, at the muzzle.
  const TALLY = [-0.03, 0.05, 0.95],
    glow = (l, which) => {
      const d = lit(
        l.image.data,
        l.body,
        l.hand,
        l.at.T.map((v, i) => v + TALLY[i]),
        which,
        192,
        l.rows,
      );
      return Object.assign(new ImageData(d, 192, l.rows), { v: d.v, fire: which === 'fire' });
    };
  let playing = 0;
  // The two pictures as they stand, so that what moves on them is drawn again without the rest.
  const shown = {},
    crop = (name) => (near && name === 'ready' ? [80, 45, 112, 63] : [0, 0, 192, 108]),
    put = (name) => {
      const c = $(name),
        [x, y, w, h] = playing ? [0, 0, 192, 108] : crop(name);
      if (c.width !== w) {
        c.width = w;
        c.height = h;
      }
      c.getContext('2d').putImageData(enliven(shown[name], step).image, -x, -y);
    };
  const draw = (name) => {
      shown[name] = whole(name);
      put(name);
    },
    icons = () => {
      for (const [i, small, w] of [
        ['sprite', 0, 128],
        ['small', 1, 64],
      ])
        $(i)
          .getContext('2d')
          .putImageData(
            new ImageData(drawIcon(skinned(fit.colour, fit.design), fit, gun(), step, small), w, (w * 7) / 16),
            0,
            0,
          );
    };
  if (!CALM)
    setInterval(() => {
      const live = DESIGNS[fit.design].live;
      if (document.hidden || (!live && !KIT.grip[fit.grip].lens)) return;
      step++;
      if (!playing && shown.ready) put('ready');
      if (live) {
        put('aim');
        icons();
      }
    }, 100);
  // Plays a move on the ready picture, once.
  async function play(cells) {
    const turn = ++playing,
      g = gun();
    try {
      const all = await opened(g);
      if (turn !== playing) return;
      const films = [];
      for (const c of cells) {
        films.push([moved(all, c), c[3]]);
        if (films.length % 3 === 0) await new Promise((r) => setTimeout(r));
        if (turn !== playing) return;
      }
      const c = $('ready');
      c.width = 192;
      c.height = 108;
      const x = c.getContext('2d');
      for (const [f, ms] of films) {
        x.putImageData(enliven(f, step).image, 0, 0);
        await new Promise((r) => setTimeout(r, ms));
        if (turn !== playing) return;
      }
    } finally {
      if (turn === playing) {
        playing = 0;
        show();
      }
    }
  }
  // Five rounds on both pictures, at the rifle's own rate, moved and lit as in the play area.
  const canvasOf = (q) => {
    const c = document.createElement('canvas');
    c.width = q.width;
    c.height = q.height;
    c.getContext('2d').putImageData(q, 0, 0);
    return c;
  };
  function burst() {
    const turn = ++playing,
      ease = KIT.grip[fit.grip].kick || 1,
      quiet = KIT.barrel[fit.barrel].quiet,
      seed = performance.now() | 0;
    const both = ['ready', 'aim'].map((n, aim) => {
      const l = enliven(whole(n), step);
      return { c: $(n), aim, view: fired(aim), gun: canvasOf(l.image), glow: canvasOf(glow(l, 'fire')) };
    });
    for (const { c, aim } of both) {
      const [l, t, w, h] = crop(aim ? 'aim' : 'ready');
      c.width = w;
      c.height = h;
      c.getContext('2d').translate(-l, -t);
    }
    let t = 0,
      last = performance.now(); // while the page is busy, as when the play area loads, the burst waits
    const frame = () => {
      if (turn !== playing) return;
      const now = performance.now();
      t += Math.min(0.05, (now - last) / 1000);
      last = now;
      const n = Math.min(4, Math.floor(t / 0.1));
      if (t > 1.3) {
        playing = 0;
        show();
        return;
      }
      const shots = Array.from({ length: n + 1 }, (_, i) => ({ age: t - i * 0.1, seed: seed + i })),
        { kick, drop, light } = jolt(shots[n].age * 1000, ease);
      for (const { c, aim, view, gun, glow } of both) {
        const x = c.getContext('2d'),
          [dx, dy] = aim ? drop : kick;
        x.clearRect(0, 0, 192, 108);
        x.drawImage(canvasOf(shoot(shots, { ...view, kick: [dx, dy] })), -shoot.SIDE, 0);
        x.drawImage(gun, dx, dy);
        if (!quiet && light) {
          x.globalAlpha = light;
          x.drawImage(glow, dx, dy);
          x.globalAlpha = 1;
        }
      }
      requestAnimationFrame(frame);
    };
    frame();
  }
  let due = 0;
  const show = () => {
    due ||= requestAnimationFrame(() => {
      due = 0;
      if (!playing) draw('ready');
      draw('aim');
      icons();
    });
  };
  const press = (box, i) => [...$(box).children].forEach((b, j) => b.setAttribute('aria-pressed', j === i));
  function sync() {
    playing = 0;
    const move = holds[NAMES[fit.gun]][held()];
    document.title = $('name').textContent = gun().name;
    $('fit-sight').firstChild.textContent = gun().scope?.name || KIT.sight[0].name;
    for (const q of BARS) {
      const [k, , , , unit] = q;
      [$(k).min, $(k).max] = range(q);
      $(k).value = move[k];
      $(k + '-n').textContent = Math.round(move[k]) + ' ' + unit;
    }
    for (const k in SLOTS) press('fit-' + k, fit[k]);
    press('hands', skin);
    press('ground', ground);
    $('near').setAttribute('aria-pressed', near);
    document.documentElement.style.setProperty('--scene', GROUNDS[ground][1]);
    keep();
    show();
    dispatchEvent(new Event('gun'));
  }
  const button = (box, text, go, colour) => {
    const b = document.createElement('button');
    if (colour) {
      b.style.setProperty('--c', colour);
      b.setAttribute('aria-label', text);
    } else b.textContent = text;
    b.onclick = () => {
      go();
      sync();
    };
    $(box).append(b);
    return b;
  };
  SKINS.forEach((r, i) =>
    i < 6
      ? button('hands', 'Skin ' + (i + 1), () => (skin = i), '#' + r.slice(60, 66))
      : button('hands', 'Bionic', () => (skin = 6)),
  );
  for (const k in SLOTS)
    SLOTS[k].forEach((q, i) => {
      const b = button('fit-' + k, q.name, () => (fit[k] = i));
      if (q.does) b.append(Object.assign(document.createElement('small'), { textContent: q.does }));
      if (k === 'colour') {
        const c = document.createElement('i');
        c.style.setProperty('--c', `rgb(${skinned(i, 0).finish[1][5]})`);
        b.prepend(c);
      }
    });
  GROUNDS.forEach(([n], i) => button('ground', n, () => (ground = i)));
  $('bars').innerHTML = BARS.map(
    ([k, n, lo, hi]) =>
      `<label for="${k}"><span>${n}</span><input id="${k}" type="range" min="${lo}" max="${hi}" step="1"><output id="${k}-n" for="${k}"></output></label>`,
  ).join('');
  for (const [k] of BARS)
    $(k).oninput = (e) => {
      move()[k] = +e.target.value;
      sync();
    };
  $('near').onclick = () => {
    near = !near;
    sync();
  };
  $('reset').onclick = () => {
    holds[NAMES[fit.gun]][held()] = { ...gun().starts[held()] };
    sync();
  };
  $('copy').onclick = async () => {
    const t =
      gun().name +
      ' ' +
      (held() === 'long' ? 'long grip' : 'grip') +
      ': ' +
      BARS.map(([k, n, , , u]) => `${n.toLowerCase()} ${Math.round(move()[k])}${u === '°' ? '' : ' '}${u}`).join(', ');
    $('said').textContent = t;
    try {
      await navigator.clipboard.writeText(t);
      $('said').textContent = 'Copied. Paste it into our chat: ' + t;
    } catch {
      $('said').textContent = 'Select and copy this into our chat: ' + t;
    }
  };
  // Dragging up and down slides the hand along the gun; dragging sideways carries it round. It keeps up with the
  // pointer.
  {
    let from = null;
    const c = $('ready');
    c.onpointerdown = (e) => {
      from = [e.clientX, e.clientY, { ...move() }];
      c.setPointerCapture(e.pointerId);
    };
    c.onpointermove = (e) => {
      if (!from) return;
      const s = c.width / c.clientWidth,
        dx = (e.clientX - from[0]) * s,
        dy = (e.clientY - from[1]) * s,
        set = (k, v) => {
          const [lo, hi] = range(BARS.find((q) => q[0] === k));
          move()[k] = Math.round(Math.max(lo, Math.min(hi, v)));
        };
      set('along', from[2].along - dy * (held() === 'long' ? 5 : 12));
      set('round', from[2].round + dx * 6);
      sync();
    };
    c.onpointerup = c.onpointercancel = () => (from = null);
  }
  sync();
  // The reload at the length the chosen magazine gives it.
  const reel = () =>
    (gun().moving?.reload || RELOAD).map(([p, m, h, t]) => [
      p,
      m,
      h,
      (t / 1000) * (gun().moving?.ms || 1500) * (fit.mag === 2 ? 0.75 : 1),
    ]);
  $('fire').onclick = burst;
  $('reload').onclick = () => play(reel());
  // What a shot is drawn from (shot.js): where the gun stands before the eye, the end of its barrel, its port. Aimed,
  // the eye is over the bore, as high as puts the muzzle under the lowest open row of the sight; its port stays the
  // gun's own height below it.
  const rimOf = (z) =>
    Array.from({ length: 108 }, (_, y) => {
      let x = 191;
      while (x >= 0 && !z[y * 192 + x]) x--;
      return x;
    });
  // Down a sniper's scope the shot comes up from below the glass, as in the game.
  const scope = () => (fit.sight ? undefined : gun().scope),
    sill = () => (scope() ? 54 + scope().glass[1] : [60, 74, 89][fit.sight]),
    fired = (aim) => {
      const b = KIT.barrel[fit.barrel],
        tip = gun().tips[b.name],
        z = 0.25,
        low = ((sill() - CY) * (tip + z)) / F,
        [x, y, to] = gun().port;
      return {
        at: aim ? { R: SQUARE, T: [0, -low, z] } : REST,
        tip,
        port: aim ? [x, y + low - 0.064, to] : [x, y, to],
        fire: b.fire,
        aimed: aim && [1.4, 1.25, 1.25][fit.sight],
        marked: fit.sight === 2 || !!scope(),
        rim: aim && rimOf(sighted().body.z),
        calm: CALM,
      };
    };
  // Where the end of the barrel is drawn: its length is in metres.
  const muzzle = () => seen(REST, [0, 0, gun().tips[KIT.barrel[fit.barrel].name]]).slice(0, 2).map(Math.round);
  window.WORKBENCH = {
    CALM,
    step: () => step,
    $,
    whole,
    moved,
    glow,
    opened: () => opened(gun()),
    reel,
    fit,
    muzzle,
    fired,
    sill,
    scope,
    variant: () => gun().variant ?? 0,
    quiet: () => !!KIT.barrel[fit.barrel].quiet,
  }; // for the play area
}
