//! Orders for the field garrison only. Army crews and a recruit driving a player's vehicle keep their
//! own chain of command. One crew can claim a contact, and every order has an end even on a blocked road.
use super::super::pilot::standoff;
use super::{Arms, Driver, Drives, Frame, MotorPool, Run, Team, Vehicle, Writer, apart};
use crate::maths::{max, min};

type Point = [f64; 2];

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) enum Order {
    Park,
    Escort { convoy: bool, deadline: f64, wait: Option<f64> },
    Lane { source: Point, until: f64, shifted: bool },
    Intercept { source: Point, until: f64 },
    Return,
    Blocked { until: f64, returning: bool },
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Watch {
    pub(super) home: Point,
    goal: Point,
    pub(super) order: Order,
    /// A column which is still moving after this crew's leg ends cannot retask it.
    served: bool,
    pub(super) notice: Option<&'static str>,
}

impl Watch {
    pub(super) fn new(home: Point) -> Self {
        Self { home, goal: home, order: Order::Park, served: false, notice: None }
    }

    pub(super) fn destination(&self) -> Option<Point> {
        match self.order {
            Order::Park | Order::Blocked { .. } => None,
            _ => Some(self.goal),
        }
    }

    pub(super) fn write(&self, out: &mut Writer<'_>, car: &Vehicle) {
        let label = match self.order {
            Order::Park if car.fitted() == Arms::Rack && car.rounds()[0] > 0 => "supply",
            Order::Park => "watch",
            Order::Escort { .. } => "escort",
            Order::Lane { .. } => "cover",
            Order::Intercept { .. } => "intercept",
            Order::Return => "return",
            Order::Blocked { .. } => "blocked",
        };
        out.text("order", label);
        out.unseen(|out| {
            out.list("home", &self.home);
            out.flag("served", self.served);
            match self.order {
                Order::Park | Order::Return => {}
                Order::Blocked { until, returning } => {
                    out.number("blocked", until);
                    out.flag("returning", returning);
                }
                Order::Escort { convoy, deadline, wait } => {
                    out.flag("column", convoy);
                    out.number("deadline", deadline);
                    if let Some(until) = wait {
                        out.number("wait", until);
                    }
                }
                Order::Lane { source, until, .. } | Order::Intercept { source, until } => {
                    out.list("source", &source);
                    out.number("expires", until);
                    out.flag("shifted", matches!(self.order, Order::Lane { shifted: true, .. }));
                }
            }
        });
        if let Some(at) = self.destination() {
            // A gun lane extends its steering goal by the driver's standoff. The map shows
            // where the tracks will stop, never the fictitious point beyond the firing line.
            let stop = if matches!(self.order, Order::Lane { .. }) {
                let here = [car.x, car.z];
                let share = min(standoff(car.frame) / max(apart(here, at), 0.1), 1.);
                core::array::from_fn(|i| at[i] + share * (here[i] - at[i]))
            } else {
                at
            };
            out.list("support", &stop);
            out.unseen(|out| out.list("goal", &at));
        }
    }
}

pub(super) fn occupied(run: &Run, id: u32) -> bool {
    run.gunners_pad(id).is_some() || run.riders().any(|(_, car, _)| car == id)
}

fn available(car: &Vehicle) -> bool {
    car.intact() && car.running && car.rounds()[0] > 0
}

impl MotorPool {
    #[cfg(test)]
    pub(in crate::conquest::armour) fn test_order(&mut self, id: u32, goal: Point) {
        let team = self.teams.iter_mut().find(|team| team.crew.id == id).expect("deployed");
        team.issue(Order::Escort { convoy: true, deadline: 100., wait: None }, goal);
    }

    /// The ground change is rare. Bake the road to this particular job only when it is actually earned.
    pub(crate) fn escort(&mut self, run: &Run, id: u32, at: Point) -> bool {
        let Some(car) = run.vehicle(id).filter(|car| available(car)) else { return false };
        if occupied(run, id) {
            return false;
        }
        let Some(team) = self.teams.iter_mut().find(|team| team.crew.id == id && !team.disabled) else { return false };
        let Some(land) = run.land.as_deref() else { return false };
        if !self.roads.iter().any(|(end, _)| apart(*end, at) < 1.) {
            let Some(road) = Drives::all(land, [at].into_iter()).pop() else { return false };
            self.roads.push((at, road));
        }
        // A blocked machine apron can still have a usable approach along the road to a nearby post.
        let from = [car.x, car.z];
        let goal = self
            .roads
            .iter()
            .filter(|(end, road)| {
                // A fallback road must actually approach the requested objective.
                apart(*end, at) <= 30.
                    && apart(from, *end) > standoff(car.frame) + 3.
                    && land.by_drive(road.of(car.frame), from).is_finite()
            })
            .min_by(|(a, _), (b, _)| apart(*a, at).total_cmp(&apart(*b, at)))
            .map(|(end, _)| *end);
        let Some(goal) = goal else { return false };
        team.issue(Order::Escort { convoy: false, deadline: run.t + 90., wait: None }, goal);
        true
    }

    pub(crate) fn escorting(&self, id: u32) -> bool {
        self.teams.iter().any(|team| team.crew.id == id && matches!(team.watch.order, Order::Escort { .. }))
    }

    /// Reviewed at the same 4 Hz as the home sentries, never chasing a live player coordinate.
    pub(crate) fn orders(
        &mut self,
        run: &Run,
        march: Option<(Point, Point)>,
        alert: Option<(Point, Point)>,
        evac: bool,
    ) -> Option<&'static str> {
        let mut report = None;
        // Read the actual seats here as well as in step. A boarding action can occur
        // on this very tick, before the physics loop observes the handover.
        let active = |team: &Team| {
            !team.disabled && !occupied(run, team.crew.id) && run.vehicle(team.crew.id).is_some_and(available)
        };
        let mut claimed = self
            .teams
            .iter()
            .any(|team| matches!(team.watch.order, Order::Lane { .. } | Order::Intercept { .. }) && active(team));
        let mut escort = self.teams.iter().any(|team| matches!(team.watch.order, Order::Escort { .. }) && active(team));
        for team in &mut self.teams {
            let Some(car) = run.vehicle(team.crew.id).filter(|car| car.intact()) else { continue };
            if team.disabled || occupied(run, team.crew.id) {
                continue;
            }
            let here = [car.x, car.z];
            let home = team.watch.home;
            if let Some(text) = team.watch.notice.take() {
                report = Some(text);
            }
            if (evac || !available(car))
                && !matches!(team.watch.order, Order::Park | Order::Blocked { .. } | Order::Return)
            {
                team.recall();
            }
            let reached = apart(here, team.watch.goal) < standoff(car.frame) + 0.6;
            match team.watch.order {
                Order::Park if !evac && available(car) && !team.salvage => {
                    if car.frame == Frame::Panther {
                        if !escort
                            && !team.watch.served
                            && let Some((column, end)) = march
                            && apart(here, column) < 45.
                            && apart(column, end) > 24.
                            && self.roads.iter().any(|(at, road)| {
                                *at == end
                                    && run
                                        .land
                                        .as_ref()
                                        .is_some_and(|land| land.by_drive(road.of(car.frame), here).is_finite())
                            })
                        {
                            team.watch.served = true;
                            team.issue(Order::Escort { convoy: true, deadline: run.t + 75., wait: None }, end);
                            escort = true;
                            report = Some("Panther covering the column");
                        }
                    } else if !claimed
                        && let Some((post, at)) = alert
                        && apart(at, home) <= 50.
                        && apart(here, home) <= 50.
                    {
                        if car.frame == Frame::Mastiff {
                            team.issue(Order::Intercept { source: post, until: run.t + 5. }, at);
                            report = Some("Mastiff intercepting at the post");
                            claimed = true;
                        } else if let Some(goal) = lane(run, car, home, at, false) {
                            team.issue(Order::Lane { source: post, until: run.t + 5., shifted: false }, goal);
                            report = Some("Meerkat covering the approach");
                            claimed = true;
                        }
                    }
                }
                Order::Park => {}
                Order::Escort { convoy, deadline, wait } => {
                    let far = if convoy {
                        march.is_none_or(|(column, end)| end != team.watch.goal || apart(column, here) > 35.)
                    } else {
                        run.nearest(here[0], here[1]) > 32.
                    };
                    let wait = (far || reached).then_some(wait.unwrap_or(run.t + 6.));
                    if run.t >= deadline || wait.is_some_and(|until| run.t >= until) {
                        team.recall();
                        report = Some("Escort complete. Returning to post");
                    } else {
                        team.watch.order = Order::Escort { convoy, deadline, wait };
                    }
                }
                Order::Lane { source, until, .. } | Order::Intercept { source, until } => {
                    // Validate the hull as well as the report, including after a player
                    // parks the vehicle outside its sector and gives the wheel back.
                    if apart(here, home) > 50. {
                        team.recall();
                        continue;
                    }
                    let sight = alert
                        .filter(|(post, _)| source == *post)
                        .map(|(_, at)| at)
                        .or_else(|| team.contact.filter(|(_, t)| run.t - t <= 1.).map(|(at, _)| at));
                    if let Some(at) = sight.filter(|&at| apart(at, home) <= 50.) {
                        if car.frame == Frame::Meerkat {
                            let mut moved = matches!(team.watch.order, Order::Lane { shifted: true, .. });
                            if !moved
                                && reached
                                && !clear(run, car, here, at)
                                && let Some(aim) = lane(run, car, home, at, true)
                            {
                                team.watch.goal = aim;
                                team.crew.driver = Driver::default();
                                moved = true;
                            }
                            team.watch.order = Order::Lane { source, until: run.t + 5., shifted: moved };
                        } else {
                            team.watch.order = Order::Intercept { source, until: run.t + 5. };
                        }
                    } else if run.t >= until || sight.is_some() {
                        team.recall();
                    }
                }
                Order::Return if reached => team.issue(Order::Park, home),
                Order::Blocked { until, returning } if run.t >= until => {
                    if returning {
                        // The return road has already failed twice. Stay on watch instead
                        // of retrying the same impossible journey every single minute.
                        team.issue(Order::Park, here);
                    } else {
                        team.recall();
                    }
                }
                _ => {}
            }
        }
        report
    }
}

