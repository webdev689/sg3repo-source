//! The end of the intro: the relay fight has cut the ring, so the way home is another ring down the road. A Repair
//! Tool comes through, the Panther the relay's crew left is mended, three recruits come down to help, and the player
//! takes its turret while Dorset gives chase. Then the Axis arrives. The systems it runs on are any mission's:
//! `repairs.rs`, `allies.rs`, `vehicle.rs` and `pursuit.rs`.

use crate::maths::{ease, max};
use crate::parts::Action;
use crate::pursuit::Pursuit;
use crate::pursuit::raider::Raider;
use crate::repairs::Carried;
use crate::run::Run;
use crate::tables::{Gun, Step};
use crate::vehicle::Frame;
use crate::vehicle::road::Road;
use crate::vehicle::road::{distance, feeder};

/// The ring in the middle of the yard.
const RING: [f64; 2] = [0., -101.];
/// Where the Repair Tool lands: on the ring's far side, in view of a player who already stands on it.
pub(crate) const TOOL: [f64; 2] = [0., -102.7];
/// Where the relay's crew left their Panther, and the way it faces.
const PANTHER: [f64; 2] = [39.2, -103.6];
const NOSE: f64 = 0.24;
/// What the fight left of its hull.
const LEFT: f64 = 0.12;
/// The recruits, and the post each takes while the player works: the driver, the one who mends, and the lookout.
const RECRUITS: [(&str, [f64; 2]); 3] = [("Kovac", [36.2, -108.4]), ("Adair", [35.4, -99.2]), ("Moss", [31.6, -104.6])];

/// The road to the second ring. It starts well away from the yard's own ground.
pub(crate) const ROAD: Road = Road {
    bends: [[46., 190., 0.4], [17., 74., 2.1], [5.5, 37., 4.6]],
    hills: [[9., 210., 1.2], [3.2, 88., 0.3], [0.7, 31., 2.2]],
    base: 80.,
    half: 7.,
};
pub(crate) const SETS_OFF: f64 = -1400.;
/// Metres a second the Panther makes, and what it makes once the patch gives out.
pub(crate) const FAST: f64 = 18.5;
const FAILING: f64 = 9.2;

/// Seconds into the repairs: the Repair Tool is through the ring.
const DELIVERED: f64 = 5.4;
/// The shares of the hull at which the recruits come down and Dorset sends more rifles.
const HELP: f64 = 0.3;
const PROBE: f64 = 0.5;
/// Number of Panthers in each pack, keyed to the junctions below.
const PACKS: [u32; 8] = [1, 2, 1, 2, 2, 1, 2, 2];
/// The flanking car joins from a feeder road just behind the crew. The other car has to close.
const CONTACTS: [(f64, f64, &str); 8] = [
    (168., 0., "Panther on our tail! Dorset!"),
    (340., 22., "Right side! Hit the wheels!"),
    (580., -22., "Another one coming down the left!"),
    (896., 0., "Still with us. Two sets of lights!"),
    (1150., 22., "They're crossing the wash on our right!"),
    (1535., 0., "Single Panther, through the spray!"),
    (1742., -22., "Left bank! He's going to ram us!"),
    (2100., 22., "Two more at the junction!"),
];
/// Callouts keyed to a place survive both a slow fight and a clean run.
const ROAD_CALLS: &[(f64, &str, &str)] = &[
    (111., "Moss", "Orange X on those tanks. Wait till he's close."),
    (438., "Kovac", "Put a burst into that cracked support once we're under."),
    (553., "Adair", "Hold her steady. I've got a leak back here."),
    (676., "Kovac", "Road's gone! I'm taking us down!"),
    (815., "Kovac", "Brace! There's a drop!"),
    (983., "Adair", "Water's up to my boots. Keep moving!"),
    (1290., "Adair", "Give me a few seconds clear. I'll patch the hull."),
    (1430., "Kovac", "Mind the wall. I'm cutting inside."),
    (1600., "Moss", "Hold on!"),
    (1940., "Adair", "That's the last clamp. Don't ask me for another."),
    (2035., "Kovac", "I see the road. Going back up."),
];
const RIDGE: f64 = 2300.;
const LULL: f64 = 2.6;
/// Seconds a lot is given before the next comes all the same, and the tank before it calls its escorts.
const LATE: f64 = 48.;
/// Seconds into the chase that a gunner who has yet to fire is told to.
const NUDGE: f64 = 21.;
/// Give the first set of lamps room to close without skipping the approach.
const FIRST_PAIR: f64 = 58.;
const FLANK: f64 = 40.;
const ESCORTS: f64 = 78.;
/// Keep the crew’s opening exchange clear, even at high speed.
const QUIET_ROAD: f64 = 5.;
/// Seconds into the tank’s fight that it is called down, and how far back: ahead, so the Panther passes under it.
const CALLED: f64 = 3.4;
const BACK: f64 = -49.;
/// Seconds of road left once the tank is a wreck.
const COASTS: f64 = 4.6;

