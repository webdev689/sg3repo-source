//! The R5 range's trigger, charge, ballistics and foundry rules, stepped by the mission's fixed clock.

use super::{Firearm, Loadout, MAGAZINE, SUPPLY};
use crate::maths::{max, min, unit};
use crate::parts::Action;
use crate::run::Run;
use crate::tables::{Gun, Kind};
use crate::tick::DT;

/// Snapshot the spread and previous streak at ignition. A miss, shield or obstruction then breaks the streak
/// without the collision code having to distinguish each of those exits.
pub(crate) struct Shot {
    kit: Loadout,
    spread: f64,
    pub(super) kick: f64,
    aimed: bool,
    previous: u32,
    streak: u32,
    /// Weak points hit in a row before it, and what it does against its frame's own damage.
    precise: u32,
    bite: f64,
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
    fn trigger(&mut self, kit: Loadout, now: f64, rate: f64) -> bool {
        let interval = kit.arms().interval / rate;
        if self.queue > 0 {
            if now + 1e-6 < self.next_round {
                return false;
            }
            self.queue -= 1;
            self.next_round += interval;
        } else {
            let available = self.rounds(kit).min(self.total(kit));
            if !self.ready(now) || available == 0 {
                return false;
            }
            let start = if now - self.next >= DT { now } else { self.next };
            let burst = if kit.is_burst() { 3 } else { 1 };
            self.next = start + 60. * f64::from(burst) / (kit.stats().rpm * rate);
            self.queue = burst.min(available) - 1;
            self.next_round = start + interval;
        }
        let stats = kit.stats();
        super::spend(&mut self.supply, SUPPLY, stats.capacity);
        super::spend(&mut self.magazine, MAGAZINE, stats.mag);
        true
    }
}

/// What is left of a round that has gone this many times its gun's range.
fn falls_off(relative: f64) -> f64 {
    1. - 0.65 * unit(relative - 1.)
}

impl Shot {
    /// The armory's points a round has left for something as large as a vehicle, so far off.
    pub(crate) fn weight(&self, distance: f64) -> f64 {
        let stats = self.kit.stats();
        stats.damage * falls_off(distance / stats.range) * self.bite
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
            self.firearm.magazine = super::share_for(self.firearm.loaded(kit), MAGAZINE, kit.stats().mag);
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
        let steadiness = self.steadiness(self.aim > 0.5);
        let ([poise, settle], bite, rate) = (self.poise(kit), self.power(kit), self.rate(kit));
        let state = &mut self.firearm;
        // The first shot out of a sprint is due as the gun comes up, not at the tick that finds it up.
        state.next = max(state.next, self.service.up);
        if !state.trigger(kit, self.t, rate) {
            return None;
        }
        let pressure = if kit.foundry == Gun::Jovian { state.pressure(kit, self.t) } else { 0. };
        let aimed = self.aim > 0.5;
        let moving = self.player.vx.abs() + self.player.vz.abs() > 0.05;
        let elapsed = state.shot.map_or(0., |at| self.t - at);
        let recoil = max(0., state.recoil - elapsed * 2.2);
        let spread = (if aimed { 0.35 } else { 1. })
            * (1. + recoil)
            * (if moving { 1.28 } else { 1. })
            * (1. - 0.45 * pressure)
            * steadiness
            * poise;
        let kick = self.soldier.recoil() * settle * (1. - 0.35 * pressure);
        let shot = Shot {
            kick,
            kit,
            spread,
            aimed,
            previous: state.target,
            streak: if self.t < state.until { state.resonance } else { 0 },
            precise: state.edge.precise,
            bite,
        };
        state.edge.precise = 0;
        state.recoil = min(1.8, recoil + 0.36 * kick);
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
        let relative = distance / stats.range;
        let mut hits = 0;
        let mut critical = 0;
        for _ in 0..pellets {
            let error = roots::sqrt(self.random.draw()) * shot.spread * if shell { 0.98 } else { 0.58 } * relative;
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
        self.firearm.edge.precise = shot.precise;
        self.firearm.edge.aimed(shot.kit, critical > 0);
        let foe = &mut self.host[index];
        let mut scale = falls_off(relative);
        if shot.kit.foundry == Gun::Saturnian {
            let streak = if shot.previous == foe.id { shot.streak } else { 0 };
            scale += (1. - scale) * f64::from(streak) * 0.2;
            self.firearm.resonance = (streak + 1).min(3);
            self.firearm.target = foe.id;
            self.firearm.until = self.t + max(1.4, 1.6 * 60. / stats.rpm);
        }
        if hits >= 4
            && relative <= 1.
            && foe.kind != Kind::Bulwark
            && foe.flicker.is_none()
            && foe.stagger.is_none_or(|at| self.t - at >= 1.75)
        {
            foe.stagger = Some(self.t);
            foe.interrupt();
        }
        let power = stats.damage * (f64::from(hits) + 0.5 * f64::from(critical)) / f64::from(pellets);
        Some(power * scale * shot.bite)
    }

    /// A round of the fitted primary lands on `index` with `power` of the armory's points left.
    pub(crate) fn armory_strike(&mut self, index: usize, gun: Gun, power: f64, part: Option<usize>, at: [f64; 3]) {
        let foe = &self.host[index];
        let (stood, place) = (foe.hp > 0., [foe.x, foe.lift, foe.z]);
        let dmg = crate::outgoing::mission_damage(foe, power * self.executes(index));
        self.bullet_hit(index, gun, dmg, part, at);
        if stood && self.host[index].hp <= 0. {
            self.direct_kill(place);
        }
    }
}
