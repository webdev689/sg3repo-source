//! A tick: the look and the acts it carries, then logic.js's `tick(dt, i)` at a fixed 60 Hz, and `motion(dt, i)`,
//! which moves the player through the deck, the yard or the bay.

use crate::deck::walk;
use crate::events::{Held, Input};
use crate::maths::{angle, clamp, hypot, max, min, mix, unit};
use crate::parts::Action;
use crate::run::Run;
use crate::tables::{Kind, LOST_TEAM, SKULL, STORES, Step};
use crate::traversal::Travel;
use alloc::format;
use core::f64::consts::PI;

/// A tick's length, seconds: the game's tick, at which the reference's own tests step it too.
pub const DT: f64 = rules::TICK_SECONDS;

pub(crate) const APRON_HALF_WIDTH: f64 = 44.;
pub(crate) const APRON_FAR: f64 = -141.;

/// The approach to the lock extends beyond the rest of the yard.
pub(crate) const fn apron_limit(x: f64) -> f64 {
    if x.abs() > 2.5 { -89. } else { -86.7 }
}

/// `half(z)`: the hull's half-width at `z`.
pub(crate) fn half(z: f64) -> f64 {
    if z < -79.74 {
        2.13
    } else if z < -52.4 {
        7.45
    } else if crate::route::bay(z).is_some() {
        29.0
    } else {
        2.70
    }
}

/// `stampMask(n)`: how many tags are recovered.
const fn stamp_mask(n: u32) -> u32 {
    (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1)
}

impl Run {
    /// One tick: the acts in order; then the look the page left the player at, where the shell lets it look; then
    /// the rules for one tick with the controls held.
    pub fn tick(&mut self, input: &Input) {
        for act in &input.acts {
            self.act(act);
        }
        if let Some((yaw, pitch)) = input.look
            && self.playable()
            && !self.rescue_locked()
            && yaw.is_finite()
            && pitch.is_finite()
        {
            // The page wraps its own yaw; wrapping a wrapped one again could move it by a bit.
            self.player.yaw = if yaw.abs() > PI { angle(yaw) } else { yaw };
            self.player.pitch = clamp(pitch, -1.28, 1.26);
        }
        self.step_by(DT, &input.held);
    }

