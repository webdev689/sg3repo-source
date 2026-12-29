//! One sense record for each indoor creature. A sound supplies a position, never
//! a live target. Peers in the same hunting party share the last confirmed sighting.
use crate::json::Writer;
use crate::maths::{hypot, max, min};
use crate::parts::{Enemy, Status};
use crate::run::Run;
use crate::tables::Kind;
use alloc::vec::Vec;

mod senses;
mod tactics;
pub(crate) use tactics::{Maneuver, Strain, Tether};
type Point = [f64; 3];

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) enum Entry {
    Hunt,
    Dormant,
    Drop(f64),
    Falling(f64),
    /// A station's paired service hatch, at the fixed point of emergence.
    Hatch([f64; 2]),
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Spoor {
    pub(crate) party: u32,
    pub(crate) level: u8,
    pub(crate) strain: Option<Strain>,
    pub(crate) maneuver: Maneuver,
    entry: Entry,
    pub(crate) goal: Point,
    /// Seconds on the creature's own clock, which begins after its spawn delay.
    pub(crate) until: f64,
    next: f64,
    opening: f64,
    target: Option<u32>,
    /// A commander's pulse takes priority over a pack report.
    order: f64,
    /// Amalgamation's old rupture. The next discharge may reach back to it.
    pub(crate) graft: Option<[f64; 2]>,
    pub(crate) tactic: Tactic,
}

/// Only the members with this assignment keep its memory. A formation never
/// re-rolls a route or a promotion when a human drops out or rejoins.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) enum Tactic {
    None,
    /// Two ends of the patrol. Reverse the sweep at each rest.
    Watch(Point, Point),
    /// A Ravager breaks sight at this corner, never teleports to it.
    Retire(Point, f64),
    /// Live roots before the newest one. Oldest falls away first.
    Bed([Option<[f64; 2]>; 3]),
    /// How many of a Tyrant's armour plates have already called for help.
    Muster(u32, f64),
}

fn gap(a: Point, b: Point) -> f64 {
    hypot(&[a[0] - b[0], a[1] - b[1], a[2] - b[2]])
}

/// The overhead vent must be below every intervening bridge. If it cannot
/// accommodate a skitterling and a fall, use an ordinary floor breach.
pub(crate) fn drop_from(run: &Run, [x, z]: [f64; 2]) -> Option<f64> {
    let floor = run.floor(x, z);
    let height = min(5.15, run.land.as_ref()?.ceiling(x, z, 0.58, floor) - floor - 0.18);
    (height > 3.2).then_some(height)
}

impl Spoor {
    pub(crate) fn new(party: u32, goal: Point, entry: Entry) -> Self {
        Self {
            party,
            level: 0,
            strain: None,
            maneuver: Maneuver::None,
            entry,
            goal,
            until: 9.,
            next: 0.,
            opening: if entry == Entry::Dormant { 0. } else { 0.4 },
            target: None,
            order: 0.,
            graft: None,
            tactic: Tactic::None,
        }
    }
    pub(crate) fn sleeping(self) -> bool {
        self.entry == Entry::Dormant
    }
    pub(crate) fn follows(self, slot: u32) -> bool {
        self.target == Some(slot)
    }
    fn report(&mut self, foe: &Enemy, point: Point, slot: Option<u32>, order: bool) -> bool {
        let waking = self.entry == Entry::Dormant || foe.t > self.until;
        if waking {
            self.entry = Entry::Hunt;
            self.opening = foe.t + 0.58;
        }
        self.goal = point;
        self.target = slot;
        self.until = foe.t + if slot.is_some() { 1.45 } else { 8. };
        if order {
            self.order = foe.t + 2.45;
            self.until = self.order;
        }
        waking
    }
    pub(crate) fn implant(&mut self, at: [f64; 2], mask: u32) {
        let mut old = self.roots().filter(|root| hypot(&[root[0] - at[0], root[1] - at[1]]) > 1.6);
        let length = 1 + (mask & 3).count_ones() as usize;
        self.tactic = Tactic::Bed(core::array::from_fn(|index| if index < length { old.next() } else { None }));
        self.graft = Some(at);
    }

    pub(crate) fn roots(self) -> impl Iterator<Item = [f64; 2]> {
        let old = match self.tactic {
            Tactic::Bed(other) => other,
            _ => [None; 3],
        };
        self.graft.into_iter().chain(old.into_iter().flatten())
    }

    fn radius(mask: u32) -> f64 {
        1.35 + 0.22 * f64::from((mask & 3).count_ones())
    }

