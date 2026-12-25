//! The scripted pilot from the cut ring to the end of the road: the tool, the Panther and its turret.
use super::{Pilot, clip};
use crate::events::{Command, Held};
use crate::maths::{angle, hypot};
use crate::pursuit::raider::Duty;
use crate::tables::Step;

/// Where the pilot stands to mend, on the ring's side of the Panther.
const BENCH: (f64, f64) = (37.1, -103.4);

impl Pilot {
    pub(super) fn finish(&mut self, step: Step) -> Held {
        if self.run.pursuit.is_some() {
            return self.gun_down();
        }
        if self.run.tool.is_none() {
            let [x, z] = crate::finale::TOOL;
            return if self.run.near(x, z) < 1. { Held::default() } else { self.drive(x, z, true) };
        }
        let close = |foe: &crate::parts::Enemy| foe.hp > 0. && foe.t >= 0. && self.run.near(foe.x, foe.z) < 26.;
        let up = self.run.tool_up();
        if self.run.host.iter().any(close) {
            if up {
                self.command(Command::Utility);
            }
            let held = self.hunt(step);
            if held != Held::default() {
                return held;
            }
        }
        if self.run.near(BENCH.0, BENCH.1) > 0.7 {
            return self.drive(BENCH.0, BENCH.1, true);
        }
        if self.run.vehicles[0].running {
            self.command(Command::Use);
        } else if !up {
            self.command(Command::Utility);
        }
        Held { fire: up, ..Held::default() }
    }

    /// Lead the nearest chaser with the crosshair, low, and let the gun cool before it locks. On a tank, wait for
    /// its warning or its open breech.
    fn gun_down(&self) -> Held {
        let run = &self.run;
        let Some(chase) = &run.pursuit else { return Held::default() };
        let me = run.player;
        let live = chase.raiders.iter().filter_map(|raider| {
            let car = run.vehicle(raider.id).filter(|car| car.alive() && car.running)?;
            let tank = car.frame == crate::vehicle::Frame::Meerkat;
            let shut = tank && !matches!(raider.duty, Duty::Warn | Duty::Open);
            let later = if tank { 30. } else { 0. } + if shut { 400. } else { 0. };
            Some((run.near(car.x, car.z) + later, car, shut))
        });
        let Some((_, car, shut)) = live.min_by(|a, b| a.0.total_cmp(&b.0)) else { return Held::default() };
        let (dx, dz) = (car.x - me.x, car.z - me.z);
        let far = hypot(&[dx, dz]);
        let high = car.y + if car.frame == crate::vehicle::Frame::Meerkat { car.frame.size()[1] + 0.25 } else { 0.9 };
        let (a, b) = (angle(libm::atan2(dx, -dz) - me.yaw), libm::atan2(high - me.y, far) - me.pitch);
        let dt = crate::tick::DT;
        let heat = run.vehicle(chase.ride).map_or(1., |car| car.turret.heat);
        Held {
            turn: clip(a / (dt * 2.2)),
            tilt: clip(b / (dt * 1.62)),
            fire: !shut && a.abs() < 0.03 && b.abs() < 0.03 && heat < 0.8,
            ..Held::default()
        }
    }
}
