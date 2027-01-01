'use strict';
const lore = [
  [
    'Sol',
    'collapse',
    'The last days of Mars',
    'A black hole opened deep inside Mars. When it swallowed the Solar System, the surviving foundries took their fleets into deep space. They crossed into Andromeda looking for a world that could sustain them.',
  ],
  [
    'Raum',
    'city',
    'A name from Mars',
    'Mateo Raum led the Crimson Foundry. He vanished when Mars fell. The survivors named their new planet after him. Today, the four Foundries share one city on Raum. Each has a district of its own in Sol Court.',
  ],
  [
    'Deep Reach',
    'ruin',
    'The empty fleet',
    'Deep Reach vessels tore out of hyperspace, struck ships in orbit and crashed on Raum. Every crew was missing. Searchers heard a low hum inside the wrecks. When they began to die, the Foundries sealed the ships.',
  ],
  [
    'Axis',
    'spires',
    'A world remade',
    'A wave spreads out from the Axis. It changes everything in its path, from the roots of trees to the people sheltering under them. Survivors call these creatures the Lattice. Deep Reach calls it judgment.',
  ],
];
options(
  '#historyTabs',
  lore.map((x) => x[0]),
  (i) => {
    const [, img, title, copy] = lore[i],
      picture = $('#lorePicture');
    picture.src = assets[img][2];
    $('#historyText').innerHTML = '<h3>' + title + '</h3><p>' + copy + '</p>';
  },
);

// Each atlas uses the source frame grid and timing.
const specimens = [
  [
    'bulwark',
    'Bulwark',
    'Break both shoulders',
    'Shoot the amber growths on its shoulders. Break the brood pods before Skitterlings hatch. Once both shoulders are down, aim for the exposed core in its chest.',
  ],
  [
    'husk',
    'Husk',
    'Break its grip',
    'Some still wear scraps of uniform. A Husk can charge, climb after you and grab you. Jump to break free, even when you’re out of stamina. If it grabs a squadmate, shoot the Husk.',
  ],
  [
    'skitter',
    'Skitterling',
    'Check the vents',
    'Skitterlings can leap across a corridor or drop from a vent. They can climb the same ledges you can. If one latches on, jump to shake it loose.',
  ],
  [
    'flicker',
    'Flicker',
    'Interrupt the beam',
    'A dashed line follows you while this ranged Husk charges its beam. Three hits in one charge stop the first Flicker in the wreck. If the line goes solid, step aside or get behind cover.',
  ],
  [
    'shrike',
    'Shrike',
    'Aim between the wings',
    'Look up at the torn roof of the wreck. One hit to a Shrike’s body while it aims cancels the shot. If its eye flashes gold, step sideways. In open country, Shrikes hunt from Normal difficulty up.',
  ],
];
const pictureCache = {};
function sheet(key) {
  if (!pictureCache[key]) {
    const im = new Image();
    im.onload = loop;
    im.onerror = () => {
      if (key === atlasName()) showSpecimen();
    };
    im.src = 'sprites/' + key + '.png';
    pictureCache[key] = im;
  }
  return pictureCache[key];
}
const creature = $('#creature'),
  cc = creature.getContext('2d'),
  soldier = $('#soldier'),
  sc = soldier.getContext('2d');
const missing = document.createElement('p');
missing.textContent = 'Animation unavailable. Reload to try again.';
missing.hidden = true;
creature.after(missing);
cc.imageSmoothingEnabled = false;
sc.imageSmoothingEnabled = false;
let variant = 0,
  monster = 'bulwark',
  action = 0,
  monsterStart = 0,
  book,
  requested = false,
  awake = false,
  atTeam = false,
  team = 0,
  stance = 0,
  facing = 1,
  soldierStart = 0,
  paused = reduced.matches,
  animTimer,
  manualFrame = 0;
let lastMonster = '',
  lastTrooper = '';
