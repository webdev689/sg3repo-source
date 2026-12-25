//! One side's army: what it has left to send, the sections it fights in and which post each of them makes for.

use super::march::March;
use super::post::CIRCLE;
use super::{Conquest, LEVELS, REAR, REAR_GAP, Side};
use crate::extraction::Phase as Exit;
use crate::json::Writer;
use crate::maths::{max, min};
use crate::parts::Status;
use crate::rank::recruit;
use crate::run::Run;
use alloc::vec::Vec;

/// How many fight together, and the seconds between one lot sent down and the next.
const SECTION: u32 = 4;
const WAVE: f64 = 9.;
/// Nobody comes down at a post with one of the other side this near, metres.
const PRESSED: f64 = 34.;
/// Seconds a section keeps to where it was sent before that is thought over, and how much longer it may be.
const ORDERS: f64 = 2.5;
const LONGER: f64 = 1.5;

/// What a post is worth to go for: one nobody holds, one the other side does, one's own that is being lost, and one's
/// own that is not.
const NOBODYS: f64 = 1.3;
const OTHERS: f64 = 1.1;
const SLIPPING: f64 = 1.45;
const OWN: f64 = 0.3;
/// What going as far as the nearest post its side does not hold takes off that, and the least that is taken for,
/// metres: however wide the ground, somebody goes for the next one. Then each section already on its way, and each
/// enemy there the section is short of.
const FAR: f64 = 0.62;
const NEXT: f64 = 120.;
const CROWDED: f64 = 0.42;
const FEARED: f64 = 0.07;
/// What it is worth more for being where they were going, and for the squad being near it.
const GOING: f64 = 0.22;
const BESIDE: f64 = 0.4;

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Section {
    /// Which of the mission's roads it takes: the post of that number, or the last, to the way out.
    pub(super) goal: usize,
    count: u32,
    /// The middle of it.
    at: [f64; 2],
    orders: f64,
}

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Army {
    /// How many more soldiers it can lose, and could at the start.
    pub(super) strength: f64,
    full: f64,
    most: u32,
    sections: Vec<Section>,
    /// Seconds until more come down, and how many have so far.
    wave: f64,
    sent: u32,
    /// Seconds it has held every post.
    pub(super) sweep: f64,
}

impl Army {
    pub(super) fn new(strength: f64, most: u32) -> Self {
        let section = |n: u32| Section { goal: 0, count: 0, at: [0.; 2], orders: f64::from(n) * 0.4 };
        Self {
            strength,
            full: strength,
            most,
            sections: (0..most.div_ceil(SECTION)).map(section).collect(),
            wave: WAVE,
            sent: 0,
            sweep: 0.,
        }
    }

    /// Nobody of it comes for a while.
    #[cfg(test)]
    pub(super) fn rest(&mut self) {
        self.wave = WAVE;
    }

    /// Whether no more than a share of what it could lose is left.
    pub(super) fn worn(&self, share: f64) -> bool {
        self.strength <= self.full * share
    }

    pub(super) fn write(&self, out: &mut Writer<'_>, sweep: f64) {
        out.open("", "{");
        out.number("strength", self.strength);
        out.number("full", self.full);
        out.number("sweep", self.sweep / sweep);
        out.close("}");
    }
}

impl Conquest {
    fn army(&self, side: Side) -> &Army {
        &self.armies[side as usize]
    }

    /// The road a section takes, where it ends, and how near its end is there.
    pub(super) fn bound(&self, side: Side, section: usize) -> (usize, [f64; 2], f64) {
        let goal = self.army(side).sections[section].goal;
        self.posts.get(goal).map_or((goal, [self.exit.x, self.exit.z], 14.), |post| (goal, post.at, CIRCLE * 0.8))
    }

