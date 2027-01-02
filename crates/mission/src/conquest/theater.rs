//! The battle director is part of the room simulation. Never draw from the weapon or terrain
//! streams for event selection. Empty trailers are old saved orders and keep the old rules.
use super::{Conquest, Side, apart, post};
use crate::json::Writer;
use crate::maths::{Random, max};
use crate::run::Run;
use crate::tables::Gun;
use crate::whole::Reader;
use alloc::vec::Vec;

mod incidents;
mod orders;
mod rescue;
mod reserves;

pub(crate) use self::reserves::Reservist;

pub(super) const FLEETFALL_RADIUS: f64 = 30.;
// Allow one nanosecond for accumulated error over 5,400 simulation steps.
const BEACHHEAD_DEADLINE: f64 = 90. + 1e-9;

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Theater {
    pub(super) enabled: bool,
    pub(super) phase: u8,
    pub(super) variant: u8,
    pub(super) roles: Vec<u8>,
    pub(super) scars: u32,
    pub(super) damaged: u32,
    pub(super) event: u8,
    pub(super) target: usize,
    pub(super) serial: u32,
    started: f64,
    ends: f64,
    next: f64,
    last: u8,
    random: Random,
    sector: usize,
    /// The same standing squad members who contribute to this tick's capture pressure.
    pub(super) squad: u32,
    pub(super) counter: bool,
    held: f64,
    beachhead: bool,
    pub(super) groups: Vec<reserves::Group>,
    pulse: f64,
    next_breach: f64,
    impact: bool,
    pits: Vec<crate::destruction::Pit>,
    old_pits: usize,
    wrecks: Vec<u32>,
    broken: u32,
    hq: bool,
    contacts: Vec<(u32, Side, u32)>,
    rescues: [Option<rescue::Escort>; 2],
    next_help: [f64; 2],
    blocked: u32,
}

impl Theater {
    pub(super) fn fleetfall(&self) -> Option<usize> {
        (self.event == 2 && !self.impact).then_some(self.target)
    }

    // Extraction has no more theater updates. Release commitments to withdrawn troops
    // so survivors return to their own targeting and movement on the next tick.
    pub(super) fn withdraw(&mut self) {
        self.phase = 4;
        self.event = 0;
        self.groups.clear();
        self.contacts.clear();
        self.rescues = [None; 2];
        self.blocked = 0;
    }

    pub(super) fn read(from: &mut Reader<'_>, seed: u32, posts: usize) -> Option<Self> {
        let enabled = !from.0.is_empty();
        let (variant, scars) = if enabled {
            if posts != 5 || from.whole()? != 0x0043_5101 {
                return None;
            }
            let variant = from.count(0, 6)? as u8;
            let scars = from.whole()?.cast_unsigned();
            if scars >> 24 != 0 {
                return None;
            }
            (variant, scars)
        } else {
            (0, 0)
        };
        Some(Self {
            enabled,
            variant,
            scars,
            phase: 0,
            roles: Vec::new(),
            damaged: (scars >> 10) & 31,
            event: 0,
            target: 2,
            serial: 0,
            started: 0.,
            ends: 0.,
            next: if variant == 6 { 20. } else { 42. },
            last: 0,
            random: Random { state: seed ^ 0xa373_ee11 },
            sector: 1,
            squad: 0,
            counter: false,
            held: 0.,
            beachhead: false,
            groups: Vec::new(),
            pulse: 0.,
            next_breach: 0.,
            impact: false,
            pits: Vec::new(),
            old_pits: 0,
            wrecks: Vec::new(),
            broken: 0,
            hq: false,
            contacts: Vec::new(),
            rescues: [None; 2],
            next_help: [6.; 2],
            blocked: 0,
        })
    }

    pub(super) fn assign(&mut self, pool: Option<usize>) {
        if !self.enabled {
            return;
        }
        let mut free = alloc::vec![0, 1, 3, 4, 5, 6, 7];
        // The actual vehicle lane determines the motor pool. Siege gives the far post its HQ.
        for i in 0..5 {
            let role = if pool == Some(i) {
                2
            } else if self.variant == 2 && i == 4 {
                3
            } else {
                if self.variant == 2 && pool != Some(4) {
                    free.retain(|&role| role != 3);
                }
                let draw = (self.random.draw() * free.len() as f64) as usize;
                free.swap_remove(draw)
            };
            self.roles.push(role);
        }
    }
}

