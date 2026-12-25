//! The wrist chooses an orbital payload. A later input draws the beacon, and only releasing
//! the beacon commits its target. Outdoor support has its own clock so neither crossing the
//! relay threshold nor the onset of the final air pass can rewind a launched payload.

use crate::bounds::{APRON_FAR, APRON_HALF_WIDTH, apron_limit};
use crate::events::Command;
use crate::json::Writer;
use crate::maths::{clamp, hypot, max, min, unit};
use crate::ordnance::heavy::{Landed, waits};
use crate::ordnance::motors::motor;
use crate::ordnance::{BEAM, Calls, reach, strikes};
use crate::parts::{Action, HitKind, Ordnance, Stain, Thrown};
use crate::refit::{STRIKE_WAIT, STRIKES, SUPPLY_WAIT};
use crate::run::Run;
use crate::squad::Cause;
use crate::tables::{Kind, RELEASE, STORES};
use alloc::vec::Vec;

pub const GATLING: u32 = 1;
pub const SUPPLY: u32 = 2;
pub const STRIKE: u32 = 3;
pub const BOOST: u32 = 4;
/// The optional service link in the west breaker bay, mirrored in the wrist chart.
pub const RELAY: [f64; 2] = [-8.5, 196.];
pub const STRIKE_RADIUS: f64 = 8.;
/// What one takes of a vehicle's hull at the middle of its blast.
const HULL: f64 = 340.;
/// How far into the throw the hand holds the beacon up to aim.
const HELD_UP: f64 = 0.24;
const RELEASE_AT: f64 = 0.66;
const LOCK_AT: f64 = 1.39;
const IMPACT_AT: f64 = 2.39;
/// Seconds from the lock to the link that brings a weapon or a pack.
const LINK_OPENS: f64 = 0.35;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Flight {
    pub slot: u32,
    pub age: f64,
    pub x: f64,
    pub z: f64,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Support {
    pub selected: u32,
    pub strikes: u32,
    pub flight: Option<Flight>,
    pub impact: Option<Flight>,
    pub supplies: Option<[f64; 2]>,
    /// Which commanders have had their share of what lies there, a bit each. It stays until all have.
    shared: u8,
    /// What is left of each piece brought to a mission.
    pub calls: Calls,
    selected_at: f64,
    expires: [f64; 4],
}

impl Support {
    /// The support a mission starts with, its strike at `rank`.
    pub(crate) fn at(rank: u32) -> Self {
        let strikes = STRIKES[rank as usize - 1];
        Self {
            selected: 0,
            strikes,
            flight: None,
            impact: None,
            supplies: None,
            shared: 0,
            calls: Calls::default(),
            selected_at: 0.,
            expires: [0.; 4],
        }
    }
}

impl Default for Support {
    fn default() -> Self {
        Self::at(1)
    }
}

impl Support {
    /// What was called and has yet to land, and what has just landed.
    pub(crate) fn write_calls(&self, out: &mut Writer<'_>) {
        for (key, event) in [("flight", self.flight), ("impact", self.impact)] {
            if let Some(event) = event {
                out.open(key, "{");
                out.whole("slot", event.slot);
                out.number("age", event.age);
                out.number("x", event.x);
                out.number("z", event.z);
                out.close("}");
            } else {
                out.null(key);
            }
        }
    }

    /// Whether a commander has had their share of what lies there.
    const fn had(&self, seat: usize) -> bool {
        self.shared & 1 << seat != 0
    }
}

impl Run {
    /// The rank the commander's vessel has the ordnance of `slot` at.
    pub(crate) fn rank_of(&self, slot: u32) -> u32 {
        let refit = self.profile.intro.as_ref().map(|intro| intro.refit).unwrap_or_default();
        refit.ranks[slot as usize - 1]
    }

    /// The seconds a slot waits once it is called.
    pub(crate) fn wait_after(&self, slot: u32) -> f64 {
        self.worlds.wait()
            * match slot {
                SUPPLY => SUPPLY_WAIT[self.rank_of(slot) as usize - 1],
                STRIKE => STRIKE_WAIT[self.rank_of(slot) as usize - 1],
                _ => 0.,
            }
    }

    #[must_use]
    pub fn cooldowns(&self) -> [f64; 4] {
        self.support.expires.map(|until| if until - self.t > 1e-8 { until - self.t } else { 0. })
    }

    /// Whether the hand is free to draw a beacon.
    fn free_hand(&self) -> bool {
        self.support.flight.is_none()
            && self.gunner.is_none()
            && !self.blade.active()
            && !self.live_frag()
            && !self.player.motion.climbing()
            && !self.dead
    }

    /// Slot numbers on the wrist are one-based. The pack links to the calling suit only.
    #[must_use]
    pub fn available_support(&self) -> [bool; 4] {
        if !self.free_hand() {
            return [false; 4];
        }
        let support = &self.support;
        let field = self.stage.field_support;
        let delay = self.cooldowns();
        [
            // The practice range offers the heavy weapon's drop again once the first has landed.
            self.stage.heavy || self.profile.drill && self.stage.heavy_landed,
            // On a mission's land a crate left behind would keep a soldier from ever calling another, so a new one
            // takes its place.
            field && delay[1] == 0. && (support.supplies.is_none() || support.had(self.seat) || self.land.is_some()),
            field && delay[2] == 0. && support.strikes > 0,
            !self.profile.boost_pack && !self.profile.practice && !self.profile.drill && (field || self.in_relay()),
        ]
    }

    /// A mission offers the four pieces brought to it, by their own limits.
    pub(crate) fn can_select(&self, slot: u32) -> bool {
        if self.brings() && !matches!(slot, SUPPLY..=BOOST) {
            return self.free_hand() && self.offers_piece(slot);
        }
        slot != 0
            && (!self.brings() || self.support.calls.brought.contains(&slot))
            && self.available_support().get(slot as usize - 1) == Some(&true)
    }

    pub(crate) fn disarm(&mut self) {
        if self.support.selected != 0 {
            self.support.selected = 0;
            self.ordnance = if self.stage.keep_ordnance { Ordnance::Locked } else { Ordnance::Spent };
            if self.brings() && self.action == Action::Throw {
                self.pose(Action::Equip);
            }
        }
    }

    /// On a mission the hand holds the beacon up from the choice until it is thrown or put away.
    pub(crate) fn hold_beacon(&mut self) {
        if self.brings() && self.support.selected != 0 && self.action == Action::Throw {
            if self.free_hand() {
                self.act = min(self.act, HELD_UP);
            } else {
                self.disarm();
            }
        }
    }

    pub(crate) fn orbital_command(&mut self, command: Command) -> bool {
        let slot = match command {
            Command::SelectGatling => GATLING,
            Command::SelectSupply => SUPPLY,
            Command::SelectStrike => STRIKE,
            Command::SelectBoost => BOOST,
            Command::CancelOrbital => {
                self.disarm();
                return true;
            }
            Command::Ordnance => {
                self.throw_beacon();
                return true;
            }
            _ => return false,
        };
        self.select_support(slot);
        true
    }

    pub(crate) fn select_support(&mut self, slot: u32) {
        if self.can_select(slot) && self.support.selected != slot {
            self.support.selected = slot;
            self.support.selected_at = self.t;
            self.ordnance = Ordnance::Ready;
            if self.brings() {
                self.cancel_burst();
                self.pose(Action::Throw);
                self.panned("beaconDraw", -0.18);
            }
        }
    }

    fn throw_beacon(&mut self) {
        let slot = self.support.selected;
        if self.ordnance != Ordnance::Ready || self.t <= self.support.selected_at || !self.can_select(slot) {
            return;
        }
        if let Some(arms) = motor(slot)
            && self.level_ground(arms, self.throws(slot)).is_none()
        {
            return self.advise("No level ground here");
        }
        let wait = self.wait_after(slot);
        self.frag = None;
        self.thrown = None;
        self.ordnance = Ordnance::Inbound;
        self.support.selected = 0;
        if self.action != Action::Throw {
            self.panned("beaconDraw", -0.18);
            self.cancel_burst();
            self.pose(Action::Throw);
        }
        if slot == GATLING && !self.brings() {
            self.note = None;
            self.heavy_called();
        } else {
            if let Some(until) = self.support.expires.get_mut(slot as usize - 1).filter(|_| slot != GATLING) {
                *until = self.t + wait;
            } else {
                self.support.calls.spend(slot, self.t);
            }
            if slot == STRIKE {
                self.support.strikes -= 1;
            }
            let [x, z] = self.field_target(slot);
            self.support.flight = Some(Flight { slot, age: self.act, x, z });
        }
    }

    /// How far the look throws a beacon.
    fn throws(&self, slot: u32) -> f64 {
        let [near, far] = reach(slot);
        clamp(20. + 24. * libm::sin(self.player.pitch), near, far)
    }

    /// Retrace the requested landing line to the last valid point in the yard. Supplies need
    /// clearance from standing panels and fuel cells. A strike can land directly on either.
    pub(crate) fn field_target(&self, slot: u32) -> [f64; 2] {
        if slot == BOOST && !self.outside() {
            return RELAY;
        }
        let me = self.player;
        let (dx, dz) = (libm::sin(me.yaw), -libm::cos(me.yaw));
        let struck = slot == STRIKE || strikes(slot);
        let mut distance = self.throws(slot);
        if let Some(arms) = motor(slot) {
            return self.level_ground(arms, distance).unwrap_or([me.x, me.z]);
        }
        while distance > 0. {
            let (x, z) = (me.x + distance * dx, me.z + distance * dz);
            if let Some(land) = &self.land {
                // Within the squad's own edge and open to the sky. Supplies need room to stand.
                let room = if struck { 0.1 } else { 0.65 };
                let reached = land.walk([me.x, me.z], x, z) == (x, z) && land.free(x, z, room);
                if reached && land.ceiling(x, z, room, land.height(x, z)) == f64::INFINITY {
                    return [x, z];
                }
            } else if x.abs() <= APRON_HALF_WIDTH && (APRON_FAR..=apron_limit(x)).contains(&z) {
                let clear = || {
                    !self
                        .damage
                        .rails()
                        .any(|panel| (x - panel.x).abs() < panel.wx + 0.65 && (z - panel.z).abs() < panel.wz + 0.65)
                        && !self.vehicles.iter().any(|car| car.covers(x, z, 0.65))
                        && !STORES.iter().any(|store| {
                            store.out
                                && store.cell
                                && !self.is_used(store.id)
                                && hypot(&[x - store.x, z - store.z]) < 1.3
                        })
                };
                if struck || clear() {
                    return [x, z];
                }
            }
            distance -= 0.25;
        }
        [me.x, me.z]
    }

    /// Both flight modes share the same hand, release frame and lock sound. The sealed hall
    /// and drill keep their short throw, while the field inherits the live aiming preview.
    fn release_beacon(&mut self) {
        self.panned("throw", -0.08);
        let me = self.player;
        let (x, z, reach) = if let Some(flight) = self.support.flight {
            (flight.x, flight.z, self.near(flight.x, flight.z))
        } else {
            let (along, ahead) = (libm::sin(me.yaw), -libm::cos(me.yaw));
            let bounded = |from: f64, way: f64, lo: f64, hi: f64| {
                if way.abs() < 0.0001 { 100.0 } else { ((if way > 0.0 { hi } else { lo }) - from) / way }
            };
            let (front, back) = if self.profile.drill { (-17.0, 3.3) } else { (-52.7, -47.5) };
            let reach = max(0.15, min(min(5.0, bounded(me.x, along, -2.54, 2.54)), bounded(me.z, ahead, front, back)));
            (clamp(me.x + along * reach, -2.15, 2.15), clamp(me.z + ahead * reach, front, back), reach)
        };
        self.thrown = Some(Thrown {
            origin: self.hand_origin(RELEASE, me.yaw, me.pitch),
            from_x: me.x,
            from_z: me.z,
            x,
            z,
            yaw: me.yaw,
            pitch: me.pitch,
            reach,
        });
    }

    pub(crate) fn advance_beacon(&mut self, dt: f64, prev: f64) {
        // An uncommitted indoor cast loses its link when leaving the bay. A launched
        // beacon still resolves even if the caller moves out of range.
        if self.support.selected == BOOST && self.stage.relay && !self.in_relay() {
            self.disarm();
        }
        if let Some(impact) = &mut self.support.impact {
            impact.age += dt;
            if impact.age + 1e-8 >= 1.25 {
                self.support.impact = None;
            }
        }
        let (age, previous) = if let Some(mut flight) = self.support.flight {
            let previous = flight.age;
            flight.age += dt;
            if self.thrown.is_none() {
                [flight.x, flight.z] = self.field_target(flight.slot);
            }
            self.support.flight = Some(flight);
            (flight.age, previous)
        } else if self.stage.heavy_inbound {
            (self.age, prev)
        } else {
            return;
        };
        if self.thrown.is_none() && age >= RELEASE_AT {
            self.release_beacon();
        }
        let Some(thrown) = self.thrown else { return };
        if previous < LOCK_AT && age >= LOCK_AT {
            self.sound_at("beaconLock", thrown.x, thrown.z);
            self.shake = max(self.shake, 0.064);
            if let Some(flight) = self.support.flight.filter(|flight| strikes(flight.slot)) {
                // The strike keeps its own time from here, so that the hand is free for another call.
                self.support.flight = None;
                self.handed_over();
                self.begin_piece(flight.slot, flight.x, flight.z, flight.age);
                return;
            }
            let vehicle = self.support.flight.and_then(|flight| Some((motor(flight.slot)?, flight)));
            if let Some((arms, flight)) = vehicle {
                self.support.flight = None;
                self.handed_over();
                self.drop_vehicle(arms, flight.x, flight.z);
                return;
            }
            if let Some(flight) = self.support.flight.filter(|flight| self.brings() && waits(flight.slot)) {
                self.support.flight = None;
                self.handed_over();
                self.works.landed.push(Landed {
                    piece: flight.slot,
                    at: [flight.x, flight.z],
                    born: self.t + LINK_OPENS,
                });
                return;
            }
        }
        if age >= IMPACT_AT {
            self.sound_at("beaconDrop", thrown.x, thrown.z);
            if let Some(flight) = self.support.flight.take() {
                self.thrown = None;
                self.ordnance = Ordnance::Spent;
                self.support.impact = Some(Flight { age: 0., ..flight });
                if flight.slot == BOOST {
                    // The transmat fits the suit directly. No item enters the world or the loot ledger.
                    self.profile.boost_pack = true;
                    self.sound("equip");
                    self.save();
                } else if flight.slot == SUPPLY {
                    (self.support.supplies, self.support.shared) = (Some([flight.x, flight.z]), 0);
                    self.shake = max(self.shake, 0.14);
                } else {
                    self.kinetic_strike(flight.x, flight.z);
                }
            } else {
                self.shake = 0.19;
                self.heavy_down();
            }
        }
    }

    /// Every commander's support, the player's first.
    fn every_support(&self) -> impl Iterator<Item = &Support> {
        let others = self.squad.iter().flat_map(|squad| squad.commanders());
        core::iter::once(&self.support).chain(others.map(|own| &own.support))
    }

    fn every_support_mut(&mut self) -> impl Iterator<Item = &mut Support> {
        let others = self.squad.iter_mut().flat_map(|squad| squad.commanders_mut());
        core::iter::once(&mut self.support).chain(others.map(|own| &mut own.support))
    }

    /// The supply crates the player has not had their share of, whoever called them, the nearest first.
    fn crates(&self) -> Vec<[f64; 2]> {
        let open = self.every_support().filter(|support| !support.had(self.seat));
        let mut crates: Vec<_> = open.filter_map(|support| support.supplies).collect();
        let far = |at: &[f64; 2]| self.near(at[0], at[1]);
        let nearest = (0..crates.len()).min_by(|&a, &b| far(&crates[a]).total_cmp(&far(&crates[b])));
        if let Some(nearest) = nearest {
            crates.swap(0, nearest);
        }
        crates
    }

    /// The supply crate, once the player can reach it to collect it.
    pub(crate) fn supplies_near(&self) -> Option<[f64; 2]> {
        self.crates().first().copied().filter(|&[x, z]| self.outside() && self.near(x, z) < 2.8)
    }

    pub(crate) fn collect_supplies(&mut self) -> bool {
        let Some(at) = self.supplies_near() else { return false };
        let (seat, all) = (self.seat, (1 << self.seats()) - 1);
        let mine = |support: &&mut Support| support.supplies == Some(at) && !support.had(seat);
        let caller = self.every_support_mut().find(mine);
        if let Some(support) = caller {
            support.shared |= 1 << seat;
            if support.shared == all {
                (support.supplies, support.shared) = (None, 0);
            }
        }
        self.resupply(at[0], at[1]);
        true
    }

    /// Leaves supplies at a place on the ground, unless what every commander called still lies somewhere.
    pub(crate) fn leave_crate(&mut self, at: [f64; 2]) -> bool {
        let free = self.every_support_mut().find(|support| support.supplies.is_none());
        let left = free.is_some();
        if let Some(support) = free {
            (support.supplies, support.shared) = (Some(at), 0);
        }
        left
    }

    /// What a crate at a point holds: rounds, frags and a dressing.
    pub(crate) fn resupply(&mut self, x: f64, z: f64) {
        self.stock_up();
        self.sound_at("supply", x, z);
        if let Some(gun) = self.gun.filter(|gun| gun.ordnance() && self.brings()) {
            self.advise(&["Ammo crates don't fit the ", gun.name(), "."].concat());
        }
    }

    pub(crate) fn stock_up(&mut self) {
        self.resupply_primary(crate::armory::SUPPLY);
        self.frags = self.issued_frags();
        if self.wounded() {
            self.restore(self.soldier.cartridge());
        }
        if self.stage.lent {
            self.issue_patches();
            self.share_patches();
        }
    }

    fn kinetic_strike(&mut self, x: f64, z: f64) {
        self.sound_at("fragBurst", x, z);
        self.burst([x, self.grade(x, z) + 0.2, z], "#ff9642", 40, 9.8);
        self.stain(x, z, Stain::Scorch, 3.8);
        self.strike_ground(x, z, STRIKE_RADIUS);
        self.blast_hulls([x, self.grade(x, z), z], STRIKE_RADIUS, HULL);
        for index in 0..self.host.len() {
            let foe = &self.host[index];
            let distance = hypot(&[x - foe.x, z - foe.z]);
            if foe.phased() || foe.t < 0. || foe.kind == Kind::Bulwark || distance >= STRIKE_RADIUS {
                continue;
            }
            let standing = foe.hp > 0.;
            if foe.kind == Kind::Soldier {
                self.blast_soldier(index, distance, crate::casualty::Blast::Strike);
            } else if standing {
                let before = foe.hp;
                let height = foe.lift + foe.size() * 0.78 - self.crater_depth(foe.x, foe.z);
                let at = [foe.x, height, foe.z];
                self.kill(index);
                self.report_damage(index, before, at, None);
            }
            if standing {
                self.hit = 1.;
                self.hit_kind = HitKind::Kill;
            }
        }
        self.feel_strike(x, z);
        self.others_too(|run| run.feel_strike(x, z));
    }

    /// What a strike does to a player near it, whoever called it.
    fn feel_strike(&mut self, x: f64, z: f64) {
        let distance = self.near(x, z);
        self.shake = max(self.shake, 0.85 * (1. - unit(distance / 42.)));
        if distance < STRIKE_RADIUS {
            self.harm(Cause::Blast, x, z, libm::ceil(65. * (1. - distance / STRIKE_RADIUS)));
        }
    }

    pub(crate) fn write_support(&self, out: &mut Writer<'_>) {
        let support = &self.support;
        out.open("support", "{");
        out.whole("selected", support.selected);
        out.open("available", "[");
        for value in self.available_support() {
            out.flag("", value);
        }
        out.close("]");
        out.open("cooldown", "[");
        for seconds in self.cooldowns() {
            out.number("", seconds);
        }
        out.close("]");
        out.whole("strikes", support.strikes);
        support.write_calls(out);
        let field = support.selected > GATLING || support.selected == GATLING && self.brings();
        let target = field.then(|| self.field_target(support.selected));
        let crates = self.crates();
        for (key, point) in [("target", target), ("crate", crates.first().copied())] {
            if let Some([x, z]) = point {
                out.open(key, "{");
                out.number("x", x);
                out.number("z", z);
                if key == "crate" {
                    out.flag("near", self.supplies_near().is_some());
                } else if support.selected == BEAM && self.beneath_vessel(x, z).1 {
                    out.flag("covered", true);
                }
                out.close("}");
            } else {
                out.null(key);
            }
        }
        if crates.len() > 1 {
            out.open("crates", "[");
            for &[x, z] in &crates[1..] {
                out.open("", "{");
                out.number("x", x);
                out.number("z", z);
                out.close("}");
            }
            out.close("]");
        }
        out.close("}");
    }
}
