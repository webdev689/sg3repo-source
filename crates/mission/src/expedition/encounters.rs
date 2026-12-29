//! A room's approach, a machine's noise or the transmitter can draw the Lattice. A probe of a quiet room
//! is spent once. The work itself takes precedence, and nothing trickles in while a squad studies a cleared room.
mod director;
mod pack;
pub(super) use director::Director;

use super::{Exit, Expedition, Point, Random, Run, Writer};
use crate::foes::mesh::Body;
use crate::foes::spoor::{Entry, Spoor, Tactic, drop_from};
use crate::maths::hypot;
use crate::rank::{Rank, guardian_name};
use crate::sortie::level::LEVELS;
use crate::tables::Kind;
use core::f64::consts::TAU;
use pack::Pressure;

/// Seconds from hearing a breach to the first creature emerging from it.
const WARNING: f64 = 3.;
/// Metres an emerging creature must leave every body, including the ones waiting for help.
const SAFE: f64 = 4.5;
const SHOULDER: f64 = 0.5;
const BOSS: f64 = Body::Bulwark.agent().radius;

/// The sites repeat every three seeds, districts every nine. A cycle of four
/// therefore reaches every boss in every district, regardless of squad or difficulty.
pub(super) const fn guardian(seed: u32) -> u8 {
    (seed.wrapping_sub(1) % 4) as u8
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Room {
    pub(super) at: Point,
    pub(super) stirs: bool,
    cleared: Option<f64>,
}

impl Room {
    pub(super) fn new(at: Point, role: u16, level: usize, random: &mut Random) -> Self {
        // The roll has one guard detail on the way in. Other rooms can be silent on both visits.
        let chance = [0.30, 0.42, 0.52, 0.60, 0.68][level];
        Self { at, cleared: None, stirs: role == 2 || role == 5 && random.draw() < chance }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Beat {
    Probe,
    Relay,
    Roll,
    Recorder,
    Extraction,
    Guardian,
    Rally,
    Intercept,
}

impl Beat {
    const fn boss(self) -> bool {
        matches!(self, Self::Recorder | Self::Guardian)
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Breach {
    from: Point,
    at: Point,
    due: f64,
    beat: Beat,
    count: u32,
    elite: bool,
}

fn apart([x, z]: Point, [a, b]: Point) -> f64 {
    hypot(&[x - a, z - b])
}

fn visible(run: &Run, a: Point, b: Point) -> bool {
    let Some(land) = &run.land else { return false };
    let above = |[x, z]: Point| [x, land.height(x, z) + 1., z];
    land.sees(&run.damage, above(a), above(b))
}

/// The opening and the soldier must be on the same side of a wall.
/// Soldiers are ordered with the current viewer first, even when several guard together.
fn guard(run: &Run, at: Point) -> Option<&'static str> {
    let me = run.pad(run.seat).unwrap_or(0);
    run.afoot().into_iter().find_map(|(slot, [x, _, z])| {
        let body = run.body(slot).unwrap_or(&run.player);
        let on_deck = (body.motion.height - run.floor(x, z)).abs() < 1.5;
        (on_deck && apart(at, [x, z]) < SAFE && visible(run, at, [x, z])).then_some(if slot == me {
            "self"
        } else {
            "mate"
        })
    })
}

/// Keep the entire guardian silhouette out of cover, as well as reserving
/// enough space for its escort. Sleeping and delayed enemies already own their spots.
fn fits(run: &Run, [x, z]: Point, boss: bool) -> bool {
    let Some(land) = &run.land else { return false };
    let radius = if boss { BOSS } else { SHOULDER };
    let height = if boss { Kind::Bulwark } else { Kind::Husk }.size();
    land.past(x, z).is_none()
        && land.free(x, z, radius)
        && land.reaches(x, z)
        && land.ceiling(x, z, radius, land.height(x, z)) >= land.height(x, z) + height
        && run.vacant(SAFE, |a, b| apart([x, z], [a, b]))
        && !run.host.iter().any(|foe| {
            let other = if foe.kind == Kind::Bulwark { BOSS } else { SHOULDER };
            foe.hp > 0. && apart([foe.x, foe.z], [x, z]) < radius + other
        })
}

/// The middle and two interleaved ranks, with at least a metre between neighbours.
/// A guardian gets the whole middle to itself. Step across the ring so even a
/// three-creature pack is spread around the opening, then fill in the intervening gaps.
fn places([x, z]: Point, boss: bool, turn: f64) -> impl Iterator<Item = Point> {
    let rings = if boss { [(0, 0., 0), (19, 3.5, 7)] } else { [(6, 1.2, 5), (14, 2.55, 5)] };
    core::iter::once([x, z]).chain(rings.into_iter().flat_map(move |(count, span, stride)| {
        (0..count).map(move |i| {
            let angle = turn + TAU * f64::from(i * stride % count) / f64::from(count);
            [x + span * libm::sin(angle), z + span * libm::cos(angle)]
        })
    }))
}

impl Expedition {
    fn space(&self, run: &Run) -> u32 {
        let alive = run.host.iter().filter(|foe| foe.hp > 0.).count();
        // The original indoor ceiling applies to four. Keep fewer reserves on smaller
        // teams. Losing a soldier can halt reinforcements but never despawns an enemy.
        let standing = run.soldiers().into_iter().filter(|&(_, up)| up).count();
        let ceiling = LEVELS[self.level].most / 2;
        (ceiling * (3 + standing) / 7).saturating_sub(alive) as u32
    }

    /// Leaving a ward asleep must remain a real choice. Even when the whole
    /// crew slips past every probe, allow one full relay wave at the machine.
    /// This never grants extra places or evicts a creature already on the map.
    fn allowance(&self, run: &Run, beat: Beat) -> u32 {
        let space = self.space(run);
        if beat == Beat::Extraction {
            return space;
        }
        // A pack left behind can fill the ceiling for the entire wait. Reserve the
        // difficulty's closing group for the pad. Never suppress a lone guardian.
        let space = space.saturating_sub(LEVELS[self.level].clutch).max(u32::from(beat.boss() && space > 0));
        if !matches!(beat, Beat::Probe | Beat::Intercept) {
            return space;
        }
        let crew = run.soldiers().into_iter().filter(|&(_, up)| up).count() as u32;
        let relay = LEVELS[self.level].patrol() + self.level as u32 + crew.saturating_sub(1);
        space.saturating_sub(relay)
    }

    /// Two parties can finish separate jobs in the same three seconds. Keep the order of their
    /// work and start each warning only once there is room for something to emerge.
    pub(super) fn warn(&mut self, run: &mut Run, from: Point, beat: Beat) {
        if self.warning.is_some() || !self.waiting.is_empty() || self.space(run) == 0 {
            self.waiting.push_back((from, beat));
        } else {
            self.announce(run, from, beat);
        }
    }

    /// Find an approach inside the same chamber or up a connected passage. A warning never jumps to another
    /// corner after the squad sees it. A soldier who pushes all the way to the opening can block that flank.
    fn announce(&mut self, run: &mut Run, from: Point, beat: Beat) {
        if matches!(self.exit.phase, Exit::Arriving | Exit::Closing) && self.exit.left() <= WARNING + 2. {
            return;
        }
        // Deep Descent can reach a second alarm before the previous fight
        // ends. Only one guardian owns the shared shock and armour channels.
        if beat.boss() && run.host.iter().any(|foe| foe.hp > 0. && foe.kind == Kind::Bulwark) {
            return;
        }
        let Some(land) = &run.land else { return };
        let count = Pressure::at(run, from).count(self.level, beat, self.exit.phase).min(self.allowance(run, beat));
        if count == 0 {
            return;
        }
        // Read the forward line once at warning time. Looking away after
        // the hatch has been announced can never turn it into another flank.
        let line = if self.level >= 2 && matches!(beat, Beat::Probe | Beat::Rally | Beat::Roll | Beat::Intercept) {
            run.afoot()
                .into_iter()
                .filter(|(_, [x, _, z])| apart([*x, *z], from) < 14.)
                .filter_map(|(seat, _)| run.body(seat))
                .map(|soldier| [soldier.x, soldier.z, libm::sin(soldier.yaw), -libm::cos(soldier.yaw)])
                .collect::<alloc::vec::Vec<_>>()
        } else {
            alloc::vec::Vec::new()
        };
        let mut best = None;
        let mut score = f64::NEG_INFINITY;
        let mut consider = |at: [f64; 2]| {
            let [x, z] = at;
            let recent = self.flank.is_some_and(|last| apart(at, last) < 7.);
            if beat == Beat::Guardian && recent
                || !fits(run, at, beat.boss())
                || !land.straight(from, at, if beat.boss() { BOSS } else { 0.25 })
                || beat.boss()
                    && (self.doors[1].between(from, at)
                        || (land.height(x, z) - land.height(from[0], from[1])).abs() > 0.25)
            {
                return;
            }
            // Prefer another angle. Large waves also favour space on both sides of the breach.
            let broad = if beat.boss() { 4. } else { 3.1 };
            let crowded = (count > 12 || beat.boss()) && !land.free(x, z, broad);
            let watched =
                line.iter().any(|[px, pz, dx, dz]| ((x - px) * dx + (z - pz) * dz) > 0.42 * apart(at, [*px, *pz]));
            let trail = self.director.trace.filter(|_| beat.boss() && self.guardian == 1);
            let clear = apart(at, run.nearest_soldier(at))
                - trail.map_or(0., |(last, _, _)| apart(at, last) * 0.33)
                - if watched { self.level as f64 } else { 0. }
                - if recent { 6. } else { 0. }
                - if crowded { 4. } else { 0. };
            if clear > score {
                score = clear;
                best = Some(at);
            }
        };
        let [x, z] = from;
        let side = (4. * self.random.draw()) as usize;
        for i in 0..4 {
            let [dx, dz] = [[1., 0.], [0., 1.], [-1., 0.], [0., -1.]][(i + side) % 4];
            for radius in [13., 10., 7.] {
                consider([x + radius * dx, z + radius * dz]);
            }
        }
        for _ in 0..8 {
            if let Some(at) = land.beside(&mut self.random, from, 6., 13.) {
                consider(at);
            }
        }
        if let Some([x, z]) = best {
            self.flank = Some([x, z]);
            // A rare promoted scout takes an ordinary place. Use a copy of
            // the stream so promotion cannot move a future warning.
            let mut scout = self.random;
            let elite = beat == Beat::Probe
                && count >= 2
                && scout.draw() < [0., 0.035, 0.065, 0.095, 0.13][self.level]
                && !run.host.iter().any(|foe| foe.hp > 0. && foe.rank >= Rank::Major);
            self.warning = Some(Breach { from, at: [x, z], due: self.t + WARNING, beat, count, elite });
            run.sound_at(
                match self.site {
                    _ if beat.boss() || beat == Beat::Rally => "roar",
                    _ if elite => "bwWindup",
                    2 => "gate",
                    0 => "alarm",
                    1 => "bwWindup",
                    _ => "husk",
                },
                x,
                z,
            );
        } else if beat.boss() {
            // Nowhere about it is clear just now. Only a soldier who holds an opening turns a guardian away.
            self.waiting.push_back((from, beat));
        }
    }

    /// A soldier holding the first recorder flank stops the escort. The guardian gets
    /// one more approach of its own, with the same full warning and no third try.
    fn emerge(&mut self, run: &mut Run, Breach { from, at, beat, count, elite, .. }: Breach) {
        if beat == Beat::Rally && !run.host.iter().any(|foe| foe.kind == Kind::Bulwark && foe.form == 3 && foe.hp > 0.)
        {
            return;
        }
        if guard(run, at).is_some() {
            if beat == Beat::Recorder {
                self.waiting.push_front((from, Beat::Guardian));
            }
            return;
        }
        let mut pressure = Pressure::at(run, from);
        let promote = if elite { pressure.reserve_elite(self) } else { None };
        // A retreat, loss or fight nearby can reduce a pending wave, never enlarge it.
        let count = count.min(pressure.count(self.level, beat, self.exit.phase)).min(self.allowance(run, beat));
        if count == 0 {
            if beat.boss() {
                self.waiting.push_front((from, beat));
            }
            return;
        }
        let mut spawned = 0_u32;
        let first = run.host.len();
        let quarry = [from[0], run.floor(from[0], from[1]), from[1]];
        for [x, z] in places(at, beat.boss(), TAU * self.random.draw()) {
            if spawned == count {
                break;
            }
            let Some(land) = &run.land else { return };
            let boss = spawned == 0 && beat.boss();
            if !fits(run, [x, z], boss)
                || !land.straight(at, [x, z], 0.25)
                || beat.boss() && self.doors[1].between(at, [x, z])
            {
                if boss {
                    // Never move the boss sideways off its mark after a full warning.
                    break;
                }
                continue;
            }
            let n = spawned;
            spawned += 1;
            if n == 0 {
                run.sound_at("crack", at[0], at[1]);
                run.burst([at[0], run.floor(at[0], at[1]) + 0.25, at[1]], "#ba6562", 14, 3.7);
            }
            // Two or three short groups instead of a long file of invisible reserves.
            let delay = 0.03 + f64::from(n % 6) * 0.04 + f64::from(n / 6) * 0.25;
            if boss {
                run.hatch_guardian(self.guardian, x, z, delay);
                continue;
            }
            let (kind, rank, ranged) = pressure.recruit(self, beat, n);
            let (kind, rank, ranged) = if n == 0
                && let Some(beam) = promote
            {
                // Keep the mine's first falling skitterling. The station
                // gets a beam sentry, the sleeping ward a former crewman.
                (if self.site == 1 { Kind::Skitter } else { Kind::Husk }, Rank::Elite, beam)
            } else {
                (kind, rank, ranged)
            };
            if ranged {
                run.hatch_flicker(rank, x, z, delay);
            } else {
                run.hatch(kind, rank, x, z, delay);
            }
        }
        // Keep a wave together by its first id, including across removals and reconnects.
        // An ambush spends a real place in the announced wave, never a bonus reinforcement.
        if let Some(leader) = run.host.get(first) {
            if beat == Beat::Probe
                && let Some(room) = self.rooms.iter_mut().find(|room| room.at == from)
            {
                room.cleared = Some(0.);
            }
            if beat.boss() {
                self.director.trace = None;
            }
            let party = leader.id;
            let drop = if self.site == 1 && !beat.boss() { drop_from(run, at) } else { None };
            for (i, foe) in run.host.iter_mut().skip(first).enumerate() {
                let entry = match (beat, self.site, foe.kind) {
                    (_, 1, Kind::Skitter) if i == 0 && !beat.boss() && [foe.x, foe.z] == at => {
                        drop.map_or(Entry::Hunt, Entry::Drop)
                    }
                    (Beat::Probe, 0, _) => Entry::Dormant,
                    (_, 0 | 2, _) if !beat.boss() && i == 0 => Entry::Hatch(at),
                    _ => Entry::Hunt,
                };
                let mut trail = Spoor::new(party, quarry, entry);
                trail.level = self.level as u8;
                if foe.kind == Kind::Bulwark {
                    trail.strain = self.director.strain;
                    if foe.form == 3 {
                        trail.claim([foe.x, foe.z], 0);
                    }
                }
                if beat == Beat::Probe && i < 2 && self.level > 0 {
                    trail.tactic = Tactic::Watch([foe.x, foe.lift, foe.z], quarry);
                }
                foe.spoor = Some(trail);
            }
        }
        // A casualty or another enemy may now occupy the advertised ground.
        // Give the new flank a full warning too, and never count this as a block.
        if spawned == 0 && !matches!(beat, Beat::Rally | Beat::Intercept) {
            self.waiting.push_front((from, beat));
        }
    }

    pub(super) fn encounters(&mut self, run: &mut Run) {
        run.hear_shift();
        self.read_route(run);
        // A dead commander must not hold the only warning slot or
        // continue flashing a ring that cannot deliver reinforcements.
        if self.warning.is_some_and(|warning| warning.beat == Beat::Rally)
            && !run.host.iter().any(|foe| foe.kind == Kind::Bulwark && foe.form == 3 && foe.hp > 0.)
        {
            self.warning = None;
        }
        if let Some(warning) = self.warning {
            if self.t < warning.due {
                return;
            }
            self.warning = None;
            self.emerge(run, warning);
            self.quiet = self.t + [18., 15., 12., 10., 8.][self.level];
        }
        if self.space(run) == 0 {
            return;
        }
        for _ in 0..self.waiting.len() {
            let Some((from, beat)) = self.waiting.pop_front() else { break };
            self.announce(run, from, beat);
            if self.warning.is_some() {
                return;
            }
        }
        if matches!(self.exit.phase, Exit::Arriving | Exit::Closing) {
            if self.t >= self.next && self.exit.left() > WARNING + 2. {
                let pad = [self.exit.x, self.exit.z];
                let closing = self.exit.phase == Exit::Closing;
                let gap = Pressure::at(run, pad).interval(self.level, closing);
                // A wave just before arrival must leave time for a final approach. Otherwise
                // a faster cadence can skip the entire closing phase for a larger squad.
                let interval = if closing { gap } else { crate::maths::min(gap, self.exit.left() - 9.) };
                self.next = self.t + interval;
                self.announce(run, pad, Beat::Extraction);
            }
            return;
        }
        // Each broken plate permits one fully advertised call. The same
        // cap, clearance, three-second warning and ability to hold the
        // opening apply as before. Do not replace pending work or evac.
        if self.charge.is_none()
            && let Some((index, source, spent)) = run.host.iter().enumerate().find_map(|(index, foe)| {
                if foe.kind != Kind::Bulwark || foe.hp <= 0. || foe.form != 3 || foe.t < 0. {
                    return None;
                }
                let (spent, retry) = match foe.spoor?.tactic {
                    Tactic::Muster(n, retry) => (n, retry),
                    _ => (0, 0.),
                };
                (self.t >= retry && spent < (foe.mask & 3).count_ones()).then_some((index, [foe.x, foe.z], spent))
            })
        {
            self.announce(run, source, Beat::Rally);
            // One warning spends one plate, even if a single explosive
            // tore off both. A full arena defers the call with a backoff.
            let announced = self.warning.is_some();
            if let Some(trail) = run.host[index].spoor.as_mut() {
                trail.tactic = Tactic::Muster(spent + u32::from(announced), if announced { 0. } else { self.t + 1. });
            }
            if announced {
                run.sound_at(if spent > 0 { "bwWindup" } else { "crack" }, source[0], source[1]);
                return;
            }
        }
        if self.t < self.quiet || self.charge.is_some() || self.repose() {
            return;
        }
        // The same standing commander must be in the room and out of combat.
        // A fight across the site or behind a bulkhead cannot silence a second party's route.
        let Some(land) = &run.land else { return };
        let mut standing = None;
        for room in &mut self.rooms {
            let [x, z] = room.at;
            if !room.stirs || run.nearest(x, z) > 12. || !land.reaches(x, z) {
                continue;
            }
            let present = standing.get_or_insert_with(|| run.standing());
            if !present.iter().any(|(_, body)| {
                let at = [body.x, body.z];
                apart(room.at, at) <= 12.
                    && land.straight(room.at, at, 0.15)
                    && !run.host.iter().any(|foe| {
                        let enemy = [foe.x, foe.z];
                        foe.hp > 0. && apart(at, enemy) < 16. && visible(run, at, enemy)
                    })
            }) {
                continue;
            }
            room.stirs = false;
            let at = room.at;
            self.announce(run, at, Beat::Probe);
            return;
        }
        self.intercept(run);
    }

    pub(super) fn write_encounters(&self, out: &mut Writer<'_>, run: &Run) {
        self.director.write(out, self.t);
        if let Some(Breach { from, at: [x, z], due, beat, count, elite }) = self.warning {
            out.open("warning", "{");
            out.number("x", x);
            out.number("z", z);
            out.number("clock", due - self.t);
            if !beat.boss() && (self.site == 2 || self.site == 0 && beat != Beat::Probe) {
                out.flag("hatch", true);
            }
            if elite {
                out.flag("elite", true);
            }
            if beat == Beat::Rally {
                out.flag("rally", true);
            }
            if beat == Beat::Intercept {
                out.flag("intercept", true);
            }
            if !beat.boss()
                && self.site == 1
                && let Some(height) = drop_from(run, [x, z])
            {
                out.number("ceiling", height);
            }
            if beat.boss() {
                out.text("guardian", guardian_name(self.guardian));
                if let Some(strain) = self.director.strain {
                    out.text("strain", strain.name());
                }
                if beat == Beat::Guardian {
                    out.flag("alone", true);
                }
            }
            match guard(run, [x, z]) {
                Some(who) => out.text("guard", who),
                None => out.null("guard"),
            }
            out.unseen(|out| {
                out.number("sourceX", from[0]);
                out.number("sourceZ", from[1]);
                out.whole("beat", beat as u32);
                out.whole("count", count);
            });
            out.close("}");
        } else {
            out.null("warning");
        }
        out.unseen(|out| {
            for &([x, z], beat) in &self.waiting {
                out.number("sourceX", x);
                out.number("sourceZ", z);
                out.whole("queuedBeat", beat as u32);
            }
            out.whole("stream", self.random.state);
            out.whole("guardianForm", u32::from(self.guardian));
            if let Some([x, z]) = self.flank {
                out.number("flankX", x);
                out.number("flankZ", z);
            }
            out.number("quiet", self.quiet);
            out.number("next", self.next);
            out.whole("site", u32::from(self.site));
            out.whole("level", self.level as u32);
            let bits = self.rooms.iter().fold(0, |bits, room| bits * 2 + u32::from(room.stirs));
            out.whole("stirs", bits);
            for (id, room) in self.rooms.iter().enumerate() {
                if let Some(left) = room.cleared {
                    out.whole("crossed", id as u32);
                    out.number("departed", left);
                }
            }
        });
    }
}

#[cfg(test)]
mod tests {
    use super::{Random, Room};

    #[test]
    fn a_harder_survey_keeps_each_earlier_probe_and_never_spends_a_station() {
        let mut count = [0; 5];
        for seed in 1..=1024 {
            let mut previous = false;
            for (level, total) in count.iter_mut().enumerate() {
                let mut draw = Random { state: seed };
                draw.draw();
                draw.draw();
                for role in [0, 1, 3, 4] {
                    assert!(!Room::new([0., 0.], role, level, &mut draw).stirs);
                }
                assert!(Room::new([0., 0.], 2, level, &mut draw).stirs);
                let armed = Room::new([0., 0.], 5, level, &mut draw).stirs;
                assert!(!previous || armed);
                previous = armed;
                *total += i32::from(armed);
            }
        }
        assert!(count.windows(2).all(|two| two[0] < two[1]));
        assert!(count[0] > 0 && count[4] < 1024);
    }
}

#[cfg(test)]
mod drills;
