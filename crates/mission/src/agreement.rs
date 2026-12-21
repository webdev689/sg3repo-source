//! What the mission agrees on wherever it runs: the reference's own scripted pilot (`tests/play.cjs` at 60 Hz on path
//! 3, aim assistance on) flies the campaign from the title to the debrief, boards the Keel and walks into the
//! passage. It then flies the title's vault practice the other way round, the right shoulder first. Its fingerprint,
//! over the state after every tick and every event said, is pinned in `crates/mission/agreed.txt`, checked by the
//! mission's own test and through its WebAssembly door by the page's.

use crate::events::{Act, Command, Held, Input};
use crate::foes::bulwark_sites;
use crate::json::{Fingerprint, Writer};
use crate::maths::{angle, clamp, hypot};
use crate::parts::{Action, Enemy, Options, Ordnance, Pod, Status};
use crate::profile::Profile;
use crate::run::Run;
use crate::tables::{BULWARK_ASPECT, BULWARK_FOOT, Gun, Kind, LOCK, LOOK_OPTIONS, Step};

/// The pilot's alias, as play.cjs names it at 60 Hz on path 3.
pub const ALIAS: &str = "Test_6000_3";
/// The history's path, and its origin.
pub const PATH: u32 = 3;
/// The seed of the run's generators: the one play.cjs gives `Math.random`.
pub const SEED: u32 = 1847;
/// The settings play.cjs flies path 3 with.
pub const OPTIONS: Options = Options { assist: true, story: false, steady: false };
/// Test budget for the four passage walks, six stations and the rest of the campaign.
pub const TURNS: u32 = 60 * 720;
/// The most iterations the vault's practice gets after the campaign, ninety seconds.
pub const PRACTICE: u32 = 60 * 90;

/// `clip(v)`: between -1 and 1.
fn clip(high: f64) -> f64 {
    clamp(high, -1.0, 1.0)
}

/// play.cjs's pilot, an iteration of its loop at a time.
#[derive(Clone, Debug)]
pub struct Pilot {
    pub run: Run,
    /// The iterations flown.
    pub turns: u32,
    /// The starter the history issued.
    pub first: Option<Gun>,
    pub first_shot: bool,
    pub training_reload: bool,
    pub heavy_switch: bool,
    pub swapped_back: bool,
    /// The Bulwark's armour struck on purpose, which moves the aim on to its organs.
    pub guarded: u32,
    /// At the Bulwark, the organ last aimed at and whether it was the armour test.
    pub aimed: Option<(usize, bool)>,
    /// The iteration the vault's practice began at, once the campaign is flown.
    pub practice: Option<u32>,
}

impl Default for Pilot {
    fn default() -> Self {
        Self::new()
    }
}

impl Pilot {
    /// At the title of a fresh run, with nothing saved.
    #[must_use]
    pub fn new() -> Self {
        Self {
            run: Run::new(Profile::new_file(), None, OPTIONS, SEED),
            turns: 0,
            first: None,
            first_shot: false,
            training_reload: false,
            heavy_switch: false,
            swapped_back: false,
            guarded: 0,
            aimed: None,
            practice: None,
        }
    }

    /// Follow the slope a few steps ahead. Sampling the actual deck avoids pitching toward
    /// a cover panel while turning a corner or rocking the camera with the walk animation.
    fn drive(&self, x: f64, z: f64, sprint: bool) -> Held {
        let me = &self.run.player;
        let a = angle(libm::atan2(x - me.x, me.z - z) - me.yaw);
        let dt = crate::tick::DT;
        let pitch = if matches!(self.run.step, Step::Breach | Step::Survivors) {
            let ahead = crate::maze::deck(me.x + libm::sin(me.yaw) * 2., me.z - libm::cos(me.yaw) * 2.);
            clamp((ahead - crate::maze::deck(me.x, me.z)) * 0.27, -0.19, 0.19)
        } else {
            0.
        };
        Held {
            turn: clip(a / (dt * 2.2)),
            tilt: clip((pitch - me.pitch) / (dt * 1.62)),
            z: if a.abs() < 0.15 { 1.0 } else { 0.0 },
            sprint,
            ..Held::default()
        }
    }

