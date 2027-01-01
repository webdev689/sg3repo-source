//! The places the enemy holds on an open mission. A post is a few guards, and more of them where it holds the place of
//! a job, with a Major over them on a harder mission. A camp has nests as well, which hatch more
//! for as long as its creatures are after a soldier, and pays whoever destroys them all with supplies. No one is
//! there in the run until a soldier comes near: the camp remembers how many are left of whom.

use super::{Sortie, apart, bands::placement::unoccupied, level::HUSK};
use crate::json::Writer;
use crate::operation::write_moment;
use crate::parts::Status;
use crate::rank::Rank;
use crate::run::Run;
use crate::tables::Kind;
use alloc::vec::Vec;

/// How near a soldier brings a camp to life, metres, and how far off it is put away again.
const WAKES: f64 = 120.;
const SLEEPS: f64 = 170.;
/// A nest hatches with a soldier this near.
const HATCHES: f64 = 60.;
/// How wide a nest is, and how high.
pub(super) const NEST: [f64; 2] = [1.9, 1.5];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Size {
    Post,
    Light,
    Medium,
    Heavy,
}

impl Size {
    pub(super) const fn of(number: u16) -> Self {
        match number {
            0 => Self::Post,
            1 => Self::Light,
            2 => Self::Medium,
            _ => Self::Heavy,
        }
    }