impl Conquest {
    fn secure(&self, side: Side, i: usize) -> bool {
        let post = &self.posts[i];
        post.holder == Some(side) && !post.slips()
    }

    pub(super) fn controls(&self, side: Side, role: u8) -> bool {
        let field = &self.theater;
        if !field.enabled || field.event == 5 || (field.event == 8 && side == Side::Theirs && role == 3) {
            return false;
        }
        field
            .roles
            .iter()
            .enumerate()
            .any(|(i, &role_id)| role_id == role && field.damaged & (1 << i) == 0 && self.secure(side, i))
    }

    pub(super) fn shielded(&self, side: Side, point: [f64; 2]) -> bool {
        self.controls(side, 7)
            && self
                .theater
                .roles
                .iter()
                .enumerate()
                .any(|(i, &role_id)| role_id == 7 && apart(self.posts[i].at, point) <= 36.)
    }

    pub(super) fn supply(&mut self, side: Side, tickets: f64) {
        let army = &mut self.armies[side as usize];
        if army.strength > 0. {
            army.strength = crate::maths::min(army.strength + tickets, army.full);
        }
    }

    pub(super) fn reinforcement_rate(&self, side: Side) -> f64 {
        let field = &self.theater;
        if !field.enabled {
            return 1.;
        }
        let mut rate = if field.scars & (1 << (20 + side as u32)) != 0 { 0.76 } else { 1. };
        if self.controls(side, 4) {
            rate += 0.24;
        }
        if self.controls(side, 6) {
            rate += 0.14;
        }
        if self.controls(side, 3) {
            rate += 0.12;
        }
        if field.event == 8 && side == Side::Theirs {
            rate *= 0.42;
        }
        if field.phase == 3 {
            rate *= 0.85;
        }
        if field.phase == 0 {
            rate *= 0.75;
        }
        rate
    }

    pub(super) fn rearm(&self, side: Side, which: usize) -> f64 {
        if !self.theater.enabled {
            return 1.;
        }
        let mut delay = if self.theater.scars & (1 << (22 + side as u32)) == 0 { 1. } else { 1.45 };
        if self.controls(side, if which == 0 { 1 } else { 5 }) {
            delay *= 0.65;
        }
        if self.theater.phase >= 2 {
            delay *= 0.9;
        }
        match self.colours[side as usize] {
            Gun::Crimson if which == 2 => delay * 0.8,
            Gun::Dorset if which == 0 => delay * 0.8,
            _ => delay,
        }
    }

    fn relay_open(&self) -> bool {
        self.secure(Side::Ours, 1) && self.secure(Side::Ours, 3)
    }

    // A locked sector can always be defended, and recovered by its original defenders.
    fn locked(&self, i: usize) -> bool {
        if self.theater.counter {
            return false;
        }
        match self.theater.variant {
            1 => i > self.theater.sector,
            2 if self.level > 0 => i == 4,
            2 => i == 4 && self.posts[i].holder != Some(Side::Ours) && !self.relay_open(),
            _ => false,
        }
    }

    /// Whether E calls the way out where they stand.
    pub(crate) fn calling(&self, run: &Run) -> bool {
        matches!(self.offers(run), Some((super::Use::Call, _)))
    }

    /// Nearby ground worth holding without a direct order. What the order still wants comes first, then the post it
    /// wants the squad at, then whatever else is not safely ours. A warning or a locked approach cancels it.
    pub(crate) fn relief_post(&self, leader: [f64; 2], reach: f64) -> Option<[f64; 2]> {
        let open = |i: usize| !self.uncontested(Side::Ours, i);
        let wanted = |i: usize| self.theater.enabled && self.objective_target(i);
        let holds = !(0..self.posts.len()).any(|i| wanted(i) && open(i));
        let cost = |i: usize| {
            let gap = apart(self.posts[i].at, leader);
            let rank = if wanted(i) && open(i) || holds && self.rallies(i) {
                0.
            } else if open(i) {
                1.
            } else {
                2.
            };
            let worth = (wanted(i) || open(i)) && !self.locked(i) && self.theater.fleetfall() != Some(i);
            (worth && gap <= reach).then_some((rank * 1e4 + gap, self.posts[i].at))
        };
        (0..self.posts.len()).filter_map(cost).min_by(|a, b| a.0.total_cmp(&b.0)).map(|(_, at)| at)
    }

