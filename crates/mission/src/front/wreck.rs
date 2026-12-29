//! A distressed autonomous Fletcher over a contact. Its recorder falls from its last simulated position.
//! The Company can recover the data just as it can take a report from a fallen soldier.
use super::{Front, Run, Site, Task, Writer, gap};
use crate::conquest::SupportFlight;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Loss {
    flight: SupportFlight,
    yaw: f64,
    over: f64,
    broken: bool,
    pub(super) landed: bool,
}

impl Loss {
    fn position(self, now: f64) -> [f64; 3] {
        if now < self.over {
            return self.flight.position(now);
        }
        let [x, y, z] = self.flight.position(self.over);
        [x, y - 4.905 * (now - self.over) * (now - self.over), z]
    }
}

impl Front {
    pub(super) fn recon(&mut self, run: &mut Run) {
        if self.after.is_none()
            || self.evac
            || self.t < 65.
            || self.wreck.is_some()
            || self.on_air()
            || self.sites.len() >= 12
        {
            return;
        }
        let Some(land) = run.land.as_ref() else { return };
        let Some(at) = self.sites[..self.base_count()]
            .iter()
            .filter(|site| site.task == Task::Post && site.alarm && site.near > 0)
            .map(|site| site.at)
            .find(|&[x, z]| {
                (12.0..120.0).contains(&run.nearest(x, z))
                    && land.open(x, z)
                    && land.reaches(x, z)
                    && land.free(x, z, 1.)
                    && land.top(x, z, 0.45, f64::INFINITY) < run.soil(x, z) + 0.55
                    && run.vehicles.iter().all(|car| car.gap(x, z) > 2.)
            })
        else {
            return;
        };
        // The whole 92 m approach and both wings clear the surveyed terrain and structures.
        let [x, z] = at;
        let top = land.flight_top(x, z, 103.);
        let yaw = libm::atan2(x - self.exit[0], self.exit[1] - z);
        let over = self.t + 4.;
        run.n += 1;
        let flight = SupportFlight::damaged(run.n, [x, top, z], yaw, over);
        self.wreck = Some(Loss { flight, yaw, over, broken: false, landed: false });
        run.sound_at("orbAim", x, z);
        self.announce("Recon Fletcher losing altitude");
    }
    pub(super) fn falling(&mut self, run: &mut Run) {
        let Some(loss) = &mut self.wreck else { return };
        if loss.landed || self.t < loss.over {
            return;
        }
        let [x, y, z] = loss.position(self.t);
        if !loss.broken {
            loss.broken = true;
            run.burst([x, y, z], "#ffa653", 32, 9.);
            run.sound_at("wreck", x, z);
        }
        if y > run.soil(x, z) + 0.22 {
            return;
        }
        loss.landed = true;
        let at = [x, z];
        if self.evac
            || self.sites.len() >= 12
            || !run.land.as_ref().is_some_and(|land| land.free(x, z, 0.5) && land.reaches(x, z))
            || self.sites.iter().any(|site| site.actor.is_some() && gap(at, site.at) < 1.)
        {
            return;
        }
        let mut report = Site::at(at, Task::Intel);
        report.recorder = true;
        report.left = 90.;
        self.sites.push(report);
        run.burst([x, run.soil(x, z) + 0.25, z], "#ffa653", 10, 3.);
        run.sound_at("ricochet", x, z);
        self.announce("Fletcher down. Recover flight data");
    }

    pub(super) fn write_flight(&self, out: &mut Writer<'_>) {
        let Some(loss) = self.wreck.filter(|item| !item.landed) else { return };
        let [x, y, z] = loss.position(self.t);
        out.open("flight", "{");
        out.number("x", x);
        out.number("y", y);
        out.number("z", z);
        out.number("yaw", loss.yaw);
        out.flag("broken", loss.broken);
        out.close("}");
    }
}