    const fn name(self) -> &'static str {
        match self {
            Self::Post => "post",
            Self::Light => "light",
            Self::Medium => "medium",
            Self::Heavy => "heavy",
        }
    }

    /// How far out its guards stand, metres.
    pub(super) const fn radius(self) -> f64 {
        match self {
            Self::Post => 8.,
            Self::Light => 12.,
            Self::Medium => 17.,
            Self::Heavy => 22.,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Nest {
    x: f64,
    z: f64,
    /// The share of its health left.
    left: f64,
    /// Its place among the land's solids.
    solid: usize,
}

impl Nest {
    pub(super) const fn new([x, z]: [f64; 2], solid: usize) -> Self {
        Self { x, z, left: 1., solid }
    }
}

// A sleeping camp keeps only the survivors' combat stats. Routes and attacks expire off screen.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Guard {
    kind: Kind,
    rank: Rank,
    beam: bool,
    hp: f64,
}

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Camp {
    size: Size,
    pub(super) x: f64,
    pub(super) z: f64,
    pub(super) nests: Vec<Nest>,
    /// How many of its creatures live, and how many of those there was no room for when it came to life.
    pub(super) guards: u32,
    /// Local squad size on first approach. Returning can never replenish a detail.
    strength: Option<usize>,
    /// How many of the original roster have been admitted, including casualties.
    admitted: u32,
    returning: Vec<Guard>,
    kept: u32,
    retry: f64,
    pub(super) awake: bool,
    /// Seconds until a nest hatches.
    hatch: f64,
    /// When the last of its nests went, or the last guard of a post.
    pub(super) cleared: Option<f64>,
    /// Which job's place a post holds.
    pub(super) holds: Option<usize>,
}

impl Camp {
    pub(super) const fn new(size: Size, x: f64, z: f64, guards: u32) -> Self {
        Self {
            size,
            x,
            z,
            nests: Vec::new(),
            guards,
            strength: None,
            admitted: 0,
            returning: Vec::new(),
            kept: 0,
            retry: 0.,
            awake: false,
            hatch: 0.,
            cleared: None,
            holds: None,
        }
    }

    pub(super) const fn radius(&self) -> f64 {
        self.size.radius()
    }

    /// Whether it still sends patrols out and draws them in: nests do, and a post never did.
    pub(super) fn lives(&self) -> bool {
        self.cleared.is_none() && self.size != Size::Post
    }

    pub(super) fn remaining(&self) -> u32 {
        if self.cleared.is_some() {
            return 0;
        }
        self.nests.iter().filter(|nest| nest.left > 0.).count() as u32
    }

    pub(super) fn nearest_nest(&self, from: [f64; 2]) -> Option<[f64; 2]> {
        self.nests
            .iter()
            .filter(|nest| nest.left > 0.)
            .map(|nest| [nest.x, nest.z])
            .min_by(|&a, &b| apart(a, from).total_cmp(&apart(b, from)))
    }

    /// Puts a post's guards over the place of a job, as many as it takes.
    pub(super) const fn garrison(&mut self, job: usize, guards: u32) {
        (self.holds, self.guards) = (Some(job), guards);
    }

    pub(super) fn write(&self, out: &mut Writer<'_>) {
        out.open("", "{");
        out.text("size", self.size.name());
        out.number("x", self.x);
        out.number("z", self.z);
        out.number("radius", self.radius());
        out.whole("guards", self.guards);
        if let Some(strength) = self.strength {
            out.unseen(|out| {
                out.whole("party", strength as u32);
                out.whole("admitted", self.admitted);
                if self.awake && self.kept != 0 {
                    out.whole("deferred", self.kept);
                    out.number("retry", self.retry);
                }
                out.open("returning", "[");
                for guard in &self.returning {
                    out.open("", "{");
                    out.text("kind", guard.kind.name());
                    out.text("rank", guard.rank.name());
                    out.flag("beam", guard.beam);
                    out.number("hp", guard.hp);
                    out.close("}");
                }
                out.close("]");
            });
        }
        out.flag("awake", self.awake);
        write_moment(out, "cleared", self.cleared);
        out.open("nests", "[");
        for nest in &self.nests {
            out.open("", "{");
            out.number("x", nest.x);
            out.number("z", nest.z);
            out.number("left", nest.left);
            out.close("}");
        }
        out.close("]");
        out.close("}");
    }
}

impl Sortie {
    pub(super) fn tend_camps(&mut self, run: &mut Run, dt: f64) {
        for id in 0..self.camps.len() {
            let camp = &self.camps[id];
            let (far, held) = (run.nearest(camp.x, camp.z), camp.guards > 0 || camp.lives());
            if !camp.awake {
                // Defer the entire post while the map is full. A zero-guard wake would
                // either exceed the cap or make the post look defeated on its next tick.
                if far < WAKES && held && self.room(run) > 0 {
                    self.wake(run, id);
                }
                continue;
            }
            self.count(run, id, dt);
            let camp = &self.camps[id];
            if camp.kept != 0 && self.t >= camp.retry && far < WAKES {
                self.admit_guards(run, id, true);
            }
            // None of it goes from under a soldier's eyes, however far they have come after one.
            let ours = |foe: &&crate::parts::Enemy| foe.roam.is_some_and(|roam| roam.band == id);
            let after = |foe: &crate::parts::Enemy| {
                foe.hp > 0.
                    && (!run.vacant(WAKES, |x, z| apart([foe.x, foe.z], [x, z]))
                        || run.front.as_deref().is_some_and(|front| front.in_contact(foe)))
            };
            if far > SLEEPS && !run.host.iter().filter(ours).any(after) {
                self.camps[id].awake = false;
                // Keep pending guards as well. A partial wake must neither duplicate a leader nor
                // replace an injured survivor with a fresh roll on the next approach.
                for foe in run.host.iter().rev().filter(ours).filter(|foe| foe.hp > 0. && foe.kind != Kind::Nest) {
                    self.camps[id].returning.push(Guard {
                        kind: foe.kind,
                        rank: foe.rank,
                        beam: foe.flicker.is_some(),
                        hp: foe.hp,
                    });
                }
                run.host.retain(|foe| foe.roam.is_none_or(|roam| roam.band != id));
            }
        }
    }

    /// Its nests, and as many of its guards as there is room for, each where it stands about.
    fn wake(&mut self, run: &mut Run, id: usize) {
        let camp = &mut self.camps[id];
        (camp.awake, camp.hatch) = (true, 0.);
        let first = camp.strength.is_none();
        let strength = *camp.strength.get_or_insert_with(|| run.local_strength(camp.x, camp.z));
        let held = camp.holds.is_some();
        if first && self.level > 0 && (held || camp.lives()) {
            // One extra attacker for each nearby partner, with the strongest party facing a
            // second pair at a nest. A lone soldier still meets the original eight guards.
            camp.guards += strength.saturating_sub(1) as u32 + u32::from(!held && strength >= 3);
        }
        camp.kept = camp.guards;
        for nest in camp.nests.iter().filter(|nest| nest.left > 0.) {
            let index = run.hatch(Kind::Nest, Rank::Minor, nest.x, nest.z, 0.);
            let foe = &mut run.host[index];
            foe.hp = foe.full * nest.left;
            foe.roam = Some(super::Roam::new(id));
        }
        self.admit_guards(run, id, false);
    }

    /// A full field or a blocked site defers guards. A later arrival gets an emergence
    /// warning, never a fresh roster. Do not reroll the leader when a place opens.
    fn admit_guards(&mut self, run: &mut Run, id: usize, late: bool) {
        let camp = &mut self.camps[id];
        camp.retry = self.t + 1.;
        let (at, radius, guards, heavy) = ([camp.x, camp.z], camp.radius(), camp.kept, camp.size == Size::Heavy);
        let held = camp.holds.is_some();
        let strength = camp.strength.unwrap_or(1);
        if late && radius < 10. && !run.vacant(10. - radius, |x, z| apart(at, [x, z])) {
            return;
        }
        // Reserve the first Husk slot for the leader, even on a partial initial wake.
        let leader = if heavy && self.level >= 3 {
            Some(Rank::Miniboss)
        } else {
            (held && self.level >= 2).then_some(Rank::Major)
        };
        let mut warning = false;
        for _ in 0..guards.min(self.room(run)) {
            let Some(land) = run.land.as_ref() else { return };
            // Nobody comes to be on top of a squad that landed in their midst.
            let spot = (0..6).find_map(|_| {
                land.beside(&mut self.random, at, 1.5, radius)
                    .filter(|&at| unoccupied(run, run.front.as_deref(), at, 10., 1.))
            });
            let Some(spot) = spot else { continue };
            let delay = if late {
                if !warning {
                    run.sound_at("bwHatch", spot[0], spot[1]);
                    warning = true;
                }
                0.85 + f64::from(guards - self.camps[id].kept) * 0.08
            } else {
                0.
            };
            self.camps[id].kept -= 1;
            if let Some(guard) = self.camps[id].returning.pop() {
                let index = run.hatch(guard.kind, guard.rank, spot[0], spot[1], delay);
                if guard.beam {
                    self.champion(run);
                    run.promote(index, guard.rank);
                }
                let foe = &mut run.host[index];
                foe.hp = guard.hp;
                foe.roam = Some(super::Roam::new(id));
                if !self.bands[id].hunts(self.t) {
                    foe.after = crate::foes::siege::Quarry::Band;
                }
                foe.status = Status::Idle;
                continue;
            }
            let n = self.camps[id].admitted;
            self.camps[id].admitted += 1;
            self.recruit(run, id, spot, n, delay);
            let index = run.host.len() - 1;
            if held && self.level == 1 {
                // Recompute base health when converting a beam carrier to a regular caller.
                if (n == 1 && strength >= 2) || (n == HUSK - 1 && run.host[index].flicker.take().is_some()) {
                    run.promote(index, Rank::Minor);
                } else if n == 2 * HUSK - 1 && strength >= 3 {
                    self.champion(run);
                    run.promote(index, Rank::Minor);
                }
            }
            if let Some(rank) = leader.filter(|_| n == HUSK - 1) {
                if rank == Rank::Miniboss {
                    self.champion(run);
                }
                run.promote(index, rank);
            }
        }
    }

    /// What is left of its nests and its guards, and what its nests hatch.
    fn count(&mut self, run: &mut Run, id: usize, dt: f64) {
        let rules = self.rules();
        let hunting = self.bands[id].hunts(self.t);
        let camp = &mut self.camps[id];
        let ours = |foe: &&crate::parts::Enemy| foe.hp > 0. && foe.roam.is_some_and(|roam| roam.band == id);
        let there = run.host.iter().filter(ours).filter(|foe| foe.kind != Kind::Nest).count() as u32;
        camp.guards = there + camp.kept;
        let mut fell = false;
        for nest in camp.nests.iter_mut().filter(|nest| nest.left > 0.) {
            let there =
                |foe: &&crate::parts::Enemy| foe.kind == Kind::Nest && apart([foe.x, foe.z], [nest.x, nest.z]) < 0.1;
            nest.left = run.host.iter().filter(ours).find(there).map_or(0., |foe| foe.hp / foe.full);
            if nest.left == 0. {
                fell = true;
                if let Some(land) = &mut run.land {
                    land.raze(nest.solid);
                }
            }
        }
        let standing = camp.nests.iter().filter(|nest| nest.left > 0.).count();
        if camp.cleared.is_none() && standing == 0 && (fell || camp.guards == 0) {
            camp.cleared = Some(self.t);
            (camp.guards, camp.kept) = (there, 0);
            camp.returning.clear();
            // What the nests sat on, unless a crate is waiting already.
            if fell && run.leave_crate([camp.x, camp.z]) {
                run.sound_at("beaconDrop", camp.x, camp.z);
            }
        }
        if fell {
            self.reduce_nest(id);
        }
        let camp = &mut self.camps[id];
        if !hunting || standing == 0 || run.nearest(camp.x, camp.z) > HATCHES {
            return;
        }
        let urgent = run.host.iter().filter(ours).any(|foe| foe.hasten_hatch());
        camp.hatch = if urgent { rules.hatch } else { camp.hatch + dt * standing as f64 };
        let full = rules.guards[camp.size as usize] * 3 / 2;
        if camp.hatch < rules.hatch || camp.guards >= full {
            return;
        }
        let home = [camp.x, camp.z];
        let free = full - camp.guards;
        let room = self.room(run).min(self.available(home)).min(free);
        if room == 0 {
            return;
        }
        self.camps[id].hatch = 0.;
        let pick = (self.random.draw() * standing as f64) as usize;
        let from = self.camps[id].nests.iter().filter(|nest| nest.left > 0.).nth(pick).map(|nest| [nest.x, nest.z]);
        let Some([x, z]) = from else { return };
        let mut hatched = 0;
        for _ in 0..rules.clutch.min(room) {
            let Some(land) = &run.land else { return };
            let spot = (0..3).find_map(|_| {
                land.beside(&mut self.random, [x, z], 1.4, 3.4)
                    .filter(|&at| unoccupied(run, run.front.as_deref(), at, 1.2, 1.))
            });
            if let Some(spot) = spot {
                if hatched == 0 {
                    run.enemy_sound("bwHatch", x, z);
                }
                self.spend(home, 1);
                self.recruit(run, id, spot, hatched, 0.01);
                hatched += 1;
            }
        }
        self.camps[id].guards += hatched;
    }
}

#[cfg(test)]
#[test]
fn a_squad_cannot_reroll_a_wounded_leader_or_replace_a_casualty_by_leaving() {
    use crate::land::field;
    use crate::operation::Operation;
    use crate::sortie::Band;
    let mut land = field::land(&[]);
    let orders = Operation::read(&field::orders(1), &mut land).expect("field");
    let mut run = Run::at_title(None, crate::Options::default(), 7);
    run.deploy(land, orders);
    run.with_operation(|operation, run| {
        let Operation::Sortie(sortie) = operation else { panic!("open field") };
        run.host.clear();
        sortie.level = 2;
        let mut post = Camp::new(Size::Post, 0., 0., 0);
        post.garrison(0, 10);
        sortie.camps = alloc::vec![post];
        sortie.bands = alloc::vec![Band::new([0., 0.])];
        let approach = |sortie: &mut Sortie, run: &mut Run, at: f64| {
            [run.player.x, run.player.z] = [0., at];
            sortie.tend_camps(run, 0.);
        };
        for _ in 0..200 {
            run.hatch(Kind::Skitter, Rank::Lesser, 50., 50., 0.);
        }
        for _ in 0..2 {
            approach(sortie, run, 50.);
            assert!(!sortie.camps[0].awake && sortie.camps[0].cleared.is_none());
            assert_eq!(run.host.len(), 200);
        }
        run.host.clear();
        approach(sortie, run, 50.);
        assert_eq!(run.host.len(), 10);
        let hp = 0.75;
        run.host[3].hp = hp;
        run.host[0].hp = 0.;
        let roster = |run: &Run| {
            run.host
                .iter()
                .filter(|foe| foe.hp > 0.)
                .map(|foe| (foe.kind, foe.rank, foe.flicker.is_some(), foe.hp, foe.full))
                .collect::<Vec<_>>()
        };
        let before = roster(run);
        assert_eq!(before[2].1, Rank::Major);
        for _ in 0..2 {
            approach(sortie, run, 225.);
            assert!(run.host.is_empty());
            approach(sortie, run, 50.);
            assert_eq!(roster(run), before);
        }
        run.host[2].hp = 0.;
        let without = roster(run);
        approach(sortie, run, 225.);
        approach(sortie, run, 50.);
        assert_eq!(roster(run), without);
    });
}

#[cfg(test)]
#[path = "camps_tests.rs"]
mod admission_tests;
