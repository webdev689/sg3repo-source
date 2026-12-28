'use strict';
const $ = (id) => document.getElementById(id);
const names = { standard: 'Current rule', answer: 'Reply prompt', all: 'Open prompt', long: 'Nine-hour watch' };
const descriptions = {
  standard: 'Six hours. Both sides must extract. The higher capture rate wins. A tie leaves the flank open.',
  answer:
    'Offer the mission only to a side with no extraction after its rival has extracted. Stop at its first successful return.',
  all: 'Offer the mission to either eligible side until its own first extraction, even when no rival has flown.',
  long: 'Give both fleets nine hours instead of six. The scheduler must fit the longer watch before the front closes. Control still lasts up to three hours.',
};
const policies = {
  live: 'Current rate',
  first: 'First extraction',
  volume: 'Marks break ties',
  walkover: 'Unopposed win',
};
const scenarioNames = {
  baseline: '12 missions / day',
  scarce: '4 missions / day',
  busy: '48 missions / day',
  skew: '70% Crimson',
  lowC: '35% capture',
  perfect: 'Perfect capture',
  lowOut: '50% extraction',
  quiet: 'No missions',
};
const metrics = {
  daily: 'Missions per day',
  extraction: 'Extract successfully',
  capture: 'Hold C when extracting',
  uptake: 'Accept a prompt',
  share: 'Crimson mission share',
};
const pct = (x, n = 1) => (n ? ((100 * x) / n).toFixed(1) + '%' : '—');
const fmt = (n) => n.toLocaleString('en-US');
const table = (rows) => rows.map((row) => '<tr>' + row.map((x) => '<td>' + x + '</td>').join('') + '</tr>').join('');
const C = engine(6),
  L = engine(9);
let selected = 'standard',
  state,
  version = 0;
$('settings').open = window.innerWidth > 730;
$('preset').innerHTML =
  Object.entries(scenarioNames)
    .map(([k, v]) => '<option value="' + k + '">' + v + '</option>')
    .join('') + '<option value="custom" disabled>Custom</option>';
$('sliders').innerHTML = Object.entries(metrics)
  .map(
    ([k, v]) =>
      '<div class="setting"><label for="' +
      k +
      '" class="row">' +
      v +
      '<output id="' +
      k +
      'Out"></output></label><input type="range" id="' +
      k +
      '" min="0" max="' +
      (k === 'daily' ? 96 : 100) +
      '" step="' +
      (k === 'daily' ? 1 : 5) +
      '"></div>',
  )
  .join('');
