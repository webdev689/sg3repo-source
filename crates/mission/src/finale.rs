//! The end of the intro: the relay fight has cut the ring, so the way home is another ring down the road. A Repair
//! Tool comes through, the Panther the relay's crew left is mended, three recruits come down to help, and the player
//! takes its turret while Dorset gives chase. Then the Axis arrives. The systems it runs on are any mission's:
//! `repairs.rs`, `allies.rs`, `vehicle.rs` and `pursuit.rs`.

use crate::maths::min;
use crate::parts::Action;
use crate::pursuit::Pursuit;
use crate::pursuit::raider::Raider;
use crate::repairs::Carried;
use crate::run::Run;
use crate::tables::{Gun, Step};
use crate::vehicle::Frame;
use crate::vehicle::road::Road;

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
const FAST: f64 = 18.5;
const FAILING: f64 = 9.2;

/// Seconds into the repairs: the Repair Tool is through the ring.
const DELIVERED: f64 = 5.4;
/// The shares of the hull at which the recruits come down and Dorset sends more rifles.
const HELP: f64 = 0.3;
const PROBE: f64 = 0.5;
/// How many Panthers come at a time, and the seconds of road between one lot and the next.
const PACKS: [u32; 3] = [1, 2, 3];
const LULL: f64 = 2.6;
/// Seconds a lot is given before the next comes all the same, and the tank before it calls its escorts.
const LATE: f64 = 48.;
/// Seconds into the chase that a gunner who has yet to fire is told to.
const NUDGE: f64 = 21.;
/// How far back a Panther joins the chase: a pair of lamps on the road.
const OUT_OF_SIGHT: f64 = 185.;
/// Seconds of empty road at the start.
const QUIET_ROAD: f64 = 5.;
/// Seconds into the tank’s fight that it is called down, and how far back: ahead, so the Panther passes under it.
const CALLED: f64 = 3.4;
const BACK: f64 = -6.;
/// Seconds of road left once the tank is a wreck.
const COASTS: f64 = 4.6;

/// The film of the Axis, by its own clock: what each person says, and for how long.
const FILM: [(f64, f64, &str, &str); 8] = [
    (1.2, 3.2, "Kovac", "There’s the ring. Everybody out."),
    (6.4, 3.8, "Venn", "I have all four of you. Ring’s charging. Stand by to come home."),
    (11.8, 3.4, "Adair", "First drop, and we all walk away from it."),
    (17.0, 3.0, "Venn", "Wait. Something is over you. It’s not Dorset."),
    (21.4, 2.6, "Moss", "What is that?"),
    (28.6, 2.2, "Kovac", "Get to the ring. Run!"),
    (43.4, 3.6, "Venn", "Search Four, come in. Kovac. Adair. Moss."),
    (47.6, 3.4, "Venn", "I only have one signal."),
];

impl Run {
    /// The Panther stands in the yard from the moment the player surfaces.
    pub(crate) fn leave_panther(&mut self) {
        if !self.vehicles.is_empty() {
            return;
        }
        let id = self.field(Frame::Panther, None, [PANTHER[0], 0., PANTHER[1]], NOSE);
        if let Some(car) = self.car(id) {
            car.hp = car.frame.hull() * LEFT;
            car.running = false;
            (car.turret.yaw, car.turret.pitch) = (NOSE + 0.9, -0.2);
        }
    }

    /// What entering one of these steps sets up. `wave` counts the beats inside each.
    pub(crate) fn enter_finale(&mut self, next: Step) {
        if matches!(next, Step::Repair | Step::Chase | Step::Tank | Step::Axis) {
            self.wave = 0;
        }
        match next {
            Step::Repair => {
                self.leave_panther();
                self.sound("clear");
                self.player.hp = 100.;
                self.frags = 2;
                self.venn("The ring’s coils are cut. It can bring things down, not send you home.", 5.2);
            }
            Step::Chase => {
                self.take_the_road(FAST);
                self.player.hp = 100.;
                self.com("Second ring’s ten klicks out. Get on that gun.".into(), 4.4, "Kovac");
            }
            Step::Tank => {
                if self.pursuit.is_none() {
                    self.take_the_road(FAST);
                }
                let ride = self.pursuit.as_mut().map(|chase| {
                    chase.pace = FAILING;
                    chase.ride
                });
                self.player.hp = 100.;
                if let Some(car) = ride.and_then(|id| self.car(id)) {
                    car.hp = car.frame.hull();
                }
                self.sound("engineFails");
                self.com("Patch blew! We’re losing power!".into(), 3.2, "Adair");
            }
            Step::Axis => {
                if self.pursuit.is_none() {
                    self.take_the_road(FAILING);
                }
                self.note = None;
            }
            _ => {}
        }
    }

