//! A tick: the look and the acts it carries, then logic.js's `tick(dt, i)` at a fixed 60 Hz, and `motion(dt, i)`,
//! which moves the player through the deck, the yard or the bay.

use crate::deck::walk;
use crate::events::{Held, Input};
use crate::maths::{angle, clamp, ease, hypot, max, min, mix, unit};
use crate::parts::{Action, Dash, Thrown};
use crate::run::Run;
use crate::tables::{Kind, LOST_TEAM, RELEASE, SKULL, STORES, Step};
use alloc::format;
use core::f64::consts::PI;

/// A tick's length, seconds: the game's tick, at which the reference's own tests step it too.
pub const DT: f64 = rules::TICK_SECONDS;

/// `half(z)`: the hull's half-width at `z`.
pub(crate) fn half(z: f64) -> f64 {
    if z < -79.74 {
        2.13
    } else if z < -52.4 {
        7.45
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
        self.motion(dt, held);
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
        let interval = self.gun.map_or(f64::NAN, |gun| gun.arms().interval);
        let done = self.action == Action::Equip && self.act >= 0.20
            || self.action == Action::Fire && self.act >= interval
            || self.action == Action::Throw && self.act >= 1.18;
        if done {
            self.pose(Action::Idle);
        }
        if step == Step::Inbound {
            self.inbound(t, prev);
        }
        if self.action == Action::Frag || self.frag.is_some() {
            self.update_frag();
        }
        if self.dead {
            return;
        }
        if held.fire {
            self.shoot();
        }
        for index in 0..self.host.len() {
            self.enemy(index, dt);
        }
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
        let clear = !self.host.iter().any(|enemy| enemy.hp > 0.0);
        let z = self.player.z;
        if step == Step::Breach && clear && z <= -23.4 {
            self.enter(Step::Survivors);
        }
        if step == Step::Survivors && clear && z <= -45.0 {
            self.enter(Step::Vault);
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
                for enemy in self.host.iter_mut().filter(|enemy| enemy.hp > 0.0) {
                    enemy.kill_at = Some(1.55 + unit((enemy.z + 121.0) / 20.0) * 2.82);
                }
                self.enter(Step::Strafe);
            }
        }
        if step == Step::Strafe {
            for index in 0..self.host.len() {
                let enemy = &self.host[index];
                if enemy.hp > 0.0 && enemy.kill_at.is_some_and(|at| t >= at) {
                    let (x, z) = (enemy.x, enemy.z);
                    self.kill(index);
                    self.burst([x, 0.4, z], "#ffb054", 12, 4.0);
                    self.shake = 0.16;
                }
            }
            if t >= 6.3 {
                self.enter(Step::Extract);
            }
        }
    }

    /// The reload: the magazine full at its commit, and, `finishing`, the hands free at its end.
    fn reloading(&mut self, finishing: bool) {
        let Some(gun) = self.gun.filter(|_| self.action == Action::Reload) else { return };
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

    /// The beacon's flight on the inbound step: thrown at 0.66 s, locked at 1.39 s, landed at 2.39 s.
    fn inbound(&mut self, t: f64, prev: f64) {
        if self.thrown.is_none() && t >= 0.66 {
            self.panned("throw", -0.08);
            let me = self.player;
            let (along, ahead) = (libm::sin(me.yaw), -libm::cos(me.yaw));
            let bounded = |from: f64, way: f64, lo: f64, hi: f64| {
                if way.abs() < 0.0001 { 100.0 } else { ((if way > 0.0 { hi } else { lo }) - from) / way }
            };
            let reach = max(0.15, min(min(5.0, bounded(me.x, along, -2.54, 2.54)), bounded(me.z, ahead, -17.0, 3.48)));
            // The view's projection inverted at the last held frame, frozen so turning cannot drag the beacon.
            let origin = self.hand_origin(RELEASE, me.yaw, me.pitch);
            self.thrown = Some(Thrown {
                origin,
                from_x: me.x,
                from_z: me.z,
                x: clamp(me.x + along * reach, -2.15, 2.15),
                z: clamp(me.z + ahead * reach, -17.0, 3.3),
                yaw: me.yaw,
                pitch: me.pitch,
                reach,
            });
        }
        let pan = self.thrown.map_or(f64::NAN, |thrown| self.pan(thrown.x, thrown.z));
        if prev < 1.39 && t >= 1.39 {
            self.panned("beaconLock", pan);
            self.shake = max(self.shake, 0.064);
        }
        if t >= 2.39 {
            self.panned("beaconDrop", pan);
            self.shake = 0.19;
            self.enter(Step::Heavy);
        }
    }

    /// `motion(dt, i)`.
    fn motion(&mut self, dt: f64, held: &Held) {
        self.player.yaw = angle(self.player.yaw + held.turn * dt * 2.2);
        self.player.pitch = clamp(self.player.pitch + held.tilt * dt * 1.62, -1.28, 1.26);
        let me = self.player;
        let (dx, df) = (held.x, held.z);
        let mag = hypot(&[dx, df]);
        let run = held.sprint
            && self.action != Action::Frag
            && !me.tired
            && me.stam > 1.0
            && df > 0.35
            && !held.aim
            && !held.fire;
        let (sin, cos) = (libm::sin(me.yaw), libm::cos(me.yaw));
        if self.request_dash && self.step.combat() && self.t - self.evade_at >= 1.05 && me.stam >= 24.0 && !me.tired {
            let local_x = if mag < 0.15 { 0.0 } else { dx / mag };
            let local_f = if mag < 0.15 { -1.0 } else { df / mag };
            self.dash =
                Some(Dash { x: local_x * cos + local_f * sin, z: local_x * sin - local_f * cos, side: local_x });
            self.evade_at = self.t;
            self.player.stam -= 24.0;
            self.panned("dash", local_x * 0.58);
        }
        self.request_dash = false;
        let drain = if self.dash.is_some() {
            0.0
        } else if run {
            -13.0
        } else {
            12.0
        };
        let me = &mut self.player;
        me.stam = clamp(me.stam + dt * drain, 0.0, 100.0);
        if me.stam < 1.0 {
            me.tired = true;
        }
        if me.stam > 21.0 {
            me.tired = false;
        }
        self.sprint = run;
        let interval = self.gun.map_or(f64::NAN, |gun| gun.arms().interval);
        if !(self.action == Action::Fire && self.act < interval) {
            let busy = matches!(self.action, Action::Reload | Action::Equip | Action::Throw | Action::Frag);
            let raised = if held.aim && self.gun.is_some() && !busy { 1.0 } else { 0.0 };
            self.aim = mix(self.aim, raised, 1.0 - libm::exp(-dt * 17.0));
        }
        let top = if run {
            6.25
        } else if held.aim {
            2.32
        } else {
            3.95
        };
        let pace = top / max(1.0, mag);
        let accel = 1.0 - libm::exp(-dt * 15.0);
        let me = &mut self.player;
        me.vx = mix(me.vx, (dx * cos + df * sin) * pace, accel);
        me.vz = mix(me.vz, (dx * sin - df * cos) * pace, accel);
        let mut x = me.x + me.vx * dt;
        let mut z = me.z + me.vz * dt;
        if let Some(dash) = self.dash {
            let since = self.t - self.evade_at;
            let ds = 2.18 * (ease((since + dt) / 0.235) - ease(since / 0.235));
            x += ds * dash.x;
            z += ds * dash.z;
            if since + dt >= 0.235 {
                self.dash = None;
            }
        }
        self.bound(x, z);
        if self.step.combat() {
            self.stores();
        }
        let me = &mut self.player;
        let speed = hypot(&[me.vx, me.vz]);
        self.walk = mix(self.walk, min(1.0, speed / 3.6), accel);
        me.bob += dt * speed * 2.35;
        me.y = 1.61 + if self.options.steady { 0.0 } else { libm::sin(me.bob) * self.walk * 0.038 };
        self.step_timer -= dt;
        if speed > 0.6 && self.step_timer <= 0.0 {
            self.sound("step");
            self.step_timer = if run { 0.31 } else { 0.46 };
        }
    }

    /// Sets the player down at `(x, z)` as far as the bay, the yard or the deck lets them.
    fn bound(&mut self, x: f64, z: f64) {
        let outside = self.outside();
        let me = &mut self.player;
        if self.step == Step::Orbit {
            if walk(x, me.z) {
                me.x = x;
            }
            if walk(me.x, z) {
                me.z = z;
            }
        } else if outside {
            me.x = clamp(x, -14.5, 14.5);
            me.z = clamp(z, -115.0, -86.7);
        } else {
            let end = match self.step {
                Step::Search => -8.2,
                Step::Throw => -13.4,
                Step::Inbound | Step::Heavy => -18.0,
                Step::Breach => -30.0,
                Step::Survivors => -51.0,
                Step::Boss => -79.2,
                Step::Exit if self.door > 0.72 => -86.0,
                _ => -79.0,
            };
            let mut z = clamp(z, end, if matches!(self.step, Step::Boss | Step::Exit) { -52.9 } else { 4.35 });
            if me.x.abs() > half(z) {
                z = me.z;
            }
            me.z = z;
            me.x = clamp(x, -half(z), half(z));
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
                if me.hp < 99.99 && dist < 1.27 {
                    self.used[store.id] = Some(self.t);
                    self.repair = self.t;
                    self.amount = Some(libm::ceil(min(40.0, 100.0 - me.hp)));
                    me.hp = min(100.0, me.hp + 40.0);
                    me.lag = max(me.lag, me.hp);
                    self.panned("supply", self.pan(store.x, store.z));
                }
            } else if dist < 0.565 {
                let a = libm::atan2(me.x - store.x, me.z - store.z);
                me.x = store.x + libm::sin(a) * 0.565;
                me.z = store.z + libm::cos(a) * 0.565;
            }
        }
    }
}
