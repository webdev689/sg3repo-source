//! Shared decisions and committed attacks. A cast is part of the room state, including on a solo run.
//! The target is a slot or a battlefield actor, never the current camera. Keep geometry fixed from the tell.
use crate::json::Writer;
use crate::maths::{hypot, max, min, unit};
use crate::operation::Operation;
use crate::parts::{Enemy, Player, Status};
use crate::run::Run;
use crate::tables::Kind;
use alloc::boxed::Box;
use alloc::vec::Vec;
use library::Move;

mod choice;
mod geometry;
mod impact;
pub(crate) mod library;
mod state;

type Point = [f64; 3];

#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct Intent {
    pub(crate) cast: Option<Box<Cast>>,
    next: f64,
    exposed: f64,
    watch: u32,
    last: Option<Move>,
    attempt: u32,
    cooldowns: Vec<(Move, f64)>,
    pub(crate) disabled: u8,
    pub(crate) protected: f64,
    pub(crate) rallied: f64,
    /// One earned follow-up. The next choice must still pass the same visibility, windup and escape checks.
    follow: bool,
}

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Cast {
    pub(crate) action: Move,
    born: f64,
    victim: u32,
    field: bool,
    origin: Point,
    target: Point,
    path: Point,
    lanes: Vec<Point>,
    remains: Vec<u32>,
    beat: u8,
    hit: bool,
    held: bool,
    spent: bool,
    triggered: Option<f64>,
    wounds: u8,
    health: f64,
    floor: f64,
}

fn distance(a: Point, b: Point) -> f64 {
    hypot(&[a[0] - b[0], a[2] - b[2]])
}
fn feet(foe: &Enemy) -> Point {
    [foe.x, foe.lift, foe.z]
}
fn sole(body: &Player) -> Point {
    [body.x, body.motion.height, body.z]
}

impl Cast {
    pub(crate) fn base(foe: &Enemy, action: Move, born: f64, victim: u32, target: Point) -> Self {
        Self {
            action,
            born,
            victim,
            field: false,
            origin: feet(foe),
            target,
            path: feet(foe),
            lanes: Vec::new(),
            remains: Vec::new(),
            beat: 0,
            hit: false,
            held: false,
            spent: false,
            triggered: None,
            wounds: foe.intent.disabled,
            health: foe.hp,
            floor: foe.lift,
        }
    }
    fn natural(&self) -> bool {
        matches!(self.action, Move::Bite | Move::Swipe)
    }
    fn control(&self) -> bool {
        matches!(self.action, Move::Latch | Move::Grab | Move::Throw | Move::Tendril)
    }
    fn hits(&self) -> u8 {
        if self.action == Move::Detonate { self.remains.len() as u8 } else { self.action.spec().hits }
    }
    fn time(&self, beat: u8) -> f64 {
        let spec = self.action.spec();
        let fraction = match (self.action, beat) {
            (Move::Flurry, 1) => 0.22,
            (Move::Flurry, 2) => 0.76,
            _ => f64::from(beat) / f64::from(self.hits()),
        };
        spec.wind + spec.active * fraction
    }
    fn end(&self) -> f64 {
        let spec = self.action.spec();
        spec.wind + spec.active + spec.recovery
    }
    pub(crate) fn boss_pose(&self, now: f64) -> (&'static str, f64) {
        use crate::maths::ease;
        use crate::tables::{CONTACT, RECOVER, WINDUP};

        // The Vault paints the original, flat Bulwark. Its exposed organs must follow the
        // very same cel as guardianClock, including each extra rock in a volley.
        let spec = self.action.spec();
        let split = spec.wind - CONTACT;
        let age = now - self.born;
        if age < split {
            let phase = unit(age / split);
            let lift = match self.action {
                Move::Throw => ease(phase),
                Move::Stomp => phase * (2. - phase),
                Move::Debris => phase * phase,
                _ => phase,
            };
            return ("windup", WINDUP * lift);
        }
        let elapsed = age - spec.wind;
        if elapsed < 0. {
            let phase = unit((age - split) / CONTACT);
            let strike = match self.action {
                Move::Throw => ease(phase),
                Move::Stomp => phase * phase,
                Move::Debris => phase * (2. - phase),
                _ => phase,
            };
            return ("attack", CONTACT * strike);
        }
        let restore = ease((elapsed - spec.active) / spec.recovery);
        let follow = match self.action {
            Move::Throw => 0.23 * ease(elapsed / spec.active) + 0.77 * restore,
            Move::Stomp => ease(elapsed / (spec.active + spec.recovery)),
            Move::Debris => {
                let beat = unit(elapsed / spec.active) * f64::from(self.hits());
                let phase = beat - libm::floor(beat);
                phase * (1. - phase) + restore
            }
            _ => return ("attack", age - split),
        };
        ("attack", CONTACT + (RECOVER - CONTACT) * follow)
    }
}

