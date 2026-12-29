//! The places the enemy holds on an open mission. A post is a few guards, and more of them where it holds the place of
//! a job, with a Major over them on a harder mission. A camp has nests as well, which hatch more
//! for as long as its creatures are after a soldier, and pays whoever destroys them all with supplies. No one is
//! there in the run until a soldier comes near: the camp remembers how many are left of whom.

use super::{Sortie, apart};
use crate::json::Writer;
use crate::operation::write_moment;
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

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Camp {
    size: Size,
    pub(super) x: f64,
    pub(super) z: f64,
    pub(super) nests: Vec<Nest>,
    /// How many of its creatures live, and how many of those there was no room for when it came to life.
    guards: u32,
    /// Local squad size on first approach. Returning can never replenish a detail.
    strength: Option<usize>,
    kept: u32,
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
            kept: 0,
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

    /// Whether a soldier near it hurries the next patrol.
    pub(super) fn stirs(&self) -> bool {
        self.lives() && self.size != Size::Light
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
            out.unseen(|out| out.whole("party", strength as u32));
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
                if far < WAKES && held {
                    self.wake(run, id);
                }
                continue;
            }
            self.count(run, id, dt);
            // None of it goes from under a soldier's eyes, however far they have come after one.
            let ours = |foe: &&crate::parts::Enemy| foe.roam.is_some_and(|roam| roam.band == id);
            let after = |foe: &crate::parts::Enemy| foe.hp > 0. && run.nearest(foe.x, foe.z) < WAKES;
            if far > SLEEPS && !run.host.iter().filter(ours).any(after) {
                self.camps[id].awake = false;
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
        let (at, radius, guards, heavy) = ([camp.x, camp.z], camp.radius(), camp.guards, camp.size == Size::Heavy);
        let nests = camp.nests.clone();
        for nest in nests.iter().filter(|nest| nest.left > 0.) {
            let index = run.hatch(Kind::Nest, Rank::Minor, nest.x, nest.z, 0.);
            let foe = &mut run.host[index];
            foe.hp = foe.full * nest.left;
            foe.roam = Some(super::Roam::new(id));
        }
        // One leads whoever holds a heavy camp or the place of a job, until any of them has fallen.
        let leader = if heavy && self.level >= 3 && first {
            Some(Rank::Miniboss)
        } else {
            (held && self.level >= 2 && first).then_some(Rank::Major)
        };
        self.camps[id].kept = guards;
        let mut led = false;
        for _ in 0..guards.min(self.room(run).max(1)) {
            let Some(land) = run.land.as_ref() else { return };
            // Nobody comes to be on top of a squad that landed in their midst.
            let spot = (0..6)
                .find_map(|_| land.beside(&mut self.random, at, 1.5, radius).filter(|&[x, z]| run.nearest(x, z) > 10.));
            let Some(spot) = spot else { continue };
            let n = guards - self.camps[id].kept;
            self.recruit(run, id, spot, n, 0.);
            self.camps[id].kept -= 1;
            if first && held && self.level == 1 {
                let index = run.host.len() - 1;
                match n {
                    1 if strength >= 2 => run.promote(index, Rank::Minor),
                    // Keep one ordinary caller and put a beam behind it for a fire team.
                    3 => run.host[index].flicker = None,
                    7 if strength >= 3 => {
                        self.champion(run);
                        run.promote(index, Rank::Minor);
                    }
                    _ => {}
                }
            }
            let Some(rank) = leader.filter(|_| !led) else { continue };
            if (rank == Rank::Major && run.host.last().is_some_and(|foe| foe.kind == Kind::Husk)) || self.champion(run)
            {
                led = true;
                run.promote(run.host.len() - 1, rank);
            }
        }
    }

    /// What is left of its nests and its guards, and what its nests hatch.
    fn count(&mut self, run: &mut Run, id: usize, dt: f64) {
        let rules = self.rules();
        let (hunting, room) = (self.bands[id].hunts(self.t), self.room(run));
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
        if camp.cleared.is_none() && standing == 0 && (fell || there == 0) {
            camp.cleared = Some(self.t);
            (camp.guards, camp.kept) = (there, 0);
            // What the nests sat on, unless a crate is waiting already.
            if fell && run.leave_crate([camp.x, camp.z]) {
                run.sound_at("beaconDrop", camp.x, camp.z);
            }
        }
        if !hunting || standing == 0 || run.nearest(camp.x, camp.z) > HATCHES {
            return;
        }
        let urgent = run.host.iter().filter(ours).any(|foe| foe.hasten_hatch());
        camp.hatch = if urgent { rules.hatch } else { camp.hatch + dt * standing as f64 };
        let full = rules.guards[camp.size as usize] * 3 / 2;
        if camp.hatch < rules.hatch || camp.guards >= full || room == 0 {
            return;
        }
        self.camps[id].hatch = 0.;
        let pick = (self.random.draw() * standing as f64) as usize;
        let from = self.camps[id].nests.iter().filter(|nest| nest.left > 0.).nth(pick).map(|nest| [nest.x, nest.z]);
        let Some([x, z]) = from else { return };
        run.enemy_sound("bwHatch", x, z);
        for n in 0..rules.clutch.min(room) {
            let Some(land) = &run.land else { return };
            if let Some(spot) = land.beside(&mut self.random, [x, z], 1.4, 3.4) {
                self.recruit(run, id, spot, n, 0.01);
            }
        }
    }
}