function update() {
  for (const k of Object.keys(metrics)) $(k + 'Out').textContent = $(k).value + (k === 'daily' ? '' : '%');
}
function present(data, opts, count, manual) {
  state = { data, opts, count };
  $('label').textContent = opts.daily + ' missions / day';
  $('subtitle').textContent =
    count +
    ' × ' +
    opts.days +
    ' days · ' +
    (manual ? 'Seed ' + opts.seed : count + ' saved ' + (count === 1 ? 'seed' : 'seeds')) +
    ' · ' +
    Math.round(opts.extraction * 100) +
    '% extract · ' +
    Math.round(opts.capture * 100) +
    '% hold C · ' +
    Math.round(opts.uptake * 100) +
    '% accept · ' +
    Math.round(opts.share * 100) +
    '% Crimson';
  render();
}
function render() {
  const { data, opts, count } = state,
    s = data[selected],
    a = data.standard;
  const max = Math.max(1, ...variants.map((k) => data[k].controls));
  $('compare').innerHTML = variants
    .map((k) => {
      const v = data[k],
        rate = (v.controls * 90) / (opts.days * count);
      return (
        '<button aria-pressed="' +
        (selected === k) +
        '" data-mode="' +
        k +
        '"><span class="row"><b>' +
        names[k] +
        '</b><span class="num">' +
        rate.toFixed(1) +
        ' wins</span></span>' +
        '<div class="bar"><div style="width:' +
        (100 * v.controls) / max +
        '%"></div></div><small>' +
        pct(v.watches - v.live, v.watches) +
        ' draws · ' +
        fmt(v.controls) +
        ' controls / ' +
        fmt(v.watches) +
        ' watches</small></button>'
      );
    })
    .join('');
  $('description').textContent = descriptions[selected];
  $('title').textContent = names[selected];
  $('total').textContent = fmt(s.watches) + ' closed';
  $('draw').textContent = pct(s.watches - s.live, s.watches);
  let angle = 0,
    arcs = [];
  $('legend').innerHTML = [
    ['No returns', s.empty, '--steel'],
    ['One side only', s.one, '--amber'],
    ['Equal rates', s.equal, '--blue'],
    ['Decisive', s.live, '--mint'],
  ]
    .map(([label, n, color]) => {
      const end = angle + (360 * n) / (s.watches || 1);
      arcs.push('var(' + color + ') ' + angle + 'deg ' + end + 'deg');
      angle = end;
      return (
        '<div class="row"><span><i class="sw" style="--c:var(' +
        color +
        ')"></i>' +
        label +
        '</span><span class="num">' +
        fmt(n) +
        '</span></div>'
      );
    })
    .join('');
  $('ring').style.background = 'conic-gradient(' + arcs.join(',') + ')';
  $('insight').textContent =
    fmt(s.equal + s.live) +
    ' watches had returns from both factions. ' +
    fmt(s.raid) +
    ' raid wins, ' +
    fmt(s.guard) +
    ' guard wins. ' +
    fmt(s.earlyWins) +
    ' wins ended with their ground front and granted no control.';
  const costLabels = [
    ['Control hours', 'hours'],
    ['Lattice missions', 'lattice'],
    ['Rerouted flights', 'rerouted'],
    ['Relay missions', 'relay'],
    ['Early closures', 'early'],
    ['Crimson wins', 'crimsonWins'],
  ];
  $('costs').innerHTML = table([
    ...costLabels.map(([l, k]) => [l, fmt(a[k]), fmt(s[k])]),
    ['Lattice land', pct(a.latticeLand, a.samples), pct(s.latticeLand, s.samples)],
  ]);
  $('score').innerHTML = table(
    Object.entries(policies).map(([k, v], i) => [
      i > 1 ? '<span class="gold">' + v + '</span>' : v,
      fmt(s[k]),
      pct(s.watches - s[k], s.watches),
    ]),
  );
}
$('compare').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  selected = b.dataset.mode;
  render();
  $('compare').querySelector('[aria-pressed=true]').focus({ preventScroll: true });
};
function cancel() {
  version++;
  $('run').textContent = 'Run one seed';
  $('status').textContent = '';
}
function preset(name) {
  cancel();
  const rows = saved.filter((r) => r.scenario === name);
  const opts = rows[0].opts;
  for (const k of Object.keys(metrics)) $(k).value = Math.round(opts[k] * (k === 'daily' ? 1 : 100));
  $('preset').value = name;
  $('seed').value = opts.seed;
  $('days').value = opts.days;
  update();
  const data = {};
  for (const row of rows) merge((data[row.mode] ??= summary()), row.result);
  present(data, opts, rows.length / 4, false);
}
$('params').oninput = (e) => {
  if (e.target.id === 'preset') return;
  cancel();
  update();
  $('preset').value = 'custom';
  $('status').textContent = 'Settings changed. Run to update results.';
};
$('preset').onchange = () => preset($('preset').value);
$('reset').onclick = () => {
  selected = 'standard';
  preset('baseline');
};
$('params').onsubmit = async (e) => {
  e.preventDefault();
  if ($('run').textContent === 'Cancel') {
    cancel();
    return;
  }
  const opts = { seed: Number($('seed').value), days: Number($('days').value) };
  for (const k of Object.keys(metrics)) opts[k] = Number($(k).value) / (k === 'daily' ? 1 : 100);
  const id = ++version,
    data = {};
  $('run').textContent = 'Cancel';
  try {
    for (const mode of variants) {
      const sim = campaign(mode === 'long' ? L : C, opts, mode);
      let day = 0;
      while (day < opts.days) {
        if (version !== id) return;
        $('status').textContent = 'Running ' + names[mode] + ' · day ' + (day + 1) + ' / ' + opts.days;
        await new Promise((done) => setTimeout(done, 0));
        if (version !== id) return;
        const before = performance.now();
        do {
          data[mode] = sim.next().value;
          day++;
        } while (day < opts.days && performance.now() - before < 20);
      }
    }
    present(data, opts, 1, true);
    cancel();
    $('preset').value = 'custom';
    if (window.innerWidth <= 730) {
      $('settings').open = false;
      $('label').scrollIntoView({ block: 'start' });
    }
  } catch (err) {
    cancel();
    $('status').textContent = 'Run stopped. ' + err.message;
  }
};
function tab(watch) {
  $('watch').hidden = !watch;
  $('camp').hidden = watch;
  $('watchTab').setAttribute('aria-pressed', watch);
  $('campTab').setAttribute('aria-pressed', !watch);
}
$('campTab').onclick = () => tab(false);
$('watchTab').onclick = () => tab(true);
const fleetRules = C.fleet;
let battle, historyFirst;
function resetWatch() {
  battle = { attacker: 'Jovian', defender: 'Crimson', raid: 0, guard: 0, raidRuns: 0, guardRuns: 0 };
  historyFirst = {};
}
function record(side, result) {
  if (result === 'failed' || battle[side] >= fleetRules.MARKS) return;
  const got = result === 'secured';
  historyFirst[side] ??= got;
  const next = fleetRules.afterExtraction(battle[side], battle[side + 'Runs'], got);
  battle[side] = next.marks;
  battle[side + 'Runs'] = next.runs;
}
const jobs = ['raid', 'guard'];
$('teams').innerHTML = jobs
  .map(
    (job, i) =>
      '<div><h3>' +
      ['Jovian · Raid', 'Crimson · Guard'][i] +
      '</h3><b id="' +
      job +
      '"></b><small id="' +
      job +
      'Rate"></small>' +
      [
        ['secured', 'Held C + out'],
        ['missed', 'Out without C'],
        ['failed', 'No extraction'],
      ]
        .map(([k, label]) => '<button data-job="' + job + '" data-result="' + k + '">' + label + '</button>')
        .join('') +
      '</div>',
  )
  .join('');