    pub(super) fn objective_weight(&self, side: Side, goal: usize) -> f64 {
        let field = &self.theater;
        if !field.enabled {
            return 0.;
        }
        if side == Side::Ours && self.locked(goal) {
            return -5.;
        }
        let needed = self.objective_target(goal);
        let mut weight = if needed { 0.52 } else { 0. };
        if field.event != 0 && goal == field.target && field.event != 5 {
            weight += if field.fleetfall().is_some() { -1.8 } else { 0.48 };
        }
        let ours = self.posts[goal].holder == Some(side);
        if self.controls(side, 3) && ours && self.posts[goal].slips() {
            weight += 0.35;
        }
        weight
            + match self.colours[side as usize] {
                Gun::Crimson if !ours && goal == 2 => 0.22,
                Gun::Jovian if !ours && (goal == 1 || goal == 3) => 0.2,
                Gun::Saturnian if ours && self.posts[goal].slips() => 0.3,
                Gun::Dorset if !ours && matches!(field.roles[goal], 1 | 2 | 5) => 0.18,
                _ => 0.,
            }
    }

    pub(super) fn line_at(&mut self, run: &Run, i: usize, mut ours: f64, mut theirs: f64) -> (f64, f64, f64) {
        self.theater.blocked &= !(1 << i);
        let field = &self.theater;
        if !field.enabled {
            return (ours, theirs, 1.);
        }
        let post = &self.posts[i];
        // Distant sections exert half pressure until they commit at full strength.
        for group in &field.groups {
            if group.count() == 0 || apart(group.at, post.at) > post::CIRCLE {
                continue;
            }
            let total = if group.side == Side::Ours { &mut ours } else { &mut theirs };
            *total += f64::from(group.count()) * 0.5;
        }
        let swarm = run.host.iter().any(|soldier| {
            soldier.march.is_none()
                && !soldier.independent()
                && soldier.hp > 0.
                && soldier.t >= 0.
                && apart([soldier.x, soldier.z], post.at) < post::CIRCLE
        });
        if swarm
            || (self.locked(i)
                && ours + f64::from(run.standing_within(post.at[0], post.at[1], post::CIRCLE)) * post::SQUAD > theirs)
        {
            // The board reports locks from the current stage. Only a Lattice presence
            // survives an unlock on this tick.
            if swarm || self.level == 0 {
                self.theater.blocked |= 1 << i;
            }
            return (ours, theirs, 0.);
        }
        let fort = post.holder.is_some_and(|side| field.scars & (1 << (i + 5 * side as usize)) != 0)
            || field.variant == 2 && i == 4 && post.holder == Some(Side::Theirs);
        (ours, theirs, if fort && field.damaged & (1 << i) == 0 { 0.67 } else { 1. })
    }

    fn uncontested(&self, side: Side, i: usize) -> bool {
        self.secure(side, i) && self.posts[i].near[side.other() as usize] == 0. && self.theater.blocked & (1 << i) == 0
    }

    pub(super) fn sweep_clear(&self, run: &Run, side: Side) -> bool {
        // Legacy orders count ownership alone. In theater battles all timed holds must stay clear.
        // Post.near counts armies and reserves, while the player's squad is tracked separately.
        !self.theater.enabled
            || self.posts.iter().enumerate().all(|(i, post)| {
                self.uncontested(side, i) && (side == Side::Ours || !run.guarded(post.at[0], post.at[1], post::CIRCLE))
            })
    }

    pub(super) fn progress_theater(&mut self, run: &mut Run, dt: f64) {
        if self.won.is_some() || self.outcome.is_some() {
            return;
        }
        if self.t <= dt {
            for i in 0..((self.theater.scars >> 17) & 3) {
                let [x, z] = self.posts[1 + i as usize].at;
                run.strike_ground(x + 10., z - 8., 5.);
            }
            self.theater.pits.extend_from_slice(run.damage.craters());
            self.theater.old_pits = self.theater.pits.len();
            self.open_reserves(run);
        }
        let worn = |share| self.armies.iter().any(|army| army.worn(share));
        let phase = if worn(0.12) || self.armies.iter().any(|a| a.sweep > 6.) {
            4
        } else if worn(0.34) || self.t >= 420. {
            3
        } else if worn(0.72) || self.t >= 112. {
            2
        } else if self.t >= 23. || self.posts.iter().any(|post| post.slips()) {
            1
        } else {
            0
        };
        self.theater.phase = self.theater.phase.max(phase);
        // Post pressure is resolved later in the tick. Check the last completed tick's
        // flags before charging for missing the deadline, including a capture at exactly 90s.
        if self.theater.variant == 3 && !self.theater.beachhead && self.t - dt <= BEACHHEAD_DEADLINE {
            if self.uncontested(Side::Ours, self.beachhead_post()) {
                self.theater.beachhead = true;
            } else if self.t > BEACHHEAD_DEADLINE {
                self.armies[0].strength = max(0., self.armies[0].strength - 15.);
            }
        }
        self.incidents(run);
        self.escorts(run, dt);
        if self.t >= self.theater.pulse {
            self.theater.pulse = self.t + 0.5;
            self.advance_reserves(run);
            self.lattice(run);
        }
    }