/// Seconds into the drive out of the yard that the Panther is on the road: its film leaves the yard behind its dust.
const ON_THE_ROAD: f64 = 7.6;

/// What a film's people say: when by its own clock, for how long, who and what.
type Lines = [(f64, f64, &'static str, &'static str)];
/// The drive out of the yard.
const DRIVE: &Lines = &[
    (0.9, 2.7, "Kovac", "Everyone in? Hold on to something."),
    (4.1, 1.7, "Moss", "Gate’s the other way!"),
    (5.9, 1.7, "Kovac", "Not using the gate."),
];
/// The Axis.
const AXIS: &Lines = &[
    (1.2, 3.2, "Kovac", "Alright, everyone out."),
    (6.4, 3.8, "Venn", "You’re all clear. Let’s get you boys home."),
    (11.8, 3.4, "Adair", "I can feel my hands again. We made it."),
    (17.0, 3.0, "Venn", "Abnormal readings. Stand by."),
    (21.4, 2.6, "Moss", "Kovac. Look up."),
    (28.6, 2.2, "Kovac", "RUN!"),
    (38.4, 3.6, "Venn", "*radio static*"),
    (50.2, 3.4, "Venn", "*radio static*"),
];

impl Run {
    /// How long the patch has been slipping since Adair called the engine failure.
    pub(crate) fn failing_engine_age(&self) -> Option<f64> {
        (self.step == Step::Tank).then_some(self.age)
    }

    /// The Panther stands in the yard from the moment the player surfaces.
    pub(crate) fn leave_panther(&mut self) {
        if !self.vehicles.is_empty() {
            return;
        }
        let id = self.field(Frame::Panther, None, [PANTHER[0], 0., PANTHER[1]], NOSE);
        if let Some(car) = self.car(id) {
            car.hp = car.full * LEFT;
            car.running = false;
            (car.turret.yaw, car.turret.pitch) = (NOSE + 0.9, -0.2);
        }
    }

    /// What entering one of these steps sets up. `wave` counts the beats inside each.
    pub(crate) fn enter_finale(&mut self, next: Step) {
        if matches!(next, Step::Repair | Step::Depart | Step::Chase | Step::Tank | Step::Axis) {
            self.wave = 0;
        }
        match next {
            Step::Repair => {
                self.leave_panther();
                self.sound("clear");
                self.player.hp = self.soldier.max_hp();
                self.frags = 2;
                self.venn("Damnit, transmat is only going one way.", 5.2);
            }
            Step::Depart => {
                // Nothing in the yard counts any more: a player who leaves now comes back on the road.
                self.checkpoint(Step::Chase);
                self.patch = None;
                self.put_by();
                self.note = None;
                self.action = Action::Idle;
            }
            Step::Chase => {
                self.take_the_road(FAST, 0.);
                self.player.hp = self.soldier.max_hp();
                self.com("Next ring's across the flats. Watch our six.".into(), 4.4, "Kovac");
            }
            Step::Tank => {
                if self.pursuit.is_none() {
                    self.take_the_road(15.2, RIDGE);
                }
                let ride = self.pursuit.as_ref().map(|chase| chase.ride);
                self.player.hp = self.soldier.max_hp();
                if let Some(car) = ride.and_then(|id| self.car(id)) {
                    car.hp = car.full;
                }
                self.sound("engineFails");
                self.com("Patch is slipping. I can't hold full power!".into(), 3.2, "Adair");
            }
            Step::Axis => {
                if self.pursuit.is_none() {
                    self.take_the_road(FAILING, 2920.);
                }
                self.note = None;
            }
            _ => {}
        }
    }

    /// Everyone is aboard and the Panther is out on the road, its gunner looking back.
    fn take_the_road(&mut self, pace: f64, offset: f64) {
        self.host.clear();
        self.vehicles.clear();
        self.allies.clear();
        self.tool = None;
        self.frag = None;
        self.patch = None;
        self.support.supplies = None;
        let start = SETS_OFF - offset;
        let (x, y, yaw) = (ROAD.x(start), ROAD.y(start), ROAD.yaw(start));
        let ride = self.field(Frame::Panther, None, [x, y, start], yaw);
        if let Some(car) = self.car(ride) {
            car.motion.speed = pace;
            car.turret.yaw = crate::maths::angle(yaw + core::f64::consts::PI);
        }
        self.pursuit = Some(alloc::boxed::Box::new(Pursuit::new(ROAD, ride, pace)));
        self.player.yaw = crate::maths::angle(yaw + core::f64::consts::PI);
        self.player.pitch = -0.06;
        self.action = Action::Idle;
        self.ride(&crate::Held::default(), crate::tick::DT);
    }