    /// Walk the bends under normal acceleration. Look one or two strides ahead and
    /// steer partly with the lateral stick during a turn to avoid stopping at every seam.
    fn march(&self) -> Held {
        let me = self.run.player;
        let z = me.z - 1.55;
        let (x, _, deck) = crate::passages::section(z).unwrap_or_default();
        let facing = angle(libm::atan2(x - me.x, me.z - z) - me.yaw);
        let pitch = clamp((deck - crate::maze::deck(me.x, me.z)) * 0.5 - 0.055, -0.26, 0.20);
        let dt = crate::tick::DT;
        let turn = clip(facing / (dt * 2.2));
        let tilt = clip((pitch - me.pitch) / (dt * 1.62));
        let walk = facing.abs() < 1.38;
        Held {
            turn,
            tilt,
            x: if walk { libm::sin(facing - turn * dt * 2.2) } else { 0. },
            z: if walk { libm::cos(facing - turn * dt * 2.2) } else { 0. },
            ..Held::default()
        }
    }

    /// `aim(r, dx, dz, y, dt, offset)`: turn onto a point `offset` to the side, and fire once on it.
    fn aim(&self, dx: f64, dz: f64, y: f64, offset: f64) -> Held {
        let me = &self.run.player;
        let dist = hypot(&[dx, dz]);
        let yaw = libm::atan2(dx, -dz) + libm::asin(offset / dist);
        let pitch = libm::atan2(y - me.y, libm::sqrt(dist * dist - offset * offset));
        let (a, b) = (angle(yaw - me.yaw), pitch - me.pitch);
        let dt = crate::tick::DT;
        Held {
            turn: clip(a / (dt * 2.2)),
            tilt: clip(b / (dt * 1.62)),
            aim: true,
            fire: a.abs() < 0.013 && b.abs() < 0.013,
            ..Held::default()
        }
    }

