//! A room's approach, a machine's noise or the transmitter can draw the Lattice. A probe of a quiet room
//! is spent once. The work itself takes precedence, and nothing trickles in while a squad studies a cleared room.
use super::{Exit, Expedition, Point, Random, Run, Writer};
use crate::maths::hypot;
use crate::rank::Rank;
use crate::sortie::level::LEVELS;
use crate::tables::Kind;

/// Seconds from hearing a breach to the first creature emerging from it.
const WARNING: f64 = 3.;
/// Metres an emerging creature must leave every body, including the ones waiting for help.
const SAFE: f64 = 4.5;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Room {
    pub(super) at: Point,
    stirs: bool,
}

impl Room {
    pub(super) fn new(at: Point, role: u16, level: usize, random: &mut Random) -> Self {
        // The roll has one guard detail on the way in. Other rooms can be silent on both visits.
        let chance = [0.30, 0.42, 0.52, 0.60, 0.68][level];
        Self { at, stirs: role == 2 || role == 5 && random.draw() < chance }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Beat {
    Probe,
    Relay,
    Roll,
    Recorder,
    Extraction,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Breach {
    from: Point,
    at: Point,
    due: f64,
    beat: Beat,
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
    run.soldiers()
        .into_iter()
        .position(|(body, up)| up && apart(at, body) < SAFE && visible(run, at, body))
        .map(|index| if index == 0 { "self" } else { "mate" })
}

impl Expedition {
    fn space(&self, run: &Run) -> u32 {
        let alive = run.host.iter().filter(|foe| foe.hp > 0.).count();
        (LEVELS[self.level].most / 2).saturating_sub(alive) as u32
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
        let Some(land) = &run.land else { return };
        let mut best = None;
        let mut score = 0.;
        let mut consider = |at: [f64; 2]| {
            let [x, z] = at;
            if land.past(x, z).is_some()
                || !land.free(x, z, 0.5)
                || !land.reaches(x, z)
                || !land.straight(from, at, 0.25)
                || beat == Beat::Recorder && self.doors[1].between(from, at)
                || !run.vacant(SAFE, |a, b| apart(at, [a, b]))
            {
                return;
            }
            let clear = apart(at, run.nearest_soldier(at));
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
            self.warning = Some(Breach { from, at: [x, z], due: self.t + WARNING, beat });
            run.sound_at(
                match self.site {
                    0 => "alarm",
                    1 => "bwWindup",
                    _ => "husk",
                },
                x,
                z,
            );
        }
    }

    /// Fewer creatures in a choke point than in open country. Reserve a single tougher guard for the recorder.
    fn emerge(&mut self, run: &mut Run, Breach { from, at, beat, .. }: Breach) {
        // Occupying any part of the marked circle stops this entire breach, even its farthest spawn.
        if guard(run, at).is_some() {
            return;
        }
        let level = &LEVELS[self.level];
        let count = match beat {
            Beat::Probe => level.patrol() / 2 + self.level as u32,
            Beat::Relay | Beat::Roll => level.patrol() + self.level as u32,
            Beat::Recorder => level.pack,
            Beat::Extraction => level.patrol(),
        }
        .min(self.space(run));
        // An unsuccessful search consumes an attempt, never a guard role or its delay.
        let mut spawned = 0_u32;
        for _ in 0..count {
            let Some(land) = &run.land else { return };
            let vacant = |&[x, z]: &Point| {
                land.past(x, z).is_none()
                    && land.straight(at, [x, z], 0.25)
                    && !(beat == Beat::Recorder && self.doors[1].between(at, [x, z]))
                    && run.vacant(SAFE, |a, b| apart([x, z], [a, b]))
                    && !run.host.iter().any(|foe| foe.hp > 0. && apart([foe.x, foe.z], [x, z]) < 0.7)
            };
            let spot = (0..10).find_map(|_| land.beside(&mut self.random, at, 0.2, 2.6).filter(vacant));
            let Some([x, z]) = spot else { continue };
            let n = spawned;
            spawned += 1;
            if n == 0 {
                run.sound_at("crack", at[0], at[1]);
                run.burst([at[0], run.floor(at[0], at[1]) + 0.25, at[1]], "#ba6562", 14, 3.7);
            }
            let delay = 0.03 + f64::from(n) * 0.18;
            let (kind, rank) = level.recruit(n, self.random.draw());
            if n == 0 && beat == Beat::Recorder {
                run.hatch(Kind::Husk, Rank::Miniboss, x, z, delay);
            } else if n == 1
                && (beat == Beat::Recorder
                    || beat == Beat::Roll && self.site == 2
                    || beat == Beat::Extraction && self.level >= 3)
            {
                run.hatch_flicker(Rank::Minor, x, z, delay);
            } else {
                // Salvage crews left Husks. Cave mouths hold packs of Skitterlings.
                let kind = match self.site {
                    0 if n.is_multiple_of(3) => Kind::Husk,
                    1 if beat != Beat::Extraction => Kind::Skitter,
                    _ => kind,
                };
                run.hatch(kind, rank, x, z, delay);
            }
        }
        // A casualty on the opening still needs room for a rescue. If no creature could
        // emerge safely, announce another approach instead of awarding a block or spawning blind.
        if spawned == 0 && !run.vacant(SAFE, |x, z| apart(at, [x, z])) {
            self.waiting.push_back((from, beat));
        }
    }

    pub(super) fn encounters(&mut self, run: &mut Run) {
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
        while let Some((from, beat)) = self.waiting.pop_front() {
            self.announce(run, from, beat);
            if self.warning.is_some() {
                return;
            }
        }
        if matches!(self.exit.phase, Exit::Arriving | Exit::Closing) {
            if self.t >= self.next && self.exit.left() > WARNING + 2. {
                self.next = self.t + if self.exit.phase == Exit::Closing { 8. } else { 12. };
                self.announce(run, [self.exit.x, self.exit.z], Beat::Extraction);
            }
            return;
        }
        if self.t < self.quiet || self.charge.is_some() {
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
    }

    pub(super) fn write_encounters(&self, out: &mut Writer<'_>, run: &Run) {
        if let Some(Breach { from, at: [x, z], due, beat }) = self.warning {
            out.open("warning", "{");
            out.number("x", x);
            out.number("z", z);
            out.number("clock", due - self.t);
            match guard(run, [x, z]) {
                Some(who) => out.text("guard", who),
                None => out.null("guard"),
            }
            out.unseen(|out| {
                out.number("sourceX", from[0]);
                out.number("sourceZ", from[1]);
                out.whole("beat", beat as u32);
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
            out.number("quiet", self.quiet);
            out.number("next", self.next);
            out.whole("site", u32::from(self.site));
            out.whole("level", self.level as u32);
            let bits = self.rooms.iter().fold(0, |bits, room| bits * 2 + u32::from(room.stirs));
            out.whole("stirs", bits);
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