    /// The end of a tick in one of these steps, `t` seconds into it and `prev` the tick before.
    pub(crate) fn finale_end(&mut self, step: Step, t: f64, prev: f64) {
        let at = |when: f64| prev < when && t >= when;
        match step {
            Step::Repair => self.repair_beats(at),
            Step::Chase => self.chase_beats(t, at),
            Step::Tank => self.tank_beats(at),
            _ => {}
        }
    }

    fn repair_beats(&mut self, at: impl Fn(f64) -> bool) {
        if at(DELIVERED) {
            self.wave = 1;
            self.sound("deploy");
            self.venn("Sent you a repair tool. Use it to repair our Panther.", 4.);
        }
        if self.wave == 1 && self.near(TOOL[0], TOOL[1]) < 1.2 {
            self.pick_up_tool();
        }
        let Some(car) = self.vehicles.first().copied() else { return };
        let share = car.hp / car.full;
        if self.wave == 2 && share >= HELP {
            self.wave = 3;
            self.send_allies(RING, &RECRUITS);
            self.sound("deploy");
            self.venn("Sending three of our men down. They got your back.", 4.8);
        }
        if self.wave == 3 && share >= PROBE {
            self.wave = 4;
            self.probe();
            self.sound("alarm");
            self.com("Dorset on the north fence! Get this thing running.".into(), 3.8, "Moss");
        }
        if self.wave < 5 && share >= 1. {
            self.wave = 5;
            if let Some(car) = self.vehicles.first_mut() {
                car.running = true;
            }
            self.enemy_sound("engineStart", car.x, car.z);
            if !self.fence_clear() {
                self.com("No time for chat. Clear the way and let’s hit it.".into(), 3.8, "Kovac");
            }
        }
        // The crew fight on until nobody is left to shoot at whoever climbs in.
        if self.wave == 5 && self.fence_clear() {
            self.wave = 6;
            self.board_allies(car.id);
            self.com("I got the driver’s seat. Rookie, take the turret.".into(), 4., "Kovac");
        }
    }

    fn fence_clear(&self) -> bool {
        self.host.iter().all(|foe| foe.hp <= 0.)
    }

    fn pick_up_tool(&mut self) {
        self.wave = 2;
        self.tool = Some(Carried::new(1));
        self.sound("supply");
        self.venn("Shouldn’t be hard. The tool always comes in handy in the field.", 5.);
    }

    /// A press of Use in the yard: the tool off the ring, or into the Panther once it runs. True when it did either.
    pub(crate) fn use_in_yard(&mut self) -> bool {
        if self.wave == 1 && self.near(TOOL[0], TOOL[1]) < 3.45 {
            self.pick_up_tool();
            return true;
        }
        let me = self.player;
        let runs = self.vehicles.first().is_some_and(|car| car.running && car.gap(me.x, me.z) < crate::repairs::REACH);
        // Whatever the player has called down lands first.
        let called = self.action == Action::Throw || self.thrown.is_some() || self.support.flight.is_some();
        if self.wave == 6 && runs && !called && self.allies.iter().all(|ally| ally.aboard) {
            self.sound("board");
            self.enter(Step::Depart);
            return true;
        }
        false
    }

    fn chase_beats(&mut self, t: f64, at: impl Fn(f64) -> bool) {
        let (now, clear, sent) = (self.t, self.road_clear(), self.wave as usize);
        let Some(chase) = &mut self.pursuit else {
            return;
        };
        let metres = distance(self.vehicles[0].z);
        if sent == PACKS.len() {
            if !clear {
                chase.due = now + LULL;
            }
            if clear && now >= chase.due && metres >= RIDGE {
                self.enter(Step::Tank);
                return;
            }
        } else if t > QUIET_ROAD && metres >= CONTACTS[sent].0 {
            // One more wave can catch a struggling gunner. Do not build an unbounded convoy.
            let cars = self.vehicles.iter().filter(|car| car.id != chase.ride && car.alive()).count();
            if cars <= 1 || (cars < 3 && now >= chase.due) {
                let (_, spur, line) = CONTACTS[sent];
                self.wave += 1;
                chase.due = now + LATE;
                let joining = spur != 0. && feeder(self.vehicles[0].z + FLANK, spur).is_some();
                let line = if spur == 0. || joining {
                    line
                } else if PACKS[sent] == 1 {
                    "Another Panther behind us!"
                } else {
                    "Two more coming up behind us!"
                };
                let mut back = if sent == 0 { FIRST_PAIR } else { 65. };
                for i in 0..PACKS[sent] {
                    let flank = spur != 0. && i == 0;
                    let lane = if flank {
                        spur
                    } else if (spur == 0. && i == 0) || spur > 0. {
                        -3.4
                    } else {
                        3.4
                    };
                    self.join_chase(Frame::Panther, Some(Gun::Dorset), if flank { FLANK } else { back }, lane);
                    if !flank {
                        back += 18.;
                    }
                }
                self.com(line.into(), 2.7, "Moss");
                if sent == 0 {
                    self.sound("alarm");
                }
            }
        }
        if let Some(chase) = self.pursuit.as_mut()
            && let Some(&(at_d, who, line)) = ROAD_CALLS.get(chase.next_call)
            && metres >= at_d
        {
            chase.next_call += 1;
            if at_d == 676. {
                self.sound("shellBurst");
                self.shake = max(self.shake, 0.32);
            }
            if self.note.as_ref().is_none_or(|note| note.end <= now) || at_d == 676. {
                self.com(line.into(), 2.8, who);
            }
        }
        if at(NUDGE) && !clear && self.vehicles.first().is_some_and(|car| car.turret.fired.is_none()) {
            self.com("That gun is yours. Shoot!".into(), 2.8, "Kovac");
        }
    }

