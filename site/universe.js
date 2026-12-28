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
    'A city under the stars',
    'The settlers named their new home after Mateo Raum, the lost leader of the Crimson Foundry. Today their descendants gather in Sol Court. Beyond its walls, crystal growths reach across the planet.',
  ],
  [
    'Deep Reach',
    'ruin',
    'The empty fleet',
    'Deep Reach vessels fell out of hyperspace over Raum. Search parties heard a low hum inside the empty hulls. Then the searchers started dying. The wrecks were sealed until Search Four went in.',
  ],
  [
    'Axis',
    'spires',
    'A world remade',
    'The Axis is remaking Raum. Crystals grow through the roots of trees, through bone and muscle. Survivors call the creatures that emerge from this process the Lattice.',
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
    'Two armored growths shield its heart. Break one and be ready for the brood pods that follow. Destroy both to expose the core.',
  ],
  [
    'husk',
    'Husk',
    'Keep your distance',
    'Some of the uniforms are still recognizable. A Husk can stagger down a corridor or close the gap at a run. Check the corners before moving in to help a fallen soldier.',
  ],
  [
    'skitter',
    'Skitterling',
    'Watch the floor',
    'The smallest Lattice can slip under a rifle sight. Watch for the moment its legs bunch beneath it. That low silhouette becomes a leap at close range.',
  ],
  [
    'flicker',
    'Flicker',
    'Interrupt the beam',
    'Watch the aiming line. Hit a Flicker repeatedly as it charges to stop the shot. If the line turns solid, move.',
  ],
];
const pictureCache = {};
function sheet(key) {
  if (!pictureCache[key]) {
    const im = new Image();
    im.src = 'sprites/' + key + '.png';
    pictureCache[key] = im;
  }
  return pictureCache[key];
}
const creature = $('#creature'),
  cc = creature.getContext('2d'),
  soldier = $('#soldier'),
  sc = soldier.getContext('2d');
cc.imageSmoothingEnabled = false;
sc.imageSmoothingEnabled = false;
let variant = 0,
  monster = 'bulwark',
  action = 0,
  monsterStart = 0,
  book,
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
  if (action !== 2 || monster !== 'bulwark') return main;
  // A windup and a strike occupy adjacent cells. Respect both original clocks.
  const wind = anims[variant + '_windup_0'];
  return { base: wind.base, count: wind.count + main.count, duration: wind.duration + main.duration, wind, main };
}
function animate() {
  if (document.hidden || $('dialog[open]')) return;
  let now = performance.now();
  if (awake && book && monster !== 'flicker') {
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
      const k = monster === 'bulwark' ? 1.8 : monster === 'husk' ? 2.95 : 3.6;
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
    animTimer = setInterval(animate, atTeam && stance === 2 ? 20 : 33);
  }
}
onView(
  $('#creatureScope'),
  (v) => {
    awake = v;
    if (v) {
      if (monster !== 'flicker') sheet(atlasName());
      if (!book)
        fetch('sprites/anim.json')
          .then((r) => r.json())
          .then((j) => (book = j))
          .catch(() => notify('Reload to restore the field guide.'));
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
  const a = book && monster !== 'flicker' ? clip() : null;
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
};
function labelForm() {
  const boss = monster === 'bulwark';
  const labels = ['Armored', 'One shoulder down', 'One shoulder down', 'Core exposed'];
  $('#variation').innerHTML =
    icon(boss ? 'sight' : 'turn') +
    (boss ? (variant === 0 ? 'Break armor' : variant === 3 ? 'Restore armor' : 'Expose core') : 'Next variant');
  $('#variantLabel').textContent = boss
    ? labels[variant]
    : 'Variant ' + (variant + 1) + ' / ' + (monster === 'husk' ? 4 : 3);
  creature.setAttribute(
    'aria-label',
    specimens.find((s) => s[0] === monster)[1] + ' · ' + $('#variantLabel').textContent,
  );
}
$('#variation').onclick = () => {
  if (!book) return;
  variant = monster === 'bulwark' ? (variant === 0 ? 1 : variant === 1 ? 3 : 0) : (variant + 1) % book[monster].n;
  monsterStart = performance.now();
  manualFrame = 0;
  labelForm();
  animate();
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
    const still = key === 'flicker';
    creature.hidden = $('#creatureScope .modes').hidden = $('.forms').hidden = still;
    $('#flickerImage').hidden = !still;
    if (!still) {
      labelForm();
      if (awake) animate();
    }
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
    'Under Mateo Raum, the forges of Mars supplied the most powerful colony in Sol. The Foundry still runs its factories and its armies under the same strict chain of command.',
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
    'The Syndicate built its fortune refining fuel, mining deep space and trading across the colonies. Ambassador Yuki Tanaka’s descendants still hold influence on its corporate council.',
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
    'The orbital farms of Saturn once fed the colonies of Sol. The agricultural councils that ran them still govern the Collective, where every harvest belongs to the community.',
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
    'Dorset troops guarded the old colonies. Today the descendants of Commander Elise Voss keep those forces close, defending the Consortium’s independence under a single military command.',
    '#c3a2ff',
    '125,78,175',
  ],
];
const rifles = ['crimsonRifle', 'jovianRifle', 'saturnRifle', 'dorsetRifle'];
const rangeTimes = [123.067, 131.267, 139.5, 147.667];
const tactics = [
  'Crimson sends two sections after one flag. Watch for the second group.',
  'Jovian troops go around the front. Keep an eye on your flanks.',
  'Saturnian troops reinforce a flag that comes under attack.',
  'Dorset sends troops to investigate when a patrol reports a crossing.',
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
