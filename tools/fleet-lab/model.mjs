// Isolated research driver. No account, room or production import depends on this file.
export const defaults = { daily: 12, extraction: 0.8, capture: 0.65, uptake: 0.5, share: 0.25, seed: 2812, days: 90 };
export const variants = ['standard', 'answer', 'all', 'long'];
export const start = Date.UTC(2026, 11, 28) / 3600000;

// Show the existing, eligible Conquest mission more prominently. Never move a pledge, mint a run,
// or route someone to a closed front. The driver models voluntary acceptance, not matchmaking.
export function offer(war, side, mode) {
  if (mode !== 'answer' && mode !== 'all') return;
  return war.orbits.find((o) => {
    if (o.winner !== undefined || war.hour < o.hour || war.hour >= o.ends) return false;
    if (side !== o.attacker && side !== o.defender) return false;
    const raid = o.raidRuns ?? o.raid,
      guard = o.guardRuns ?? o.guard;
    const [own, other] = side === o.attacker ? [raid, guard] : [guard, raid];
    return (
      !own &&
      (mode === 'all' || other > 0) &&
      war.fronts.some(
        (f) => f.region === o.region && f.opened === o.front && f.attacker === o.attacker && f.defender === o.defender,
      )
    );
  });
}

// Shadow scores never drive the simulation. Two of these are deliberately unsafe controls.
export function scores(fleet, o, first) {
  const a = o.raidRuns ?? o.raid,
    b = o.guardRuns ?? o.guard;
  const side = (lead) => (lead > 0 ? o.attacker : lead < 0 ? o.defender : null);
  const live = fleet.victor(o);
  return {
    live,
    first: a && b ? side(Number(first.raid) - Number(first.guard)) : null,
    volume: live ?? (a && b ? side(o.raid - o.guard) : null),
    walkover: live ?? (!a || !b ? side(o.raid - o.guard) : null),
  };
}

export function summary() {
  return {
    watches: 0,
    empty: 0,
    one: 0,
    equal: 0,
    raid: 0,
    guard: 0,
    early: 0,
    earlyWins: 0,
    controls: 0,
    hours: 0,
    live: 0,
    first: 0,
    volume: 0,
    walkover: 0,
    marksAlone: 0,
    missions: 0,
    lattice: 0,
    relay: 0,
    extracted: 0,
    rerouted: 0,
    fromLattice: 0,
    crimson: 0,
    crimsonWins: 0,
    crimsonFaced: 0,
    latticeLand: 0,
    samples: 0,
    pending: 0,
  };
}
export function merge(total, s) {
  for (const k of Object.keys(total)) total[k] += s[k];
  return total;
}
export function classify(s, fleet, o, first, early) {
  const a = o.raidRuns ?? o.raid,
    b = o.guardRuns ?? o.guard;
  const choices = scores(fleet, o, first);
  for (const [k, v] of Object.entries(choices)) if (v) s[k]++;
  s.watches++;
  if (!a && !b) s.empty++;
  else if (!a || !b) {
    s.one++;
    if (o.raid + o.guard) s.marksAlone++;
  } else if (!choices.live) s.equal++;
  else if (choices.live === o.attacker) s.raid++;
  else s.guard++;
  if (early) s.early++;
  if (early && choices.live) s.earlyWins++;
  if (!early && choices.live) s.controls++;
  if (o.attacker === 'Crimson' || o.defender === 'Crimson') s.crimsonFaced++;
  if (choices.live === 'Crimson') s.crimsonWins++;
}

// Identical mission draws across paired variants, independent of which fronts survive.
// Model completed objectives only. Returns arrive within the hour of launch.
export function* campaign(engine, opts, mode) {
  const { war: W, fleet: F, territory: T } = engine;
  const s = summary(),
    first = new Map();
  const key = (o) => [o.region, o.front, o.hour].join(':');
  let war = W.begin(start);
  function advance(next, result) {
    for (const o of war.orbits) {
      if (o.winner !== undefined) continue;
      const after = next.orbits.find((n) => key(n) === key(o));
      if (after && after.winner === undefined) continue;
      // A decisive final ground report applies its relay result before standDown removes the orbit.
      const final = after ?? (result ? F.fleetResult(war, result).war.orbits.find((n) => key(n) === key(o)) : o);
      if (after && after.winner !== F.victor(final)) throw Error('Unexpected dispatch verdict');
      classify(s, F, final, first.get(key(o)) ?? {}, !after);
      first.delete(key(o));
    }
    war = next;
  }
  for (let day = 0; day < opts.days; day++) {
    const draw = T.draws(opts.seed + day * 100003);
    const slots = Array.from({ length: opts.daily }, () => ({
      hour: Math.floor(24 * draw()),
      faction: draw(),
      target: draw(),
      accepts: draw() < opts.uptake,
      out: draw() < opts.extraction,
      secured: draw() < opts.capture,
    })).sort((a, b) => a.hour - b.hour);
    let i = 0;
    for (let hour = 0; hour < 24; hour++) {
      while (slots[i]?.hour === hour) {
        const m = slots[i++];
        const side =
          m.faction < opts.share
            ? 'Crimson'
            : W.FACTIONS[1 + Math.floor((3 * (m.faction - opts.share)) / (1 - opts.share))];
        const legal = war.fronts.filter((f) => !W.isContest(f) || f.attacker === side || f.defender === side);
        if (!legal.length) continue;
        const target = legal[Math.floor(m.target * legal.length)];
        const suggested = m.accepts && offer(war, side, mode);
        const f = suggested ? legal.find((x) => x.region === suggested.region) : target;
        if (f !== target) {
          s.rerouted++;
          if (!W.isContest(target)) s.fromLattice++;
        }
        s.missions++;
        if (side === 'Crimson') s.crimson++;
        if (!W.isContest(f)) s.lattice++;
        const task = F.taskFor(war, f.region, f.opened, side);
        const r = { id: day + '-' + i, region: f.region, opened: f.opened, pledges: [side], level: 1, out: m.out };
        if (task) {
          s.relay++;
          r.fleet = { hour: task.hour, secured: m.secured };
          if (m.out) {
            s.extracted++;
            const id = key(task),
              history = first.get(id) ?? {};
            history[task.job] ??= m.secured;
            first.set(id, history);
          }
        }
        advance(W.report(war, r).war, r);
      }
      s.hours += war.orbits.filter((o) => o.winner && o.until > war.hour).length;
      advance(W.step(war, war.hour + 1));
    }
    s.samples++;
    s.latticeLand += (W.holdings(war).get('Lattice') ?? 0) / T.GROUND.length;
    s.pending = war.orbits.filter((o) => o.winner === undefined).length;
    yield s;
  }
  return s;
}
export function run(...args) {
  let result;
  for (const s of campaign(...args)) result = s;
  return result;
}
