// One pose and one set of part transforms for the workbench and the range.
// The controls own the mutable choices. The rig owns the solved hands and picture cache.
function armoryRig(state) {
  const {
    $,
    CALM,
    fit,
    model,
    foundry,
    thermal,
    rifle,
    heavy,
    shotgun,
    sidearm,
    hasVents,
    frame,
    stats,
    scope,
    finish,
    gun,
    held,
    move,
    braced = () => {},
  } = state;
  // The ready picture goes on below the screen's edge, arm and all: the game lifts it as the gun kicks and as the
  // player walks.
  const TALL = 116,
    N = 192 * TALL;
  const pictures = new Map(),
    pic = (kind, id) => {
      const g = gun(),
        k = g.name + kind + id;
      if (!pictures.has(k)) {
        if (pictures.size >= 32) pictures.delete(pictures.keys().next().value);
        const p = open(g[kind][id], bought(id));
        pictures.set(k, g.scope && id === 'iron' ? builtIn(p, kind === 'parts' ? open(g.parts.rail) : null) : p);
      }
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
  const rest = () => stand(gun().ready || READY),
    SQUARE = stand().R,
    chosen = () => [...KIT.sight[fit.sight].parts, ...KIT.barrel[fit.barrel].parts, ...KIT.grip[fit.grip].parts];
  // Aimed: the sight and the gun under it, two pictures that make one, for only the gun takes the player's colour;
  // and where the gun stands before the eye behind that sight.
  const sighted = () => {
    const id = KIT.sight[fit.sight].aim;
    const extra = [...KIT.barrel[fit.barrel].parts, ...KIT.grip[fit.grip].parts, KIT.mag[fit.mag].part].map(
      (k) => id + ' ' + k,
    );
    const layers = [id + ' gun', ...extra, id].filter((k) => gun().aims[k]).map((k) => pic('aims', k));
    const body = join(layers);
    // Keep the collimated sight picture clear through the modeled aperture.
    // The opaque housing still occludes hardware below it by depth.
    if (foundry() !== 'Dorset' && id !== 'iron') {
      const glass = layers.at(-1);
      for (let i = 0; i < 192 * 108; i++)
        if (glass.k[i] === LENS && glass.z[i] > 0 && body.z[i] > glass.z[i]) {
          for (const channel in body) body[channel][i] = glass[channel][i];
        }
    }
    return { body, at: { R: SQUARE, T: gun().eyes[id].map((v) => -v), offset: sidearm() ? 62 - CY : 0 } };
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
  const own = () => {
      const grip = held(),
        pose = move(),
        fingers = pose.fingers / 100;
      // The broad Jovian skids mask the fingertips. Relax the palm pressure
      // as the hand opens, keeping the thumb planted on the jacket.
      const off =
        ['firmament', 'warden', 'oracle'].includes(model()) && grip === 'guard' && pose.off < 0
          ? pose.off * fingers
          : pose.off;
      return grasp(grip, { ...pose, fingers, off });
    },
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
  function handAt(g, s, size = 1, right = 0, keep, sag, low, offset = 0) {
    if (!brush) return null;
    const steel = state.skin === 6 ? 1 : 0,
      // At full draw the forearm crosses the bottom diagonally. Leave room for
      // the wide side of its silhouette as well as the projected elbow.
      clearance = ['thresher', 'solstice', 'sickle'].includes(model()) && !right && s === EYE ? 11 : 6,
      key = JSON.stringify([g.pose, g.at, s, size, right, keep, sag, low, steel, offset, clearance]);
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
          { hold: g.pose.hold || HOLD, f: F, unit: HAND * size, keep, sag, right, low, clearance },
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
        const index = j + offset * 192;
        if (index >= N) continue;
        hand.v[index] = o[i * 4];
        hand.part[index] = o[i * 4 + 3];
        hand.z[index] = Math.max(0.05, at[2] - o[i * 4 + 2] * u);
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
  function layers(body, hand, at, rows = TALL, still = 0) {
    const coat = finish(),
      log = coat.live && [],
      lens = hand && !(model() === 'warden' && at.pull) && KIT.grip[fit.grip].lens,
      image = new ImageData(
        stack(body, hand, ramps[state.skin], coat, at, 192, rows, state.step, log, still),
        192,
        rows,
      );
    return {
      body,
      hand,
      at,
      rows,
      image,
      coat,
      log: log && Float32Array.from(log),
      lens: lens && V.add(lens, gun().mounts.laser || gun().mounts.light || gun().mounts.under),
      plain: log || lens ? image.data.slice() : null,
    };
  }
  let carmineRigs = {};
  const twoHands = (aim) => {
    const k = JSON.stringify([model(), aim, braced()]);
    if (!carmineRigs[k] && Object.keys(carmineRigs).length > 20) carmineRigs = {};
    return (carmineRigs[k] ??= carmineGrips(aim, gun(), braced()));
  };
  const trigger = (s) => {
    const g = twoHands(false).trigger;
    return handAt(g, s, g.size, 1, 0.74, 0.78, 1);
  };
  function bracedHands(s, offset = 0) {
    const { trigger, support } = twoHands(!!offset);
    const pose = (g) => handAt(g, s, g.size, g.right, 0.74, 0.78, 1, offset);
    const a = pose(trigger),
      b = pose(support);
    if (!a || !b) return null;
    const h = both(a, b),
      side = (h.side = new Uint8Array(N));
    for (let i = 0; i < N; i++) {
      if (!h.z[i]) continue;
      if (state.skin !== 6) h.v[i] = Math.min(15, Math.max(0, 1.21 * h.v[i] - 1.16));
      side[i] = a.z[i] === h.z[i] ? 1 : 2;
    }
    // Occlusion only between the two palms. The shader already handles
    // fingers on the same hand. Leave the cached skin/metal layers intact.
    for (let i = 192; i < N; i++)
      if (side[i])
        for (const j of [i - 192, i - 1, i + 1]) {
          if (side[j] && side[j] !== side[i] && h.z[i] > h.z[j] + 0.003) {
            h.v[i] -= 2.4;
            break;
          }
        }
    return h;
  }
  function undertowRing(l) {
    const dot = (x, y, c) => l.image.data.set([...c, 255], ((y + 62) * 192 + 96 + x) * 4);
    for (let x = -5; x <= 4; x++) {
      dot(x, 5, Math.abs(x) < 3 ? [167, 194, 210] : [33, 45, 54]);
      dot(x, 6, Math.abs(x) < 2 ? [255, 87, 69] : [52, 65, 76]);
    }
    for (let y = -5; y <= 5; y++)
      for (let x = -5; x <= 5; x++) {
        const r = Math.hypot(x, y);
        if (r >= 4.12 && r <= 5.1) dot(x, y, y < 2 ? [201, 241, 255] : [74, 137, 255]);
        if (r === 1) dot(x, y, [236, 65, 62]);
        if (r === 0) dot(x, y, [255, 226, 193]);
      }
    if (l.plain) l.plain.set(l.image.data);
    return l;
  }
  function whole(name) {
    if (name === 'aim') {
      const { body, at } = sighted();
      const l = layers(body, sidearm() ? bracedHands(at, at.offset) : null, at, gun().aimRows || 108);
      return model() === 'undertow' && !fit.sight ? undertowRing(l) : l;
    }
    const body = join([...chosen(), KIT.mag[fit.mag].part].map((n) => pic('parts', n)));
    const h = sidearm() ? bracedHands(rest()) : handAt(own(), rest(), holdsOf(gun())[held()].size, 0, undefined, 0, 1);
    return layers(body, h, rest(), TALL, thermal() && !sidearm() ? 1 : 0);
  }
  const right = (s) => {
    // Tuck the trigger elbow under the rolled drum without changing the finger pose.
    const braced = hasVents(),
      tucked = braced || ['thresher', 'solstice', 'sickle'].includes(model());
    const g = grasp('trigger', braced ? { ...GRASP, along: 3 } : GRASP);
    const index = braced ? [50, 61] : [24, 14];
    const pose = { ...g.pose, bend: [index, ...g.pose.bend.slice(1)] };
    return handAt(
      { ...g, pose },
      s,
      holdsOf(gun()).trigger.size,
      1,
      tucked ? 0.74 : undefined,
      tucked ? 0.78 : 0,
      tucked ? 1 : 0,
    );
  };
  // A picture of a move: the gun as it stands in it, its magazine wherever that is, and the hand.
  function moved(all, [pose, mag, place, , vent]) {
    // End on the actual idle composite, including its hand shadow and edge cleanup.
    if (
      (pose === 'home' && (hasVents() || sidearm() || foundry() === 'Jovian')) ||
      (pose === 'rest' && (gun().pump || foundry() === 'Saturnian'))
    )
      return whole('ready');
    const s = all.stands[pose],
      size = holdsOf(gun())[held()].size || 1,
      parts = chosen().map((n) => all.part(n, pose)),
      m = mag && all.part(KIT.mag[fit.mag].part, pose + '-' + mag);
    if (m) parts.push(m);
    // The hand in a picture, before the eye; or on its way, some part of the way from its place in one picture to
    // its place in another.
    const there = ([pose, mag, place]) => {
      if (Array.isArray(place)) return passing(...place.slice(0, 2).map(there), place[2]);
      const s = all.stands[pose];
      if (place === 'own') {
        const contact = gun().pump && s.pull ? shifted(own(), [0, 0, -s.pull]) : own();
        return eyed(contact, s, { size, keep: 1, low: 1 });
      }
      if (place === 'mag' || place === 'cap' || place === 'open') {
        let grip = onMag();
        // Letting go of what it carried: the fingers spring open and the palm comes off it.
        if (place === 'open') grip = shifted(grip, [-0.014, 0.006, 0], 0.45);
        if (place === 'cap') {
          // Keep the grip solver's cached pose intact when releasing the cell.
          const cap = gun().clasps[fit.mag].cap;
          grip = shifted(grip, [0, 0, 0], cap.open);
          grip.at = V.add(gun().mounts.well, cap.at);
          grip.pose.turn = cap.turn.map((deg) => (deg * Math.PI) / 180);
          grip.pose.lay = undefined;
          grip.pose.thumb = cap.thumb;
        }
        return eyed(
          grip,
          carried(s, (gun().moving?.pulled || PULLED)[mag]),
          foundry() === 'Jovian' ? { sag: 0.85, low: 1 } : { sag: 0.35 },
        );
      }
      const h = PLACES[place](own(), onMag(), gun(), s.pull);
      return h.eye ? eyed(h, EYE, { keep: 1 }) : eyed(h, s, { sag: 1 });
    };
    const planted = (hasVents() || sidearm()) && place === 'own',
      h = !planted && place && there([pose, mag, place]),
      hand =
        planted && !sidearm()
          ? handAt(own(), s, holdsOf(gun())[held()].size, 0, undefined, 0, 1)
          : h && handAt(h, EYE, h.size, 0, 1, h.sag, h.low);
    const hands = sidearm() ? (planted || hasVents() ? bracedHands(s) : both(trigger(s), hand)) : both(right(s), hand);
    const l = layers(join(parts), hands, foundry() === 'Jovian' ? { ...s, cel: true } : s);
    if (vent) bankExhaust(l, s, vent, { heavy, rifle, shotgun, sidearm });
    return l;
  }
  // How a light falls on a picture: `lamp`, from above, or `fire`, at the muzzle.
  const TALLY = [-0.03, 0.05, 0.95],
    glow = (l, which) => {
      const photonic = which === 'fire' && (foundry() === 'Saturnian' ? 'jade' : hasVents());
      const blue = which === 'fire' && (model() === 'oracle' || model() === 'undertow');
      const tip = (photonic || blue) && gun().tips[KIT.barrel[fit.barrel].name];
      const light = l.at.T.map((v, i) => v + (photonic || blue ? l.at.R[i][2] * tip : TALLY[i]));
      const d = lit(l.image.data, l.body, l.hand, light, which, 192, l.rows, photonic, blue);
      return Object.assign(new ImageData(d, 192, l.rows), { v: d.v, fire: which === 'fire', photonic, blue });
    };
  // Match SG3's 768 × 432 handgun view. The range owns this transform
  // during gameplay. The bench applies it to its own two canvases only.
  function carmineSightView(ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.translate(96, 54);
    ctx.scale(1.25, 1.25);
    ctx.translate(-96, -62);
  }
  // Five rounds on both pictures, at the rifle's own rate, moved and lit as in the play area.
  const canvasOf = (q) => {
    const c = document.createElement('canvas');
    c.width = q.width;
    c.height = q.height;
    c.getContext('2d').putImageData(q, 0, 0);
    return c;
  };
  // The range and workbench use the clipped R5 firing clock. Preserve the
  // first exposure through a fast volley, then select a complete recoil pose.
  function shotPhase(age, interval) {
    const duration = Math.min(320, Math.max(56, interval)),
      hold = Math.min(20, duration * 0.25);
    return age >= duration
      ? 320
      : duration === 320
        ? age
        : age < hold
          ? 0
          : 20 + (300 * (age - hold)) / (duration - hold);
  }
  // A handgun's kick is drawn from its model once its moves are open (moves.js), each picture when it is first shown.
  function recoilProfile() {
    if (!sidearm()) return kickFor(frame(), model());
    const all = gun().opened,
      kept = [];
    return carmineProfile(
      rest(),
      gun().tips[KIT.barrel[fit.barrel].name],
      all &&
        ((n) => {
          if (!kept[n]) {
            const l = enliven(moved(all, ['jump' + n, 'in', 'own']), state.step);
            kept[n] = [canvasOf(l.image), canvasOf(glow(l, 'fire'))];
          }
          return kept[n];
        }),
    );
  }
  function prepareShot(seed, canvases = [$('ready'), $('aim')], close = state.near, profile = recoilProfile()) {
    const variant = frame(),
      claret = hasVents(),
      jovian = foundry() === 'Jovian',
      quiet = !!KIT.barrel[fit.barrel].quiet;
    const ease = KIT.grip[fit.grip].kick || 1,
      held = whole('ready');
    const spacing = 60 / stats().rpm / (variant === 1 ? 2.25 : 1),
      count = heavy() || model() === 'firmament' ? (variant === 3 ? 8 : 3) : variant <= 3 ? (variant === 1 ? 3 : 5) : 1;
    const interval = 60000 / stats().rpm,
      clipRecoil = model() === 'thresher' || (claret && !rifle() && !shotgun() && !sidearm());
    const sky = document.createElement('canvas');
    sky.width = 192 + shoot.SIDE * 2;
    sky.height = 136;
    const layer = sky.getContext('2d');
    const both = ['ready', 'aim'].map((name, aim) => {
      const l = enliven(aim ? whole(name) : held, state.step),
        c = canvases[aim];
      const [x, y, w, h] = close && !aim ? [80, 45, 112, 63] : [0, 0, 192, 108];
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      ctx.translate(-x, -y);
      ctx.imageSmoothingEnabled = false;
      if (aim && sidearm()) carmineSightView(ctx);
      return { ctx, aim, view: fired(aim), gun: canvasOf(l.image), fire: canvasOf(glow(l, 'fire')) };
    });
    function draw(t) {
      const n = Math.min(count - 1, Math.floor(t / spacing + 1e-7));
      const shots = Array.from({ length: n + 1 }, (_, i) => ({ age: Math.max(0, t - i * spacing), seed: seed + i }));
      const age = shots[n].age * 1000,
        phase = clipRecoil ? shotPhase(age, interval) : age;
      const { kick, drop, light } = jolt(jovian ? pressureTime(shots[n].age) : phase, ease, profile);
      for (const { ctx, aim, view, gun, fire } of both) {
        const wrist = profile.draw,
          cel = wrist ? carmineCel(jovian ? pressureTime(shots[n].age) : phase) : 0;
        const [dx, dy] = wrist
          ? profile.socket(profile, cel, aim ? CARMINE_BORE : profile.tip, !!aim)
          : aim
            ? drop
            : kick;
        ctx.clearRect(0, 0, 192, 108);
        layer.putImageData(shoot(shots, { ...view, kick: [dx, dy] }), 0, 0);
        ctx.drawImage(sky, -shoot.SIDE, 0);
        if (wrist) {
          wrist(ctx, profile, cel, gun, fire, quiet || CALM ? 0 : light, !!aim);
          continue;
        }
        ctx.drawImage(gun, dx, dy);
        if (!quiet && light && (foundry() === 'Dorset' || !CALM)) {
          ctx.globalAlpha = light;
          ctx.drawImage(fire, dx, dy);
          ctx.globalAlpha = 1;
        }
      }
      return { shots, phase, age, n };
    }
    return {
      draw,
      spacing,
      count,
      variant,
      quiet,
      duration: (count - 1) * spacing + (sidearm() ? 0.86 : rifle() || shotgun() ? 1.08 : 0.85),
    };
  }
  // Match SG3's reloadTime and frame lookup in the range. Only the artwork
  // steps at 15 Hz. The fitted timer, audio and render loop run independently.
  function ventCel(cells, ageMs) {
    const duration = cells.reduce((total, c) => total + c[3], 0);
    const tick = Math.floor((Math.max(0, ageMs) * 15) / 1000 + 1e-7);
    if (tick + 1 >= (duration * 15) / 1000 - 1e-7) return cells.length - 1;
    let ms = (tick * 1000) / 15;
    for (let i = 0; i < cells.length - 1; i++) {
      if (ms < cells[i][3]) return i;
      ms -= cells[i][3];
    }
    return cells.length - 1;
  }
  // The reload at the length the chosen magazine gives it.
  const reel = () => {
    const moves = gun().moving,
      entries = moves?.reload || RELOAD;
    const cell = foundry() === 'Saturnian';
    if (cell || heavy() || rifle() || shotgun() || gun().name === 'Carmine') {
      // The range subtracts floating point milliseconds one hold at a time.
      // Bias the interior cuts 10 microseconds early so subtraction cannot
      // keep an old frame on the clock boundary. The final hold absorbs it.
      const seconds = stats().reload * (cell && fit.mag === 2 ? 0.75 : 1);
      const count = Math.round(seconds * 15);
      const cut = (i) => (i === count ? 1000 * seconds : (i * 1000) / 15 - (i > 0 ? 0.01 : 0));
      return Array.from({ length: count }, (_, i) => {
        // Preserve the short draw before the first purge on the 23-frame cycle.
        const k =
          moves?.vents && rifle() && count === 23 && i === 5 ? 6 : Math.round((i * (entries.length - 1)) / (count - 1));
        return [...entries[k].slice(0, 3), cut(i + 1) - cut(i), moves.vents?.[k]];
      });
    }
    return entries.map(([p, m, h, t], i) => [
      p,
      m,
      h,
      t * stats().reload * (fit.mag === 2 ? 0.75 : 1),
      moves?.vents?.[i],
    ]);
  };
  // What a shot is drawn from (shot.js): where the gun stands before the eye, the end of its barrel, its port.
  // Aimed, the eye is over the bore,
  // as high as puts the muzzle under the lowest open row of the sight; its port stays the gun's own height below it.
  const rimOf = (z) =>
    Array.from({ length: 108 }, (_, y) => {
      let x = 191;
      while (x >= 0 && !z[y * 192 + x]) x--;
      return x;
    });
  const SILL = [60, 74, 89, 94],
    sill = () =>
      sidearm()
        ? [72, 74, 89, 94]
        : foundry() === 'Jovian'
          ? [60, 74, 81, 76]
          : foundry() === 'Saturnian'
            ? [60, 74, 83, 92]
            : gun().scope
              ? [54 + gun().scope.glass[1], 74, 89]
              : rifle()
                ? [60, 74, 89, 91]
                : SILL,
    fired = (aim) => {
      const b = KIT.barrel[fit.barrel],
        tip = gun().tips[b.name],
        z = 0.25,
        low = ((sill()[fit.sight] - CY) * (tip + z)) / F,
        [x, y, to] = gun().port;
      return {
        at: aim ? { R: SQUARE, T: [0, -low, z] } : rest(),
        tip,
        port: aim ? [x, y + low - 0.064, to] : [x, y, to],
        fire: hasVents() && b.fire === 'star' ? 'pulse' : b.fire,
        kind: foundry(),
        id: model(),
        tempered: model() === 'oracle' && frame() === 5,
        parallax: model() === 'oracle' && fit.sight === 3,
        aggressive: model() === 'firmament' && frame() === 3,
        quickdraw: sidearm() && frame() === 9,
        concussion: (shotgun() || model() === 'warden') && frame() === 7,
        impact: frame() === 2,
        powered: frame() === 4,

        aimed: aim && [1.4, 1.25, 1.25, 1.25][fit.sight],
        marked: fit.sight >= 2 || !!scope(),
        rim: aim && rimOf(sighted().body.z),
        calm: CALM,
      };
    };
  // Where the end of the barrel is drawn: its length is in metres.
  const muzzle = () =>
    seen(rest(), [0, 0, gun().tips[KIT.barrel[fit.barrel].name]])
      .slice(0, 2)
      .map(sidearm() ? Math.floor : Math.round);

  return {
    whole,
    moved,
    glow,
    carmineSightView,
    canvasOf,
    shotPhase,
    recoilProfile,
    prepareShot,
    reel,
    ventCel,
    sill,
    fired,
    muzzle,
  };
}