    pub(crate) fn write(self, out: &mut Writer<'_>, foe: &Enemy) {
        self.write_maneuver(out, foe);
        if foe.hp > 0. {
            let mode = match self.entry {
                Entry::Dormant => "sleep",
                Entry::Drop(_) | Entry::Falling(_) => "drop",
                _ if self.order > foe.t => "order",
                _ if self.regroup(foe).is_some() => "retreat",
                _ if matches!(self.tactic,Tactic::Retire(_,until) if until>foe.t)
                    && !foe.wind
                    && foe.status == Status::Walk =>
                {
                    "stalk"
                }
                _ if foe.t < self.opening => "rise",
                _ if foe.kind == Kind::Bulwark
                    && foe.form == 1
                    && foe.status == Status::Walk
                    && !foe.wind
                    && (self.target.is_none() || foe.t < 1.65)
                    && foe.t < self.until =>
                {
                    "stalk"
                }
                _ if self.target.is_none() && foe.t < self.until => "search",
                _ if foe.t >= self.until => "wait",
                _ => "hunt",
            };
            out.text("pursuit", mode);
            if let Entry::Drop(high) | Entry::Falling(high) = self.entry {
                out.number("vent", high);
            }
            if let Entry::Hatch([x, z]) = self.entry
                && foe.t < 0.95
            {
                out.open("hatch", "{");
                out.number("x", x);
                out.number("z", z);
                out.close("}");
            }
            if let Tactic::Bed(_) = self.tactic {
                out.open("roots", "[");
                for [x, z] in self.roots() {
                    out.open("", "{");
                    out.number("x", x);
                    out.number("z", z);
                    out.number("radius", Self::radius(foe.mask));
                    out.close("}");
                }
                out.close("]");
            }
            if let Some([x, z]) = self.graft {
                out.open("graft", "{");
                out.number("x", x);
                out.number("z", z);
                out.close("}");
            }
        }
        out.unseen(|out| {
            // A pending drop and one already falling share a visible tell.
            // Only the former can launch on the next simulation step.
            if let Entry::Drop(_) = self.entry {
                out.flag("overhead", true);
            }
            // The last footprint remains relevant until the core ruptures.
            if foe.hp <= 0. {
                for root in self.roots() {
                    out.list("wither", &root);
                }
            }
            match self.tactic {
                Tactic::Watch(home, post) => {
                    out.list("anchor", &home);
                    out.list("post", &post);
                }
                Tactic::Retire(at, until) => {
                    out.list("hide", &at);
                    out.number("retire", until);
                }
                Tactic::Muster(plates, retry) => {
                    out.whole("muster", plates);
                    out.number("retry", retry);
                }
                _ => {}
            }
            out.whole("party", self.party);
            out.number("until", self.until);
            out.number("look", self.next);
            out.number("alert", self.opening);
            out.whole("quarry", self.target.unwrap_or(u32::MAX));
            out.number("order", self.order);
            for coord in self.goal {
                out.number("spoor", coord);
            }
        });
    }
}

impl Run {
    /// An ordinary step across a live bed is slow. Jumping, an upper
    /// platform, intervening hull or the guardian's death releases the foot.
    pub(crate) fn root_drag(&self, [x, y, z]: Point) -> f64 {
        let Some(land) = self.land.as_deref() else { return 1. };
        for foe in &self.host {
            if foe.kind != Kind::Bulwark || foe.form != 2 || foe.hp <= 0. {
                continue;
            }
            let Some(trail) = foe.spoor else {
                continue;
            };
            for [root_x, root_z] in trail.roots() {
                if hypot(&[root_x - x, root_z - z]) < Spoor::radius(foe.mask)
                    && (self.floor(x, z) - y).abs() <= 0.32
                    && (self.floor(root_x, root_z) - y).abs() < 0.58
                    && land.straight([root_x, root_z], [x, z], 0.06)
                {
                    return 0.72;
                }
            }
        }
        1.
    }