impl Team {
    pub(super) fn issue(&mut self, order: Order, goal: Point) {
        self.watch.order = order;
        self.watch.goal = goal;
        self.watch.notice = None;
        self.contact = None;
        self.crew.driver = Driver::default();
    }

    pub(super) fn recall(&mut self) {
        self.issue(Order::Return, self.watch.home);
    }

    pub(super) fn failed(&mut self, now: f64, here: Point) {
        let returning = self.watch.order == Order::Return;
        self.issue(Order::Blocked { until: now + 60., returning }, here);
        self.watch.notice = Some("Route blocked. Crew holding position");
    }

    /// A stationary relief crew watches the road without moving the chassis. Neither an
    /// occupied vehicle nor a supply rack receives an autonomous gun command.
    pub(super) fn watch_road(&self, run: &mut Run, dt: f64) {
        if self.crew.mark.is_some() || self.watch.destination().is_some() {
            return;
        }
        let turn = libm::sin(run.t * 0.47) * 1.25;
        let Some(car) = run.car(self.crew.id) else { return };
        let (sin, cos) = libm::sincos(car.yaw + turn);
        let at = [car.x + 30. * sin, car.y + 1.5, car.z - 30. * cos];
        match car.fitted() {
            Arms::Rack => {}
            Arms::Roof => {
                car.swings(at, dt);
            }
            _ => car.lay(at, dt),
        }
    }

