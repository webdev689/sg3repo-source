//! Every living member has a place in the section. A guard observes an approach and can call
//! contacts. A returned survivor can keep watch without granting a second combat intervention.
use super::{Front, Point, Run, State, Task, Writer, gap, here, live};
use crate::conquest::Conquest;
use core::f64::consts::PI;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Duty {
    Wounded,
    Sentry,
    Flank,
    Rear,
    Respond,
    Search,
    Rally,
    Guide,
    Escort,
    Regroup,
    Spot,
    Cover,
    Withdraw,
}

impl Duty {
    const fn name(self) -> &'static str {
        match self {
            Self::Wounded => "wounded",
            Self::Sentry => "sentry",
            Self::Flank => "flank",
            Self::Rear => "rear",
            Self::Respond => "respond",
            Self::Search => "search",
            Self::Rally => "rally",
            Self::Guide => "guide",
            Self::Escort => "escort",
            Self::Regroup => "regroup",
            Self::Spot => "spot",
            Self::Cover => "cover",
            Self::Withdraw => "withdraw",
        }
    }

    pub(super) const fn armed(self) -> bool {
        !matches!(self, Self::Wounded | Self::Spot | Self::Rally | Self::Withdraw)
    }

    pub(super) const fn radius(self) -> f64 {
        match self {
            Self::Sentry => 5.,
            Self::Flank | Self::Rear => 11.,
            Self::Cover => 8.,
            Self::Respond | Self::Search => 14.,
            Self::Escort | Self::Guide | Self::Regroup => 9.,
            _ => 0.,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Watch {
    pub(super) duty: Duty,
    pub(super) station: Point,
    pub(super) sector: f64,
    pub(super) arc: f64,
    secured: bool,
}

impl Watch {
    pub(super) const fn new(station: Point) -> Self {
        Self { duty: Duty::Wounded, station, sector: 0., arc: 0., secured: false }
    }

    pub(super) fn sweep(self, now: f64, id: u32) -> f64 {
        // A lone guard covers the entire perimeter. Several riflemen divide it between them.
        self.sector + self.arc * libm::sin(now * 0.56 + f64::from(id % 8))
    }
}

/// Fan out once, on the same floor and on foot. Tight terrain can keep a sentry on the
/// checkpoint itself. Never send a soldier through a wall or park them on a repair target.
fn station(run: &Run, centre: Point, sector: f64, distance: f64) -> Point {
    let Some(land) = &run.land else { return centre };
    for radius in [distance, distance * 0.6] {
        for turn in [0., 0.45, -0.45] {
            let (sin, cos) = libm::sincos(sector + turn);
            let point @ [x, z] = [centre[0] + radius * sin, centre[1] - radius * cos];
            if land.free(x, z, 0.46)
                && land.reaches(x, z)
                && land.straight(centre, point, 0.42)
                && Conquest::off_hulls(run, point)
            {
                return point;
            }
        }
    }
    centre
}

impl Front {
    pub(super) fn assign(&mut self, run: &Run, guards: &[Option<u32>; 4]) {
        for i in 0..self.details.len() {
            let detail = self.details[i];
            let man = &self.friends[i];
            if !live(man) {
                continue;
            }
            let home = detail.home;
            let site = &self.sites[home];
            let route = detail.route;
            let principal = site.actor == Some(man.id);
            let pad = route == self.base_count();
            let centre = self.routes[route].at;
            let withdrawal = if gap(here(man), centre) <= 7. { Duty::Spot } else { Duty::Withdraw };
            let duty = match (site.task, site.state) {
                (Task::Rescue, State::Open) if principal => Duty::Wounded,
                (Task::Escort, State::Open) if principal => Duty::Rally,
                (Task::Escort, State::Moving) if !site.escorted => Duty::Regroup,
                (Task::Escort, State::Moving) if principal => Duty::Guide,
                (Task::Escort, State::Moving) => Duty::Escort,
                (Task::Escort, State::Held) if self.covering(home) => Duty::Cover,
                (Task::Escort, State::Held) => Duty::Spot,
                (_, State::Lost) => withdrawal,
                (Task::Rescue | Task::Escort, State::Open) => Duty::Sentry,
                _ if guards[home] == Some(man.id) => Duty::Sentry,
                _ if man.hp < man.full * 0.3 => withdrawal,
                _ if route != home && !pad && self.sites[route].alarm => Duty::Respond,
                _ if route != home => Duty::Search,
                _ if detail.wing => Duty::Flank,
                _ => Duty::Rear,
            };
            // Count bodies assigned to this destination, not the original roster. The replacement
            // sentry inherits the forward sector. A casualty awaiting treatment cannot take a side.
            let guard = if pad { None } else { guards[route] };
            let priority = |id| (Some(id) != guard, id);
            let mut rank = 0;
            let mut count = 0;
            for (other, actor) in self.details.iter().zip(&self.friends) {
                let own = &self.sites[other.home];
                if other.route == route && live(actor) && !(own.task == Task::Rescue && Some(other.id) == own.actor) {
                    count += 1;
                    rank += i32::from(priority(other.id) < priority(detail.id));
                }
            }
            let arc = PI / f64::from(count.max(1));
            let from = if pad { self.routes[home].at } else { self.exit };
            let bearing = if let Some(at) = self.reported(route) {
                libm::atan2(at[0] - centre[0], centre[1] - at[1])
            } else {
                libm::atan2(centre[0] - from[0], from[1] - centre[1])
            };
            let sector = bearing + if pad { PI } else { 0. } + 2. * arc * f64::from(rank);
            let old = detail.watch;
            let secured = site.task == Task::Post && site.state == State::Held;
            let same = old.duty == duty
                && old.sector == sector
                && old.arc == arc
                && detail.assigned == route
                && old.secured == secured;
            if same
                && (matches!(duty, Duty::Guide | Duty::Escort | Duty::Regroup | Duty::Wounded)
                    || (duty == Duty::Rally && gap(old.station, here(man)) < 1.)
                    || (duty != Duty::Rally && Conquest::off_hulls(run, old.station)))
            {
                continue;
            }
            let at = match duty {
                Duty::Wounded | Duty::Rally => here(man),
                Duty::Guide | Duty::Escort | Duty::Regroup => centre,
                Duty::Sentry => station(run, centre, sector, if secured { 4.5 } else { 2. }),
                Duty::Flank | Duty::Rear => station(run, centre, sector, if secured { 8. } else { 4. }),
                Duty::Spot | Duty::Cover | Duty::Withdraw => station(run, centre, sector, 5.),
                _ => station(run, centre, sector, 7.),
            };
            if same && old.station == at {
                continue;
            }
            let detail = &mut self.details[i];
            detail.watch = Watch { duty, station: at, sector, arc, secured };
            detail.assigned = route;
            detail.look = 0.;
            detail.aim = None;
        }
    }

    pub(super) fn write_duties(&self, out: &mut Writer<'_>) {
        out.open("duties", "[");
        for (detail, man) in self.details.iter().zip(&self.friends) {
            if !live(man) || detail.watch.duty == Duty::Wounded {
                continue;
            }
            out.open("", "{");
            out.whole("id", man.id);
            out.text("order", detail.watch.duty.name());
            out.number("bearing", man.rifle.map_or(detail.watch.sector, |gun| gun.facing));
            out.flag("moving", man.status == crate::parts::Status::Walk);
            let regroup = detail.watch.duty == Duty::Regroup;
            let target = if regroup { self.sites[detail.home].at } else { detail.watch.station };
            out.list("to", &target);
            if detail.report.is_some_and(|(_, seen)| self.t - seen < 1.) {
                out.flag("contact", true);
            }
            out.unseen(|out| {
                out.whole("assigned", detail.assigned as u32);
                out.number("until", detail.until);
                out.number("sector", detail.watch.sector);
                out.number("arc", detail.watch.arc);
            });
            out.close("}");
        }
        out.close("]");
    }
}