    /// A flanking pair follows the same report towards opposite edges of
    /// the search area. The ordinary navigation guide owns each step.
    pub(super) fn investigate(&mut self, index: usize, foe: &mut Enemy, dt: f64) -> bool {
        let Some(mut trail) = foe.spoor else { return false };
        if foe.kind == Kind::Bulwark
            || foe.status == Status::Attack
            || foe.flicker.as_ref().is_some_and(crate::flicker::Flicker::busy)
        {
            return false;
        }
        if let Entry::Drop(height) = trail.entry {
            let high = foe.lift + height - foe.size();
            foe.lift = high;
            foe.appearance = 1.;
            foe.cool = 0.76;
            trail.entry = Entry::Falling(height);
            foe.spoor = Some(trail);
            if foe.kind == Kind::Skitter && self.vent_ambush(foe) {
                trail.entry = Entry::Hunt;
                foe.spoor = Some(trail);
            }
            self.burst([foe.x, high, foe.z], "#937471", 9, 2.2);
            self.sound_at("crack", foe.x, foe.z);
            return true;
        }
        // While airborne scale() consumes the tick. This is the first planted step.
        if let Entry::Falling(_) = trail.entry {
            trail.entry = Entry::Hunt;
            foe.spoor = Some(trail);
            self.burst([foe.x, foe.lift + 0.05, foe.z], "#996653", 6, 1.45);
        }
        if matches!(trail.entry, Entry::Hatch(_)) && foe.t >= 0.95 {
            trail.entry = Entry::Hunt;
            foe.spoor = Some(trail);
        }
        // At most two scouts patrol the same stretch. Noise interrupts the
        // route immediately, then a lost report leaves a pause before resuming.
        if let Tactic::Watch(home, post) = trail.tactic
            && !trail.sleeping()
            && trail.target.is_none()
            && foe.t >= trail.until + 1.2
        {
            trail.goal = home;
            trail.until = foe.t + 6.;
            trail.tactic = Tactic::Watch(post, home);
            foe.spoor = Some(trail);
        }
        self.seek_pack(foe, &mut trail);
        let regroup = trail.regroup(foe);
        // An ordered escort brackets a distant shooter for a short beat
        // before closing in. A close threat goes straight to ordinary melee.
        let flank = trail.order - foe.t > 1.37 && gap([foe.x, foe.lift, foe.z], trail.goal) > 6.;
        if matches!(trail.entry, Entry::Hunt | Entry::Hatch(_))
            && foe.t >= trail.opening
            && trail.target.is_some()
            && !flank
            && regroup.is_none()
        {
            return false;
        }
        let mut walk = None;
        if foe.t >= trail.opening
            && trail.entry != Entry::Dormant
            && (foe.t < trail.until || regroup.is_some())
            && !foe.stagger.is_some_and(|at| self.t - at < 0.48)
            && let Some(land) = self.land.as_ref()
        {
            let from = [foe.x, foe.lift, foe.z];
            let mut goal = regroup.unwrap_or(trail.goal);
            let distance = max(0.1, gap(from, goal));
            if regroup.is_none() && distance > 5. && foe.id != trail.party {
                let width = if flank { 4.8 } else { 1.95 + 0.28 * f64::from(trail.level) };
                let side = if foe.id.is_multiple_of(2) { width } else { -width };
                let x = goal[0] + (goal[2] - foe.z) * side / distance;
                let z = goal[2] - (goal[0] - foe.x) * side / distance;
                if land.straight([goal[0], goal[2]], [x, z], 0.35) {
                    goal = [x, goal[1], z];
                }
            }
            let pace = self.pace(foe, foe.kind == Kind::Skitter) * 0.85 * dt;
            if distance > 0.85
                && let Some(to) = foe.course.guide.patrol(land, from, goal, super::navigation::RADIUS, pace, self.t)
                && gap(to, from) > 0.0001
            {
                walk = Some([to[0] - from[0], to[2] - from[2]]);
                [foe.x, foe.lift, foe.z] = to;
                self.apart(index, foe, dt);
                self.keep_clear(index, foe);
            }
        }
        let status = if walk.is_some() { Status::Walk } else { Status::Idle };
        if status != foe.status {
            (foe.status, foe.age) = (status, 0.);
        }
        if let Some(flicker) = &mut foe.flicker {
            flicker.stroll(walk);
        }
        true
    }
}

impl Run {
    /// The last pulse resolves once, on the authored core rupture. A dead
    /// commander's former escort resumes ordinary sight and sound checks.
    pub(super) fn release_pack(&mut self, foe: &Enemy) {
        let Some(trail) = foe.spoor else { return };
        match foe.form {
            2 => {
                for [x, z] in trail.roots() {
                    self.burst([x, self.floor(x, z) + 0.1, z], "#a64954", 9, 1.8);
                    self.stain(x, z, crate::parts::Stain::Ichor, 0.69);
                }
            }
            3 => {
                let mut crests = Vec::new();
                for peer in &mut self.host {
                    if peer.hp <= 0. || peer.kind == Kind::Bulwark {
                        continue;
                    }
                    if let Some(track) = peer.spoor.as_mut()
                        && track.order > peer.t
                    {
                        track.order = 0.;
                        track.target = None;
                        track.next = peer.t + 0.4;
                        track.until = peer.t + 1.45;
                        crests.push([peer.x, peer.lift + 0.7, peer.z]);
                    }
                }
                for at in crests {
                    self.burst(at, "#b26fb9", 6, 1.25);
                }
            }
            1 => {
                if let Some(gait) = foe.gait {
                    for side in [-1., 1.] {
                        let [x, z] = gait.place(foe, 57. * side, 22.);
                        self.burst([x, foe.lift + 0.3, z], "#97e8d5", 8, 2.65);
                    }
                }
            }
            _ => {
                self.stain(foe.x, foe.z, crate::parts::Stain::Fracture, 2.25);
                self.burst([foe.x, foe.lift + 0.33, foe.z], "#df8b52", 16, 4.4);
            }
        }
    }
}
