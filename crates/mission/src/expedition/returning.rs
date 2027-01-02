//! After the copy, the failing return bus trips in five sections. The room owns the
//! progression. A bypass can arrest it even after all the emergency doors have moved.
use super::{Exit, Expedition, Point, Run, Use, Writer};
use crate::maths::{hypot, max, min};

pub(super) const DELAYS: [f64; 5] = [0., 12., 29., 49., 82.];
#[derive(Clone, Debug, Default, PartialEq)]
pub(super) struct Return {
    born: Option<f64>,
    cut: Option<f64>,
    // The second outlet is at the lowest available side room on this survey.
    low: Option<Point>,
    stations: [Option<Point>; 5],
    linked: bool,
    call: Option<f64>,
    whole: bool,
}

impl Return {
    fn elapsed(&self, t: f64) -> f64 {
        let Some(start) = self.born else {
            return 0.;
        };
        let until = self.cut.unwrap_or(t);
        // Transmitting gives the growth a live line to the landing pad.
        let transmitted = self.call.filter(|&call| call <= until).map_or(0., |call| 75. + until - call);
        max(until - start, transmitted)
    }
    fn residual(&self, t: f64) -> f64 {
        self.cut.map_or(1., |cut| (1. - (t - cut) / 6.).clamp(0., 1.))
    }
    fn ring(&self, t: f64, at: Point) -> f64 {
        let age = self.elapsed(t);
        let mut force: f64 = 0.;
        for (i, station) in self.stations.iter().enumerate() {
            let Some(point) = station else { continue };
            if age <= DELAYS[i] {
                continue;
            }
            let dx = (at[0] - point[0]).abs();
            let dz = (at[1] - point[1]).abs();
            // Keep the crossing clear, including a stretcher through the centre.
            if dx >= 10. || dz >= 10. || dx <= 1.5 || dz <= 1.5 {
                continue;
            }
            let distance = hypot(&[dx, dz]);
            let radius = if i == 4 { 8.7 } else { 7.35 };
            // The growth can encircle the landing but never slow a rescue inside it.
            if i == 4 && distance <= crate::extraction::CIRCLE {
                continue;
            }
            let width = if i == 4 && distance < radius { radius - crate::extraction::CIRCLE } else { 1.65 };
            let strength = max(1. - (distance - radius).abs() / width, 0.);
            let spread = min((age - DELAYS[i]) / 8., 1.);
            force = max(force, strength * spread);
        }
        force * self.residual(t)
    }
    pub(super) fn write(&self, out: &mut Writer<'_>, t: f64) {
        if self.born.is_none() {
            return;
        }
        out.open("returnLine", "{");
        out.number("seconds", self.elapsed(t));
        out.number("strength", self.residual(t));
        out.flag("linked", self.linked);
        out.flag("cleared", self.cut.is_some());
        out.flag("full", self.whole);
        if let Some([x, z]) = self.low {
            out.open("low", "{");
            out.number("x", x);
            out.number("z", z);
            out.close("}");
        }
        out.close("}");
    }
}

impl Expedition {
    pub(super) fn start_return(&mut self, run: &mut Run) {
        let line = &mut self.incident.line;
        if line.born.is_some() || self.incident.panel.is_none() {
            return;
        }
        line.born = Some(self.t);
        let home = [self.exit.x, self.exit.z];
        line.low = self
            .rooms
            .iter()
            .map(|room| room.at)
            .filter(|point| ![self.roll, self.release, self.relay, self.recorder, home].contains(point))
            .min_by(|a, b| run.soil(a[0], a[1]).total_cmp(&run.soil(b[0], b[1])));
        line.stations = [Some(self.roll), line.low, Some(self.release), Some(self.relay), Some(home)];
        run.sound_at("hullFlex", self.roll[0], self.roll[1]);
    }