    fn tank_beats(&mut self, at: impl Fn(f64) -> bool) {
        if at(CALLED) {
            if let Some(mut chase) = self.pursuit.take() {
                self.call_down(&mut chase, Frame::Meerkat, Some(Gun::Dorset), BACK);
                self.pursuit = Some(chase);
            }
            let shelf = self
                .pursuit
                .as_ref()
                .and_then(|chase| chase.fall.map(|fall| (fall.x - chase.road.x(fall.z)).abs() > chase.road.half))
                .unwrap_or(false);
            let line = if shelf { "Meerkat on the high road! Right side!" } else { "Meerkat dropping behind us!" };
            self.com(line.into(), 2.8, "Moss");
        }
        // It lays its first shot as this is said, and the lookout calls the moment its breech first opens.
        if at(6.4) {
            self.venn("Wait for it to fire. Its breech opens to load. Hit it then.", 5.4);
        }
        let mut chasing = self.pursuit.iter_mut().flat_map(|chase| &mut chase.raiders);
        if chasing.any(Raider::first_opening) {
            self.com("Breech open! Hit it now!".into(), 2.6, "Moss");
        }
        let Some(tank) = self.tank().copied() else { return };
        let share = tank.hp / tank.full;
        if let Some(chase) = &mut self.pursuit {
            let signal = 0.34 * ease((self.age - 8.) / 24.) + 0.53 * ease((0.61 - share) / 0.5);
            chase.omen = max(chase.omen, signal);
        }
        if self.wave == 0 && (share <= 0.66 || self.age > LATE) && tank.alive() {
            self.wave = 1;
            for lane in [-4.5, 4.5] {
                self.join_chase(Frame::Panther, Some(Gun::Dorset), ESCORTS, lane);
            }
            self.com("Two escorts! Watch both sides!".into(), 3., "Moss");
        }
        if self.wave == 1 && share <= 0.33 && tank.alive() {
            self.wave = 2;
            self.com("He's closing! Finish it!".into(), 2.6, "Kovac");
        }
        if !tank.alive() && self.wave < 3 {
            self.wave = 3;
            // Its escorts go up with it.
            if let Some(mut chase) = self.pursuit.take() {
                chase.due = self.t + COASTS;
                Self::shells_stray(&mut chase);
                let left: alloc::vec::Vec<u32> = chase.raiders.iter().map(|raider| raider.id).collect();
                for id in left {
                    if self.vehicle(id).is_some_and(crate::vehicle::Vehicle::alive) {
                        self.wreck(&mut chase, id);
                    }
                }
                self.pursuit = Some(chase);
            }
            self.com("Dorset went quiet. Look at the sky.".into(), 3.4, "Moss");
        }
        if self.wave == 3
            && let Some(chase) = &mut self.pursuit
        {
            chase.omen = max(chase.omen, ease(1. - (chase.due - self.t) / COASTS));
            if self.t >= chase.due {
                self.enter(Step::Axis);
            }
        }
    }

    /// The finale's films, each beat as its clock comes round.
    pub(crate) fn film_beats(&mut self, step: Step, t: f64, prev: f64) {
        let lines = match step {
            Step::Depart => DRIVE,
            Step::Axis => AXIS,
            _ => return,
        };
        for &(when, long, who, line) in lines {
            if prev < when && t >= when {
                self.com(line.into(), long, who);
            }
        }
        if step == Step::Depart && prev < ON_THE_ROAD && t >= ON_THE_ROAD {
            self.take_the_road(FAST, 0.);
        }
    }
}

#[cfg(test)]
#[path = "finale_tests.rs"]
mod tests;
