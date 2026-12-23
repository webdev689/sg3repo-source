//! The two power buses, the lost team's paired recorders and the two ground relays.
//! Each pair works in either order. Every approach releases a patrol only once, even if
//! the player backs off or leaves an unfinished download to fight.

use crate::json::Writer;
use crate::maths::{max, min};
use crate::rank::Rank;
use crate::run::Run;
use crate::tables::{Fallen, Kind, LOST_TEAM, Step};

/// The walkable openings in the search gallery. The arcs at each end sit beyond the usable floor.
pub(crate) fn bay(z: f64) -> Option<(f64, f64)> {
    [(190.0, 203.0), (63.0, 76.0)].into_iter().find(|&(lo, hi)| (lo..=hi).contains(&z))
}

const RECORDER_SECONDS: f64 = 5.0;
const fn radius(step: Step) -> f64 {
    match step {
        Step::Survivors => 3.5,
        Step::Pad => 3.15,
        _ => 2.8,
    }
}

/// Objective state for the active checkpoint, independent of collected dog tags and optional supplies.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Route {
    pub linked: [bool; 2],
    pub alerted: [bool; 2],
    pub held: [f64; 2],
}

impl Route {
    #[must_use]
    pub fn complete(&self) -> bool {
        self.linked == [true; 2]
    }

    /// [x, z] for the two stations on the player's current assignment.
    #[must_use]
    pub fn sites(self, step: Step) -> Option<[[f64; 2]; 2]> {
        match step {
            Step::Breach => Some([[-26.0, 196.0], [26.0, 196.0]]),
            // The east recorder rides a powered evacuation rail. Its position is a
            // function of transfer progress, shared by the marker, the ring and the pilot.
            Step::Survivors => Some([[-26.0, 70.0], [24.7, 74.0 - 8.0 * self.held[1] / RECORDER_SECONDS]]),
            Step::Pad => Some([[-36.0, -114.0], [34.0, -129.0]]),
            _ => None,
        }
    }

    pub(crate) fn write(self, step: Step, out: &mut Writer<'_>) {
        out.open("sites", "[");
        if let Some(sites) = self.sites(step) {
            for (i, [x, z]) in sites.into_iter().enumerate() {
                out.open("", "{");
                out.number("x", x);
                out.number("z", z);
                out.number("radius", radius(step));
                out.flag("linked", self.linked[i]);
                out.flag("alerted", self.alerted[i]);
                out.number("progress", if self.linked[i] { 1.0 } else { self.held[i] / RECORDER_SECONDS });
                out.close("}");
            }
        }
        out.close("]");
    }
}

