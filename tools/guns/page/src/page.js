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
  const SLOTS = {
    gun: Object.values(GUNS),
    ...KIT,
    frame: [{ name: 'I' }, { name: 'II' }],
    colour: COLOURS,
    design: DESIGNS,
  };
  // The step of what moves; it stands still for a person who has asked their machine for less motion.
  let step = 0;
  const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const GROUNDS = [
    ['Dark', '#1c1f26'],
    ['Grey', '#4a5058'],
    ['Bright', '#a9b4bb'],
  ];
  const NAMES = Object.keys(GUNS);
  const saveKey = 'rifle2';
  // Each gun keeps its own holds.
  let holds = Object.fromEntries(NAMES.map((n) => [n, structuredClone(GUNS[n].starts)])),
    skin = 3,
    ground = 1,
    near = false,
    fit = {
      gun: Math.max(0, NAMES.indexOf('equinox')),
      sight: 0,
      barrel: 0,
      grip: 0,
      mag: 0,
      frame: 0,
      colour: 0,
      design: 0,
    };
  const model = () => NAMES[fit.gun],
    foundry = () => maker(model()),
    thermal = () => foundry() === 'Crimson';
  const longGlass = (name) => name === 'rouge' || name === 'solstice';
  const rifle = () => longGlass(model()),
    heavy = () => model() === 'sanguine' || model() === 'thresher',
    shotgun = () => model() === 'insurgent' || model() === 'sickle',
    sidearm = () => !!gun().pistol,
    frameReservoir = () => sidearm() && !thermal(),
    hasVents = thermal;
  const frame = () => ((gun().variant || 0) & ~1) + fit.frame,
    stats = () => ARMORY.types[frame()];
  const sightOf = () => fit.sight;
  const scope = () => {
    if (fit.sight !== 3) return fit.sight ? undefined : gun().scope;
    const radius = sill()[fit.sight] - 54;
    return { ...KIT.sight[3], glass: [radius, radius, radius] };
  };
  const finish = () => skinned(fit.colour, fit.design, foundry(), model());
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
    const o = JSON.parse(localStorage[saveKey] || '{}'),
      kept = o.holds || (o.v >= 8 && o.moves ? { m16: o.moves } : {});
    // before there were two guns, every hold was the M16's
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
    near = !!o.near;
    for (const k in fit) if (Number.isInteger(o.fit?.[k]) && SLOTS[k][o.fit[k]]) fit[k] = o.fit[k];
    if (NAMES.includes(o.model)) fit.gun = NAMES.indexOf(o.model);
    if (!Number.isInteger(o.fit?.sight)) fit.sight = rifle() ? 3 : 0;
    if (!Number.isInteger(o.fit?.frame)) fit.frame = (gun().variant || 0) & 1;
  } catch {}
  const keep = () => {
    try {
      localStorage[saveKey] = JSON.stringify({ v: 10, model: model(), holds, skin, ground, near, fit });
    } catch {}
  };
  const {
    whole,
    moved,
    glow,
    carmineSightView,
    canvasOf,
    shotPhase,
    recoilProfile,
    prepareShot,
    reel,
    sill,
    fired,
    muzzle,
  } = armoryRig({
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
    get skin() {
      return skin;
    },
    get near() {
      return near;
    },
    get step() {
      return step;
    },
  });
  let playing = 0,
    sequence = 0;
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
      const ctx = c.getContext('2d'),
        img = enliven(shown[name], step).image;
      if (name === 'aim' && sidearm()) {
        ctx.save();
        ctx.resetTransform();
        ctx.clearRect(0, 0, w, h);
        carmineSightView(ctx);
        ctx.drawImage(canvasOf(img), 0, 0);
        ctx.restore();
      } else ctx.putImageData(img, -x, -y);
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
          .putImageData(new ImageData(drawIcon(finish(), fit, gun(), step, small), w, (w * 7) / 16), 0, 0);
    };
  if (!CALM)
    setInterval(() => {
      const live = DESIGNS[fit.design].live;
      if (document.hidden || (!live && !KIT.grip[fit.grip].lens)) return;
      step++;
      if (!playing && shown.ready) put('ready');
      if (live) {
        if (!playing) put('aim');
        icons();
      }
    }, 100);
  // Use a single clock for the sound and the drawings. A browser that misses a
  // frame catches up at the next one instead of delaying the final locking click.
  let ventSound = null,
    fireSound = null;
  function cancelVent() {
    if (fireSound) {
      fireSound.stop();
      fireSound = null;
    }
    if (ventSound) {
      ventSound.stop();
      ventSound = null;
    }
    const box = $('views');
    if (!box.classList.contains('venting')) return;
    box.classList.remove('venting');
    box.querySelector('figcaption').textContent = 'Ready';
    $('reload').removeAttribute('aria-busy');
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
  async function play(cells) {
    cancelVent();
    const turn = (playing = ++sequence),
      g = gun(),
      focus = hasVents();
    const startSound = window.armoryCue?.(frame(), 'reload', model());
    try {
      if (focus) {
        $('views').classList.add('venting');
        $('views').querySelector('figcaption').textContent = 'Preparing vent…';
        $('reload').setAttribute('aria-busy', 'true');
      }
      const all = await opened(g);
      if (turn !== playing) return;
      const films = [],
        stepped = focus || foundry() === 'Saturnian';
      let duration = 0,
        previous;
      for (const c of cells) {
        duration += c[3];
        // A held drawing is one composite. No second hand render or in-between.
        const key = stepped && JSON.stringify([c[0], c[1], c[2], c[4]]);
        const l = stepped && key === previous ? films.at(-1).l : moved(all, c);
        films.push({ l, end: duration });
        previous = key;
        if (films.length % 3 === 0) await new Promise((r) => setTimeout(r));
        if (turn !== playing) return;
      }
      const sound = await startSound;
      if (turn !== playing) return;
      const c = $('ready'),
        [sx, sy, sw, sh] = crop('ready');
      c.width = sw;
      c.height = sh;
      const x = c.getContext('2d');
      if (focus) {
        $('views').querySelector('figcaption').textContent = 'Venting';
        $('reload').removeAttribute('aria-busy');
      }
      if (sound) ventSound = sound({ durationScale: foundry() === 'Saturnian' && fit.mag === 2 ? 0.75 : 1 });
      const start = performance.now();
      let last = -1;
      for (;;) {
        const t = performance.now() - start;
        if (t >= duration || turn !== playing) break;
        let i = stepped ? ventCel(cells, t) : Math.max(last, 0);
        if (!stepped) while (i + 1 < films.length && films[i].end <= t) i++;

        if (films[last]?.l !== films[i].l) x.putImageData(enliven(films[i].l, step).image, -sx, -sy);
        last = i;
        await new Promise((done) => requestAnimationFrame(done));
      }
    } finally {
      if (turn === playing) {
        playing = 0;
        cancelVent();
        show();
      }
    }
  }
  // A cold two-hand render can outlast the whole kick on a slow GPU. Build
  // each wrist pose once per selection, before the audio clock can run.
  // The workbench and the range wait on the same current selection.
  let wrist;
  function warmRecoil() {
    if (!sidearm()) return recoilProfile();
    if (wrist) return wrist;
    const current = gun();
    const pending = (async () => {
      await opened(current);
      if (wrist !== pending) return;
      const profile = recoilProfile();
      for (let i = 0; i < JUMPS.length; i++) {
        if (wrist !== pending) return;
        profile.frames(i);
        if (i + 1 < JUMPS.length) await new Promise((done) => setTimeout(done));
      }
      return profile;
    })();
    wrist = pending;
    return pending;
  }
  async function burst() {
    cancelVent();
    const turn = (playing = ++sequence),
      stepped = hasVents() || foundry() === 'Saturnian';
    const startSound = window.armoryCue?.(frame(), 'fire', model());
    const profile = await warmRecoil();
    if (turn !== playing) return;
    const plan = prepareShot(performance.now() | 0, undefined, near, profile);
    const sound = await startSound;
    if (turn !== playing) return;
    if (sound) fireSound = sound(plan);
    const start = performance.now();
    let last = start,
      t = 0;
    const animate = () => {
      if (turn !== playing) return;
      const now = performance.now();
      t = stepped ? (now - start) / 1000 : t + Math.min(0.05, (now - last) / 1000);
      last = now;
      if (t > plan.duration) {
        playing = 0;
        fireSound = null;

        show();
        return;
      }
      plan.draw(t);
      requestAnimationFrame(animate);
    };
    animate();
  }
  let due = 0;
  const show = () => {
    due ||= requestAnimationFrame(() => {
      due = 0;
      if (!playing) {
        draw('ready');
        draw('aim');
      }
      icons();
    });
  };
  const press = (box, i) => [...$(box).children].forEach((b, j) => b.setAttribute('aria-pressed', j === i));
  function legal(k, i) {
    if (k === 'sight') return gun().pistol ? i === 0 : i === 3 ? rifle() : i >= 0 && i <= 2;
    if (k === 'mag' && frameReservoir()) return i === fit.frame;
    if ((k === 'grip' && gun().pistol) || (k === 'mag' && thermal())) return i === 0;
    return true;
  }
  function sync() {
    playing = 0;
    cancelVent();
    for (const k of ['sight', 'grip', 'mag']) {
      if (k === 'mag' && frameReservoir()) fit.mag = fit.frame;
      if (!legal(k, fit[k])) fit[k] = 0;
      const list = $('fit-' + k);
      Array.from(list.children, (el, i) => (el.disabled = el.hidden = !legal(k, i)));
      list.parentElement.hidden = (k === 'grip' && !!gun().pistol) || (k === 'mag' && (thermal() || sidearm()));
    }
    $('fine').hidden = !!gun().pistol;
    $('ready').style.cursor = gun().pistol ? 'auto' : 'grab';
    const beam = foundry() === 'Saturnian';
    $('reload').textContent = beam ? 'Recharge' : thermal() ? 'Vent core' : 'Reload';
    $('fire').textContent = frame() <= 3 ? 'Fire burst' : 'Fire';
    const spec = ARMORY.founders[foundry()];
    document.documentElement.style.setProperty('--sig', spec.color);
    $('maker').textContent = spec.full;
    $('series').textContent = (heavy() ? 'LMG' : stats().family) + ' / ' + spec.tech;
    const info = stats(),
      mag = fit.mag === 1 && !sidearm() ? [48, 32, 32, 64, 6, 15, 8, 12, 8, 12][frame()] : info.mag;
    $('ratings').innerHTML = [
      ['Damage', info.damage],
      ['RPM', info.rpm],
      ['Range', info.range * (fit.grip === 2 ? 1.25 : 1) + ' m'],
      [thermal() ? 'To vent' : 'Loaded', mag],
      [thermal() ? 'Vent' : 'Reload', +(info.reload * (fit.mag === 2 ? 0.75 : 1)).toFixed(3) + ' s'],
    ]
      .map(([k, v]) => '<div><small>' + k + '</small><b>' + v + '</b></div>')
      .join('');
    $('tech').textContent = spec.intrinsic;
    $('rule').textContent = spec.rule;
    $('trait').textContent = stats().note;
    for (const [i, b] of Array.from($('fit-frame').children).entries())
      b.textContent = ARMORY.types[(frame() & ~1) + i].name;
    $('maglabel').textContent = model() === 'thresher' ? 'Charge drum' : beam ? 'Charge cell' : 'Magazine';
    const factoryButton = $('fit-colour').firstChild;
    factoryButton.lastChild.textContent = 'Factory';
    factoryButton
      .querySelector('i')
      .style.setProperty('--c', 'rgb(' + skinned(0, 0, foundry(), model()).finish[1][8] + ')');
    $('fit-mag').firstChild.textContent = frame() >> 1 === 1 ? 'Drum' : 'Basic';
    $('fit-sight').children[1].textContent = beam ? 'Arc red dot' : thermal() ? 'Cinder red dot' : 'Red dot';
    $('fit-sight').children[3].textContent =
      model() === 'solstice' ? 'Penumbra 2.25×' : model() === 'rouge' ? 'Ruby 2.25×' : 'Long 2.25×';
    $('fit-sight').children[2].textContent = beam ? 'Meridian 2×' : thermal() ? 'Garnet 2×' : 'Optic 2×';
    $('fit-sight').firstChild.textContent = gun().scope?.name || KIT.sight[0].name;
    // Each revolver pairs its cylinder with its frame. Show it on that choice.
    const slots = ['sight', 'grip', 'mag', 'barrel'];
    if (frameReservoir()) slots.push('frame');
    for (const slot of slots) {
      const ids = globalThis.ATTACHMENTS?.byGun[model()]?.[slot === 'frame' ? 'mag' : slot];
      Array.from($('fit-' + slot).children).forEach((button, i) => {
        const id = ids?.[i],
          src = globalThis.ATTACHMENTS?.icons[id];
        button.querySelector('img')?.remove();
        if (src) button.prepend(Object.assign(document.createElement('img'), { alt: '', src, width: 64, height: 28 }));
      });
    }
    $('slotname').textContent = $('fit-sight').children[fit.sight].textContent;
    $('fit-gun')
      .querySelectorAll('button')
      .forEach((el, i) => (el.hidden = NAMES[i] === 'test' || maker(NAMES[i]) !== foundry()));
    $('make').value = foundry();
    $('picker').value = String(fit.gun);
    $('rangeName').textContent = gun().name + ' / ' + stats().name;
    $('near').textContent = near ? 'Full view' : 'Close up';
    const move = holds[NAMES[fit.gun]][held()];
    document.title = $('name').textContent = model() === 'm16' ? 'Sentry · M16' : gun().name;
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
    wrist = undefined;
    if (sidearm()) {
      const selected = gun();
      const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 16));
      idle(() => {
        if (gun() === selected && !playing) warmRecoil();
      });
    }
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
      const b = button('fit-' + k, q.name, () => {
        if (k === 'gun') {
          if (fit.gun !== i) {
            if (frameReservoir()) fit.mag = 0;
            if (longGlass(NAMES[i])) fit.sight = 3;
            fit.frame = (q.variant || 0) & 1;
          }
          for (const item of Object.values(GUNS)) if (item !== q) delete item.opened;
        }
        fit[k] = i;
      });
      if (k === 'gun' && NAMES[i] !== 'test') {
        const c = document.createElement('canvas');
        c.width = 64;
        c.height = 28;
        b.prepend(c);
        c.getContext('2d').putImageData(
          new ImageData(
            drawIcon(
              skinned(0, 0, maker(NAMES[i]), NAMES[i]),
              { sight: NAMES[i] === 'solstice' ? 3 : 0, grip: 0, mag: 0, barrel: 0 },
              q,
              0,
              true,
            ),
            64,
            28,
          ),
          0,
          0,
        );
        b.style.order = FOUNDERS[maker(NAMES[i])].indexOf(NAMES[i]);
        if (NAMES[i] === 'm16') b.lastChild.textContent = 'Sentry · M16';
      }
      if (q.does) b.append(Object.assign(document.createElement('small'), { textContent: q.does }));
      if (k === 'colour') {
        const c = document.createElement('i');
        c.style.setProperty('--c', `rgb(${skinned(i, 0).finish[1][5]})`);
        b.prepend(c);
      }
    });
  for (const [brand, ids] of Object.entries(FOUNDERS)) {
    const opt = document.createElement('optgroup');
    opt.label = brand;
    for (const id of ids)
      if (GUNS[id])
        opt.append(
          new Option((id === 'm16' ? 'Sentry · M16' : GUNS[id].name) + ' · ' + brand, String(NAMES.indexOf(id))),
        );
    $('picker').append(opt);
  }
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
      if (gun().pistol) return;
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
  $('make').onchange = (e) => {
    const i = NAMES.findIndex(
      (n) => maker(n) === e.target.value && n !== 'test' && (GUNS[n].variant || 0) >> 1 === frame() >> 1,
    );
    const first = NAMES.indexOf(FOUNDERS[e.target.value][0]);
    $('fit-gun').children[i >= 0 ? i : first].click();
  };
  $('picker').onchange = (e) => $('fit-gun').children[+e.target.value].click();
  $('factory').onclick = () => {
    Object.assign(fit, { sight: rifle() ? 3 : 0, grip: 0, barrel: 0, mag: 0, colour: 0, design: 0 });
    sync();
  };
  sync();
  $('fire').onclick = burst;
  $('reload').onclick = () => play(reel());
  window.WORKBENCH = {
    CALM,
    warmRecoil,
    recoilProfile,
    get mark() {
      return sidearm() ? 62 : 54;
    },
    prepareShot,
    shotPhase,
    hand: () => skin,
    step: () => step,
    $,
    whole,
    moved,
    glow,
    opened: () => opened(gun()),
    reel,
    ventCel,
    fit,
    muzzle,
    fired,
    get SILL() {
      return sill();
    },
    variant: frame,
    foundry,
    sightOf,
    scope,
    sill: () => sill()[fit.sight],
    model,
    legal,
    finish,
    quiet: () => !!KIT.barrel[fit.barrel].quiet,
  }; // for the play area
}