    /// Both armies on the posts they hold as the squad lands.
    pub(super) fn open(&mut self, run: &mut Run) {
        for side in Side::BOTH {
            let held: Vec<_> = self.posts.iter().filter(|post| post.holder == Some(side)).map(|post| post.at).collect();
            if held.is_empty() {
                continue;
            }
            for section in 0..self.army(side).sections.len() {
                let left = self.army(side).most - SECTION * section as u32;
                self.muster(run, side, section, held[section % held.len()], left.min(SECTION), false);
            }
        }
    }

    /// So many more of a side's soldiers about a place, for one of its sections.
    fn muster(&mut self, run: &mut Run, side: Side, section: usize, at: [f64; 2], count: u32, down: bool) {
        let press = if side == Side::Theirs { LEVELS[self.level].press } else { 1 };
        for n in 0..count {
            let Some(land) = run.land.as_deref() else { return };
            let [x, z] = land.beside(&mut self.random, at, 1.5, 8.).unwrap_or(at);
            let army = &mut self.armies[side as usize];
            let (class, rank) = recruit(army.sent, press);
            army.sent += 1;
            let index = run.enlist(class, rank, x, z, if down { 0.05 + f64::from(n) * 0.35 } else { 0. });
            let mut foe = run.host.remove(index);
            foe.march = Some(March::new(side, section, foe.id));
            foe.status = Status::Idle;
            if let Some(gun) = &mut foe.rifle {
                gun.faction = self.colours[side as usize];
            }
            match side {
                Side::Ours => self.friends.push(foe),
                Side::Theirs => run.host.push(foe),
            }
        }
    }

    /// Whoever has fallen since, taken from what their side can still lose, and how each section stands.
    pub(super) fn count(&mut self, run: &mut Run) {
        for side in Side::BOTH {
            let all = match side {
                Side::Ours => &mut self.friends,
                Side::Theirs => &mut run.host,
            };
            let army = &mut self.armies[side as usize];
            for section in &mut army.sections {
                (section.count, section.at) = (0, [0.; 2]);
            }
            for foe in all.iter_mut() {
                let Some(march) = &mut foe.march else { continue };
                if foe.hp > 0. {
                    let section = &mut army.sections[march.section];
                    section.count += 1;
                    section.at = [section.at[0] + foe.x, section.at[1] + foe.z];
                } else if march.falls() && self.won.is_none() {
                    army.strength = max(0., army.strength - 1.);
                }
            }
            for section in army.sections.iter_mut().filter(|section| section.count > 0) {
                section.at = section.at.map(|sum| sum / f64::from(section.count));
            }
        }
    }

    /// Where each section goes, and who comes down to join them.
    pub(super) fn command(&mut self, run: &mut Run, dt: f64) {
        for side in Side::BOTH {
            for id in 0..self.army(side).sections.len() {
                let section = &mut self.armies[side as usize].sections[id];
                section.orders -= dt;
                if section.orders <= 0. {
                    section.orders = ORDERS + LONGER * self.random.draw();
                    let goal = self.goal(run, side, id);
                    self.armies[side as usize].sections[id].goal = goal;
                }
            }
            if side == Side::Ours || self.won.is_none() {
                self.reinforce(run, side, dt);
            }
        }
        if self.won.is_some() && self.exit.phase == Exit::Arriving && self.rear > 0 && self.t >= self.next {
            self.next = self.t + REAR_GAP;
            let me = [self.exit.x, self.exit.z];
            let eye = [me[0], run.floor(me[0], me[1]) + 1.6, me[1]];
            let Some(at) = run.cover(&mut self.random, eye, REAR, None) else { return };
            let count = SECTION.min(self.rear);
            self.rear -= count;
            let section = self.rear as usize / SECTION as usize % self.army(Side::Theirs).sections.len();
            self.muster(run, Side::Theirs, section, at, count, true);
        }
    }