impl Enemy {
    pub(crate) fn close_tell(&mut self, now: f64, body: Player) {
        let action = if self.kind == Kind::Skitter { Move::Bite } else { Move::Swipe };
        self.round = 1;
        self.intent.cast = Some(Box::new(Cast::base(self, action, now, self.prey, sole(&body))));
    }
    pub(crate) fn close_contact(&mut self, hit: bool) {
        if let Some(cast) = &mut self.intent.cast {
            cast.hit = hit;
            cast.beat = 1;
        }
    }
    pub(crate) fn committed(&self) -> bool {
        self.intent.cast.as_ref().is_some_and(|cast| !cast.natural())
    }
    /// The soldier its special attack is on.
    pub(crate) fn special_prey(&self) -> Option<u32> {
        self.intent.cast.as_ref().filter(|cast| !cast.natural() && !cast.field).map(|cast| cast.victim)
    }
    pub(crate) fn hasten_hatch(&self) -> bool {
        self.intent.cast.as_ref().is_some_and(|cast| {
            cast.action == Move::Hatch && cast.beat > 0 && self.age < cast.action.spec().wind + crate::tick::DT - 1e-8
        })
    }
}

impl Run {
    fn menace(&self) -> usize {
        if self.options.story {
            return 0;
        }
        match self.operation.as_deref() {
            Some(Operation::Conquest(job)) => job.level,
            Some(Operation::Sortie(job)) => job.level,
            Some(Operation::Expedition(job)) => job.level,
            Some(Operation::Hold(job)) => job.level,
            None => 1,
        }
        .min(4)
    }

    /// One selection every few tenths of a second, staggered by spawn ID. Don't observe through a wall,
    /// steal an active charge, open a sealed encounter, or displace an objective assignment.
    pub(crate) fn consider(&self, foe: &mut Enemy, body: Player, victim: u32, field: bool) -> bool {
        self.decide(foe, body, victim, field, false)
    }