    /// One iteration: at a form, its entry and no tick; anywhere else the pilot's commands and then a tick with what
    /// it holds. After the first walk aboard the Keel, return to the title for the vault's practice.
    /// The pilot is done once practice reaches the surface or runs out of time.
    pub fn fly(&mut self) -> bool {
        let in_passage = self.run.step == Step::Orbit && self.run.player.z >= -4.5;
        if self.practice.is_none() && (in_passage || self.turns >= TURNS) {
            self.practice = Some(self.turns);
            self.run.act(&Act::Title { save: false });
            self.run.act(&Act::PracticeVault);
        }
        if let Some(began) = self.practice
            && (self.run.step == Step::Emerge || self.turns - began >= PRACTICE)
        {
            return false;
        }
        self.turns += 1;
        if self.run.step == Step::Title {
            self.run.act(&Act::Begin);
        }
        let step = self.run.step;
        let mut held = Held::default();
        self.aimed = None;
        match step {
            // The client spends its Court visit over the paused meeting. Only the completed
            // transmat sends an act to the room. Keep its first tick separate from movement.
            Step::Meeting if self.run.debriefed() => {
                self.run.tick(&Input { acts: alloc::vec![Act::BoardVessel], ..Input::default() });
                return true;
            }
            Step::Orbit => held.z = -1.0,
            Step::Account => return self.form(&Act::Account { alias: ALIAS.into() }),
            Step::Create => return self.form(&Act::Look { look: LOOK_OPTIONS.map(|(_, count)| count - 1) }),
            Step::History => {
                self.form(&Act::History { origin: PATH, path: PATH });
                self.first = self.run.profile.starter;
                return true;
            }
            Step::Search if self.run.rescuing() => {
                use crate::rescue::{HALE, Phase, SHELTER};
                match self.run.rescue.map(|rescue| rescue.phase()) {
                    Some(Phase::Find) if self.run.near(HALE.0, HALE.1) > 1.25 => {
                        held = self.drive(HALE.0, HALE.1, false);
                    }
                    Some(Phase::Carry) if self.run.near(SHELTER.0, SHELTER.1) > 0.85 => {
                        let dist = self.run.near(SHELTER.0, SHELTER.1);
                        held.x = (SHELTER.0 - self.run.player.x) / dist;
                        held.z = (self.run.player.z - SHELTER.1) / dist;
                    }
                    Some(Phase::Find | Phase::Carry) => self.command(Command::Use),
                    Some(Phase::Aid | Phase::Revive) => held.interact = true,
                    _ => {}
                }
            }
            Step::Search => {
                if self.run.player.z > 429.9 {
                    // Clear the crash seat before cutting back into the aisle.
                    held = self.drive(-1.4, 429., false);
                } else if let Some(arrived) = self.run.scout_at {
                    // Time the watch from the approach, not from waking up on the other deck.
                    held = self.approach(295.78, 0., -0.055);
                    if self.run.t - arrived >= 5.6 && self.run.near(0., 294.) < 2.0 {
                        self.command(Command::Use);
                    }
                } else {
                    held = self.march();
                }
            }
            Step::Throw => {
                // Centre the throw down the open launch lane. All corridor encounters are complete.
                let me = self.run.player;
                held.turn = clip(-me.yaw / (crate::tick::DT * 2.2));
                held.tilt = clip(-me.pitch / (crate::tick::DT * 1.62));
                // Confirm the payload while turning. Throw on a later tick, once the lane is in sight.
                if self.run.ordnance == Ordnance::Locked {
                    self.command(Command::SelectGatling);
                } else if self.run.action == Action::Idle && me.yaw.abs() < 0.02 && me.pitch.abs() < 0.02 {
                    self.command(Command::Ordnance);
                    self.command(Command::Ordnance);
                }
            }
            Step::Heavy => {
                let thrown = self.run.thrown.map_or((f64::NAN, f64::NAN), |thrown| (thrown.x, thrown.z));
                if self.run.near(thrown.0, thrown.1) < 1.2 {
                    self.command(Command::Use);
                    self.command(Command::Ordnance);
                } else {
                    held = self.drive(thrown.0, thrown.1, false);
                }
            }
            Step::Breach if !self.training_reload => {
                if !self.first_shot && self.run.action == Action::Idle {
                    held.fire = true;
                    held.aim = true;
                    self.first_shot = true;
                } else if self.first_shot && self.run.action == Action::Fire {
                    self.command(Command::Reload);
                    self.training_reload = true;
                }
            }
            Step::Breach | Step::Survivors | Step::Pad | Step::Siege => held = self.hunt(step),
            Step::Vault => {
                if !self.heavy_switch {
                    self.command(Command::Primary);
                    self.heavy_switch = true;
                } else if !self.swapped_back {
                    self.command(Command::Secondary);
                    self.swapped_back = true;
                } else {
                    held = self.drive(0.0, -57.0, true);
                }
            }
            Step::Boss => {
                self.defend();
                held = if self.practice.is_some() { self.practice_duel() } else { self.duel() };
                self.strafe(&mut held);
            }
            Step::Exit => held = self.drive(0.0, -86.0, true),
            Step::Extract => {
                if self.run.near(0.0, -101.0) < 1.3 {
                    self.command(Command::Use);
                } else {
                    held = self.drive(0.0, -101.0, false);
                }
            }
            _ => {}
        }
        let rounds = self.run.gun.and_then(|gun| self.run.rounds(gun));
        self.run.tick(&Input { held, look: None, acts: alloc::vec::Vec::new() });
        if let Some((_, true)) = self.aimed
            && self.run.gun.and_then(|gun| self.run.rounds(gun)) != rounds
        {
            self.guarded += 1;
        }
        true
    }

    fn command(&mut self, command: Command) {
        self.run.act(&Act::Command(command));
    }

    fn form(&mut self, act: &Act) -> bool {
        self.run.act(act);
        true
    }

    /// Brake into a firing position in the centre aisle, turning toward the sound in the ducts.
    fn approach(&self, stop: f64, yaw: f64, pitch: f64) -> Held {
        let me = self.run.player;
        let facing = angle(yaw - me.yaw);
        Held {
            turn: clip(facing * 4.5),
            tilt: clip((pitch - me.pitch) * 5.5),
            z: if me.yaw.abs() < 0.04 { clip(me.z - stop) } else { 0. },
            ..Held::default()
        }
    }

