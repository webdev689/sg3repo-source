//! The crew can cut the feed before making a copy. Otherwise the failing line trips
//! the intake shutter. The freight circuit is independent of the damaged equipment.
use super::{Exit, Expedition, Point, Run, Solid, Writer};
use crate::maths::{hypot, max, min};
use alloc::boxed::Box;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(super) enum Job {
    #[default]
    Standard,
    Cold,
    Split,
    Send,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub(super) struct Incident {
    pub(super) job: Job,
    pub(super) contract: super::contract::Contract,
    pub(super) panel: Option<Point>,
    pub(super) isolated: bool,
    pub(super) copied: bool,
    pub(super) intake: bool,
    pub(super) trip: Option<f64>,
    spent: bool,
    pub(super) line: super::returning::Return,
    sound: usize,
    next: f64,
}

impl Incident {
    pub(super) fn plan(seed: u32, panel: Option<Point>) -> Box<Self> {
        let contract = super::contract::Contract::plan(seed, panel);
        let job = if panel.is_none() || contract.kind != 0 {
            Job::Standard
        } else {
            match seed.saturating_sub(1) / 9 % 4 {
                1 => Job::Cold,
                2 => Job::Split,
                3 => Job::Send,
                _ => Job::Standard,
            }
        };
        Box::new(Self {
            contract,
            job,
            panel,
            next: 7. + f64::from(seed % 9),
            sound: (seed % 6) as usize,
            ..Self::default()
        })
    }

    pub(super) fn write(&self, out: &mut Writer<'_>, t: f64) {
        out.open("incident", "{");
        out.number(
            "job",
            match self.job {
                Job::Standard => 0.,
                Job::Cold => 1.,
                Job::Split => 2.,
                Job::Send => 3.,
            },
        );
        if let Some([x, z]) = self.panel {
            out.open("panel", "{");
            out.number("x", x);
            out.number("z", z);
            out.close("}");
        }
        out.flag("isolated", self.isolated);
        out.flag("intake", self.intake);
        out.flag("spent", self.spent);
        if let Some(start) = self.trip {
            out.number("age", t - start);
        }
        out.close("}");
    }
}

impl Expedition {
    pub(super) fn freight(&mut self, run: &mut Run) {
        if self.shortcut {
            return;
        }
        self.shortcut = true;
        self.doors[2].open(run);
        let [x, z] = self.release;
        // Keep the supply interaction completely outside the transmitter's reach.
        // The centre and the four axial aisles are reserved by the room generator.
        for at in [[x, z - 6.], [x, z + 6.], [x + 6., z], [x - 6., z]] {
            if run
                .land
                .as_ref()
                .is_some_and(|land| land.free(at[0], at[1], 0.6) && land.straight(self.release, at, 0.3))
            {
                run.leave_crate(at);
                break;
            }
        }
    }

    pub(super) fn advance(&mut self, run: &mut Run) {
        let route = &mut self.incident;
        let ready = match route.job {
            Job::Cold => route.copied,
            Job::Split => self.powered && route.isolated,
            Job::Standard | Job::Send => self.powered,
        };
        if ready && !route.intake && !route.spent {
            self.doors[0].open(run);
            route.intake = true;
        }
        if route.copied && self.powered {
            if route.job != Job::Send && self.exit.phase == Exit::Locked {
                self.exit.unlock();
            }
            if !route.isolated && route.panel.is_some() && route.trip.is_none() {
                route.trip = Some(self.t);
                run.sound_at("alarm", self.roll[0], self.roll[1]);
            }
            self.start_return(run);
        }
    }

    // Register a replacement only on a clear threshold. Keep the old map if any
    // workroom would be stranded, including a soldier on the opposite side.
    fn shutter(&mut self, run: &mut Run) {
        let door = self.doors[0];
        let [x, z] = door.at;
        if !run.vacant(4.75, |a, b| hypot(&[a - x, b - z]))
            || run.host.iter().any(|foe| foe.hp > 0. && hypot(&[foe.x - x, foe.z - z]) < 5.)
        {
            return;
        }
        self.incident.spent = true;
        let Some(ground) = &mut run.land else { return };
        let mut check = ground.clone();
        let size = if door.axis == 1 { [6., 7.5, 0.65] } else { [0.65, 7.5, 6.] };
        let centre = [x, check.height(x, z) + 3.75, z];
        let id = check.field.count();
        if !check.field.register(centre, size, 0., Solid::Bulkhead) {
            return;
        }
        check.lead_round(id, [self.exit.x, self.exit.z], check.step * 1.5);
        if !self.rooms.iter().all(|room| check.reaches(room.at[0], room.at[1])) {
            return;
        }
        *ground = check;
        self.incident.intake = false;
        self.doors[0].solid = id;
        run.sound_at("doorBreak", x, z);
    }

    pub(super) fn environment(&mut self, run: &mut Run, dt: f64) {
        if let Some(start) = self.incident.trip {
            let age = self.t - start;
            if !self.incident.isolated {
                let [x, z] = self.roll;
                if age >= 2. && age - dt < 2. {
                    run.sound_at(["wireSnap", "hullFlex", "ventEast"][usize::from(self.site)], x + 4., z);
                }
                if age >= 11.8 && age - dt < 11.8 {
                    run.sound_at(["hatchDrag", "doorBreak", "looseGlass"][usize::from(self.site)], x - 4., z);
                }
            }
            // Never move a door under a soldier. If the approach is occupied for
            // the whole warning window the safety catches leave both ways open.
            if !self.incident.spent && age >= 12. {
                self.freight(run);
                if age >= 20. || self.incident.isolated {
                    self.incident.spent = true;
                } else {
                    self.shutter(run);
                }
            }
        }
        // Fixed draw order, independent of combat RNG. All seats hear the same
        // machinery from its physical location. Leave long quiet intervals.
        if self.t < self.incident.next
            || self.warning.is_some()
            || self.charge.is_some()
            || matches!(self.exit.phase, Exit::Arriving | Exit::Closing)
        {
            return;
        }
        let i = self.incident.sound;
        let sources = [
            self.relay,
            self.release,
            self.roll,
            self.doors[0].at,
            self.incident.panel.unwrap_or(self.relay),
            self.recorder,
        ];
        let [x, z] = sources[i];
        let sound = match self.site {
            0 => ["hullFlex", "hatchDrag", "looseGlass", "wireSnap", "ventWest", "blindTap"][i],
            1 => ["ventEast", "hatchDrag", "nestRustle", "blindTap", "ventWest", "looseGlass"][i],
            _ => ["wireSnap", "ventWest", "blindTap", "hullFlex", "ventEast", "nestRustle"][i],
        };
        run.sound_at(sound, x, z);
        self.incident.next = self.t + [17., 28., 11., 23., 9., 32.][i];
        self.incident.sound = (i + 5) % 6;
    }

    /// Register and return spills lie on the room deck, below walkways and loose cover.
    pub(crate) fn deck_footing(&self, run: &Run, pace: f64) -> (f64, Point) {
        let at = [run.player.x, run.player.z];
        if (run.feet() - run.soil(at[0], at[1])).abs() > 0.32 {
            return (pace, [0.; 2]);
        }
        self.footing(at, pace)
    }

    /// Water, fallen shoring and the rush of escaping air affect the register
    /// only. The pull dies with pressure and never overpowers a walking soldier.
    pub(crate) fn footing(&self, at: Point, pace: f64) -> (f64, Point) {
        let (pace, drift) = self.contract_footing(at, pace * (1. - self.residue(at)));
        let Some(start) = self.incident.trip else { return (pace, drift) };
        if self.incident.isolated {
            return (pace, drift);
        }
        let age = self.t - start;
        let [x, z] = self.roll;
        let edge = (12. - max((at[0] - x).abs(), (at[1] - z).abs())).clamp(0., 1.);
        let force = edge * min(1., age / 5.);
        match self.site {
            0 if max((at[0] - x).abs(), (at[1] - z).abs()) >= 3. => (pace * (1. - 0.28 * force), [0.; 2]),
            1 if age >= 12. && (at[1] - z).abs() < 2. => (pace * (1. - 0.23 * force), [0.; 2]),
            2 => (pace, [drift[0] + 1.35 * force * max(1. - age / 22., 0.), drift[1]]),
            _ => (pace, drift),
        }
    }
}