    /// The post most worth going for from where a section is.
    fn goal(&self, run: &Run, side: Side, id: usize) -> usize {
        if self.won.is_some() {
            return self.posts.len();
        }
        let army = self.army(side);
        let section = &army.sections[id];
        let Some(land) = run.land.as_deref() else { return section.goal };
        let from = if section.count > 0 { Some(section.at) } else { self.landing_for(run, side, None) };
        let others = army.sections.iter().enumerate().filter(|&(other, section)| other != id && section.count > 0);
        let going: Vec<usize> = others.map(|(_, section)| section.goal).collect();
        let way = |goal: usize| from.map_or(0., |from| land.by_road(&self.roads[goal], from));
        let open = (0..self.posts.len()).filter(|&goal| self.posts[goal].holder != Some(side)).map(way);
        let next = open.fold(f64::INFINITY, min);
        let next = if next.is_finite() { max(NEXT, next) } else { NEXT };
        let worth = |goal: usize| {
            let post = &self.posts[goal];
            let there = going.iter().filter(|&&other| other == goal).count() as f64;
            let foes = self.around(run, side.other(), post.at, PRESSED);
            let value = match post.holder {
                None => NOBODYS,
                Some(holder) if holder != side => OTHERS,
                Some(_) if post.slips() || foes > 0. => SLIPPING,
                Some(_) => OWN,
            };
            let far = min(4., way(goal) / next);
            let short = max(0., foes - (there + 1.) * f64::from(SECTION));
            let beside = side == Side::Ours && value > OWN && run.nearest(post.at[0], post.at[1]) < 45.;
            value - far * FAR - there * CROWDED - short * FEARED
                + if section.goal == goal { GOING } else { 0. }
                + if beside { BESIDE } else { 0. }
        };
        let best = (0..self.posts.len()).map(|goal| (worth(goal), goal));
        best.max_by(|a, b| a.0.total_cmp(&b.0)).map_or(section.goal, |(_, goal)| goal)
    }

    /// The post a side's next soldiers come down at: the nearest to where they are going of those it holds, with none
    /// of the other side about.
    fn landing_for(&self, run: &Run, side: Side, goal: Option<usize>) -> Option<[f64; 2]> {
        let land = run.land.as_deref()?;
        let quiet = |at: [f64; 2]| {
            let squad = side == Side::Theirs && run.nearest(at[0], at[1]) < PRESSED;
            !squad && self.around(run, side.other(), at, PRESSED) == 0.
        };
        let held = self.posts.iter().filter(|post| post.holder == Some(side) && !post.slips() && quiet(post.at));
        let far = |at: [f64; 2]| goal.map_or(0., |goal| land.by_road(&self.roads[goal], at));
        held.map(|post| post.at).min_by(|a, b| far(*a).total_cmp(&far(*b)))
    }

    fn reinforce(&mut self, run: &mut Run, side: Side, dt: f64) {
        let army = &mut self.armies[side as usize];
        army.wave -= dt;
        if army.wave > 0. {
            return;
        }
        // Looked at again soon, unless some do come.
        army.wave = 0.7;
        let alive: u32 = army.sections.iter().map(|section| section.count).sum();
        let room = army.most.min(libm::ceil(army.strength) as u32).saturating_sub(alive);
        let weakest = army.sections.iter().enumerate().min_by_key(|(_, section)| section.count);
        let Some((id, count)) = weakest.map(|(id, section)| (id, section.count)) else { return };
        let count = SECTION.saturating_sub(count).min(room);
        if count == 0 {
            return;
        }
        let goal = self.goal(run, side, id);
        let (at, wave) = match self.landing_for(run, side, Some(goal)) {
            Some(at) => (at, WAVE),
            // No post left to come down at: they come down short of the fight, and fewer of them.
            None => {
                let from = self.posts.get(goal).map_or([self.exit.x, self.exit.z], |post| post.at);
                let eye = [from[0], run.floor(from[0], from[1]) + 1.6, from[1]];
                let Some(at) = run.cover(&mut self.random, eye, REAR, None) else { return };
                (at, WAVE * 1.7)
            }
        };
        let army = &mut self.armies[side as usize];
        army.wave = wave;
        army.sections[id].goal = goal;
        run.sound_at("arrive", at[0], at[1]);
        self.muster(run, side, id, at, count, true);
    }
}