    /// Everyone is aboard and the Panther is out on the road, its gunner looking back.
    fn take_the_road(&mut self, pace: f64) {
        self.host.clear();
        self.vehicles.clear();
        self.allies.clear();
        self.tool = None;
        self.frag = None;
        self.patch = None;
        self.support.supplies = None;
        let (x, y, yaw) = (ROAD.x(SETS_OFF), ROAD.y(SETS_OFF), ROAD.yaw(SETS_OFF));
        let ride = self.field(Frame::Panther, None, [x, y, SETS_OFF], yaw);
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
            self.venn("Repair Tool, through the ring. Pick it up.", 4.);
        }
        if self.wave == 1 && self.near(TOOL[0], TOOL[1]) < 1.2 {
            self.pick_up_tool();
        }
        let Some(car) = self.vehicles.first().copied() else { return };
        let share = car.hp / car.frame.hull();
        if self.wave == 2 && share >= HELP {
            self.wave = 3;
            self.send_allies(RING, &RECRUITS);
            self.sound("deploy");
            self.venn("Three recruits, coming through to you. It’s their first drop. Bring them home.", 4.8);
        }
        if self.wave == 3 && share >= PROBE {
            self.wave = 4;
            self.probe();
            self.sound("alarm");
            self.com("Rifles, north fence! Keep working. We’ve got you.".into(), 3.8, "Moss");
        }
        if self.wave < 5 && share >= 1. {
            self.wave = 5;
            if let Some(car) = self.vehicles.first_mut() {
                car.running = true;
            }
            self.enemy_sound("engineStart", car.x, car.z);
            if !self.fence_clear() {
                self.com("She’s running! Clear that fence and we’re gone.".into(), 3.8, "Kovac");
            }
        }
        // The crew fight on until nobody is left to shoot at whoever climbs in.
        if self.wave == 5 && self.fence_clear() {
            self.wave = 6;
            self.board_allies(car.id);
            self.com("Everybody in! I’ll drive, you shoot.".into(), 4., "Kovac");
        }
    }

    fn fence_clear(&self) -> bool {
        self.host.iter().all(|foe| foe.hp <= 0.)
    }

    fn pick_up_tool(&mut self) {
        self.wave = 2;
        self.tool = Some(Carried::new(1));
        self.sound("supply");
        self.venn("The relay crew left a Panther by the east fence. Get it running.", 5.);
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
            self.enter(Step::Chase);
            return true;
        }
        false
    }

    fn chase_beats(&mut self, t: f64, at: impl Fn(f64) -> bool) {
        let (now, clear, sent) = (self.t, self.road_clear(), self.wave as usize);
        let Some(chase) = &mut self.pursuit else { return };
        if clear {
            chase.due = min(chase.due, now + LULL);
        } else if sent == PACKS.len() {
            // The road is quiet for a moment after the last of them, however long they took.
            chase.due = now + LULL;
        }
        if now >= chase.due && t > QUIET_ROAD {
            if let Some(&count) = PACKS.get(sent) {
                self.wave += 1;
                chase.due = now + LATE;
                for i in 0..count {
                    let lane = [-3.4, 3.4, 0.4][i as usize];
                    self.join_chase(Frame::Panther, Some(Gun::Dorset), OUT_OF_SIGHT + 17. * f64::from(i), lane);
                }
                let (who, line) = [
                    ("Moss", "Panther behind us! Dorset colors!"),
                    ("Moss", "Two more. Shoot low, at the wheels."),
                    ("Adair", "Three this time. I’ll keep patching. Keep them off our sides."),
                ][sent];
                self.com(line.into(), 3.6, who);
                self.sound("alarm");
            } else if clear {
                self.enter(Step::Tank);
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
            self.com("Drop frame, right behind us. That’s a Meerkat.".into(), 2.8, "Moss");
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
        let share = tank.hp / tank.frame.hull();
        if self.wave == 0 && (share <= 0.66 || self.age > LATE) && tank.alive() {
            self.wave = 1;
            for lane in [-4.5, 4.5] {
                self.join_chase(Frame::Panther, Some(Gun::Dorset), OUT_OF_SIGHT, lane);
            }
            self.com("It called two Panthers in!".into(), 3., "Moss");
        }
        if self.wave == 1 && share <= 0.33 && tank.alive() {
            self.wave = 2;
            self.com("It’s closing! Finish it!".into(), 2.6, "Kovac");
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
            self.com("It’s down! Ring in sight!".into(), 3.4, "Moss");
        }
        if self.wave == 3 && self.pursuit.as_ref().is_some_and(|chase| self.t >= chase.due) {
            self.enter(Step::Axis);
        }
    }

    /// The film's lines, each as its clock comes round.
    pub(crate) fn axis_lines(&mut self, t: f64, prev: f64) {
        for (when, long, who, line) in FILM {
            if prev < when && t >= when {
                self.com(line.into(), long, who);
            }
        }
    }
}

#[cfg(test)]
#[path = "finale_tests.rs"]
mod tests;
