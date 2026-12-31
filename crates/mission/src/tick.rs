//! A tick: the look and the acts it carries, then logic.js's `tick(dt, i)` at a fixed 60 Hz, and `motion(dt, i)`,
//! which moves the player through the deck, the yard or the bay.

use crate::events::{Held, Input};
use crate::maths::{angle, clamp, hypot, max, min, mix};
use crate::parts::Action;
use crate::run::Run;
use crate::tables::{Gun, STORES};
use crate::traversal::Travel;
use core::f64::consts::PI;

/// A tick's length, seconds: the game's tick, at which the reference's own tests step it too.
pub const DT: f64 = rules::TICK_SECONDS;
/// Seconds a change of weapon takes.
pub(crate) const EQUIP: f64 = 0.20;
/// Walking, sprinting and carrying a casualty, in metres per second.
pub(crate) const WALK: f64 = 3.95;
const SPRINT: f64 = 6.25;
pub(crate) const CARRY: f64 = 1.65;

impl Run {
    /// One tick: the acts in order; then the look the page left the player at, where the shell lets it look; then
    /// the rules for one tick with the controls held.
    pub fn tick(&mut self, input: &Input) {
        for act in &input.acts {
            self.act(act);
        }
        self.look_to(input.look);
        self.step_by(DT, &input.held);
    }

    /// The look the page left the player at, where the shell lets it look.
    pub(crate) fn look_to(&mut self, look: Option<(f64, f64)>) {
        if let Some((yaw, pitch)) = look
            && self.playable()
            && !self.rescue_locked()
            && yaw.is_finite()
            && pitch.is_finite()
        {
            // The page wraps its own yaw; wrapping a wrapped one again could move it by a bit.
            self.player.yaw = if yaw.abs() > PI { angle(yaw) } else { yaw };
            self.player.pitch = clamp(pitch, -1.28, 1.26);
        }
    }

    /// logic.js's `tick(dt, i)`.
    pub(crate) fn step_by(&mut self, dt: f64, held: &Held) {
        if self.paused || self.dead {
            return;
        }
        let prev = self.age;
        self.works.noises.clear();
        self.t += dt;
        self.age += dt;
        self.act += dt * self.quickness();
        let (t, step) = (self.age, self.step);
        self.note = self.note.take().filter(|note| note.end >= self.t);
        if self.script_start(dt, prev) {
            return;
        }
        if !self.stage.play {
            return;
        }
        self.settle(dt);
        if self.stage.mounted {
            self.ride(held, dt);
            if !self.dead {
                self.script_end(step, t, prev);
            }
            return;
        }
        let held = &self.burdened(held);
        if !self.rescue_locked() {
            self.motion(dt, held);
            if self.dead {
                return;
            }
        }
        self.work_operation(held.interact, dt);
        self.mend(held);
        self.allies_act(dt);
        self.rescue_tick(held.interact);
        if self.rescuing() {
            return;
        }
        if self.stage.aboard {
            return;
        }
        self.end_shocks();
        self.hold_beacon(held.orbitals);
        self.reloading(true);
        if !self.fight(dt, prev, held) {
            return;
        }
        self.advance_works(dt);
        if self.dead {
            return;
        }
        self.hollow_tick();
        self.advance_corridor(dt);
        self.signal_contact(prev);
        self.tick_squad(held.interact, dt);
        self.pursue(dt);
        if self.dead {
            return;
        }
        if self.stage.brood {
            self.tend_brood();
        }
        self.recover(dt);
        self.patrol(dt);
        self.script_end(step, t, prev);
        self.tick_operation(dt);
    }

    /// What a cell and a Bulwark let off is over.
    pub(crate) fn end_shocks(&mut self) {
        self.shock = self.shock.take().filter(|shock| self.t - shock.born <= 1.42);
        self.discharge = self.discharge.filter(|discharge| self.t - discharge.born <= 1.7);
    }

    /// What a shot, a blow and a blast do to the view wears off.
    pub(crate) fn settle(&mut self, dt: f64) {
        self.recoil = max(0.0, self.recoil - dt * 6.6);
        self.shake = max(0.0, self.shake - dt * 1.28);
        self.hit = max(0.0, self.hit - dt * 5.2);
        self.hurt = max(0.0, self.hurt - dt * 1.54);
    }