    /// logic.js's `tick(dt, i)`.
    pub(crate) fn step_by(&mut self, dt: f64, held: &Held) {
        if self.paused || self.dead {
            return;
        }
        let prev = self.age;
        self.t += dt;
        self.age += dt;
        self.act += dt;
        let (t, step) = (self.age, self.step);
        if self.note.as_ref().is_some_and(|note| note.end < self.t) {
            self.note = None;
        }
        if step == Step::Crossing && t >= if self.options.steady { 0.38 } else { 2.42 } {
            return self.cross();
        }
        if step == Step::Transit && t >= 2.35 {
            return self.enter(Step::Meeting);
        }
        if step == Step::Meeting && prev < 4.3 && t >= 4.3 {
            self.debrief();
        }
        if step == Step::Radio {
            if prev < 0.65 && t >= 0.65 {
                let line = format!("Search Four, this is Venn. {}, come in. Give me a signal.", self.profile.alias);
                self.com(line, 4.65, "Venn");
            }
            if prev < 5.5 && t >= 5.5 {
                self.venn("I’m over the wreck. I’ve lost the others. Any signs of life?", 4.6);
            }
            if prev < 10.25 && t >= 10.25 {
                self.com("No voices. Just that low hum the salvage crews talk about.".into(), 2.72, "Sound");
            }
        }
        if step == Step::Awaken {
            // Any smoke left ages on as the entrance camera takes over.
            if self.frag.is_some() {
                self.update_frag();
            }
            if prev < 1.12 && t >= 1.12 {
                self.sound("roar");
            }
            self.reloading(false);
            if self.action != Action::Reload || self.gun.is_some_and(|gun| self.act >= gun.arms().reload) {
                self.pose(Action::Idle);
            }
            self.player.stam = min(100.0, self.player.stam + dt * 12.0);
            if self.player.stam > 21.0 {
                self.player.tired = false;
            }
        }
        let nudge = if step == Step::Awaken { 1e-8 } else { 0.0 };
        if step.reel().is_some_and(|reel| t + nudge >= reel) {
            if step == Step::Meeting {
                self.finish()
            } else {
                self.advance()
            }
            return;
        }
        if !step.manual() {
            return;
        }
        self.recoil = max(0.0, self.recoil - dt * 6.6);
        self.shake = max(0.0, self.shake - dt * 1.28);
        self.hit = max(0.0, self.hit - dt * 5.2);
        self.hurt = max(0.0, self.hurt - dt * 1.54);
        if !self.rescue_locked() {
            self.motion(dt, held);
        }
        self.rescue_tick(held.interact);
        if self.rescuing() {
            return;
        }
        self.check_playback();
        if step == Step::Orbit {
            return;
        }
        if self.shock.as_ref().is_some_and(|shock| self.t - shock.born > 1.42) {
            self.shock = None;
        }
        if self.discharge.is_some_and(|discharge| self.t - discharge.born > 1.7) {
            self.discharge = None;
        }
        self.reloading(true);
        let interval = self.gun.map_or(f64::NAN, |gun| self.arms(gun).interval);
        let done = self.action == Action::Equip && self.act >= 0.20
            || self.action == Action::Fire && self.act >= interval
            || self.action == Action::Throw && self.act >= 1.18;
        if done {
            self.pose(Action::Idle);
        }
        self.advance_beacon(dt, prev);
        if self.dead {
            return;
        }
        if self.action == Action::Frag || self.frag.is_some() {
            self.update_frag();
        }
        if self.dead {
            return;
        }
        self.advance_blade(held);
        if !self.blade.active() && (held.fire || self.armory_due()) && !self.player.motion.climbing() {
            self.shoot();
        }
        self.advance_corridor(dt);
        self.signal_contact(prev);
        self.pursue(dt);
        if self.dead {
            return;
        }
        if self.step == Step::Boss {
            self.tend_brood();
        }
        let me = &mut self.player;
        me.regen -= dt;
        if me.regen < 0.0 {
            me.hp = min(100.0, me.hp + dt * 6.7);
        }
        me.lag = mix(me.lag, me.hp, min(1.0, dt * 3.0));
        self.sweep_loot();
        self.patrol(dt);
        let clear = self.route_clear();
        let z = self.player.z;
        if step == Step::Breach && clear && z <= 191.0 && self.player.x.abs() <= 2.7 {
            self.enter(Step::Survivors);
        }
        if step == Step::Survivors && clear && z <= -48.0 && !self.live_frag() {
            self.enter(Step::Throw);
        }
        if step == Step::Vault && z <= -53.2 {
            // A film must not swallow a live throw, nor carry it into another room.
            if self.live_frag() {
                self.player.z = -53.2;
            } else {
                self.enter(if self.profile.seen_vault { Step::Boss } else { Step::Awaken });
            }
        }
        if step == Step::Exit {
            let fallen = self.host.iter().any(|enemy| enemy.kind == Kind::Bulwark && enemy.hp <= 0.0);
            let hold = if fallen { SKULL } else { 0.0 };
            if prev < hold && t >= hold {
                self.sound("gate");
            }
            self.door = max(self.door, unit((t - hold) * 0.52));
            if self.player.z < -85.1 {
                self.enter(Step::Emerge);
            }
        }
        if step == Step::Siege {
            if self.wave == 1 && t >= 10.0 || self.wave == 2 && t >= 21.0 {
                self.wave += 1;
                self.wave(self.wave);
                self.sound("alarm");
            }
            if t >= 23.0 {
                self.enter(Step::Strafe);
            }
        }
        if step == Step::Strafe {
            self.advance_fletcher(t);
            if t >= 6.3 {
                self.enter(Step::Extract);
            }
        }
    }