function atlasName() {
  return monster === 'bulwark' && variant >= 2 ? 'bulwark-open' : monster;
}
function clip() {
  const anims = book[atlasName()].anims;
  const main = anims[variant + '_' + ['idle', 'walk', 'attack'][action] + '_0'];
  // A windup and a strike occupy adjacent cells. Respect both original clocks.
  const wind = anims[variant + '_windup_0'];
  if (action !== 2 || !wind) return main;
  return { base: wind.base, count: wind.count + main.count, duration: wind.duration + main.duration, wind, main };
}
function animate() {
  if (document.hidden || $('dialog[open]')) return;
  let now = performance.now();
  if (awake && !creature.hidden && book?.[atlasName()]) {
    const name = atlasName(),
      m = book[name],
      im = sheet(name),
      a = clip(),
      clock = Math.max(0, (now - monsterStart) / 1000);
    const progress = paused ? manualFrame : (clock % (a.duration + (action === 2 ? 0.48 : 0))) / a.duration;
    let n = a.base + Math.min(a.count - 1, Math.floor(progress * a.count));
    if (a.wind) {
      const t = progress * a.duration;
      n =
        t < a.wind.duration
          ? a.wind.base + Math.floor((t * a.wind.count) / a.wind.duration)
          : a.main.base +
            Math.min(a.main.count - 1, Math.floor(((t - a.wind.duration) * a.main.count) / a.main.duration));
    }
    if (im.naturalWidth && lastMonster !== name + n) {
      const k = monster === 'bulwark' ? 1.8 : monster === 'husk' ? 2.95 : monster === 'shrike' ? 2.75 : 3.6;
      cc.clearRect(0, 0, 440, 324);
      cc.drawImage(
        im,
        (n % m.cols) * m.w,
        Math.floor(n / m.cols) * m.h,
        m.w,
        m.h,
        Math.round((440 - m.w * k) * 0.5),
        Math.round((324 - m.h * k) * 0.5) + (monster === 'skitter' ? 28 : 0),
        Math.round(m.w * k),
        Math.round(m.h * k),
      );
      lastMonster = name + n;
    }
  }
  if (atTeam) {
    const im = sheet('fireteams'),
      clock = now - soldierStart;
    let col = 0;
    if (stance === 1) col = 11 + Math.floor((clock % 960) / 80);
    if (stance === 2) {
      let intervals = [
        [0, 20, 40, 60, 80, 110, 140, 180, 220, 260, 320],
        [0, 24, 52, 76, 100, 132, 164, 196, 232, 272, 320],
        [0, 20, 40, 60, 80, 110, 140, 180, 220, 260, 320],
        [0, 20, 42, 64, 88, 112, 140, 168, 200, 234, 270],
      ][team];
      col = Math.max(
        0,
        intervals.findIndex((t) => t > clock % 1050),
      );
    }
    const row = team * 8 + facing;
    if (im.naturalWidth && lastTrooper !== row * 23 + col) {
      sc.clearRect(0, 0, 96, 80);
      sc.drawImage(im, col * 96, row * 80, 96, 80, 0, 0, 96, 80);
      lastTrooper = row * 23 + col;
    }
  }
}
function loop() {
  clearInterval(animTimer);
  if ((awake || atTeam) && !document.hidden && !$('dialog[open]')) {
    animate();
    if ((awake && !creature.hidden && !paused && book) || (atTeam && stance))
      animTimer = setInterval(animate, atTeam && stance === 2 ? 20 : 33);
  }
}
onView(
  $('#creatureScope'),
  (v) => {
    awake = v;
    if (v && !requested) {
      requested = true;
      fetch('sprites/anim.json')
        .then((r) => r.json())
        .catch(() => ({}))
        .then((j) => {
          book = j ?? {};
          showSpecimen();
        });
    }
    loop();
  },
  '250px',
);
onView(
  soldier,
  (v) => {
    atTeam = v;
    if (v) sheet('fireteams');
    loop();
  },
  '250px',
);
document.addEventListener('visibilitychange', loop);
$$('dialog').forEach((d) => new MutationObserver(loop).observe(d, { attributes: true, attributeFilter: ['open'] }));
reduced.addEventListener('change', () => {
  if (reduced.matches) {
    paused = true;
    manualFrame = 0;
    pauseButton();
    $('#stance button').click();
    loop();
  }
});
function pauseButton() {
  const btn = $('.spritePause');
  btn.innerHTML = icon(paused ? 'play' : 'pause');
  btn.setAttribute('aria-label', paused ? 'Play animation' : 'Pause animation');
  btn.title = btn.getAttribute('aria-label');
}
pauseButton();
$('.spritePause').onclick = () => {
  const a = book?.[atlasName()] ? clip() : null;
  if (a) {
    if (!paused)
      manualFrame = Math.min(
        0.999,
        (((performance.now() - monsterStart) / 1000) % (a.duration + (action === 2 ? 0.48 : 0))) / a.duration,
      );
    else monsterStart = performance.now() - manualFrame * a.duration * 1000;
  }
  paused = !paused;
  pauseButton();
  loop();
};
function labelForm() {
  const boss = monster === 'bulwark';
  const labels = ['Armored', 'One shoulder down', 'One shoulder down', 'Core exposed'];
  $('#variation').innerHTML =
    icon(boss ? 'sight' : 'turn') +
    (boss ? (variant === 0 ? 'Break armor' : variant === 3 ? 'Restore armor' : 'Expose core') : 'Next variant');
  const page = book?.[atlasName()];
  $('#variantLabel').textContent = boss
    ? labels[variant]
    : (page?.forms?.[variant] ?? (page ? 'Variant ' + (variant + 1) + ' / ' + page.n : ''));
  creature.setAttribute(
    'aria-label',
    specimens.find((s) => s[0] === monster)[1] + ' · ' + $('#variantLabel').textContent,
  );
}
function showSpecimen() {
  const still = monster === 'flicker';
  const page = book?.[atlasName()];
  const image = pictureCache[atlasName()];
  const unavailable = !still && ((book !== undefined && !page) || (image?.complete && !image.naturalWidth));
  missing.hidden = !unavailable;
  creature.hidden = $('#creatureScope .modes').hidden = $('.forms').hidden = still || !!unavailable;
  $('#flickerImage').hidden = !still;
  if (!creature.hidden) {
    $('#variation').disabled = !page;
    $('#mode button:nth-child(2)').textContent = monster === 'shrike' ? 'Fly' : 'Walk';
    labelForm();
  }
  loop();
}
$('#variation').onclick = () => {
  if (!book?.[atlasName()]) return;
  variant = monster === 'bulwark' ? (variant === 0 ? 1 : variant === 1 ? 3 : 0) : (variant + 1) % book[monster].n;
  monsterStart = performance.now();
  manualFrame = 0;
  showSpecimen();
};
options(
  '#species',
  specimens.map((a) => a[1]),
  (i) => {
    const [key, name, title, copy] = specimens[i];
    monster = key;
    variant = 0;
    monsterStart = performance.now();
    manualFrame = 0;
    creature.setAttribute('aria-label', name + ' game sprite');
    $('#creatureText').innerHTML = '<h3>' + title + '</h3><p>' + copy + '</p>';
    cc.clearRect(0, 0, creature.width, creature.height);
    lastMonster = '';
    showSpecimen();
  },
);
$$('#mode button').forEach(
  (btn, i) =>
    (btn.onclick = () => {
      press(btn);
      action = i;
      monsterStart = performance.now();
      manualFrame = i === 2 ? 0.45 : 0;
      animate();
    }),
);
$('#flickerImage').onclick = () => display(['contact'], 0);
const teams = [
  [
    'Crimson Foundry',
    'Mars-Anvil',
    0,
    'Mars',
    'Photonic energy',
    'Claret',
    'Strength through unity. Survival through control.',
    'Under Mateo Raum, the forges of Mars supplied the most powerful colony in Sol. Today, the twin presses of Cinder Ward mark the way to Irena Kade’s recruitment desk.',
    '#ff7461',
    '191,43,28',
  ],
  [
    'Jovian Syndicate',
    'Jovian-Exchange',
    1,
    'Jupiter',
    'Fluid mechanics',
    'Horizon',
    'Everything has a price. Even survival.',
    'Fuel refineries, deep-space mines and trade made the Syndicate rich. In Sol Court, follow the rows of pumps to the Slip Exchange. Ren Ishii handles recruitment there.',
    '#69baff',
    '25,99,198',
  ],
  [
    'Saturnian Collective',
    'Common-Harvest',
    3,
    'Saturn',
    'Beam technology',
    'Furrow',
    'We grow together, or we starve alone.',
    'Saturn’s orbital farms once fed the colonies of Sol. The growers’ councils still govern the Collective. Look for Mara Solis by the seed trays in The Terraces.',
    '#7adb9b',
    '34,146,83',
  ],
  [
    'Dorset Consortium',
    'Twin-Vigil',
    2,
    'Mercury & Venus',
    'Projectiles',
    'Sentry',
    'Trust no one. Defend everything.',
    'Dorset troops guarded the colonies of Sol. The descendants of Commander Elise Voss still hold command. Meet Orin Vale in Bastion Row, where recruits train under the watchtowers.',
    '#c3a2ff',
    '125,78,175',
  ],
];
const rifles = ['crimsonRifle', 'jovianRifle', 'saturnRifle', 'dorsetRifle'];
const rangeTimes = [123.067, 131.267, 139.5, 147.667];
const tactics = [
  'Crimson favors the center. When the first section reaches a post, watch for a second one close behind.',
  'Jovian troops push along both flanks. Watch the outer posts while the center is quiet.',
  'Saturnian troops turn back to reinforce a post that’s slipping out of their hands.',
  'Dorset favors batteries, motor pools and orbital uplinks. Its air support rearms faster.',
];
const rangeTips = [
  'Vent the Claret between bursts to cool the core. Watch your reserve. Venting won’t replace the charge you’ve spent.',
  'Pause between shots to let hydraulic pressure build. At full pressure the Horizon kicks less and fires a tighter group.',
  'Keep the beam on one target. Repeated hits build resonance and recover some of the damage the Furrow loses at range.',
  'Line up two unarmored targets. A round from the Sentry can pass through the first and hit the one behind it.',
];
options(
  '#teams',
  teams.map(([name, mark]) => '<img loading="lazy" alt="" src="art/' + mark + '-128.png">' + name),
  (i) => {
    const [name, mark, row, origin, tech, weapon, motto, bio, hue, rgb] = teams[i];
    team = row;
    $('#insignia').src = 'art/' + mark + '-128.png';
    $('#teamContent').innerHTML =
      '<h3>' +
      name +
      '</h3><blockquote>“' +
      motto +
      '”</blockquote><p>' +
      bio +
      '</p><p class="tactic"><strong>Conquest</strong> ' +
      tactics[i] +
      '</p><dl><div><dt>Origin</dt><dd>' +
      origin +
      '</dd></div><div><dt>Weapon tech</dt><dd>' +
      tech +
      '</dd></div><div><dt>Carbine</dt><dd>' +
      weapon +
      '</dd></div></dl>';
    $('#factions').style.setProperty('--team', hue);
    $('#factions').style.setProperty('--rgb', rgb);
    soldier.setAttribute('aria-label', name + ' soldier');
    $('#rifleImage').src = assets[rifles[i]][2];
    $('#rifleImage').alt = $('#rifleName').textContent = weapon;
    $('#rifleName + p').textContent = rangeTips[i];
    $('#rifleStill').setAttribute('aria-label', 'Expand ' + weapon);
    $('#rifleStill').onclick = () => display(rifles, i);
    tourButton($('#compareRifle'), rangeTimes[i], 'Watch ' + weapon);
    animate();
  },
);
$$('#stance button').forEach(
  (btn, i) =>
    (btn.onclick = () => {
      press(btn);
      stance = i;
      soldierStart = performance.now();
      loop();
    }),
);
$('#rotate').onclick = () => {
  facing = (facing + 1) % 8;
  animate();
};
let pointer;
soldier.onpointerdown = (e) => {
  pointer = e.clientX;
  soldier.setPointerCapture(e.pointerId);
};
soldier.onpointermove = (e) => {
  if (pointer !== undefined && Math.abs(e.clientX - pointer) > 25) {
    facing = (facing + (pointer < e.clientX ? 1 : 7)) % 8;
    pointer = e.clientX;
    animate();
  }
};
soldier.onlostpointercapture = () => {
  pointer = undefined;
};