    /// The player's hands: what they hold is thrown, fired or put away. False where it ended the run.
    pub(crate) fn fight(&mut self, dt: f64, prev: f64, held: &Held) -> bool {
        let interval = self.gun.map_or(f64::NAN, |gun| self.arms(gun).interval);
        let done = self.action == Action::Equip && self.act >= EQUIP
            || self.action == Action::Fire && self.act >= interval
            || self.action == Action::Throw && self.act >= 1.18;
        let fired = self.action == Action::Fire && self.gun == Some(Gun::Gatling);
        if done {
            self.pose(Action::Idle);
        }
        self.advance_beacon(dt, prev);
        if self.dead {
            return false;
        }
        if self.action == Action::Frag || self.frag.is_some() {
            self.update_frag();
        }
        if self.dead {
            return false;
        }
        self.advance_drone(dt);
        // A gunner's trigger is the vehicle's.
        if self.gunner.is_some() {
            self.tend_wells(dt);
            return true;
        }
        self.advance_blade(held);
        self.advance_patch();
        // A press while the gun still comes up out of a sprint waits for it.
        let fire = core::mem::take(&mut self.service.owed) || held.fire;
        if !self.blade.active() && !self.handling() && (fire || self.armory_due()) && !self.player.motion.climbing() {
            if self.t + 1e-6 < self.service.up {
                self.service.owed = fire;
            } else {
                self.shoot();
            }
        }
        // Its barrels spin down once no round follows the last.
        if fired && self.action == Action::Idle {
            self.sound("gatlingCoast");
        }
        self.advance_heavy(dt, fire && self.t + 1e-6 >= self.service.up);
        self.tend_wells(dt);
        true
    }

    /// The breath a soldier gets back, what lies about them, and the health the page still shows.
    pub(crate) fn recover(&mut self, dt: f64) {
        if !self.fallen() {
            self.catch_wind(dt);
            self.sweep_loot();
        }
        let me = &mut self.player;
        me.lag = mix(me.lag, me.hp, min(1.0, dt * 3.0));
    }

    /// The reload: the magazine full at its commit, and, `finishing`, the hands free at its end.
    pub(crate) fn reloading(&mut self, finishing: bool) {
        let Some(gun) = self.gun.filter(|_| self.action == Action::Reload) else { return };
        if gun.ordnance() && self.brings() {
            self.changing(gun, finishing);
            return;
        }
        if self.finish_armory_reload(gun, finishing) {
            return;
        }
        let arms = gun.arms();
        if self.act >= arms.commit {
            if gun.split_reload_sound() && self.rounds(gun).is_some_and(|rounds| rounds < arms.mag) {
                self.sound(arms.reload_fx);
            }
            self.load(gun, arms.mag);
        }
        if finishing && self.act >= arms.reload {
            self.load(gun, arms.mag);
            self.pose(Action::Idle);
        }
    }