    pub(super) fn return_tick(&mut self, run: &mut Run, dt: f64) {
        let line = &mut self.incident.line;
        if line.born.is_none() {
            return;
        }
        let age = line.elapsed(self.t);
        if line.cut.is_some() {
            return;
        }
        let prior = line.elapsed(self.t - dt);
        for (i, at) in line.stations.iter().enumerate().skip(1) {
            let Some([x, z]) = *at else { continue };
            if prior < DELAYS[i] - 4. && age >= DELAYS[i] - 4. {
                run.sound_at(["wireSnap", "hullFlex", "ventEast"][usize::from(self.site)], x + 2., z);
            }
            if prior < DELAYS[i] && age >= DELAYS[i] {
                run.sound_at("nestRustle", x, z + 6.);
            }
        }
    }
    pub(super) fn transmit_load(&mut self, run: &mut Run) {
        let line = &mut self.incident.line;
        line.call = Some(self.t);
        run.sound_at(if line.cut.is_some() { "lock" } else { "alarm" }, self.exit.x, self.exit.z);
    }
    /// Whether the growth still waits for somebody to drain it.
    pub(super) fn leaks(&self) -> bool {
        let line = &self.incident.line;
        line.born.is_some() && line.cut.is_none() && self.exit.phase == Exit::Ready
    }
    pub(super) fn return_offer(&self, run: &Run) -> Option<Use> {
        if !self.leaks() {
            return None;
        }
        for (index, pos) in [self.relay, self.release].into_iter().enumerate() {
            if run.drop_range(pos, super::REACH) < super::REACH {
                return Some(Use::Drain(index));
            }
        }
        None
    }
    // Distinct seats must be actively holding opposite ends. Merely leaving a
    // controller on the floor across the site cannot cover for the second crew.
    pub(super) fn coupled(&self, seat: usize, end: usize, run: &Run) -> bool {
        let far = if end == 0 { self.release } else { self.relay };
        self.hands.iter().enumerate().any(|(other, hand)| {
            if other == seat || hand.held(Use::Drain(1 - end)) == 0. {
                return false;
            }
            run.at_station(far, super::REACH, Some(other)).is_some()
        })
    }
    pub(super) fn contain(&mut self, run: &mut Run, end: usize) {
        let linked = self.coupled(run.seat, end, run);
        let line = &mut self.incident.line;
        if line.cut.is_some() {
            return;
        }
        line.linked = linked;
        line.cut = Some(self.t);
        line.whole = self.incident.isolated;
        // The relief circuit powers its own door. A fallen intake stays down.
        self.freight(run);
        for [x, z] in [self.relay, self.release] {
            run.sound_at("lock", x, z);
        }
    }

    pub(super) fn residue(&self, at: Point) -> f64 {
        let line = &self.incident.line;
        if line.born.is_none() {
            return 0.;
        }
        let ring = line.ring(self.t, at);
        let bilge = if self.site == 0
            && !self.incident.isolated
            && let Some(low) = line.low
        {
            let edge = (9. - max((at[0] - low[0]).abs(), (at[1] - low[1]).abs())).clamp(0., 1.);
            edge * ((line.elapsed(self.t) - 12.) / 12.).clamp(0., 1.) * line.residual(self.t)
        } else {
            0.
        };
        min(ring * (0.20 + 0.025 * self.level as f64) + bilge * 0.17, 0.39)
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    fn failure() -> Return {
        Return { born: Some(10.), stations: [Some([0.; 2]), None, None, None, Some([100., 0.])], ..Return::default() }
    }
    #[test]
    fn roots_leave_two_clear_rescue_paths_and_a_safe_pad() {
        let line = failure();
        for i in -11..=11 {
            let offset = f64::from(i);
            assert_eq!(line.ring(110., [offset, 0.]), 0.);
            assert_eq!(line.ring(110., [100., offset]), 0.);
        }
        assert!(line.ring(22., [5., 5.]) > 0.7);
        assert_eq!(line.ring(110., [100., 0.]), 0.);
        assert_eq!(line.ring(30., [106., 6.]), 0.);
        assert_eq!(line.ring(110., [105.5, 5.5]), 0.);
        assert!(line.ring(110., [106.15, 6.15]) > 0.95);
    }
    #[test]
    fn transmission_advances_the_front_once_and_a_cut_holds_across_restore() {
        let mut line = failure();
        line.call = Some(30.);
        assert_eq!(line.ring(36., [106., 6.]), 0.);
        assert!(line.ring(45., [106.15, 6.15]) > 0.95);
        line.cut = Some(46.);
        let restored = line.clone();
        assert!(restored.ring(48., [106., 6.]) > 0.2);
        assert_eq!(line.ring(52., [106., 6.]), 0.);
        assert_eq!(line.elapsed(800.), restored.elapsed(52.));
    }
}