    fn decide(&self, foe: &mut Enemy, body: Player, victim: u32, field: bool, vent: bool) -> bool {
        let boss = foe.kind == Kind::Bulwark;
        if self.t < foe.intent.next
            || (!vent && foe.t < 0.65)
            || foe.status == Status::Attack
            || foe.wind
            || foe.climb.is_some()
            || self.stage.stand_down
            || self.stage.strafe
            || !self.stage.play
            || body.hp <= 0.
            || foe.stagger.is_some_and(|at| self.t - at < 0.48)
            || foe.flicker.as_ref().is_some_and(crate::flicker::Flicker::busy)
            || (boss && (foe.round == 0 || foe.rage.is_some_and(|rage| self.t < rage.end)))
            || (!field && self.rides_in().is_some())
        {
            return false;
        }
        let level = self.menace();
        let jitter = f64::from(foe.id % 7) * 0.014;
        let interval = 0.32 - jitter - 0.025 * level as f64;
        foe.intent.next = self.t + interval;
        let origin = feet(foe);
        let target = sole(&body);
        let far = distance(origin, target);
        let reach = match foe.kind {
            Kind::Soldier => 44.,
            Kind::Nest => 19.,
            Kind::Bulwark => 24.,
            _ if foe.flicker.is_some() => 28.,
            _ => 10.,
        };
        if far > reach || foe.intent.watch != victim {
            foe.intent.exposed = 0.;
            foe.intent.watch = victim;
            if far > reach {
                return false;
            }
        }
        let seen = self.sees_attack(origin, target);
        if !seen {
            foe.intent.exposed = 0.;
            if !foe.rifle.is_some_and(|gun| gun.class == crate::rank::Class::Heavy && far < 7.6) {
                return false;
            }
        } else {
            foe.intent.exposed += interval;
        }
        let mut waiting = 0;
        let mut restrained = self.grip_grace.iter().any(|&(slot, until)| slot == victim && self.t < until);
        let mut peers = 0_u8;
        let mut occupied = 0;
        for other in &self.host {
            if other.id == foe.id {
                continue;
            }
            if other.hp <= 0. || other.t < 0. {
                continue;
            }
            if (other.kind == Kind::Soldier) == (foe.kind == Kind::Soldier) && distance(origin, feet(other)) < 10. {
                peers = peers.saturating_add(1);
            }
            if let Some(active) = other.intent.cast.as_deref() {
                if active.field == field && active.victim == victim {
                    waiting += 1;
                    restrained |= active.control();
                    if !active.natural() {
                        let clash = self.t - active.born < 0.62 || active.held || active.control();
                        if clash || level < 2 {
                            return false;
                        }
                    }
                }
            } else if !field
                && other.prey == victim
                && (other.wind
                    || other.status == Status::Attack
                    || other.flicker.as_ref().is_some_and(crate::flicker::Flicker::locked))
            {
                occupied += 1;
            }
        }
        if waiting >= 2 || occupied + waiting >= if level < 2 { 1 } else { 2 } {
            return false;
        }
        let hidden = (foe.x - body.x) * libm::sin(body.yaw) - (foe.z - body.z) * libm::cos(body.yaw) < 0.;
        let wall = foe.form == 1 && self.bounce_point(foe, target).is_some();
        let seed = foe.intent.attempt;
        foe.intent.attempt = seed.wrapping_add(1);
        let ctx = choice::Context {
            foe,
            target: &body,
            level,
            seed,
            last: foe.intent.last,
            exposed: foe.intent.exposed,
            allies: peers,
            clustered: !field && self.standing_within(body.x, body.z, 3.6) > 1,
            wall,
            hidden,
            restrained: field || restrained,
            roused: matches!(self.operation.as_deref(), Some(Operation::Sortie(job)) if job.hunting(foe)),
        };
        let choice = if vent {
            let spec = Move::Ambush.spec();
            (seen && (spec.min..=spec.max).contains(&far) && level > 0).then_some(Move::Ambush)
        } else {
            choice::select(&ctx)
        };
        let held = ctx.restrained;
        let Some(action) = choice else {
            foe.intent.follow = false;
            return false;
        };
        if (!seen && action != Move::Breach)
            || foe.intent.cooldowns.iter().any(|&(candidate, t)| candidate == action && self.t < t)
        {
            return false;
        }
        let spec = action.spec();
        if foe.rifle.is_some_and(|gun| !gun.can_commit(action) || !self.opening(gun.class)) {
            return false;
        }
        let mut cast = Cast::base(foe, action, self.t, victim, target);
        cast.field = field;
        if !self.chart_assault(foe, &mut cast, body) {
            return false;
        }
        if cast.control() && (held || waiting > 0) {
            return false;
        }
        if !field && !self.escape(foe, &cast, target) {
            return false;
        }
        if let Some(gun) = &mut foe.rifle {
            gun.facing = libm::atan2(body.x - foe.x, foe.z - body.z);
            gun.aim = [body.x, body.y - 0.35, body.z];
        }
        if let Some(flicker) = &mut foe.flicker {
            flicker.stroll(Some([body.x - foe.x, body.z - foe.z]));
        }
        if boss {
            foe.volley = None;
            // The Vault counts actual locked volleys for its brood milestones.
            if !self.stage.brood {
                foe.round = foe.round.wrapping_add(1);
            }
        }
        let follow = foe.intent.follow;
        foe.intent.follow = false;
        foe.intent.cast = Some(Box::new(cast));
        foe.intent.cooldowns.retain(|&(_, end)| end > self.t);
        foe.intent.cooldowns.push((action, self.t + spec.cooldown));
        foe.intent.last = Some(action);
        let duration = spec.wind + spec.active + spec.recovery;
        let chain = level >= 2 || foe.rank >= crate::rank::Rank::Major && level > 0;
        if chain
            && !follow
            && matches!(
                action,
                Move::Roll
                    | Move::Relocate
                    | Move::Mark
                    | Move::Guard
                    | Move::Order
                    | Move::Discharge
                    | Move::Rake
                    | Move::Flank
            )
        {
            foe.intent.follow = true;
            foe.intent.next = self.t + duration;
        } else {
            foe.intent.next = self.t + duration + 1.65 - level as f64 * 0.20;
        }
        foe.status = Status::Attack;
        foe.age = 0.;
        foe.dealt = false;
        true
    }

    pub(crate) fn vent_ambush(&self, foe: &mut Enemy) -> bool {
        // A fresh breach may telegraph a committed dive. A blocked route keeps the ordinary fall.
        self.decide(foe, self.player, foe.prey, false, true)
    }
    pub(crate) fn special(&self, foe: &mut Enemy) -> bool {
        self.consider(foe, self.player, foe.prey, false)
    }
    pub(crate) fn boss_special(&self, foe: &mut Enemy, goal: [f64; 2]) -> bool {
        let Some((slot, body)) = self.assault_body(goal) else { return false };
        self.consider(foe, body, slot, false)
    }
}

#[cfg(test)]
mod trials;