impl Run {
    /// The first press at a body collects its tag. A second, deliberate press
    /// down the hall can play the copy. Keep in sync with client mission/records.ts.
    #[must_use]
    pub fn read_tag(&self) -> Option<&'static Fallen> {
        if !matches!(self.step, Step::Survivors | Step::Vault | Step::Breach) {
            return None;
        }
        let recovered = |member: &Fallen| self.profile.tags & (1 << (member.id - 1)) != 0;
        if let Some(here) = LOST_TEAM.iter().find(|member| self.near(member.x, member.z) < 5.0) {
            return (!recovered(here) && self.near(here.x, here.z) < 2.72).then_some(here);
        }
        LOST_TEAM.iter().find(|member| recovered(member) && self.near(member.x, member.z) < 12.0)
    }

    pub(crate) fn route_clear(&self) -> bool {
        self.route.complete() && !self.host.iter().any(|enemy| enemy.hp > 0.0)
    }

    /// Every site is usable on foot. The recorder uses a proximity transfer so both hands stay free.
    pub(crate) fn use_station(&mut self) -> bool {
        if !matches!(self.step, Step::Pad | Step::Breach) {
            return false;
        }
        let Some(points) = self.route.sites(self.step) else { return false };
        for (i, [x, z]) in points.into_iter().enumerate() {
            if self.near(x, z) < radius(self.step) {
                if !self.route.linked[i] {
                    self.alert_station(i, x, z);
                    self.link(i);
                }
                return true;
            }
        }
        false
    }

    fn link(&mut self, i: usize) {
        self.route.linked[i] = true;
        if self.step == Step::Breach && self.turbine_at.is_none() {
            self.turbine_at = Some(self.t);
            self.sound("gate");
        }
        self.sound("lock");
        if self.route.complete() {
            self.sound("gate");
        }
    }

    /// A vent group in the wreck, or a pincer from outside the clearing on Raum. All approach from
    /// beyond the station's capture disc. Leaving the disc to resupply never duplicates a patrol.
    fn alert_station(&mut self, i: usize, x: f64, z: f64) {
        if self.route.alerted[i] {
            return;
        }
        self.route.alerted[i] = true;
        let side = if x < 0.0 { -1.0 } else { 1.0 };
        if self.step == Step::Pad {
            self.relay_guard(side);
        } else {
            // The vents remain in the walls even when the recorder has moved.
            let z = if self.step == Step::Survivors { 70. } else { z };
            self.enemy_sound("skitter", side * 27.8, z + 4.8);
            self.spawn(Kind::Skitter, side * 27.8, z + 4.8, 0.1);
            self.spawn(Kind::Husk, side * 27.5, z - 4.9, 0.95);
            self.spawn(Kind::Skitter, side * 12.9, z + 4.1, 1.8);
            self.spawn(Kind::Skitter, side * 8.8, z - 3.7, 2.3);
            let late = self.route.alerted == [true; 2];
            if self.step == Step::Survivors {
                self.spawn(Kind::Skitter, side * 15.2, z + 3.9, 3.4);
                // Each of the archive's two recorders brings a Flicker. The second is a lone Miniboss.
                self.hatch_flicker(if late { Rank::Miniboss } else { Rank::Major }, side * 12.9, z + 4.1, 9.);
                if !late {
                    self.spawn(Kind::Husk, side * 18.5, z - 4.5, 2.9);
                    self.hatch(Kind::Husk, Rank::Lesser, side * 27.5, z - 4.9, 6.3);
                }
            } else if late {
                self.hatch(Kind::Husk, Rank::Major, side * 18.5, z - 4.5, 3.6);
            }
            // The rest of the nest follows through the same vents, two by two.
            for (across, along, delay) in [(27.8, 4.8, 4.2), (12.9, 4.1, 4.9), (27.8, 4.8, 7.4), (8.8, -3.7, 8.1)] {
                self.hatch(Kind::Skitter, Rank::Lesser, side * across, z + along, delay);
            }
        }
    }

    pub(crate) fn patrol(&mut self, dt: f64) {
        self.resupply_breach();
        let Some(points) = self.route.sites(self.step) else { return };
        for (i, [x, z]) in points.into_iter().enumerate() {
            if self.route.linked[i] {
                continue;
            }
            let distance = self.near(x, z);
            if distance < if self.step == Step::Pad { 13.0 } else { 8.5 } {
                self.alert_station(i, x, z);
            }
            if self.step == Step::Survivors {
                if distance < radius(self.step) {
                    self.route.held[i] = min(self.route.held[i] + dt, RECORDER_SECONDS);
                    if self.route.held[i] >= RECORDER_SECONDS {
                        self.link(i);
                    }
                } else if i == 0 {
                    // Fixed uplink loses sync. The east carrier brakes in place until caught.
                    self.route.held[i] = max(0.0, self.route.held[i] - dt * 0.45);
                }
            }
        }
    }

    /// Guards already in the room at the first crossing, separate from station patrols.
    pub(crate) fn sentries(&mut self) {
        use Kind::{Husk, Skitter};
        let patrol: &[(Kind, f64, f64, f64)] = match self.step {
            Step::Breach => return self.prime_contact(),
            Step::Survivors => &[
                (Husk, 0.25, 72.0, 0.0),
                (Skitter, -1.7, 69.0, 0.3),
                (Husk, 1.7, 64.0, 1.2),
                (Skitter, -0.9, 62.0, 2.2),
                (Skitter, 8.2, 66.3, 1.3),
                (Skitter, -9.1, 72.0, 1.9),
                (Husk, -11.5, 65.9, 2.0),
                (Husk, 12.5, 74.3, 2.4),
                (Skitter, -17.7, 66.1, 4.3),
                (Skitter, 13.8, 64.6, 4.1),
            ],
            Step::Pad => return self.perimeter(),
            _ => return,
        };
        for &(kind, x, z, delay) in patrol {
            self.spawn(kind, x, z, delay);
        }
        // Lessers pour in behind them, by the way each of the first six came.
        for &(_, x, z, delay) in &patrol[4..] {
            self.hatch(Skitter, Rank::Lesser, x, z, delay + 2.6);
        }
    }

    /// Where a Dorset section falls back to: the relay it was alerted at, until that relay is linked, else the
    /// lock.
    pub(crate) fn rally(&self) -> (f64, f64) {
        if self.step == Step::Pad && !self.route.complete() {
            if self.route.alerted[0] && !self.route.linked[0] {
                return (-36., -114.);
            }
            if self.route.alerted[1] && !self.route.linked[1] {
                return (34., -129.);
            }
        }
        (0., -101.)
    }
}