function verdict(note) {
  for (const job of jobs) {
    const marks = battle[job],
      runs = battle[job + 'Runs'];
    $(job).textContent = marks + ' / ' + runs;
    $(job + 'Rate').textContent = (runs ? pct(marks, runs) : 'Pending') + (marks === 2 ? ' · locked' : '');
    document.querySelectorAll('[data-job="' + job + '"]').forEach((b) => (b.disabled = marks === 2));
  }
  const result = scores(fleetRules, battle, historyFirst);
  $('message').textContent = note;
  $('verdict').innerHTML = table(Object.entries(policies).map(([k, v]) => [v, result[k] ?? 'Draw']));
  const { raid, guard, raidRuns: a, guardRuns: b } = battle;
  $('explain').textContent =
    !a || !b
      ? 'Both sides need an extraction to contest control. An absent faction cannot be blockaded.'
      : 'Compare ' +
        raid +
        ' × ' +
        b +
        ' with ' +
        guard +
        ' × ' +
        a +
        '. ' +
        (result.live
          ? result.live + ' would control orbit for up to three hours if the front stays open.'
          : 'Equal fractions draw, regardless of flight count.');
}
$('teams').onclick = (e) => {
  const { job, result } = e.target.dataset;
  if (!job) return;
  const capped = battle[job + 'Runs'] === 6;
  record(job, result);
  verdict(
    result === 'failed'
      ? 'Failed extraction. No relay change.'
      : result === 'secured'
        ? 'One mark earned.'
        : capped
          ? 'Run count already capped.'
          : 'One successful return without C.',
  );
};
function example(raid, guard, note) {
  resetWatch();
  for (const side of jobs) for (const got of side === 'raid' ? raid : guard) record(side, got ? 'secured' : 'missed');
  verdict(note);
}
$('perfect').onclick = () => example([1], [1, 1], 'A perfect solo holds off two perfect flights.');
$('absent').onclick = () => example([1], [], 'No guard return. Escort damage only.');
$('catch').onclick = () => example([0, 1], [0], 'The raiders recovered on their second flight.');
$('clear').onclick = () => example([], [], 'Add a mission for either faction.');
preset('baseline');
$('perfect').click();