    /// The skitters emerge in two pairs. Once clear, watch the hatch from well outside its swing
    /// and meet the running pack in the open aisle before attempting to cross into the gallery.
    fn guard_hatch(&self) -> Held {
        let (yaw, pitch) = match self.run.age {
            t if t < 2.20 => (0., -0.025),
            t if t < 3.80 => (-0.32, 0.05),
            t if t < 5.20 => (0.27, 0.05),
            _ => (0., -0.025),
        };
        self.approach(293.35, yaw, pitch)
    }

    /// The pilot sets the first power bus, makes both copies and then takes the ground relays.
    /// Trigger the demolition with a real throw. A missed frag can be replaced by the locker.
    fn travel(&mut self, step: Step) -> Held {
        let Some(points) = self.run.route.sites(step) else { return Held::default() };
        let me = self.run.player;
        let outside = step == Step::Pad;
        let first = usize::from(step == Step::Survivors);
        let index = if self.run.route.linked[first] { 1 - first } else { first };
        let complete = self.run.route.complete();
        // One use per fallen crew member. Listening later is a separate input.
        if self.run.read_tag().is_some_and(|member| {
            self.run.profile.tags & (1 << (member.id - 1)) == 0 && self.run.near(member.x, member.z) < 2.3
        }) {
            self.command(Command::Use);
        }
        // Hold the aisle until the bulkheads open into each station room. Within
        // the room switch back to the same navigation field the pursuers use.
        if (step == Step::Breach && me.z > 203.) || (step == Step::Survivors && (me.z > 76. || complete && me.z < 62.))
        {
            return self.march();
        }
        let (x, z) = if step == Step::Breach && !self.run.profile.boost_pack {
            if self.run.support.flight.is_some() {
                return Held::default();
            }
            if self.run.available_support()[3] {
                let armed = self.run.support.selected == crate::support::BOOST;
                self.command(if armed { Command::Ordnance } else { Command::SelectBoost });
                return Held::default();
            }
            crate::support::RELAY.into()
        } else if step == Step::Breach && self.run.breach_at.is_none() {
            if self.run.near(-16.3, points[0][1]) < 0.6 {
                let turn = clip(angle(-core::f64::consts::FRAC_PI_2 - me.yaw) / (2.2 * crate::tick::DT));
                let tilt = clip((-0.28 - me.pitch) / (1.62 * crate::tick::DT));
                if turn.abs() < 0.01 && tilt.abs() < 0.01 && self.run.can_frag() {
                    self.command(Command::Frag);
                }
                return Held { turn, tilt, ..Held::default() };
            }
            (-16.3, points[0][1])
        } else if complete {
            let exit = match step {
                Step::Breach => 189.,
                Step::Survivors => 61.,
                _ => -101.,
            };
            if outside && self.run.near(0., exit) < 2. {
                self.command(Command::Use);
                return Held::default();
            }
            (0., exit)
        } else {
            let [x, z] = points[index];
            if self.run.near(x, z) < 1.65 {
                if step != Step::Survivors {
                    self.command(Command::Use);
                }
                return Held::default();
            }
            (x, z)
        };
        let (x, z) = if outside {
            (x, z)
        } else {
            crate::foes::navigation::Field::to(&self.run, x, z).waypoint(me.x, me.z).unwrap_or((x, z))
        };
        // A pressure cell may survive the firefight. The route field handles structural walls,
        // so steer tangentially around a live cylinder when the next stride would drive into it.
        if !outside {
            for cell in crate::tables::STORES {
                if !cell.cell || cell.out || self.run.is_used(cell.id) || self.run.near(cell.x, cell.z) > 0.57 {
                    continue;
                }
                let (dx, dz) = (me.x - cell.x, me.z - cell.z);
                if dx * (x - me.x) + dz * (z - me.z) < 0. {
                    return self.drive(me.x + dz, me.z - dx, false);
                }
            }
        }
        let held = self.drive(x, z, true);
        if held.z > 0.0 && me.motion.ledge > 0.0 && me.motion.kind == crate::traversal::Travel::Ground {
            self.command(Command::Jump);
        }
        held
    }

