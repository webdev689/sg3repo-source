//! The company leaves a route behind. A room must actually clear, empty and be entered
//! again. A second party reading a terminal in the same room can never restart a fight.
use super::{Beat, Exit, Expedition, Point, Random, Run, Writer, apart, visible};
use crate::foes::spoor::Strain;
use crate::tables::Kind;
use alloc::collections::VecDeque;

#[derive(Clone, Debug, Default, PartialEq)]
pub(in crate::expedition) struct Director {
    pub(super) strain: Option<Strain>,
    scan: f64,
    respite: f64,
    spent: u32,
    // A Ravager moving through the ductwork follows old, audible footsteps.
    // Keep the last few samples, not a growing history of the whole mission.
    trail: VecDeque<Point>,
    seat: Option<usize>,
    pub(super) trace: Option<(Point, Point, f64)>,
}

impl Director {
    pub(in crate::expedition) fn new(seed: u32, site: u16, level: usize) -> Self {
        let mut draw = Random { state: seed ^ 0x729f_45b7 };
        draw.draw();
        let rare = draw.draw() < [0.04, 0.065, 0.09, 0.14, 0.18][level];
        let strain = rare.then_some(match site {
            0 => Strain::Cinder,
            1 => Strain::Crystal,
            _ => Strain::Hollow,
        });
        Self { strain, ..Self::default() }
    }

    pub(super) fn write(&self, out: &mut Writer<'_>, t: f64) {
        if let Some(([x, z], [to_x, to_z], born)) = self.trace
            && t - born < 2.4
        {
            out.open("trace", "{");
            out.number("x", x);
            out.number("z", z);
            out.number("toX", to_x);
            out.number("toZ", to_z);
            out.number("age", t - born);
            out.close("}");
        }
        out.unseen(|out| {
            out.number("director", self.scan);
            out.number("respite", self.respite);
            out.whole("reprises", self.spent);
            out.whole("shadowSeat", self.seat.map_or(u32::MAX, |seat| seat as u32));
            if let Some(strain) = self.strain {
                out.text("strain", strain.name());
            }
            if let Some((from, to, born)) = self.trace {
                out.list("scratch", &from);
                out.list("destination", &to);
                out.number("left", born);
            }
            for point in &self.trail {
                out.list("step", point);
            }
        });
    }
}

impl Expedition {
    fn shadow(&mut self, run: &mut Run) {
        let director = &mut self.director;
        if self.guardian != 1
            || !self.finds.case_locked
            || self.warning.is_some_and(|w| w.beat.boss())
            || run.host.iter().any(|foe| foe.kind == Kind::Bulwark)
        {
            director.trail.clear();
            if self.guardian != 1 || run.host.iter().any(|foe| foe.kind == Kind::Bulwark) {
                director.trace = None;
            }
            return;
        }
        let Some(land) = &run.land else { return };
        let Some((seat, body)) = run
            .standing()
            .into_iter()
            .filter(|(_, soldier)| !soldier.motion.low && soldier.vx * soldier.vx + soldier.vz * soldier.vz > 0.16)
            .min_by_key(|(seat, _)| (Some(*seat) != director.seat, *seat))
        else {
            return;
        };
        let at = [body.x, body.z];
        if director.seat != Some(seat) {
            director.seat = Some(seat);
            director.trail.clear();
        }
        if let Some(&last) = director.trail.back() {
            if apart(last, at) < 1.2 {
                return;
            }
            if apart(last, at) > 6. || !land.straight(last, at, 0.12) {
                director.trail.clear();
            }
        }
        director.trail.push_back(at);
        let lag = 9 - self.level;
        if director.trail.len() <= lag {
            return;
        }
        let Some(old) = director.trail.pop_front() else { return };
        let [x, z] = old;
        let next = director.trail[0];
        if apart(old, at) < 5.
            || director.trace.is_some_and(|(_, _, born)| self.t - born < 6.)
            || !land.straight(old, next, 0.12)
            || !land.straight(old, at, 0.12)
            || !run.vacant(3., |other_x, other_z| apart(old, [other_x, other_z]))
        {
            return;
        }
        director.trace = Some((old, next, self.t));
        run.sound_at("nestRustle", x, z);
    }

    /// A casualty buys a real pause even if the rest of the squad pushes on.
    /// Work, a committed warning and the transmitter have their own clocks.
    pub(super) fn read_route(&mut self, run: &mut Run) {
        if self.director.scan > self.t || matches!(self.exit.phase, Exit::Arriving | Exit::Closing) {
            return;
        }
        self.director.scan = self.t + 0.24;
        self.shadow(run);
        if run.fallen() || run.squadmates().any(|(_, up)| !up) {
            self.director.respite = self.t + [13., 11., 9., 8., 6.][self.level];
        }
        if self.level == 0 {
            return;
        }
        for room in &mut self.rooms {
            let Some(left) = room.cleared else { continue };
            if left > 0. || !run.vacant(17., |x, z| apart(room.at, [x, z])) {
                continue;
            }
            if !run.host.iter().any(|foe| foe.hp > 0. && apart(room.at, [foe.x, foe.z]) < 16.) {
                room.cleared = Some(self.t);
            }
        }
    }

    pub(super) fn repose(&self) -> bool {
        self.t < self.director.respite
    }

    /// The rear guard is paid from the probe allowance. Never place it during
    /// an unfinished guardian fight or let a quiet room generate repeated waves.
    pub(super) fn intercept(&mut self, run: &mut Run) {
        if self.level == 0
            || !self.incident.copied
            || self.director.spent > u32::from(self.level >= 3)
            || run.host.iter().any(|foe| foe.hp > 0. && foe.kind == Kind::Bulwark)
        {
            return;
        }
        let Some(land) = &run.land else { return };
        for room in &mut self.rooms {
            let Some(left) = room.cleared else { continue };
            let at = room.at;
            if left <= 0. || run.nearest(at[0], at[1]) > 11. {
                continue;
            }
            if !run.standing().into_iter().any(|(_, soldier)| {
                apart(at, [soldier.x, soldier.z]) <= 11.
                    && (run.floor(soldier.x, soldier.z) - soldier.motion.height).abs() < 1.2
                    && land.straight(at, [soldier.x, soldier.z], 0.15)
            }) {
                continue;
            }
            room.cleared = None;
            if self.t - left < 14.
                || run
                    .host
                    .iter()
                    .any(|foe| foe.hp > 0. && apart(at, [foe.x, foe.z]) < 21. && visible(run, at, [foe.x, foe.z]))
            {
                continue;
            }
            self.announce(run, at, Beat::Intercept);
            self.director.spent += u32::from(self.warning.is_some());
            return;
        }
    }
}