    /// `motion(dt, i)`.
    pub(crate) fn motion(&mut self, dt: f64, held: &Held) {
        if self.gunner.is_some() {
            return self.man(held, dt);
        }
        // A passenger limits pace. Both perspectives still steer relative to the same player heading.
        let carrying = self.carrying();
        let hauling = self.hauls();
        let aiming = held.aim && !self.blade.active() && !self.tool_up();
        self.player.yaw = angle(self.player.yaw + held.turn * dt * 2.2);
        self.player.pitch = clamp(self.player.pitch + held.tilt * dt * 1.62, -1.28, 1.26);
        let me = self.player;
        let (dx, df) = if self.restrained() { (0., 0.) } else { (held.x, held.z) };
        let mag = hypot(&[dx, df]);
        let run = held.sprint
            && !self.rescuing()
            && self.action != Action::Frag
            && !me.tired
            && me.stam > 1.0
            && df > 0.35
            && !aiming
            && !held.fire
            && !self.service.owed;
        let (sin, cos) = (libm::sin(me.yaw), libm::cos(me.yaw));
        let (east, south) = (dx * cos + df * sin, dx * sin - df * cos);
        // The controls have already applied the dead zone. Even a slow walk aims a jump and its hint.
        let pressing = (mag > 0.).then(|| [east / mag, south / mag]);
        self.begin_traversal(run, pressing, mag);
        let me = self.player;
        let ground = me.motion.kind == Travel::Ground;
        let run = run && ground && !me.motion.low;
        let breath = if ground { self.breath(run) } else { 0.0 };
        let most = self.soldier.max_stamina();
        let assisted = hauling && self.braced_at([me.x, me.motion.height, me.z]);
        let laden =
            self.soldier.carrying(if hauling { crate::squad::LADEN } else { CARRY }) * if assisted { 1.25 } else { 1. };
        let me = &mut self.player;
        me.stam = clamp(me.stam + dt * breath, 0.0, most);
        if me.stam < 1.0 {
            me.tired = true;
        }
        if me.stam > 21.0 {
            me.tired = false;
        }
        let ran = core::mem::replace(&mut self.sprint, run);
        self.stand(dt, mag > 0., aiming, ran);
        let raise = 17.0 / self.aim_time();
        // A shot samples the aim at ignition. Its recovery and the next round's deadline must never
        // stop the sights, including during a burst or while the trigger is held across a reversal.
        let busy = !matches!(self.action, Action::Idle | Action::Fire) || self.handling();
        let raised = if aiming && self.gun.is_some() && !busy && !self.player.motion.climbing() { 1.0 } else { 0.0 };
        self.aim = mix(self.aim, raised, 1.0 - libm::exp(-dt * raise));
        let burdened = self.heavy_firing();
        let roots = if ground && matches!(self.operation.as_deref(), Some(crate::operation::Operation::Expedition(_))) {
            self.root_drag([self.player.x, self.player.motion.height, self.player.z])
        } else {
            1.
        };
        let me = &self.player;
        let top = if carrying || hauling {
            laden
        } else if me.motion.low {
            1.84
        } else if run {
            SPRINT
        } else if aiming {
            2.32
        } else if burdened {
            WALK * 0.8
        } else {
            WALK
        };
        let pace = top / max(1.0, mag);
        let (mut pace, [drift_x, drift_z]) = match self.operation.as_deref() {
            Some(crate::operation::Operation::Expedition(job)) if ground => job.deck_footing(self, pace * roots),
            _ => (pace, [0.; 2]),
        };
        let grip = match me.motion.kind {
            Travel::Ground => 15.0,
            Travel::Boost => 0.68,
            Travel::Jump if mag > 0. && !aiming && !burdened && !carrying && !hauling && !self.laden() => {
                // Keep the speed already earned, up to a run at this stick deflection. A standing jump
                // can accelerate only to a walk. Turning blends the two vectors, never adds their speeds.
                let strength = min(1., mag);
                let speed = hypot(&[me.vx, me.vz]);
                pace = clamp(speed, WALK * strength, SPRINT * strength) / mag;
                // A full correction halves the error in five ticks. Ease into it on a light stick.
                mix(4.1, 8.4, strength)
            }
            Travel::Jump | Travel::Fall => 4.1,
            _ => 0.0,
        };
        let accel = 1.0 - libm::exp(-dt * grip);
        let me = &mut self.player;
        me.vx = mix(me.vx, east * pace + drift_x, accel);
        me.vz = mix(me.vz, south * pace + drift_z, accel);
        (me.vx, me.vz) = me.motion.boost_velocity(me.vx, me.vz, accel);
        let x = me.x + me.vx * dt;
        let z = me.z + me.vz * dt;
        if self.stage.aboard {
            self.bound(x, z);
        } else {
            let (x, z) = self.blade_approach(x, z);
            self.ground_move(x, z);
        }
        if self.stage.combat && !self.player.motion.climbing() && self.player.hp > 0. {
            self.stores();
        }
        let me = &mut self.player;
        let speed = if me.motion.kind == Travel::Ground { hypot(&[me.vx, me.vz]) } else { 0.0 };
        self.walk = mix(self.walk, min(1.0, speed / 3.6), if ground { accel } else { 0.28 });
        me.bob += dt * speed * 2.35;
        me.y = 1.61 + if self.options.steady { 0.0 } else { libm::sin(me.bob) * self.walk * 0.038 };
        self.finish_traversal(pressing);
        self.step_timer -= dt;
        if speed > 0.6 && self.step_timer <= 0.0 {
            self.sound("step");
            self.step_timer = if run { 0.31 } else { 0.46 };
        }
    }

    /// The stores in a fight: a medical cartridge mends whoever stands on it, and a cell is walked around.
    fn stores(&mut self) {
        for store in STORES {
            if !self.stocked(&store) {
                continue;
            }
            let dist = self.near(store.x, store.z);
            let missing = self.soldier.max_hp() - self.player.hp;
            let me = &mut self.player;
            if !store.cell {
                if me.motion.height < 0.8 && missing > 0.01 && dist < 1.27 {
                    self.used[store.id] = Some(self.t);
                    self.restore(self.soldier.cartridge());
                    self.panned("supply", self.pan(store.x, store.z));
                }
            } else if me.motion.height < 1.4 && dist < 0.565 {
                let a = libm::atan2(me.x - store.x, me.z - store.z);
                me.x = store.x + libm::sin(a) * 0.565;
                me.z = store.z + libm::cos(a) * 0.565;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use crate::tables::Step;
    use crate::{Profile, Run};

    #[test]
    fn the_crash_seat_blocks_backsteps_but_the_recruit_can_walk_around_either_rail() {
        for side in [-1.0, 1.0] {
            let mut run = Run::new(Profile::new_file(), None, crate::Options::default(), 17);
            run.enter(Step::Search);
            run.bound(0.0, 430.0);
            run.bound(0.0, 430.5);
            assert_eq!(run.player.z, 430.0);
            run.bound(side * 1.3, 430.0);
            run.bound(side * 1.3, 430.5);
            assert_eq!(run.player.z, 430.5);
            run.bound(0.0, 430.5);
            assert_eq!(run.player.x, side * 1.3);
            run.bound(side * 1.3, 431.5);
            run.bound(0.0, 431.5);
            run.bound(0.0, 430.7);
            assert_eq!((run.player.x, run.player.z), (0.0, 431.5));
        }
    }
}