    /// Sweep the nearest attackers, reloading between ambushes. A wall in the gallery can obscure
    /// contacts on the far side. In that case take the threshold first.
    fn hunt(&mut self, step: Step) -> Held {
        if self.run.player.motion.climbing() || self.run.live_frag() {
            return Held::default();
        }
        let me = self.run.player;
        let mut target = None;
        let mut best = f64::INFINITY;
        let guarding = step == Step::Breach && self.run.age < 10.2;
        for foe in self.run.host.iter().filter(|foe| foe.hp > 0.0 && foe.t >= 0.0) {
            // Let a contact clear the lip of the vent or the falling hatch before taking aim.
            if guarding && (foe.t < 0.38 || foe.kind == Kind::Husk) {
                continue;
            }
            let dist = self.run.near(foe.x, foe.z);
            if dist >= best {
                continue;
            }
            if !self.run.outside()
                && (me.x.abs() > 3.0 || foe.x.abs() > 3.0)
                && crate::route::bay(me.z) != crate::route::bay(foe.z)
            {
                continue;
            }
            let height = foe.lift
                + match foe.kind {
                    Kind::Soldier => 1.39 - self.run.crater_depth(foe.x, foe.z),
                    Kind::Husk => 0.99,
                    _ => 0.40,
                };
            if self.run.wall_hit([me.x, me.y, me.z], [foe.x - me.x, height - me.y, foe.z - me.z], 1.).is_some() {
                continue;
            }
            best = dist;
            target = Some((foe.x, foe.z, height));
        }
        if let Some((x, z, height)) = target {
            if step == Step::Siege && self.run.wave == 3 {
                return Held::default();
            }
            return self.aim(x - me.x, z - me.z, height, 0.0);
        }
        if let Some(gun) = self.run.gun
            && self.run.action == Action::Idle
            && self.run.rounds(gun).is_some_and(|n| n < self.run.arms(gun).mag / 2)
        {
            self.command(Command::Reload);
        }
        if guarding { self.guard_hatch() } else { self.travel(step) }
    }

    /// Recover rounds behind the short-lived lattice. Time one jump off the low-wave warning.
    fn defend(&mut self) {
        let boss = &self.run.host[0];
        if let Some(cast) = &boss.volley
            && cast.phase == 3
            && (0.29..0.29 + crate::tick::DT).contains(&(cast.finish - self.run.t))
        {
            self.command(Command::Jump);
        } else if boss.mask == 3
            && crate::foes::braced(boss, self.run.t)
            && self.run.gun.and_then(|gun| self.run.rounds(gun)).is_some_and(|n| n < 34)
        {
            self.command(Command::Reload);
        }
    }

    /// Walk out of a painted lane without losing the target. A low wave is jumped instead.
    fn strafe(&self, held: &mut Held) {
        let boss = &self.run.host[0];
        let me = self.run.player;
        let Some(cast) = &boss.volley else { return };
        if self.run.t >= cast.finish || cast.phase == 3 {
            return;
        }
        let inside = cast
            .tracks
            .iter()
            .any(|[start, end]| crate::foes::area_dist(me.x, me.z, *start, *end) < cast.radius + 0.24);
        if inside {
            held.x = if cast.tracks[0][1].x > 0.0 { -1.0 } else { 1.0 };
        }
    }

    /// The Bulwark: its armour twice, then each shoulder and the opened chest.
    fn duel(&mut self) -> Held {
        // A longer duel lets the brood step into the firing line. Shoot the nests first,
        // and clear any late hatchling before resuming the pressure on the shoulders.
        let run = &self.run;
        let me = run.player;
        if let Some(pod) =
            run.brood.iter().find(|nest| nest.cancelled.is_none() && nest.hatched.is_none() && run.t - nest.born >= 0.2)
        {
            return self.aim(pod.x - me.x, pod.z - me.z, 0.4, 0.0);
        }
        if let Some(add) = run.host.iter().find(|foe| foe.brood_id.is_some() && foe.hp > 0.0 && foe.appearance >= 0.5) {
            return self.aim(add.x - me.x, add.z - me.z, 0.4, 0.0);
        }
        let Some(boss) = self.run.host.iter().find(|foe| foe.kind == Kind::Bulwark) else { return Held::default() };
        let shield_test = self.guarded == 0 || self.guarded == 1 && boss.mask != 0;
        let part = if shield_test {
            2
        } else if boss.mask & 1 == 0 {
            0
        } else if boss.mask & 2 == 0 {
            1
        } else {
            2
        };
        let mut held = self.organ(boss, part);
        held.fire &= !crate::foes::braced(boss, run.t) && run.action != Action::Reload;
        if held.fire {
            self.aimed = Some((part, shield_test));
        }
        held
    }

