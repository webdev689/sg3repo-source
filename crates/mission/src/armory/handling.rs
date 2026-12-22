//! The R5 range's trigger, charge, ballistics and foundry rules, stepped by the mission's fixed clock.

use super::{Firearm, Loadout, MAGAZINE, SUPPLY};
use crate::maths::{max, min, unit};
use crate::parts::{Action, Status};
use crate::run::Run;
use crate::tables::{Gun, Kind};
use crate::tick::DT;

/// Snapshot the spread and previous streak at ignition. A miss, shield or obstruction then breaks the streak
/// without the collision code having to distinguish each of those exits.
pub(crate) struct Shot {
    kit: Loadout,
    spread: f64,
    aimed: bool,
    previous: u32,
    streak: u32,
}

impl Firearm {
    fn can_reload(self, kit: Loadout) -> bool {
        self.rounds(kit) < self.loaded(kit)
    }

    fn forced(self, kit: Loadout) -> bool {
        self.rounds(kit) == 0 && self.can_reload(kit)
    }

    fn ready(self, now: f64) -> bool {
        now + 1e-6 >= self.next
    }

    /// Deadlines stay anchored to the preceding deadline, including the two follow-up shots of a burst.
    /// A delayed press after an idle period starts a fresh clock rather than banking missed shots.
    fn trigger(&mut self, kit: Loadout, now: f64) -> bool {
        if self.queue > 0 {
            if now + 1e-6 < self.next_round {
                return false;
            }
            self.queue -= 1;
            self.next_round += kit.arms().interval;
        } else {
            let available = self.rounds(kit).min(self.total(kit));
            if !self.ready(now) || available == 0 {
                return false;
            }
            let start = if now - self.next >= DT { now } else { self.next };
            let burst = if kit.variant == 1 { 3 } else { 1 };
            self.next = start + 60. * f64::from(burst) / f64::from(kit.stats().rpm);
            self.queue = burst.min(available) - 1;
            self.next_round = start + kit.arms().interval;
        }
        self.supply -= SUPPLY / kit.stats().capacity;
        self.magazine -= MAGAZINE / kit.stats().mag;
        true
    }
}

impl Run {
    pub(crate) fn cancel_burst(&mut self) {
        self.firearm.queue = 0;
        self.firearm.pending = false;
    }

    pub(crate) fn armory_due(&self) -> bool {
        self.gun
            .and_then(|gun| self.equipped(gun))
            .is_some_and(|kit| self.firearm.queue > 0 || self.firearm.pending || self.firearm.forced(kit))
    }

    /// Return true if this primary owns the command, including when it cannot reload.
    pub(crate) fn armory_reload(&mut self, gun: Gun) -> bool {
        let Some(kit) = self.equipped(gun) else { return false };
        if self.action == Action::Reload || !self.firearm.can_reload(kit) {
            return true;
        }
        self.firearm.pending = !self.firearm.ready(self.t) || self.firearm.queue != 0;
        if !self.firearm.pending {
            self.pose(Action::Reload);
            self.sound(kit.arms().reload_fx);
        }
        true
    }

    pub(crate) fn finish_armory_reload(&mut self, gun: Gun, finishing: bool) -> bool {
        let Some(kit) = self.equipped(gun) else { return false };
        if self.act >= kit.arms().commit {
            self.firearm.magazine = self.firearm.loaded(kit) * (MAGAZINE / kit.stats().mag);
            self.load(gun, self.firearm.rounds(kit));
        }
        if finishing && self.act >= kit.arms().reload {
            self.pose(Action::Idle);
        }
        true
    }

    pub(crate) fn armory_round(&mut self, kit: Loadout) -> Option<Shot> {
        if self.firearm.queue == 0 && (self.firearm.pending || self.firearm.forced(kit)) {
            self.firearm.pending = false;
            self.armory_reload(kit.foundry);
            return None;
        }
        let state = &mut self.firearm;
        if !state.trigger(kit, self.t) {
            return None;
        }
        let pressure = if kit.foundry == Gun::Jovian { state.pressure(kit, self.t) } else { 0. };
        let aimed = self.aim > 0.5;
        let moving = self.player.vx.abs() + self.player.vz.abs() > 0.05;
        let elapsed = state.shot.map_or(0., |at| self.t - at);
        let recoil = max(0., state.recoil - elapsed * 2.2);
        let spread =
            (if aimed { 0.35 } else { 1. }) * (1. + recoil) * (if moving { 1.28 } else { 1. }) * (1. - 0.45 * pressure);
        let shot = Shot {
            kit,
            spread,
            aimed,
            previous: state.target,
            streak: if self.t < state.until { state.resonance } else { 0 },
        };
        state.recoil = min(1.8, recoil + 0.36 * (1. - 0.35 * pressure));
        state.resonance = 0;
        state.shot = Some(self.t);
        state.fired_current = true;
        let rounds = state.rounds(kit);
        self.load(kit.foundry, rounds);
        Some(shot)
    }

    /// The mission already resolved the first physical contact. Test the R5 roll against its actual depth,
    /// then let the normal mission hit code apply the target's health scale, armour and injury rules.
    pub(crate) fn armory_hit(&mut self, shot: Shot, index: usize, distance: f64) -> Option<f64> {
        let stats = shot.kit.stats();
        let shell = shot.kit.variant == 7;
        let pellets = if shell { 8 } else { 1 };
        let relative = distance / f64::from(stats.range);
        let mut hits = 0;
        let mut critical = 0;
        for _ in 0..pellets {
            let error = libm::sqrt(self.random.draw()) * shot.spread * if shell { 0.98 } else { 0.58 } * relative;
            if error <= 1. {
                hits += 1;
                if shot.aimed && error < 0.2 {
                    critical += 1;
                }
            }
        }
        if hits == 0 {
            return None;
        }
        let foe = &mut self.host[index];
        let mut scale = 1. - 0.65 * unit(relative - 1.);
        if shot.kit.foundry == Gun::Saturnian {
            let streak = if shot.previous == foe.id { shot.streak } else { 0 };
            scale += (1. - scale) * f64::from(streak) * 0.2;
            self.firearm.resonance = (streak + 1).min(3);
            self.firearm.target = foe.id;
            self.firearm.until = self.t + max(1.4, 1.6 * 60. / f64::from(stats.rpm));
        }
        if hits >= 4
            && relative <= 1.
            && foe.kind != Kind::Bulwark
            && foe.flicker.is_none()
            && foe.stagger.is_none_or(|at| self.t - at >= 1.75)
        {
            foe.stagger = Some(self.t);
            if foe.status == Status::Attack {
                if let Some(mut rifle) = foe.rifle {
                    rifle.lower(foe, 0.);
                    foe.rifle = Some(rifle);
                } else {
                    foe.status = Status::Idle;
                    foe.age = 0.;
                    foe.wind = false;
                    foe.dealt = false;
                }
            }
        }
        let power = f64::from(stats.damage) * (f64::from(hits) + 0.5 * f64::from(critical)) / f64::from(pellets);
        Some(power * scale)
    }
}
