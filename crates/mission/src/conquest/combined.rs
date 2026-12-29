//! Detachments use the army's actual soldiers, vehicles, ammunition and radio reports. A crew committed
//! to a special weapon cannot fire its usual one as well. A soldier under fire drops his tools.
mod air;
mod engineers;
mod guns;
mod motor;

pub(crate) use self::air::Sortie as SupportFlight;
use self::air::Sortie;
use self::engineers::{Barrier, Job, Obstruction, Smoke};
use self::guns::Detail;
use self::motor::Cargo;
use super::{Conquest, Side, apart};
use crate::json::Writer;
use crate::maths::{hypot, max, min, unit};
use crate::parts::{Enemy, Status};
use crate::run::Run;
use crate::vehicle::{Frame, Vehicle};
use alloc::vec::Vec;

type Point = [f64; 2];
type Position = [f64; 3];

/// No vehicle, crew, soldier or post is copied into this state. Each order names its original owner.
#[derive(Clone, Debug, Default, PartialEq)]
pub(super) struct Combined {
    cargo: [Option<Cargo>; 2],
    convoy_after: [f64; 2],
    convoy_serial: u32,
    pub(super) breakthrough: u32,
    transport_after: [f64; 2],
    flights: [Option<Sortie>; 2],
    air_after: [f64; 2],
    guns: [[Option<Detail>; 4]; 2],
    reload: [[f64; 4]; 2],
    jobs: [Option<Job>; 2],
    /// The job each army's engineer ran out of time for, left out of the next search.
    given_up: [Option<Job>; 2],
    next_job: [f64; 2],
    barriers: Vec<Barrier>,
    smoke: Vec<Smoke>,
    bridge: Option<Obstruction>,
    surveyed: bool,
    reopened: bool,
    scan: f64,
    pub(super) repairs: [u32; 2],
    pub(super) salvage: [u32; 2],
    pub(super) deliveries: [u32; 2],
}

#[derive(Clone, Copy, Debug)]
struct Asset {
    kind: &'static str,
    id: u32,
    side: Side,
    at: Position,
    target: Position,
    yaw: f64,
    hp: f64,
    action: u32,
    eta: f64,
}

impl Asset {
    fn write(self, out: &mut Writer<'_>) {
        out.open("", "{");
        out.text("kind", self.kind);
        out.whole("id", self.id);
        out.text("side", self.side.name());
        for (name, value) in ["x", "y", "z", "tx", "ty", "tz"].into_iter().zip(self.at.into_iter().chain(self.target)) {
            out.number(name, value);
        }
        out.number("yaw", self.yaw);
        out.number("hp", unit(self.hp));
        out.whole("action", self.action);
        out.number("eta", max(0., self.eta));
        out.close("}");
    }
}

fn floor(run: &Run, [x, z]: Point) -> Position {
    [x, run.soil(x, z), z]
}

fn flat([x, _, z]: Position) -> Point {
    [x, z]
}

fn bearing(from: Point, to: Point) -> f64 {
    libm::atan2(to[0] - from[0], from[1] - to[1])
}

fn ready(foe: &Enemy) -> bool {
    foe.hp > 0.
        && foe.t >= 0.
        && foe.hurt <= 0.
        && foe.march.is_some_and(|march| march.patient.is_none())
        && matches!(foe.status, Status::Idle | Status::Walk)
        && foe.rifle.is_some_and(|gun| !gun.blade && !gun.reloading && gun.suppressed <= 0.)
}

impl Conquest {
    pub(super) fn combined_acts(&mut self, run: &mut Run) {
        if !self.theater.enabled {
            return;
        }
        self.combined.smoke.retain(|cloud| cloud.until > self.t);
        if self.won.is_some() || self.outcome.is_some() {
            self.combined.cargo = [None; 2];
            self.combined.jobs = [None; 2];
            self.combined.flights = [None; 2];
            self.combined.guns = [[None; 4]; 2];
            return;
        }
        if run.land.is_none() {
            return;
        }
        self.survey(run);
        self.freight(run);
        for side in Side::BOTH {
            self.field_work(run, side);
            self.air_support(run, side);
        }
        // Both armies get to answer incoming aircraft before either aircraft can strike.
        for side in Side::BOTH {
            self.specialists(run, side);
        }
        for side in Side::BOTH {
            self.strafe(run, side);
        }
    }

    pub(super) fn write_combined(&self, out: &mut Writer<'_>, run: &Run) {
        if !self.theater.enabled {
            return;
        }
        out.open("combined", "{");
        self.write_board(run, out);
        out.open("assets", "[");
        self.write_freight(out, run);
        self.write_field(out, run);
        self.write_flights(out, run);
        self.write_guns(out, run);
        out.close("]");
        out.close("}");
    }

    /// The latest actual contact within reach, rather than a lookup of hidden enemy positions.
    fn last_report(&self, run: &Run, side: Side, from: Point, range: core::ops::Range<f64>) -> Option<Point> {
        self.soldiers(run, side)
            .filter_map(|foe| foe.march?.report)
            .filter(|&(at, seen)| run.t - seen < 3. && range.contains(&apart(from, at)))
            .max_by(|a, b| a.1.total_cmp(&b.1))
            .map(|(at, _)| at)
    }

    /// A hostile burst can interrupt a repair, a weapon warning or an ordinary rifle shot. A wall
    /// between the burst and the soldier protects him even if he is inside the radius.
    fn pin(&mut self, run: &mut Run, side: Side, at: Position, radius: f64, seconds: f64) {
        let Some(land) = run.land.as_deref() else { return };
        let victims = if side == Side::Ours { &mut run.host } else { &mut self.friends };
        for foe in victims {
            if foe.hp > 0.
                && foe.march.is_some()
                && apart(flat(at), [foe.x, foe.z]) <= radius
                && (foe.lift - at[1]).abs() < 3.
                && let Some(gun) = &mut foe.rifle
                && land.sees(&run.damage, at, [foe.x, foe.lift + 1., foe.z])
            {
                gun.suppressed = max(gun.suppressed, seconds);
            }
        }
    }
}

#[cfg(test)]
mod tests;