    /// Aimed at the Bulwark's organ `j` where its sprite shows it now.
    fn organ(&self, boss: &Enemy, j: usize) -> Held {
        let tall = Kind::Bulwark.size();
        let [across, high, _] = bulwark_sites(boss, self.run.t)[j];
        let me = self.run.player;
        self.aim(boss.x - me.x, boss.z - me.z, (high - BULWARK_FOOT) * tall, (across - 0.5) * BULWARK_ASPECT * tall)
    }

    /// The practice's Bulwark, the right shoulder first: the first pod of each pair once it can be shot, and a
    /// hatchling of the second once it has risen, come before it, and the round that would open the chest waits for
    /// an opening long enough for the roar.
    fn practice_duel(&self) -> Held {
        let run = &self.run;
        let me = run.player;
        let ready = |pod: &&Pod| pod.id % 2 == 1 && pod.cancelled.is_none() && pod.hatched.is_none();
        let pod = run.brood.iter().filter(ready).find(|pod| run.t - pod.born >= 0.18);
        if let Some(pod) = pod {
            return self.aim(pod.x - me.x, pod.z - me.z, 0.4, 0.0);
        }
        let risen = run.host.iter().find(|foe| foe.brood_id.is_some() && foe.hp > 0.0 && foe.appearance >= 0.42);
        if let Some(foe) = risen {
            return self.aim(foe.x - me.x, foe.z - me.z, 0.40, 0.0);
        }
        let Some(boss) = run.host.iter().find(|foe| foe.kind == Kind::Bulwark) else { return Held::default() };
        let part = if boss.mask & 2 == 0 {
            1
        } else if boss.mask & 1 == 0 {
            0
        } else {
            2
        };
        let mut held = self.organ(boss, part);
        let opening = !boss.wind && boss.status != Status::Attack && boss.cool - LOCK >= 0.8;
        if crate::foes::braced(boss, run.t) || part == 0 && boss.parts[0] <= 1.5 && !opening {
            held.fire = false;
        }
        held
    }
}

/// The campaign flown, and its fingerprint: the state after each iteration, then the events it said, all folded in.
#[must_use]
pub fn fingerprint() -> u64 {
    let mut pilot = Pilot::new();
    let mut print = Fingerprint::default();
    while pilot.fly() {
        let mut out = Writer::new(&mut print);
        pilot.run.write(&mut out);
        for event in pilot.run.drain() {
            event.write(&mut out);
        }
    }
    print.0
}

#[cfg(test)]
mod tests {
    use super::{Pilot, Step};
    use crate::foes::navigation::Field;
    use crate::passages::{RUNS, section};

    /// A human can walk a narrower gap than the metre-grid pursuers can route through.
    /// Check both directions independently, including the last bend before each entrance.
    #[test]
    fn pursuit_reaches_both_ends_of_every_passage() {
        let mut run = Pilot::new().run;
        run.start(Step::Survivors);
        for path in RUNS {
            let first = path[0];
            let last = path[path.len() - 1];
            for (start, end) in [(first, last), (last, first)] {
                let field = Field::to(&run, end.x, end.z);
                let (mut x, mut z) = (start.x, start.z);
                for _ in 0..512 {
                    if (x, z) == (end.x, end.z) {
                        break;
                    }
                    let Some((tx, tz)) = field.waypoint(x, z) else {
                        panic!("no path from ({x}, {z}) toward {}", end.z);
                    };
                    if let Some((axis, width, _)) = section(tz) {
                        assert!((tx - axis).abs() < width, "path crosses the wall at ({tx}, {tz})");
                    }
                    (x, z) = (tx, tz);
                }
                assert_eq!((x, z), (end.x, end.z));
            }
        }
    }
}