    pub(super) fn pauses(&self, run: &Run, car: &Vehicle) -> bool {
        match self.watch.order {
            Order::Park | Order::Blocked { .. } => true,
            Order::Escort { convoy: true, wait, .. } => wait.is_some(),
            Order::Escort { convoy: false, wait, .. } => wait.is_some() || run.nearest(car.x, car.z) > 32.,
            _ => false,
        }
    }
}

fn clear(run: &Run, car: &Vehicle, at: Point, end: Point) -> bool {
    let from = [at[0], run.grade(at[0], at[1]) + 2., at[1]];
    let to = [end[0], run.grade(end[0], end[1]) + 1., end[1]];
    let splash = car.fitted().splash() + 2.5;
    apart(at, end) >= 12.
        && run.vacant(splash, |x, z| apart(end, [x, z]))
        && super::super::Conquest::sight_past(run, from, to, Some(car.id))
}

/// Rank actual stopping positions. Project the chosen stop along the lane by the shared driver's standoff.
/// Prefer the current position when its arc is still useful. Keep a clear drive back to the apron.
fn lane(run: &Run, car: &Vehicle, home: Point, end: Point, shifted: bool) -> Option<Point> {
    let land = run.land.as_ref()?;
    let here = [car.x, car.z];
    let half = car.frame.size()[0] + 0.5;
    let mut best = None;
    if !shifted && clear(run, car, here, end) {
        return Some(here);
    }
    for n in 0..8 {
        let (sin, cos) = libm::sincos(f64::from(n) * core::f64::consts::FRAC_PI_4);
        let spot = [here[0] + sin * 11., here[1] + cos * 11.];
        if apart(spot, home) > 28.
            || !land.free(spot[0], spot[1], half)
            || !land.straight(here, spot, half)
            || !land.straight(spot, home, half)
            || !clear(run, car, spot, end)
            || !run.vacant(half + 2., |x, z| apart(spot, [x, z]))
            || run.vehicles.iter().any(|other| other.id != car.id && other.gap(spot[0], spot[1]) < half)
        {
            continue;
        }
        let cost = (apart(spot, end) - 32.).abs() + apart(spot, home) * 0.5;
        if best.is_none_or(|(saved, _)| cost < saved) {
            let distance = 11. + standoff(car.frame);
            best = Some((cost, [here[0] + sin * distance, here[1] + cos * distance]));
        }
    }
    best.map(|(_, goal)| goal)
}