    pub(super) fn record_field(&mut self, run: &Run) {
        let field = &mut self.theater;
        for car in &run.vehicles {
            if field.wrecks.len() < 3 && car.hp <= 0. && !field.wrecks.contains(&car.id) {
                field.wrecks.push(car.id);
            }
        }
        let pits = run.damage.craters();
        if field.pits == pits {
            return;
        }
        // A barrage can make several cuts in one tick. Cuts can also deepen in place or
        // displace older ones at capacity. A shifted, unchanged cut must not undo a repair.
        let mut previous = core::mem::take(&mut field.pits);
        for pit in pits {
            if previous.contains(pit) {
                continue;
            }
            self.crater_damage(pit);
            for (i, post) in self.posts.iter().enumerate() {
                if apart([pit.x, pit.z], post.at) < pit.radius + 3. {
                    self.theater.damaged |= 1 << i;
                    self.theater.broken |= 1 << i;
                }
            }
        }
        previous.clear();
        previous.extend_from_slice(pits);
        self.theater.pits = previous;
    }

    pub(crate) fn field_report(&self) -> Option<u32> {
        let field = &self.theater;
        field.enabled.then(|| {
            (field.broken & field.damaged)
                | ((field.wrecks.len() as u32) << 5)
                | ((field.pits.len().saturating_sub(field.old_pits).min(3) as u32) << 7)
                | (u32::from(self.bridge_blocked() && field.scars & (1 << 19) == 0) << 9)
                | (u32::from(self.crossing_repaired()) << 10)
                | (((field.scars >> 10) & 31 & !field.damaged) << 11)
        })
    }

    pub(super) fn write_theater(&self, out: &mut Writer<'_>) {
        let field = &self.theater;
        out.open("theater", "{");
        out.whole("phase", field.phase.into());
        out.whole("variant", field.variant.into());
        out.whole("scars", field.scars);
        out.whole("damaged", field.damaged);
        out.whole("blocked", field.blocked);
        out.open("roles", "[");
        for &role in &field.roles {
            out.whole("", role.into());
        }
        out.close("]");
        out.whole("event", field.event.into());
        out.whole("serial", field.serial);
        out.whole("target", field.target as u32);
        out.number("started", field.started);
        out.number("ends", field.ends);
        let [x, z] = self.posts[field.target].at;
        out.number("x", x);
        out.number("z", z);
        out.whole("sector", field.sector as u32);
        out.number("held", field.held);
        out.flag("beachhead", field.beachhead);
        self.write_order(out);
        out.open("rescues", "[");
        if self.won.is_none() {
            for soldier in field.rescues.iter().flatten() {
                out.open("", "{");
                out.whole("helper", soldier.helper);
                out.whole("patient", soldier.patient);
                out.text("side", soldier.side.name());
                out.close("}");
            }
        }
        out.close("]");
        out.open("groups", "[");
        // An empty section is sent too, so each of the rest keeps its place and its soldiers their looks.
        for group in &field.groups {
            out.open("", "{");
            out.number("x", group.at[0]);
            out.number("z", group.at[1]);
            out.number("fromX", group.from[0]);
            out.number("fromZ", group.from[1]);
            out.number("moved", group.moved);
            out.number("fired", group.fired);
            out.number("tx", group.target[0]);
            out.number("tz", group.target[1]);
            out.text("side", group.side.name());
            out.whole("count", group.count());
            out.whole("alive", u32::from(group.alive));
            out.whole("goal", group.goal as u32);
            out.close("}");
        }
        out.close("]");
        out.close("}");
    }
}

#[cfg(test)]
mod fire_tests;
#[cfg(test)]
mod order_tests;
#[cfg(test)]
mod tests;