    /// The reload: the magazine full at its commit, and, `finishing`, the hands free at its end.
    fn reloading(&mut self, finishing: bool) {
        let Some(gun) = self.gun.filter(|_| self.action == Action::Reload) else { return };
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

    /// Venn's question at the debrief, by how many tags came home.
    fn debrief(&mut self) {
        let tags = self.profile.tags;
        let one = LOST_TEAM.iter().find(|member| tags & 1 << (member.id - 1) != 0);
        let name = one.map_or_else(alloc::string::String::new, |member| {
            [&member.name[3..4], &member.name[4..].to_ascii_lowercase()].concat()
        });
        let line = match stamp_mask(tags) {
            0 => "I sent a whole search team down there. Where are the others?".into(),
            1 => format!("That’s {name}’s tag. Tell me what happened down there."),
            2 => "Two tags. There were four of you. Who are we missing?".into(),
            _ => "Iles. Okafor. Reyes. I’ll tell their families myself.".into(),
        };
        self.com(line, 5.65, "Venn");
    }

    /// `motion(dt, i)`.
    fn motion(&mut self, dt: f64, held: &Held) {
        // A passenger limits pace. Both perspectives still steer relative to the same player heading.
        let carrying = self.carrying();
        let aiming = held.aim && !self.blade.active();
        self.player.yaw = angle(self.player.yaw + held.turn * dt * 2.2);
        self.player.pitch = clamp(self.player.pitch + held.tilt * dt * 1.62, -1.28, 1.26);
        let me = self.player;
        let (dx, df) = (held.x, held.z);
        let mag = hypot(&[dx, df]);
        let run = held.sprint
            && !self.rescuing()
            && self.action != Action::Frag
            && !me.tired
            && me.stam > 1.0
            && df > 0.35
            && !aiming
            && !held.fire;
        let (sin, cos) = (libm::sin(me.yaw), libm::cos(me.yaw));
        let (east, south) = (dx * cos + df * sin, dx * sin - df * cos);
        // The controls have already applied the dead zone. Even a slow walk aims a jump and its hint.
        let pressing = (mag > 0.).then(|| [east / mag, south / mag]);
        self.begin_traversal(run, pressing, mag);
        let me = self.player;
        let ground = me.motion.kind == Travel::Ground;
        let run = run && ground && !me.motion.low;
        let drain = if !ground {
            0.0
        } else if run {
            -13.0
        } else {
            12.0
        };
        let interval = self.gun.map_or(f64::NAN, |gun| self.arms(gun).interval);
        let me = &mut self.player;
        me.stam = clamp(me.stam + dt * drain, 0.0, 100.0);
        if me.stam < 1.0 {
            me.tired = true;
        }
        if me.stam > 21.0 {
            me.tired = false;
        }
        self.sprint = run;
        if !(self.action == Action::Fire && self.act < interval) {
            let busy = matches!(self.action, Action::Reload | Action::Equip | Action::Throw | Action::Frag);
            let raised = if aiming && self.gun.is_some() && !busy && !me.motion.climbing() { 1.0 } else { 0.0 };
            self.aim = mix(self.aim, raised, 1.0 - libm::exp(-dt * 17.0));
        }
        let top = if carrying {
            1.65
        } else if me.motion.low {
            1.84
        } else if run {
            6.25
        } else if aiming {
            2.32
        } else {
            3.95
        };
        let pace = top / max(1.0, mag);
        let grip = match me.motion.kind {
            Travel::Ground => 15.0,
            Travel::Boost => 0.68,
            Travel::Jump | Travel::Fall => 4.1,
            _ => 0.0,
        };
        let accel = 1.0 - libm::exp(-dt * grip);
        let me = &mut self.player;
        me.vx = mix(me.vx, east * pace, accel);
        me.vz = mix(me.vz, south * pace, accel);
        let x = me.x + me.vx * dt;
        let z = me.z + me.vz * dt;
        if self.step == Step::Orbit {
            self.bound(x, z);
        } else {
            let (x, z) = self.blade_approach(x, z);
            self.ground_move(x, z);
        }
        if self.step.combat() && !self.player.motion.climbing() {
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

    /// Sets the player down at `(x, z)` as far as the bay, the yard or the deck lets them.
    pub(crate) fn bound(&mut self, x: f64, z: f64) {
        (self.player.x, self.player.z) = self.bounded(x, z);
    }

    /// Movement and a proposed grip must respect the same hull, doors and current progress limits.
    pub(crate) fn bounded(&self, x: f64, z: f64) -> (f64, f64) {
        let in_bay = self.rescuing();
        let carrying = self.carrying();
        let outside = self.outside();
        let open = self.step == Step::Survivors && self.route_clear();
        let beacon = !self.profile.drill && matches!(self.step, Step::Throw | Step::Inbound | Step::Heavy);
        let me = &self.player;
        if self.step == Step::Orbit {
            let x = if walk(x, me.z) { x } else { me.x };
            (x, if walk(x, z) { z } else { me.z })
        } else if outside {
            let x = clamp(x, -APRON_HALF_WIDTH, APRON_HALF_WIDTH);
            (x, clamp(z, APRON_FAR, apron_limit(x)))
        } else {
            let end = match self.step {
                // The closed pressure lock, not the approach to the rifle, stops the search.
                Step::Search if in_bay => 426.55,
                Step::Search => 284.55,
                _ if beacon => -52.9,
                Step::Throw => -13.4,
                Step::Inbound | Step::Heavy => -16.9,
                Step::Breach => 190.0,
                Step::Survivors => {
                    if open {
                        -51.0
                    } else {
                        63.0
                    }
                }
                Step::Boss => -79.2,
                Step::Exit if self.door > 0.72 => -86.0,
                _ => -79.0,
            };
            let back = if carrying {
                431.75
            } else if beacon {
                -47.25
            } else if matches!(self.step, Step::Boss | Step::Exit) {
                -52.9
            } else {
                if self.profile.drill { 4.35 } else { 434.35 }
            };
            let mut z = clamp(z, end, back);
            if !self.profile.drill && !beacon && crate::passages::section(z).is_some() {
                let (left, right) = crate::passages::edges(z, 0.34);
                // Resolve motion in the wall's tangent plane. A forward step into a diagonal
                // guide slides along it rather than pushing the player across a bend.
                let (along, across) = crate::passages::slide(me.x, me.z, x, z, left, right);
                return (across, along);
            }
            if me.x.abs() > half(z) {
                z = me.z;
            }
            // The transfer seat backs onto the old hatch. Approach either rail from the aisle
            // without walking into its headrest or catching on it when leaving the wake position.
            let trapped = |lateral: f64, depth: f64| {
                (-0.84..0.99).contains(&lateral)
                    && (0.018..1.06).contains(&(depth - if self.profile.drill { 0. } else { 430. }))
            };
            if trapped(me.x, z) {
                z = me.z;
            }
            let width = if beacon { 2.65 } else { half(z) };
            let side = clamp(x, -width, width);
            (if trapped(side, z) { me.x } else { side }, z)
        }
    }

    /// The stores in a fight: a medical cartridge mends whoever stands on it, and a cell is walked around.
    fn stores(&mut self) {
        for store in STORES {
            if store.out != self.outside() || self.is_used(store.id) {
                continue;
            }
            let dist = self.near(store.x, store.z);
            let me = &mut self.player;
            if !store.cell {
                if me.motion.height < 0.8 && me.hp < 99.99 && dist < 1.27 {
                    self.used[store.id] = Some(self.t);
                    self.repair = self.t;
                    self.amount = Some(libm::ceil(min(40.0, 100.0 - me.hp)));
                    me.hp = min(100.0, me.hp + 40.0);
                    me.lag = max(me.lag, me.hp);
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
